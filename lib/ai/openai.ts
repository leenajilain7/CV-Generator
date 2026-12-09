import type { z } from 'zod';
import type { PromptPair } from './prompts';

export type AiErrorCode =
  | 'AI_NOT_CONFIGURED'
  | 'VALIDATION_ERROR'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'UPSTREAM_RATE_LIMITED'
  | 'AI_RESPONSE_INVALID'
  | 'AI_UNAVAILABLE';

export class AiServiceError extends Error {
  readonly code: AiErrorCode;
  readonly status: number;
  readonly retryAfterSeconds?: number;

  constructor(
    code: AiErrorCode,
    status: number,
    message: string,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'AiServiceError';
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text?: () => Promise<string>;
}>;

export type AiRuntimeOptions = {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_TIMEOUT_MS = 30_000;

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function resolveOpenAiConfig(options?: AiRuntimeOptions): {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
} {
  const apiKey = (options?.apiKey ?? process.env.OPENAI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new AiServiceError(
      'AI_NOT_CONFIGURED',
      503,
      'AI assistant is not configured on this server. Add OPENAI_API_KEY to your server environment (.env.local) to enable AI writing assistance.'
    );
  }

  const model = (options?.model ?? process.env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL).trim() || DEFAULT_OPENAI_MODEL;
  const baseUrl = (options?.baseUrl ?? process.env.OPENAI_BASE_URL ?? DEFAULT_OPENAI_BASE_URL)
    .trim()
    .replace(/\/+$/, '');
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return { apiKey, model, baseUrl, timeoutMs };
}

export async function requestStructuredCompletion<TSchema extends z.ZodTypeAny>(
  prompt: PromptPair,
  schema: TSchema,
  options?: AiRuntimeOptions
): Promise<z.infer<TSchema>> {
  const { apiKey, model, baseUrl, timeoutMs } = resolveOpenAiConfig(options);
  const fetchFn: FetchLike | undefined =
    options?.fetchImpl ?? (typeof globalThis.fetch === 'function' ? (globalThis.fetch as unknown as FetchLike) : undefined);

  if (!fetchFn) {
    throw new AiServiceError(
      'AI_UNAVAILABLE',
      503,
      'Server HTTP client is unavailable for AI requests.'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Awaited<ReturnType<FetchLike>>;
  try {
    response = await fetchFn(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 1800,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user }
        ]
      }),
      signal: controller.signal
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AiServiceError(
        'AI_UNAVAILABLE',
        504,
        'The AI service took too long to respond. Please try again.'
      );
    }
    throw new AiServiceError(
      'AI_UNAVAILABLE',
      502,
      'Could not reach the AI writing service. Check your connection and try again.'
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new AiServiceError(
        'AI_NOT_CONFIGURED',
        503,
        'OpenAI authentication failed. Verify that the server OPENAI_API_KEY is valid.'
      );
    }
    if (response.status === 429) {
      throw new AiServiceError(
        'UPSTREAM_RATE_LIMITED',
        429,
        'The AI service rate limit or quota was reached. Please wait a moment and try again.'
      );
    }
    throw new AiServiceError(
      'AI_UNAVAILABLE',
      502,
      'The AI writing service returned an unexpected error. Please try again shortly.'
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AiServiceError(
      'AI_RESPONSE_INVALID',
      502,
      'Received an unreadable response from the AI service.'
    );
  }

  const rawContent = (
    payload as {
      choices?: Array<{ message?: { content?: unknown } }>;
    }
  )?.choices?.[0]?.message?.content;

  if (typeof rawContent !== 'string' || !rawContent.trim()) {
    throw new AiServiceError(
      'AI_RESPONSE_INVALID',
      502,
      'The AI service returned an empty suggestion. Please try again.'
    );
  }

  let parsedContent: unknown;
  try {
    parsedContent = JSON.parse(stripJsonCodeFence(rawContent));
  } catch {
    throw new AiServiceError(
      'AI_RESPONSE_INVALID',
      502,
      'The AI service returned invalid structured output. Please try again.'
    );
  }

  const validated = schema.safeParse(parsedContent);
  if (!validated.success) {
    throw new AiServiceError(
      'AI_RESPONSE_INVALID',
      502,
      'The AI suggestion did not pass ClearCV safety and format validation. Please try again.'
    );
  }

  return validated.data;
}
