import { visibleSections } from '../../cv-actions';
import { clampCustomization } from '../../cv-customization';
import type { CVData, CvCustomization, CvSection } from '../../../types/cv';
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
  bullets: string[];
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
  bullets: string[];
  technologies: string;
};

export type NormalizedCertificationItem = {
  id: string;
  heading: string;
  date: string;
  link?: ExportLink;
};

export type NormalizedAdditionalItem = {
  label: string;
  value: string;
};

export type NormalizedSection =
  | { id: 'summary'; title: string; paragraphs: string[] }
  | { id: 'experience'; title: string; items: NormalizedExperienceItem[] }
  | { id: 'education'; title: string; items: NormalizedEducationItem[] }
  | { id: 'skills'; title: string; items: NormalizedSkillItem[] }
  | { id: 'projects'; title: string; items: NormalizedProjectItem[] }
  | { id: 'certifications'; title: string; items: NormalizedCertificationItem[] }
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
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  additional: 'Additional Information'
};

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
        .filter((item) => item.title.trim() || item.company.trim() || item.description.trim() || item.location.trim())
        .map((item) => {
          const title = item.title.trim();
          const company = item.company.trim();
          const heading = title && company ? `${title}, ${company}` : title || company;
          return {
            id: item.id,
            heading,
            dateRange: formatDateRange(item.start, item.end, item.current),
            meta: [item.location.trim(), item.employmentType.trim()].filter(Boolean).join(' · '),
            bullets: splitDescriptionLines(item.description)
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
          const heading = degree && institution ? `${degree}, ${institution}` : degree || institution;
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
        .filter((item) => item.name.trim() || item.description.trim() || item.technologies.trim() || item.url.trim())
        .map((item) => {
          const name = item.name.trim();
          const role = item.role.trim();
          const heading = name && role ? `${name} — ${role}` : name || role;
          const url = item.url.trim();
          return {
            id: item.id,
            heading,
            dateRange: item.dates.trim(),
            meta: item.type.trim(),
            link: url ? { label: url, href: normalizeWebUrl(url) } : undefined,
            bullets: splitDescriptionLines(item.description),
            technologies: item.technologies.trim() ? `Technologies: ${item.technologies.trim()}` : ''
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
    } else if (sectionId === 'additional') {
      const rawEntries: [string, string][] = [
        ['Leadership & Activities', cv.additional.leadership],
        ['Publications', cv.additional.publications],
        ['Awards & Achievements', cv.additional.awards],
        ['Languages', cv.additional.languages],
        ['References', cv.additional.references]
      ];
      const items: NormalizedAdditionalItem[] = rawEntries
        .map(([label, value]) => ({
          label,
          value: value.replace(/\r?\n+/g, ' ').replace(/\t/g, ' ').trim()
        }))
        .filter((entry) => entry.value.length > 0);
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
