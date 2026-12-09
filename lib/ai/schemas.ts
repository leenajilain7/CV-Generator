import { z } from 'zod';

const trimmedString = (max: number) => z.string().trim().max(max);

// 1. Professional Summary Generation / Improvement
export const SummarySkillGroupInputSchema = z.object({
  category: trimmedString(80),
  skills: trimmedString(400)
});

export const SummaryExperienceInputSchema = z.object({
  title: trimmedString(120),
  company: trimmedString(120).optional().default(''),
  description: trimmedString(1500).optional().default('')
});

export const SummaryProjectInputSchema = z.object({
  name: trimmedString(120),
  role: trimmedString(120).optional().default(''),
  technologies: trimmedString(300).optional().default(''),
  description: trimmedString(1000).optional().default('')
});

export const SummaryRequestSchema = z
  .object({
    currentSummary: trimmedString(1200).optional().default(''),
    targetJobTitle: trimmedString(120).optional().default(''),
    yearsOfExperience: trimmedString(50).optional().default(''),
    skills: z.array(SummarySkillGroupInputSchema).max(20).optional().default([]),
    experience: z.array(SummaryExperienceInputSchema).max(10).optional().default([]),
    projects: z.array(SummaryProjectInputSchema).max(10).optional().default([]),
    additionalInstructions: trimmedString(500).optional().default('')
  })
  .refine(
    (data) =>
      Boolean(
        data.currentSummary ||
          data.targetJobTitle ||
          data.skills.some((s) => s.skills) ||
          data.experience.some((e) => e.title || e.description) ||
          data.projects.some((p) => p.name || p.description)
      ),
    {
      message:
        'Add a current summary, target job title, skills, experience, or project details before generating a summary.'
    }
  );

export type SummaryRequest = z.infer<typeof SummaryRequestSchema>;

export const SummaryVariationSchema = z.object({
  id: z.enum(['concise', 'technical', 'achievement']),
  label: trimmedString(80).min(1),
  summary: trimmedString(900).min(15)
});

export const SummaryResponseSchema = z.object({
  variations: z.array(SummaryVariationSchema).min(3).max(3),
  clarificationQuestions: z.array(trimmedString(240)).max(5).optional().default([]),
  groundingNote: trimmedString(300).optional().default('')
});

export type SummaryResponse = z.infer<typeof SummaryResponseSchema>;

// 2. Entry & Grammar Improvement (Discriminated Union on `target`)
export const ImproveExperienceRequestSchema = z.object({
  target: z.literal('experience'),
  entryId: trimmedString(64).optional().default(''),
  jobTitle: trimmedString(120).optional().default(''),
  company: trimmedString(120).optional().default(''),
  employmentType: trimmedString(80).optional().default(''),
  description: z
    .string()
    .trim()
    .min(5, 'Enter your work responsibilities or description first so AI can improve them.')
    .max(3000, 'Description is too long (maximum 3,000 characters).'),
  mode: z.enum(['bullets', 'polish', 'grammar']).optional().default('bullets'),
  additionalInstructions: trimmedString(400).optional().default('')
});

export const ImproveProjectRequestSchema = z.object({
  target: z.literal('project'),
  entryId: trimmedString(64).optional().default(''),
  name: trimmedString(120).optional().default(''),
  projectType: trimmedString(100).optional().default(''),
  role: trimmedString(100).optional().default(''),
  technologies: trimmedString(350).optional().default(''),
  description: z
    .string()
    .trim()
    .min(5, 'Enter a project description first so AI can improve it.')
    .max(2500, 'Project description is too long (maximum 2,500 characters).'),
  additionalInstructions: trimmedString(400).optional().default('')
});

export const ImproveEducationRequestSchema = z.object({
  target: z.literal('education'),
  entryId: trimmedString(64).optional().default(''),
  degree: trimmedString(140).optional().default(''),
  institution: trimmedString(140).optional().default(''),
  grade: trimmedString(80).optional().default(''),
  description: z
    .string()
    .trim()
    .min(4, 'Enter education details or coursework first so AI can polish them.')
    .max(1500, 'Education description is too long (maximum 1,500 characters).'),
  additionalInstructions: trimmedString(400).optional().default('')
});

export const ImproveGrammarRequestSchema = z.object({
  target: z.literal('grammar'),
  sectionKey: trimmedString(64).optional().default('summary'),
  sectionLabel: trimmedString(100).optional().default('CV text'),
  text: z
    .string()
    .trim()
    .min(4, 'Enter text first to check grammar and writing clarity.')
    .max(3000, 'Text is too long (maximum 3,000 characters).'),
  focus: z.enum(['grammar', 'clarity', 'concise']).optional().default('grammar')
});

export const ImproveRequestSchema = z.discriminatedUnion('target', [
  ImproveExperienceRequestSchema,
  ImproveProjectRequestSchema,
  ImproveEducationRequestSchema,
  ImproveGrammarRequestSchema
]);

export type ImproveRequest = z.infer<typeof ImproveRequestSchema>;

export const SuggestedBulletSchema = z.object({
  id: trimmedString(40).min(1),
  original: trimmedString(600).optional().default(''),
  suggested: trimmedString(600).min(3),
  rationale: trimmedString(260).optional().default('')
});

export const GrammarCorrectionSchema = z.object({
  original: trimmedString(300).min(1),
  corrected: trimmedString(300).min(1),
  reason: trimmedString(240).min(1)
});

export const ImproveResponseSchema = z.object({
  target: z.enum(['experience', 'project', 'education', 'grammar']),
  improvedText: trimmedString(3500).min(3),
  bullets: z.array(SuggestedBulletSchema).max(15).optional().default([]),
  suggestedTechnologies: trimmedString(400).optional().default(''),
  corrections: z.array(GrammarCorrectionSchema).max(15).optional().default([]),
  clarificationQuestions: z.array(trimmedString(260)).max(6).optional().default([]),
  changesSummary: trimmedString(350).min(3)
});

export type ImproveResponse = z.infer<typeof ImproveResponseSchema>;

// 3. Skills Suggestions
export const SkillsRequestSchema = z
  .object({
    targetJobTitle: trimmedString(120).optional().default(''),
    existingSkills: z
      .array(
        z.object({
          category: trimmedString(80),
          skills: trimmedString(500)
        })
      )
      .max(20)
      .optional()
      .default([]),
    experience: z
      .array(
        z.object({
          title: trimmedString(120),
          description: trimmedString(1500)
        })
      )
      .max(10)
      .optional()
      .default([]),
    projects: z
      .array(
        z.object({
          name: trimmedString(120),
          technologies: trimmedString(350).optional().default(''),
          description: trimmedString(1200)
        })
      )
      .max(10)
      .optional()
      .default([]),
    education: z
      .array(
        z.object({
          degree: trimmedString(140),
          description: trimmedString(800).optional().default('')
        })
      )
      .max(8)
      .optional()
      .default([])
  })
  .refine(
    (data) =>
      Boolean(
        data.experience.some((e) => e.title || e.description) ||
          data.projects.some((p) => p.name || p.description || p.technologies) ||
          data.education.some((ed) => ed.degree || ed.description)
      ),
    {
      message:
        'Add work experience, projects, or education details first so AI can suggest evidence-based skills.'
    }
  );

export type SkillsRequest = z.infer<typeof SkillsRequestSchema>;

export const SkillSuggestionItemSchema = z.object({
  skill: trimmedString(80).min(1),
  reason: trimmedString(240).min(3),
  sourceEvidence: trimmedString(240).min(3)
});

export const SkillSuggestionCategorySchema = z.object({
  category: trimmedString(80).min(1),
  suggestions: z.array(SkillSuggestionItemSchema).max(12)
});

export const SkillsResponseSchema = z.object({
  alreadyPresent: z.array(trimmedString(80)).max(80).optional().default([]),
  categories: z.array(SkillSuggestionCategorySchema).max(10),
  note: trimmedString(320).optional().default('')
});

export type SkillsResponse = z.infer<typeof SkillsResponseSchema>;

// 4. Job Description-Based CV Tailoring
export const JobMatchCvSnapshotSchema = z.object({
  professionalTitle: trimmedString(120).optional().default(''),
  summary: trimmedString(1200).optional().default(''),
  skills: z
    .array(
      z.object({
        category: trimmedString(80),
        skills: trimmedString(500)
      })
    )
    .max(20)
    .optional()
    .default([]),
  experience: z
    .array(
      z.object({
        id: trimmedString(64),
        title: trimmedString(120),
        company: trimmedString(120).optional().default(''),
        description: trimmedString(1500)
      })
    )
    .max(10)
    .optional()
    .default([]),
  projects: z
    .array(
      z.object({
        id: trimmedString(64),
        name: trimmedString(120),
        role: trimmedString(100).optional().default(''),
        technologies: trimmedString(350).optional().default(''),
        description: trimmedString(1200)
      })
    )
    .max(10)
    .optional()
    .default([]),
  education: z
    .array(
      z.object({
        id: trimmedString(64),
        degree: trimmedString(140),
        institution: trimmedString(140).optional().default(''),
        description: trimmedString(800).optional().default('')
      })
    )
    .max(8)
    .optional()
    .default([]),
  certifications: z
    .array(
      z.object({
        name: trimmedString(140),
        issuer: trimmedString(140).optional().default('')
      })
    )
    .max(10)
    .optional()
    .default([])
});

export const JobMatchRequestSchema = z.object({
  jobDescription: z
    .string()
    .trim()
    .min(30, 'Paste a job description of at least 30 characters to compare against your CV.')
    .max(8000, 'Job description is too long (maximum 8,000 characters).'),
  cv: JobMatchCvSnapshotSchema
});

export type JobMatchRequest = z.infer<typeof JobMatchRequestSchema>;

export const JobMatchMissingKeywordSchema = z.object({
  keyword: trimmedString(90).min(1),
  importance: z.enum(['required', 'preferred', 'keyword']).optional().default('keyword'),
  note: trimmedString(260).min(3)
});

export const JobMatchContentSuggestionSchema = z.object({
  id: trimmedString(50).min(1),
  section: z.enum(['summary', 'experience', 'projects']),
  targetId: trimmedString(64).optional().default(''),
  targetLabel: trimmedString(140).min(1),
  originalText: trimmedString(2000).optional().default(''),
  suggestedText: trimmedString(2000).min(5),
  rationale: trimmedString(280).min(3)
});

export const JobMatchResponseSchema = z.object({
  analyzedRole: z.object({
    jobTitle: trimmedString(140).min(1),
    coreResponsibilities: z.array(trimmedString(220)).max(8)
  }),
  matchingSkills: z.array(trimmedString(90)).max(40),
  relevantExperience: z
    .array(
      z.object({
        entryTitle: trimmedString(160).min(1),
        relevance: trimmedString(280).min(3)
      })
    )
    .max(10),
  missingKeywords: z.array(JobMatchMissingKeywordSchema).max(25),
  sectionsToImprove: z
    .array(
      z.object({
        section: trimmedString(90).min(1),
        recommendation: trimmedString(300).min(3)
      })
    )
    .max(10),
  contentSuggestions: z.array(JobMatchContentSuggestionSchema).max(8),
  evidenceNeeded: z.array(trimmedString(280)).max(10),
  disclaimer: trimmedString(360).min(10)
});

export type JobMatchResponse = z.infer<typeof JobMatchResponseSchema>;
