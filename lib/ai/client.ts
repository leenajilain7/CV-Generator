import type {
  ImproveRequest,
  ImproveResponse,
  JobMatchRequest,
  JobMatchResponse,
  SkillsRequest,
  SkillsResponse,
  SummaryRequest,
  SummaryResponse
} from './schemas';

export class AiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.name = 'AiClientError';
    this.code = code;
    this.status = status;
  }
}

async function postAiEndpoint<TPayload, TResponse>(
  endpoint: string,
  payload: TPayload
): Promise<TResponse> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch {
    throw new AiClientError(
      'NETWORK_ERROR',
      0,
      'Network error while contacting the AI assistant. Check your internet connection.'
    );
  }

  let body: { data?: TResponse; error?: { code?: string; message?: string } } | null = null;
  try {
    body = await response.json();
  } catch {
    throw new AiClientError(
      'INVALID_RESPONSE',
      response.status,
      'Received an invalid response from the server.'
    );
  }

  if (!response.ok || !body?.data) {
    throw new AiClientError(
      body?.error?.code || 'AI_ERROR',
      response.status,
      body?.error?.message || 'Unable to generate AI suggestions right now.'
    );
  }

  return body.data;
}

export function fetchSummarySuggestions(payload: SummaryRequest): Promise<SummaryResponse> {
  return postAiEndpoint<SummaryRequest, SummaryResponse>('/api/ai/summary', payload);
}

export function fetchImproveSuggestions(payload: ImproveRequest): Promise<ImproveResponse> {
  return postAiEndpoint<ImproveRequest, ImproveResponse>('/api/ai/improve', payload);
}

export function fetchSkillsSuggestions(payload: SkillsRequest): Promise<SkillsResponse> {
  return postAiEndpoint<SkillsRequest, SkillsResponse>('/api/ai/skills', payload);
}

export function fetchJobMatchAnalysis(payload: JobMatchRequest): Promise<JobMatchResponse> {
  return postAiEndpoint<JobMatchRequest, JobMatchResponse>('/api/ai/job-match', payload);
}
