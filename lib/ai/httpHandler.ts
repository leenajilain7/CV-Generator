import { AiServiceError, type AiRuntimeOptions } from './openai';
import { checkRateLimit } from './rateLimit';

export const MAX_AI_REQUEST_BYTES = 32 * 1024; // 32 KB

function extractClientKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'local-client';
}

export async function handleAiPostRequest<TResult>(
  request: Request,
  handler: (body: unknown, runtime?: AiRuntimeOptions) => Promise<TResult>,
  runtime?: AiRuntimeOptions
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  };

  try {
    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredBytes = Number(contentLengthHeader);
      if (Number.isFinite(declaredBytes) && declaredBytes > MAX_AI_REQUEST_BYTES) {
        throw new AiServiceError(
          'PAYLOAD_TOO_LARGE',
          413,
          'Request is too large. Shorten the text and try again.'
        );
      }
    }

    const rate = checkRateLimit(extractClientKey(request));
    if (!rate.allowed) {
      headers['Retry-After'] = String(rate.retryAfterSeconds);
      throw new AiServiceError(
        'RATE_LIMITED',
        429,
        `Too many AI requests in a short period. Please wait ${rate.retryAfterSeconds} seconds before trying again.`,
        rate.retryAfterSeconds
      );
    }

    const rawText = await request.text();
    const actualBytes = new TextEncoder().encode(rawText).byteLength;
    if (actualBytes > MAX_AI_REQUEST_BYTES) {
      throw new AiServiceError(
        'PAYLOAD_TOO_LARGE',
        413,
        'Request exceeds the 32 KB size limit. Shorten the text and try again.'
      );
    }

    if (!rawText.trim()) {
      throw new AiServiceError('VALIDATION_ERROR', 400, 'Request body cannot be empty.');
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawText);
    } catch {
      throw new AiServiceError('VALIDATION_ERROR', 400, 'Invalid JSON request payload.');
    }

    const data = await handler(parsedBody, runtime);
    return new Response(JSON.stringify({ data }), {
      status: 200,
      headers
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      if (err.retryAfterSeconds) {
        headers['Retry-After'] = String(err.retryAfterSeconds);
      }
      return new Response(
        JSON.stringify({
          error: {
            code: err.code,
            message: err.message
          }
        }),
        {
          status: err.status,
          headers
        }
      );
    }

    // Never log or expose personal CV content or internal stack details
    return new Response(
      JSON.stringify({
        error: {
          code: 'AI_UNAVAILABLE',
          message: 'An unexpected error occurred while processing the AI request.'
        }
      }),
      {
        status: 500,
        headers
      }
    );
  }
}
