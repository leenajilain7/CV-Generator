import type { z } from 'zod';
import { AiServiceError, requestStructuredCompletion, type AiRuntimeOptions } from './openai';
import {
  buildImprovePrompt,
  buildJobMatchPrompt,
  buildSkillsPrompt,
  buildSummaryPrompt
} from './prompts';
import {
  ImproveRequestSchema,
  ImproveResponseSchema,
  JobMatchRequestSchema,
  JobMatchResponseSchema,
  SkillsRequestSchema,
  SkillsResponseSchema,
  SummaryRequestSchema,
  SummaryResponseSchema,
  type ImproveResponse,
  type JobMatchResponse,
  type SkillsResponse,
  type SummaryResponse
} from './schemas';

function parseInputOrThrow<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  rawInput: unknown
): z.infer<TSchema> {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    throw new AiServiceError(
      'VALIDATION_ERROR',
      400,
      'Request body must be a valid JSON object.'
    );
  }
  const parsed = schema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const message = firstIssue?.message || 'Invalid AI request data.';
    throw new AiServiceError('VALIDATION_ERROR', 400, message);
  }
  return parsed.data;
}

function stripLeadingBulletMarker(value: string): string {
  return value.replace(/^(?:[•●▪◦*-]|\d+\.)\s+/, '').trim();
}

export async function generateSummarySuggestions(
  rawInput: unknown,
  options?: AiRuntimeOptions
): Promise<SummaryResponse> {
  const input = parseInputOrThrow(SummaryRequestSchema, rawInput);
  const prompt = buildSummaryPrompt(input);
  const response = await requestStructuredCompletion(prompt, SummaryResponseSchema, options);

  const requiredIds: Array<'concise' | 'technical' | 'achievement'> = [
    'concise',
    'technical',
    'achievement'
  ];
  const presentIds = new Set(response.variations.map((v) => v.id));
  if (requiredIds.some((id) => !presentIds.has(id))) {
    throw new AiServiceError(
      'AI_RESPONSE_INVALID',
      502,
      'The AI response did not include all three summary variations. Please try again.'
    );
  }

  const orderedVariations = requiredIds.map(
    (id) => response.variations.find((v) => v.id === id)!
  );

  return {
    ...response,
    variations: orderedVariations.map((v) => ({
      ...v,
      summary: v.summary.slice(0, 600).trim()
    }))
  };
}

export async function improveCvContent(
  rawInput: unknown,
  options?: AiRuntimeOptions
): Promise<ImproveResponse> {
  const input = parseInputOrThrow(ImproveRequestSchema, rawInput);
  const prompt = buildImprovePrompt(input);
  const response = await requestStructuredCompletion(prompt, ImproveResponseSchema, options);

  const cleanedBullets = (response.bullets ?? [])
    .map((bullet, idx) => ({
      id: bullet.id || `b-${idx + 1}`,
      original: bullet.original?.trim() ?? '',
      suggested: stripLeadingBulletMarker(bullet.suggested),
      rationale: bullet.rationale?.trim() ?? ''
    }))
    .filter((bullet) => bullet.suggested.length > 0);

  const normalizedImprovedText =
    input.target === 'experience' && cleanedBullets.length > 0
      ? cleanedBullets.map((b) => b.suggested).join('\n')
      : response.improvedText.trim();

  return {
    ...response,
    target: input.target,
    improvedText: normalizedImprovedText,
    bullets: cleanedBullets
  };
}

export async function suggestCvSkills(
  rawInput: unknown,
  options?: AiRuntimeOptions
): Promise<SkillsResponse> {
  const input = parseInputOrThrow(SkillsRequestSchema, rawInput);
  const prompt = buildSkillsPrompt(input);
  const response = await requestStructuredCompletion(prompt, SkillsResponseSchema, options);

  const existingNormalized = new Set<string>();
  const existingLabels: string[] = [];

  for (const group of input.existingSkills) {
    const items = group.skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const item of items) {
      const lower = item.toLowerCase();
      if (!existingNormalized.has(lower)) {
        existingNormalized.add(lower);
        existingLabels.push(item);
      }
    }
  }

  const seenSuggested = new Set<string>(existingNormalized);
  const deduplicatedCategories = response.categories
    .map((cat) => {
      const uniqueSuggestions = cat.suggestions.filter((item) => {
        const key = item.skill.trim().toLowerCase();
        if (!key || seenSuggested.has(key)) {
          return false;
        }
        seenSuggested.add(key);
        return true;
      });
      return {
        category: cat.category.trim(),
        suggestions: uniqueSuggestions
      };
    })
    .filter((cat) => cat.category.length > 0 && cat.suggestions.length > 0);

  const mergedAlreadyPresent = Array.from(
    new Set([...existingLabels, ...(response.alreadyPresent ?? []).map((s) => s.trim()).filter(Boolean)])
  );

  return {
    alreadyPresent: mergedAlreadyPresent,
    categories: deduplicatedCategories,
    note:
      response.note ||
      'Review each skill carefully and only add technologies you have genuinely used.'
  };
}

export async function analyzeJobMatch(
  rawInput: unknown,
  options?: AiRuntimeOptions
): Promise<JobMatchResponse> {
  const input = parseInputOrThrow(JobMatchRequestSchema, rawInput);
  const prompt = buildJobMatchPrompt(input);
  const response = await requestStructuredCompletion(prompt, JobMatchResponseSchema, options);

  return {
    ...response,
    contentSuggestions: response.contentSuggestions.map((item, idx) => ({
      ...item,
      id: item.id || `cs-${idx + 1}`,
      suggestedText:
        item.section === 'summary'
          ? item.suggestedText.slice(0, 600).trim()
          : item.suggestedText.trim()
    }))
  };
}
