import { visibleSections } from '../../cv-actions';
import { clampCustomization } from '../../cv-customization';
import type {
  CVData,
  CvCustomization,
  CvSection,
  DescriptionFormat
} from '../../../types/cv';
import {
  formatDateRange,
  formatMonthYear,
  normalizeMailtoUrl,
  normalizeTelUrl,
  normalizeWebUrl,
  splitDescriptionLines
} from './formatting';

export type ExportLink = {
  label: string;
  href: string;
};

export type ContactItem = {
  label: string;
  href?: string;
};

export type NormalizedExperienceItem = {
  id: string;
  heading: string;
  dateRange: string;
  meta: string;
  descriptionFormat: DescriptionFormat;
  bullets: string[];
  paragraphs: string[];
};

export type NormalizedEducationItem = {
  id: string;
  heading: string;
  dateRange: string;
  meta: string;
  descriptionLines: string[];
};

export type NormalizedSkillItem = {
  id: string;
  category: string;
  skills: string;
};

export type NormalizedProjectItem = {
  id: string;
  heading: string;
  dateRange: string;
  meta: string;
  link?: ExportLink;
  descriptionFormat: DescriptionFormat;
  bullets: string[];
  paragraphs: string[];
  technologies: string;
};

export type NormalizedCertificationItem = {
  id: string;
  heading: string;
  date: string;
  link?: ExportLink;
};

export type NormalizedLeadershipItem = {
  id: string;
  heading: string;
  dateRange: string;
  meta: string;
  descriptionLines: string[];
};

export type NormalizedAdditionalItem = {
  label: string;
  lines: string[];
  value: string;
};

export type NormalizedSection =
  | { id: 'summary'; title: string; paragraphs: string[] }
  | { id: 'experience'; title: string; items: NormalizedExperienceItem[] }
  | { id: 'education'; title: string; items: NormalizedEducationItem[] }
  | { id: 'skills'; title: string; items: NormalizedSkillItem[] }
  | { id: 'projects'; title: string; items: NormalizedProjectItem[] }
  | { id: 'certifications'; title: string; items: NormalizedCertificationItem[] }
  | { id: 'leadership'; title: string; items: NormalizedLeadershipItem[] }
  | { id: 'additional'; title: string; items: NormalizedAdditionalItem[] };

export type ExportOptions = {
  includePageNumbers?: boolean;
};

export type NormalizedCvDocument = {
  header: {
    name: string;
    title: string;
    contacts: ContactItem[];
  };
  sections: NormalizedSection[];
  customization: CvCustomization;
  options: Required<ExportOptions>;
};

export const SECTION_TITLES: Record<CvSection, string> = {
  summary: 'Professional Summary',
  experience: 'Work Experience',
  education: 'Education',
  skills: 'Technical Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  leadership: 'Leadership & Extracurricular Activities',
  additional: 'Additional Information'
};

export function normalizeParagraphBlocks(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n+/)
    .map((line) =>
      line
        .replace(/\t/g, ' ')
        .replace(/^\s*(?:[•●▪◦‣⁃*]|-(?=\s))\s*/, '')
        .trim()
    )
    .filter(Boolean);
}

export function normalizeBulletItems(
  bullets: string[] | undefined,
  fallbackDescription: string
): string[] {
  if (Array.isArray(bullets)) {
    const cleaned = bullets
      .map((item) =>
        item
          .replace(/\r?\n+/g, ' ')
          .replace(/\t/g, ' ')
          .replace(/^\s*(?:[•●▪◦‣⁃*]|-(?=\s))\s*/, '')
          .trim()
      )
      .filter(Boolean);
    if (cleaned.length > 0) return cleaned;
    if (bullets.length > 0 && !fallbackDescription.trim()) return [];
  }
  return splitDescriptionLines(fallbackDescription);
}

export function resolveEntryDescription(
  entry: {
    descriptionFormat?: DescriptionFormat;
    bullets?: string[];
    description: string;
  },
  defaultFormat: DescriptionFormat
): {
  descriptionFormat: DescriptionFormat;
  bullets: string[];
  paragraphs: string[];
} {
  const format: DescriptionFormat = entry.descriptionFormat ?? defaultFormat;
  if (format === 'paragraph') {
    const sourceText =
      entry.description.trim() ||
      (Array.isArray(entry.bullets) ? entry.bullets.filter((b) => b.trim()).join(' ') : '');
    return {
      descriptionFormat: 'paragraph',
      bullets: [],
      paragraphs: normalizeParagraphBlocks(sourceText)
    };
  }
  const bullets = normalizeBulletItems(entry.bullets, entry.description);
  return {
    descriptionFormat: 'bullets',
    bullets,
    paragraphs: []
  };
}

export function buildDocumentData(
  cv: CVData,
  customization: CvCustomization,
  options?: ExportOptions
): NormalizedCvDocument {
  const safeCustomization = clampCustomization(customization);
  const personal = cv.personal;

  const contacts: ContactItem[] = [];
  if (personal.email.trim()) {
    contacts.push({
      label: personal.email.trim(),
      href: normalizeMailtoUrl(personal.email)
    });
  }
  if (personal.phone.trim()) {
    const telHref = normalizeTelUrl(personal.phone);
    contacts.push({
      label: personal.phone.trim(),
      href: telHref || undefined
    });
  }
  if (personal.location.trim()) {
    contacts.push({ label: personal.location.trim() });
  }
  if (personal.linkedin.trim()) {
    contacts.push({
      label: personal.linkedin.trim(),
      href: normalizeWebUrl(personal.linkedin)
    });
  }
  if (personal.github.trim()) {
    contacts.push({
      label: personal.github.trim(),
      href: normalizeWebUrl(personal.github)
    });
  }
  if (personal.portfolio.trim()) {
    contacts.push({
      label: personal.portfolio.trim(),
      href: normalizeWebUrl(personal.portfolio)
    });
  }
  if (personal.website.trim()) {
    contacts.push({
      label: personal.website.trim(),
      href: normalizeWebUrl(personal.website)
    });
  }

  const orderedVisible = visibleSections(cv);
  const sections: NormalizedSection[] = [];

  for (const sectionId of orderedVisible) {
    if (sectionId === 'summary') {
      const paragraphs = cv.summary
        .split(/\r?\n+/)
        .map((line) => line.replace(/\t/g, ' ').trim())
        .filter(Boolean);
      if (paragraphs.length > 0) {
        sections.push({
          id: 'summary',
          title: SECTION_TITLES.summary,
          paragraphs
        });
      }
    } else if (sectionId === 'experience') {
      const items: NormalizedExperienceItem[] = cv.experience
        .filter((item) => {
          const hasBullets = Array.isArray(item.bullets) && item.bullets.some((b) => b.trim());
          return (
            item.title.trim() ||
            item.company.trim() ||
            item.description.trim() ||
            hasBullets ||
            item.location.trim()
          );
        })
        .map((item) => {
          const title = item.title.trim();
          const company = item.company.trim();
          const heading = title && company ? `${title}, ${company}` : title || company;
          const resolved = resolveEntryDescription(item, 'bullets');
          return {
            id: item.id,
            heading,
            dateRange: formatDateRange(item.start, item.end, item.current),
            meta: [item.location.trim(), item.employmentType.trim()].filter(Boolean).join(' · '),
            ...resolved
          };
        });
      if (items.length > 0) {
        sections.push({
          id: 'experience',
          title: SECTION_TITLES.experience,
          items
        });
      }
    } else if (sectionId === 'education') {
      const items: NormalizedEducationItem[] = cv.education
        .filter((item) => item.degree.trim() || item.institution.trim() || item.description.trim())
        .map((item) => {
          const degree = item.degree.trim();
          const institution = item.institution.trim();
          const heading =
            degree && institution ? `${degree}, ${institution}` : degree || institution;
          return {
            id: item.id,
            heading,
            dateRange: formatDateRange(item.start, item.end, false),
            meta: [item.location.trim(), item.grade.trim()].filter(Boolean).join(' · '),
            descriptionLines: splitDescriptionLines(item.description)
          };
        });
      if (items.length > 0) {
        sections.push({
          id: 'education',
          title: SECTION_TITLES.education,
          items
        });
      }
    } else if (sectionId === 'skills') {
      const items: NormalizedSkillItem[] = cv.skills
        .filter((item) => item.name.trim() || item.skills.trim())
        .map((item) => ({
          id: item.id,
          category: item.name.trim() || 'Skills',
          skills: item.skills.trim()
        }));
      if (items.length > 0) {
        sections.push({
          id: 'skills',
          title: SECTION_TITLES.skills,
          items
        });
      }
    } else if (sectionId === 'projects') {
      const items: NormalizedProjectItem[] = cv.projects
        .filter((item) => {
          const hasBullets = Array.isArray(item.bullets) && item.bullets.some((b) => b.trim());
          return (
            item.name.trim() ||
            item.description.trim() ||
            hasBullets ||
            item.technologies.trim() ||
            item.url.trim() ||
            (item.organization ?? '').trim()
          );
        })
        .map((item) => {
          const name = item.name.trim();
          const role = item.role.trim();
          const organization = (item.organization ?? '').trim();
          const heading = name && role ? `${name} — ${role}` : name || role || organization;
          const url = item.url.trim();
          const fallbackFormat: DescriptionFormat =
            (Array.isArray(item.bullets) && item.bullets.filter((b) => b.trim()).length > 1) ||
            splitDescriptionLines(item.description).length > 1
              ? 'bullets'
              : 'paragraph';
          const resolved = resolveEntryDescription(item, fallbackFormat);
          return {
            id: item.id,
            heading,
            dateRange: item.dates.trim(),
            meta: [item.type.trim(), organization].filter(Boolean).join(' · '),
            link: url ? { label: url, href: normalizeWebUrl(url) } : undefined,
            ...resolved,
            technologies: item.technologies.trim()
              ? `Technologies: ${item.technologies.trim()}`
              : ''
          };
        });
      if (items.length > 0) {
        sections.push({
          id: 'projects',
          title: SECTION_TITLES.projects,
          items
        });
      }
    } else if (sectionId === 'certifications') {
      const items: NormalizedCertificationItem[] = cv.certifications
        .filter((item) => item.name.trim() || item.issuer.trim())
        .map((item) => {
          const name = item.name.trim();
          const issuer = item.issuer.trim();
          const heading = name && issuer ? `${name} — ${issuer}` : name || issuer;
          const url = item.url.trim();
          return {
            id: item.id,
            heading,
            date: formatMonthYear(item.date),
            link: url ? { label: 'Credential', href: normalizeWebUrl(url) } : undefined
          };
        });
      if (items.length > 0) {
        sections.push({
          id: 'certifications',
          title: SECTION_TITLES.certifications,
          items
        });
      }
    } else if (sectionId === 'leadership') {
      const leadershipEntries = Array.isArray(cv.leadership) ? cv.leadership : [];
      const items: NormalizedLeadershipItem[] = leadershipEntries
        .filter(
          (item) =>
            item.role.trim() ||
            item.organization.trim() ||
            item.description.trim() ||
            item.location.trim()
        )
        .map((item) => {
          const role = item.role.trim();
          const organization = item.organization.trim();
          const heading =
            role && organization ? `${role} — ${organization}` : role || organization;
          return {
            id: item.id,
            heading,
            dateRange: formatDateRange(item.start, item.end, item.current),
            meta: item.location.trim(),
            descriptionLines: splitDescriptionLines(item.description)
          };
        });
      if (items.length > 0) {
        sections.push({
          id: 'leadership',
          title: SECTION_TITLES.leadership,
          items
        });
      }
    } else if (sectionId === 'additional') {
      const hasStructuredLeadership =
        Array.isArray(cv.leadership) &&
        cv.leadership.some(
          (item) => item.role.trim() || item.organization.trim() || item.description.trim()
        );
      const rawEntries: [string, string][] = [
        ...(hasStructuredLeadership
          ? []
          : ([['Leadership & Activities', cv.additional.leadership]] as [string, string][])),
        ['Publications', cv.additional.publications],
        ['Awards & Achievements', cv.additional.awards],
        ['Languages', cv.additional.languages],
        ['References', cv.additional.references]
      ];
      const items: NormalizedAdditionalItem[] = rawEntries
        .map(([label, raw]) => {
          const lines = raw
            .split(/\r?\n+/)
            .map((line) => line.replace(/\t/g, ' ').trim())
            .filter(Boolean);
          return {
            label,
            lines,
            value: lines.join(' · ')
          };
        })
        .filter((entry) => entry.lines.length > 0);
      if (items.length > 0) {
        sections.push({
          id: 'additional',
          title: SECTION_TITLES.additional,
          items
        });
      }
    }
  }

  return {
    header: {
      name: personal.name.trim() || 'Your Name',
      title: personal.title.trim(),
      contacts
    },
    sections,
    customization: safeCustomization,
    options: {
      includePageNumbers: options?.includePageNumbers ?? true
    }
  };
}
