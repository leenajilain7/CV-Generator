import { generateSummarySuggestions } from '@/lib/ai/cvAssistant';
import { handleAiPostRequest } from '@/lib/ai/httpHandler';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handleAiPostRequest(request, generateSummarySuggestions);
}
