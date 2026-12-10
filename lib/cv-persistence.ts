import {
  DEFAULT_SECTION_ORDER,
  deriveEditableBulletItems,
  normalizeSectionOrder,
  syncFromBulletItems
} from './cv-actions';
import { mergePersistedCustomization } from './cv-customization';
import type {
  CVData,
  CvCustomization,
  CvSection,
  Leadership,
  Project,
  PublicationEntry,
  ReferenceEntry,
  SkillGroup
} from '../types/cv';

export type PersistedCvState = { cv: CVData; customization: CvCustomization };

type LegacySavedCv = Partial<CVData> & {
  additional?: {
    leadership?: string;
    publications?: string;
    awards?: string;
    languages?: string;
    references?: string;
  };
};

function migrateLegacyLeadership(raw?: string): Leadership[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const sepMatch = line.match(/^([^,–—-]+)[,–—-]\s*(.+)$/);
      if (sepMatch) {
        return {
          id: `legacy-lead-${index + 1}`,
          role: sepMatch[1].trim(),
          organization: sepMatch[2].trim(),
          location: '',
          start: '',
          end: '',
          current: false,
          description: ''
        };
      }
      return {
        id: `legacy-lead-${index + 1}`,
        role: line,
        organization: '',
        location: '',
        start: '',
        end: '',
        current: false,
        description: ''
      };
    });
}

function migrateLegacyPublications(raw?: string): PublicationEntry[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => ({
      id: `legacy-pub-${index + 1}`,
      title: line,
      publicationType: '',
      publisher: '',
      date: '',
      url: '',
      description: ''
    }));
}

function migrateLegacyReferences(raw?: string): ReferenceEntry[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  if (/^available upon request\.?$/i.test(trimmed)) {
    return [];
  }
  return trimmed
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const parts = line.split(/\s*[—–,-]\s*/);
      return {
        id: `legacy-ref-${index + 1}`,
        name: parts[0] || line,
        title: parts[1] || '',
        organization: parts.slice(2).join(', '),
        email: '',
        phone: ''
      };
    });
}

function normalizeSavedProject(project: Partial<Project>, index: number): Project {
  const hasExplicitShort = typeof project.shortDescription === 'string';
  const rawDesc = typeof project.description === 'string' ? project.description : '';
  const hasBulletItems =
    Array.isArray(project.bulletItems) && project.bulletItems.length > 0;
  const hasLegacyBullets =
    Array.isArray(project.bullets) && project.bullets.some((b) => b.trim());

  let shortDescription = hasExplicitShort ? project.shortDescription ?? '' : '';
  let bodyDescription = rawDesc;

  // If migrating an older single-paragraph project that had no shortDescription and no bullets,
  // place that single sentence cleanly into shortDescription if format was paragraph without bullets
  if (
    !hasExplicitShort &&
    !hasBulletItems &&
    !hasLegacyBullets &&
    project.descriptionFormat === 'paragraph' &&
    rawDesc.trim() &&
    !rawDesc.includes('\n')
  ) {
    shortDescription = rawDesc.trim();
    bodyDescription = '';
  }

  const derivedItems = deriveEditableBulletItems(
    project.bulletItems,
    project.bullets,
    bodyDescription
  );
  const hasNonEmptyBullets = derivedItems.some((item) => item.text.trim().length > 0);
  const synced = hasNonEmptyBullets
    ? syncFromBulletItems(derivedItems)
    : {
        bulletItems: project.bulletItems ?? [],
        bullets: project.bullets ?? [],
        description: bodyDescription
      };

  return {
    id: project.id || `proj-${index + 1}`,
    name: project.name ?? '',
    type: project.type ?? '',
    dates: project.dates ?? '',
    url: project.url ?? '',
    shortDescription,
    role: project.role ?? '',
    technologies: project.technologies ?? '',
    descriptionFormat: project.descriptionFormat ?? 'bullets',
    bulletItems: synced.bulletItems,
    bullets: synced.bullets,
    description:
      project.descriptionFormat === 'paragraph' ? bodyDescription : synced.description,
    organization: project.organization ?? ''
  };
}

export function mergePersistedState(
  persisted: unknown,
  current: PersistedCvState
): PersistedCvState {
  const saved = (persisted ?? {}) as {
    cv?: LegacySavedCv;
    customization?: Partial<CvCustomization>;
  };
  const savedCv = saved.cv;

  if (!savedCv) {
    return {
      cv: current.cv,
      customization: mergePersistedCustomization(saved.customization)
    };
  }

  const legacyAdditional = savedCv.additional;

  const leadership: Leadership[] = Array.isArray(savedCv.leadership)
    ? savedCv.leadership
    : legacyAdditional?.leadership
      ? migrateLegacyLeadership(legacyAdditional.leadership)
      : current.cv.leadership;

  const publications: PublicationEntry[] = Array.isArray(savedCv.publications)
    ? savedCv.publications
    : legacyAdditional?.publications
      ? migrateLegacyPublications(legacyAdditional.publications)
      : current.cv.publications;

  const references: ReferenceEntry[] = Array.isArray(savedCv.references)
    ? savedCv.references
    : legacyAdditional?.references
      ? migrateLegacyReferences(legacyAdditional.references)
      : current.cv.references;

  let skills: SkillGroup[] = Array.isArray(savedCv.skills)
    ? [...savedCv.skills]
    : [...current.cv.skills];

  if (
    legacyAdditional?.languages?.trim() &&
    !skills.some((group) => group.name.trim().toLowerCase() === 'languages')
  ) {
    skills = [
      ...skills,
      {
        id: 'legacy-languages-skill',
        name: 'Spoken Languages',
        skills: legacyAdditional.languages.trim()
      }
    ];
  }

  const validSectionSet = new Set<string>(DEFAULT_SECTION_ORDER);
  const hiddenSections: CvSection[] = Array.isArray(savedCv.hiddenSections)
    ? (savedCv.hiddenSections.filter((s) => validSectionSet.has(s)) as CvSection[])
    : current.cv.hiddenSections;

  const cv: CVData = {
    ...current.cv,
    personal: { ...current.cv.personal, ...savedCv.personal },
    summary: typeof savedCv.summary === 'string' ? savedCv.summary : current.cv.summary,
    experience: Array.isArray(savedCv.experience)
      ? savedCv.experience
      : current.cv.experience,
    education: Array.isArray(savedCv.education)
      ? savedCv.education
      : current.cv.education,
    projects: Array.isArray(savedCv.projects)
      ? savedCv.projects.map((p, idx) => normalizeSavedProject(p, idx))
      : current.cv.projects,
    certifications: Array.isArray(savedCv.certifications)
      ? savedCv.certifications
      : current.cv.certifications,
    leadership,
    publications,
    references,
    skills,
    sectionOrder: savedCv.sectionOrder?.length
      ? normalizeSectionOrder(savedCv.sectionOrder)
      : current.cv.sectionOrder,
    hiddenSections
  };

  return {
    cv,
    customization: mergePersistedCustomization(saved.customization)
  };
}
