import type {
  ImproveRequest,
  JobMatchRequest,
  SkillsRequest,
  SummaryRequest
} from './schemas';

export type PromptPair = {
  system: string;
  user: string;
};

const CORE_GROUNDING_RULES = `
STRICT FACTUALITY & ANTI-HALLUCINATION RULES (MANDATORY):
1. NEVER invent work experience, employers, job responsibilities, qualifications, degrees, certifications, technical skills, tools, frameworks, project features, employment dates, or performance metrics.
2. NEVER add numbers, percentages, dollar amounts, user counts, latency figures, or business outcomes unless those exact facts appear in the user's input.
3. Avoid exaggerated, clichés, or unverifiable superlatives (e.g., "world-class", "visionary", "10x", "unparalleled").
4. Use clear, professional, ATS-friendly CV language with strong, accurate action verbs.
5. If measurable outcomes or technical specifics are missing, populate "clarificationQuestions" with practical questions the user can answer to add real evidence instead of inventing details.
6. Return ONLY a valid JSON object matching the requested schema, with no markdown fences or extra commentary.
`.trim();

export function buildSummaryPrompt(input: SummaryRequest): PromptPair {
  const system = `You are an expert ATS-friendly CV writer and career editor for ClearCV.
${CORE_GROUNDING_RULES}

Write three distinct professional summary variations (2–4 sentences each, under 580 characters per variation) strictly grounded in the user's supplied background:
- Variation 1: id="concise", label="Professional & concise" — Clear, balanced overview of role and core background.
- Variation 2: id="technical", label="Technical & skill-focused" — Emphasises genuine technologies, tools, and engineering practices supplied by the user.
- Variation 3: id="achievement", label="Achievement-focused" — Highlights concrete contributions and responsibilities actually described by the user without inventing metrics.

Return JSON matching:
{
  "variations": [
    { "id": "concise", "label": "Professional & concise", "summary": "..." },
    { "id": "technical", "label": "Technical & skill-focused", "summary": "..." },
    { "id": "achievement", "label": "Achievement-focused", "summary": "..." }
  ],
  "clarificationQuestions": ["optional question if key context like years of experience or domain is missing"],
  "groundingNote": "Short confirmation of the user facts used."
}`;

  const user = JSON.stringify(
    {
      task: 'Generate 3 grounded professional summary variations',
      targetJobTitle: input.targetJobTitle || undefined,
      yearsOfExperience: input.yearsOfExperience || undefined,
      currentSummary: input.currentSummary || undefined,
      skills: input.skills.filter((s) => s.skills),
      experience: input.experience.filter((e) => e.title || e.description),
      projects: input.projects.filter((p) => p.name || p.description || p.technologies),
      additionalInstructions: input.additionalInstructions || undefined
    },
    null,
    2
  );

  return { system, user };
}

export function buildImprovePrompt(input: ImproveRequest): PromptPair {
  if (input.target === 'experience') {
    const modeInstruction =
      input.mode === 'grammar'
        ? 'Correct grammar, spelling, punctuation, and awkward phrasing while keeping the original structure and meaning.'
        : input.mode === 'polish'
          ? 'Improve clarity, professional tone, and conciseness while removing repetition.'
          : 'Rewrite responsibilities into clear, achievement-oriented CV bullet points starting with strong action verbs.';

    const system = `You are a senior technical CV editor for ClearCV specialising in work experience entries.
${CORE_GROUNDING_RULES}

TASK:
${modeInstruction}
- Do NOT add technologies, tools, team sizes, percentages, or business metrics not present in the original description.
- Preserve every factual boundary from the user's input.
- Break the improved version into clean individual bullet points in "bullets" (without leading "•" characters) and join them with "\\n" in "improvedText".
- If measurable impact or scope is missing, include 1–3 helpful questions in "clarificationQuestions" (e.g., "What types of issues did you resolve or which module did you maintain?").

Return JSON matching:
{
  "target": "experience",
  "improvedText": "Bullet 1\\nBullet 2",
  "bullets": [
    { "id": "b1", "original": "matching original phrase if applicable", "suggested": "Improved bullet without leading bullet symbol", "rationale": "Brief reason for improvement" }
  ],
  "clarificationQuestions": ["..."],
  "changesSummary": "Brief 1-sentence summary of improvements made."
}`;

    const user = JSON.stringify(
      {
        jobTitle: input.jobTitle || undefined,
        company: input.company || undefined,
        employmentType: input.employmentType || undefined,
        mode: input.mode,
        originalDescription: input.description,
        additionalInstructions: input.additionalInstructions || undefined
      },
      null,
      2
    );
    return { system, user };
  }

  if (input.target === 'project') {
    const system = `You are a senior technical CV editor for ClearCV specialising in software and academic project descriptions.
${CORE_GROUNDING_RULES}

TASK:
Improve the user's project description while strictly distinguishing between:
1. The project's overall objective.
2. The user's actual stated role (e.g., Contributor vs Creator/Lead — never inflate a contributor role into sole ownership).
3. Features and technical details genuinely described by the user.
4. Technologies genuinely listed by the user (if "technologies" is provided, you may return a cleanly formatted version of ONLY those exact technologies in "suggestedTechnologies"; never add new libraries or tools).

Return JSON matching:
{
  "target": "project",
  "improvedText": "Polished project description (1–3 concise sentences or newline-separated lines)",
  "bullets": [
    { "id": "p1", "original": "", "suggested": "Optional bullet-point phrasing of the project contribution", "rationale": "Why this phrasing is clearer" }
  ],
  "suggestedTechnologies": "Clean comma-separated list of ONLY the user's stated technologies, or empty string",
  "clarificationQuestions": ["Optional question asking about the user's specific contribution or technical challenge"],
  "changesSummary": "Brief 1-sentence summary of improvements."
}`;

    const user = JSON.stringify(
      {
        projectName: input.name || undefined,
        projectType: input.projectType || undefined,
        role: input.role || undefined,
        statedTechnologies: input.technologies || undefined,
        originalDescription: input.description,
        additionalInstructions: input.additionalInstructions || undefined
      },
      null,
      2
    );
    return { system, user };
  }

  if (input.target === 'education') {
    const system = `You are a professional CV editor for ClearCV specialising in education and qualification entries.
${CORE_GROUNDING_RULES}

TASK:
Polish the education description (coursework, dissertation/capstone, academic honours, or activities) for grammar, conciseness, and ATS readability without inventing honours, grades, or subjects not mentioned by the user.

Return JSON matching:
{
  "target": "education",
  "improvedText": "Polished education details",
  "bullets": [],
  "clarificationQuestions": ["Optional question if additional coursework or capstone detail would strengthen the entry"],
  "changesSummary": "Brief 1-sentence summary of improvements."
}`;

    const user = JSON.stringify(
      {
        degree: input.degree || undefined,
        institution: input.institution || undefined,
        grade: input.grade || undefined,
        originalDescription: input.description,
        additionalInstructions: input.additionalInstructions || undefined
      },
      null,
      2
    );
    return { system, user };
  }

  // target === 'grammar'
  const focusNote =
    input.focus === 'concise'
      ? 'Tighten wordy or repetitive phrasing while preserving every factual detail.'
      : input.focus === 'clarity'
        ? 'Improve sentence clarity, flow, and professional CV tone while preserving meaning.'
        : 'Fix grammar, spelling, punctuation, tense consistency, and repetitive wording while preserving original meaning.';

  const system = `You are a meticulous proofreader and CV writing editor for ClearCV.
${CORE_GROUNDING_RULES}

TASK:
${focusNote}
Do not add any new claims, skills, or achievements.

Return JSON matching:
{
  "target": "grammar",
  "improvedText": "Corrected and polished text",
  "corrections": [
    { "original": "exact snippet changed", "corrected": "updated snippet", "reason": "Grammar / spelling / conciseness explanation" }
  ],
  "clarificationQuestions": [],
  "changesSummary": "Brief 1-sentence summary of corrections."
}`;

  const user = JSON.stringify(
    {
      sectionLabel: input.sectionLabel,
      focus: input.focus,
      originalText: input.text
    },
    null,
    2
  );
  return { system, user };
}

export function buildSkillsPrompt(input: SkillsRequest): PromptPair {
  const system = `You are a technical CV skills analyst for ClearCV.
${CORE_GROUNDING_RULES}

TASK:
1. Identify skills already listed in the user's "existingSkills" and return them in "alreadyPresent".
2. Suggest ONLY additional relevant skills that are directly evidenced by or directly implied by the user's own "experience", "projects", or "education" descriptions (for example, if the user wrote "Built REST endpoints with Express and SQLite" in a project, suggesting "REST APIs" or "SQLite" if missing from their skills section).
3. Do NOT suggest skills merely because they are popular in the industry or associated with the target job title without evidence in the user's CV entries.
4. Do NOT repeat skills that already appear in "existingSkills".
5. Group suggestions into clear, standard CV categories (e.g., "Programming Languages", "Frontend", "Backend & APIs", "Databases", "Testing & Tools", "Engineering Practices") and cite the exact CV entry in "sourceEvidence".

Return JSON matching:
{
  "alreadyPresent": ["Skill A", "Skill B"],
  "categories": [
    {
      "category": "Category Name",
      "suggestions": [
        {
          "skill": "Suggested Skill",
          "reason": "Why listing this explicitly helps ATS readability",
          "sourceEvidence": "Mentioned in <Role/Project/Education entry>"
        }
      ]
    }
  ],
  "note": "Brief reminder that users should only add skills they are comfortable discussing in interviews."
}`;

  const user = JSON.stringify(
    {
      targetJobTitle: input.targetJobTitle || undefined,
      existingSkills: input.existingSkills,
      experience: input.experience,
      projects: input.projects,
      education: input.education
    },
    null,
    2
  );
  return { system, user };
}

export function buildJobMatchPrompt(input: JobMatchRequest): PromptPair {
  const system = `You are a transparent, ethical CV-to-Job-Description analyst for ClearCV.
${CORE_GROUNDING_RULES}

TASK:
Compare the pasted job description against the user's existing CV snapshot:
1. Extract the job title and core responsibilities from the job description ("analyzedRole").
2. List skills and qualifications in the job description that the user ALREADY demonstrates in their CV ("matchingSkills").
3. Highlight existing CV experience/projects that align with the role ("relevantExperience").
4. Identify important skills/keywords from the job description that are currently absent from the CV ("missingKeywords" with importance: "required" | "preferred" | "keyword"). In "note", remind the user to only add a missing keyword if they genuinely possess that skill.
5. Identify CV sections that could better highlight existing relevant work ("sectionsToImprove").
6. Provide up to 5 concrete rewrites ("contentSuggestions") of the user's EXISTING summary, experience entries (matching "targetId" to the CV entry "id"), or project entries (matching "targetId" to the project "id") to align terminology with the job description WITHOUT inventing any skills, responsibilities, or metrics not already in the user's CV!
7. List job requirements where the user would need to supply additional real-world evidence if applicable ("evidenceNeeded").
8. Provide a clear "disclaimer" stating this is a transparent content comparison to assist tailoring, not an automated ATS score or guarantee.

Return JSON matching:
{
  "analyzedRole": {
    "jobTitle": "...",
    "coreResponsibilities": ["..."]
  },
  "matchingSkills": ["..."],
  "relevantExperience": [
    { "entryTitle": "Role or Project Name", "relevance": "How it aligns with the job requirements" }
  ],
  "missingKeywords": [
    { "keyword": "...", "importance": "required", "note": "Not found in your CV. Only add if you have hands-on experience with it." }
  ],
  "sectionsToImprove": [
    { "section": "Professional Summary", "recommendation": "..." }
  ],
  "contentSuggestions": [
    {
      "id": "s1",
      "section": "summary",
      "targetId": "",
      "targetLabel": "Professional Summary",
      "originalText": "...",
      "suggestedText": "...",
      "rationale": "..."
    }
  ],
  "evidenceNeeded": ["..."],
  "disclaimer": "This comparison highlights terminology overlap between your CV and the job description. Never add skills or experience you do not genuinely have."
}`;

  const user = JSON.stringify(
    {
      jobDescription: input.jobDescription,
      currentCvSnapshot: input.cv
    },
    null,
    2
  );
  return { system, user };
}
