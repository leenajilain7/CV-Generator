import type { CVData } from '../../types/cv';
import type {
  JobMatchRequest,
  JobMatchResponse,
  SkillsRequest,
  SummaryRequest
} from './schemas';

export type AdditionalFieldKey = keyof CVData['additional'];
export type GrammarTargetKey =
  | 'summary'
  | `additional.${AdditionalFieldKey}`;

/**
 * Builds a minimal, PII-free payload for summary generation.
 * Never includes name, email, phone, location, or profile URLs.
 */
export function buildSummaryPayload(
  cv: CVData,
  overrides?: {
    targetJobTitle?: string;
    yearsOfExperience?: string;
    additionalInstructions?: string;
  }
): SummaryRequest {
  return {
    currentSummary: cv.summary.trim().slice(0, 1200),
    targetJobTitle: (overrides?.targetJobTitle ?? cv.personal.title).trim().slice(0, 120),
    yearsOfExperience: (overrides?.yearsOfExperience ?? '').trim().slice(0, 50),
    skills: cv.skills
      .filter((group) => group.name.trim() || group.skills.trim())
      .slice(0, 20)
      .map((group) => ({
        category: group.name.trim().slice(0, 80),
        skills: group.skills.trim().slice(0, 400)
      })),
    experience: cv.experience
      .filter((item) => item.title.trim() || item.description.trim())
      .slice(0, 10)
      .map((item) => ({
        title: item.title.trim().slice(0, 120),
        company: item.company.trim().slice(0, 120),
        description: item.description.trim().slice(0, 1500)
      })),
    projects: cv.projects
      .filter((item) => item.name.trim() || item.description.trim() || item.technologies.trim())
      .slice(0, 10)
      .map((item) => ({
        name: item.name.trim().slice(0, 120),
        role: item.role.trim().slice(0, 120),
        technologies: item.technologies.trim().slice(0, 300),
        description: item.description.trim().slice(0, 1000)
      })),
    additionalInstructions: (overrides?.additionalInstructions ?? '').trim().slice(0, 500)
  };
}

/**
 * Builds a minimal, PII-free payload for evidence-based skill suggestions.
 */
export function buildSkillsPayload(cv: CVData, targetJobTitle?: string): SkillsRequest {
  return {
    targetJobTitle: (targetJobTitle ?? cv.personal.title).trim().slice(0, 120),
    existingSkills: cv.skills
      .filter((group) => group.name.trim() || group.skills.trim())
      .slice(0, 20)
      .map((group) => ({
        category: group.name.trim().slice(0, 80),
        skills: group.skills.trim().slice(0, 500)
      })),
    experience: cv.experience
      .filter((item) => item.title.trim() || item.description.trim())
      .slice(0, 10)
      .map((item) => ({
        title: item.title.trim().slice(0, 120),
        description: item.description.trim().slice(0, 1500)
      })),
    projects: cv.projects
      .filter((item) => item.name.trim() || item.description.trim() || item.technologies.trim())
      .slice(0, 10)
      .map((item) => ({
        name: item.name.trim().slice(0, 120),
        technologies: item.technologies.trim().slice(0, 350),
        description: item.description.trim().slice(0, 1200)
      })),
    education: cv.education
      .filter((item) => item.degree.trim() || item.description.trim())
      .slice(0, 8)
      .map((item) => ({
        degree: item.degree.trim().slice(0, 140),
        description: item.description.trim().slice(0, 800)
      }))
  };
}

/**
 * Builds a PII-free factual snapshot of the CV for job description comparison.
 * Excludes full name, email, phone, location, and external URLs.
 */
export function buildJobMatchSnapshot(cv: CVData): JobMatchRequest['cv'] {
  return {
    professionalTitle: cv.personal.title.trim().slice(0, 120),
    summary: cv.summary.trim().slice(0, 1200),
    skills: cv.skills
      .filter((group) => group.name.trim() || group.skills.trim())
      .slice(0, 20)
      .map((group) => ({
        category: group.name.trim().slice(0, 80),
        skills: group.skills.trim().slice(0, 500)
      })),
    experience: cv.experience
      .filter((item) => item.title.trim() || item.description.trim())
      .slice(0, 10)
      .map((item) => ({
        id: item.id,
        title: item.title.trim().slice(0, 120),
        company: item.company.trim().slice(0, 120),
        description: item.description.trim().slice(0, 1500)
      })),
    projects: cv.projects
      .filter((item) => item.name.trim() || item.description.trim() || item.technologies.trim())
      .slice(0, 10)
      .map((item) => ({
        id: item.id,
        name: item.name.trim().slice(0, 120),
        role: item.role.trim().slice(0, 100),
        technologies: item.technologies.trim().slice(0, 350),
        description: item.description.trim().slice(0, 1200)
      })),
    education: cv.education
      .filter((item) => item.degree.trim() || item.description.trim())
      .slice(0, 8)
      .map((item) => ({
        id: item.id,
        degree: item.degree.trim().slice(0, 140),
        institution: item.institution.trim().slice(0, 140),
        description: item.description.trim().slice(0, 800)
      })),
    certifications: cv.certifications
      .filter((item) => item.name.trim())
      .slice(0, 10)
      .map((item) => ({
        name: item.name.trim().slice(0, 140),
        issuer: item.issuer.trim().slice(0, 140)
      }))
  };
}

export function applySummarySuggestion(cv: CVData, approvedSummary: string): CVData {
  const cleaned = approvedSummary.trim().slice(0, 600);
  if (!cleaned) return cv;
  return {
    ...cv,
    summary: cleaned
  };
}

export function applyExperienceDescription(
  cv: CVData,
  entryId: string,
  approvedDescription: string
): CVData {
  const cleaned = approvedDescription.trim();
  if (!cleaned) return cv;
  const exists = cv.experience.some((item) => item.id === entryId);
  if (!exists) return cv;
  return {
    ...cv,
    experience: cv.experience.map((item) =>
      item.id === entryId ? { ...item, description: cleaned } : item
    )
  };
}

export function applySingleExperienceBullet(
  cv: CVData,
  entryId: string,
  approvedBullet: string,
  originalSnippet?: string
): CVData {
  const cleanedBullet = approvedBullet.replace(/^(?:[•●▪◦*-])\s+/, '').trim();
  if (!cleanedBullet) return cv;
  const entry = cv.experience.find((item) => item.id === entryId);
  if (!entry) return cv;

  const existingLines = entry.description
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const normalizedOriginal = (originalSnippet ?? '')
    .replace(/^(?:[•●▪◦*-])\s+/, '')
    .trim()
    .toLowerCase();

  let updatedLines: string[];
  if (normalizedOriginal) {
    let replaced = false;
    updatedLines = existingLines.map((line) => {
      const bare = line.replace(/^(?:[•●▪◦*-])\s+/, '').trim().toLowerCase();
      if (!replaced && bare === normalizedOriginal) {
        replaced = true;
        return cleanedBullet;
      }
      return line;
    });
    if (!replaced && !existingLines.some((l) => l.toLowerCase() === cleanedBullet.toLowerCase())) {
      updatedLines.push(cleanedBullet);
    }
  } else if (!existingLines.some((l) => l.toLowerCase() === cleanedBullet.toLowerCase())) {
    updatedLines = [...existingLines, cleanedBullet];
  } else {
    updatedLines = existingLines;
  }

  return applyExperienceDescription(cv, entryId, updatedLines.join('\n'));
}

export function applyProjectImprovement(
  cv: CVData,
  entryId: string,
  approvedDescription: string,
  approvedTechnologies?: string
): CVData {
  const cleanedDesc = approvedDescription.trim();
  if (!cleanedDesc) return cv;
  const exists = cv.projects.some((item) => item.id === entryId);
  if (!exists) return cv;

  return {
    ...cv,
    projects: cv.projects.map((item) => {
      if (item.id !== entryId) return item;
      const nextTech =
        typeof approvedTechnologies === 'string' && approvedTechnologies.trim()
          ? approvedTechnologies.trim()
          : item.technologies;
      return {
        ...item,
        description: cleanedDesc,
        technologies: nextTech
      };
    })
  };
}

export function applyEducationDescription(
  cv: CVData,
  entryId: string,
  approvedDescription: string
): CVData {
  const cleaned = approvedDescription.trim();
  if (!cleaned) return cv;
  const exists = cv.education.some((item) => item.id === entryId);
  if (!exists) return cv;
  return {
    ...cv,
    education: cv.education.map((item) =>
      item.id === entryId ? { ...item, description: cleaned } : item
    )
  };
}

export function applyGrammarImprovement(
  cv: CVData,
  sectionKey: GrammarTargetKey,
  approvedText: string
): CVData {
  const cleaned = approvedText.trim();
  if (!cleaned) return cv;
  if (sectionKey === 'summary') {
    return applySummarySuggestion(cv, cleaned);
  }
  if (sectionKey.startsWith('additional.')) {
    const subKey = sectionKey.slice('additional.'.length) as AdditionalFieldKey;
    if (subKey in cv.additional) {
      return {
        ...cv,
        additional: {
          ...cv.additional,
          [subKey]: cleaned
        }
      };
    }
  }
  return cv;
}

export function applyApprovedSkill(
  cv: CVData,
  categoryName: string,
  skillName: string,
  createId: () => string = () => `sk-${Math.random().toString(36).slice(2, 9)}`
): CVData {
  const cleanCategory = categoryName.trim() || 'Technical Skills';
  const cleanSkill = skillName.trim().replace(/,+$/, '').trim();
  if (!cleanSkill) return cv;

  // Check if skill already exists anywhere (case-insensitive)
  const lowerSkill = cleanSkill.toLowerCase();
  for (const group of cv.skills) {
    const items = group.skills
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (items.includes(lowerSkill)) {
      return cv;
    }
  }

  const targetCategoryIdx = cv.skills.findIndex(
    (group) => group.name.trim().toLowerCase() === cleanCategory.toLowerCase()
  );

  if (targetCategoryIdx >= 0) {
    return {
      ...cv,
      skills: cv.skills.map((group, idx) => {
        if (idx !== targetCategoryIdx) return group;
        const currentItems = group.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          ...group,
          skills: [...currentItems, cleanSkill].join(', ')
        };
      })
    };
  }

  return {
    ...cv,
    skills: [
      ...cv.skills,
      {
        id: createId(),
        name: cleanCategory,
        skills: cleanSkill
      }
    ]
  };
}

export function applyJobMatchContentSuggestion(
  cv: CVData,
  suggestion: JobMatchResponse['contentSuggestions'][number],
  editedText?: string
): CVData {
  const textToApply = (editedText ?? suggestion.suggestedText).trim();
  if (!textToApply) return cv;

  if (suggestion.section === 'summary') {
    return applySummarySuggestion(cv, textToApply);
  }

  if (suggestion.section === 'experience') {
    const targetId =
      suggestion.targetId ||
      cv.experience.find(
        (item) =>
          item.title.toLowerCase() === suggestion.targetLabel.toLowerCase() ||
          `${item.title}, ${item.company}`.toLowerCase() === suggestion.targetLabel.toLowerCase()
      )?.id ||
      '';
    return targetId ? applyExperienceDescription(cv, targetId, textToApply) : cv;
  }

  if (suggestion.section === 'projects') {
    const targetId =
      suggestion.targetId ||
      cv.projects.find(
        (item) => item.name.toLowerCase() === suggestion.targetLabel.toLowerCase()
      )?.id ||
      '';
    return targetId ? applyProjectImprovement(cv, targetId, textToApply) : cv;
  }

  return cv;
}
