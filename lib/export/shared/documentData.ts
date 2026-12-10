import { deriveEditableBulletItems, visibleSections } from '../../cv-actions';
import { clampCustomization } from '../../cv-customization';
import type {
  BulletLevel,
  CVData,
  CvCustomization,
  CvSection,
  DescriptionFormat,
  NestedBulletItem
} from '../../../types/cv';
import {
  formatDateRange,
  formatMonthYear,
  normalizeMailtoUrl,
  normalizeTelUrl,
  normalizeWebUrl
} from './formatting';

export type ExportLink = {
  label: string;
  href: string;
};

export type ContactItem = {
  label: string;
  href?: string;
};

export type NormalizedBullet = {
  text: string;
  level: BulletLevel;
};

export type NormalizedExperienceItem = {
  id: string;
  headingParts: string[];
  heading: string;
  dateRange: string;
  meta: string;
  descriptionFormat: DescriptionFormat;
  bulletItems: NormalizedBullet[];
  bullets: string[];
  paragraphs: string[];
};

export type NormalizedEducationItem = {
  id: string;
  headingParts: string[];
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
  headingText: string;
  link?: ExportLink;
  shortDescriptionParagraphs: string[];
  roleLine: string;
  technologiesLine: string;
  descriptionFormat: DescriptionFormat;
  bulletItems: NormalizedBullet[];
  bullets: string[];
  paragraphs: string[];
};

export type NormalizedCertificationItem = {
  id: string;
  headingText: string;
  date: string;
  link?: ExportLink;
};

export type NormalizedLeadershipItem = {
  id: string;
  headingText: string;
  dateRange: string;
  meta: string;
  descriptionLines: string[];
};

export type NormalizedPublicationItem = {
  id: string;
  headingText: string;
  link?: ExportLink;
  descriptionLines: string[];
};

export type NormalizedReferenceItem = {
  id: string;
  name: string;
  title: string;
  organization: string;
  email?: ExportLink;
  phone?: ExportLink;
};

export type NormalizedSection =
  | { id: 'summary'; title: string; paragraphs: string[] }
  | { id: 'skills'; title: string; items: NormalizedSkillItem[] }
  | { id: 'education'; title: string; items: NormalizedEducationItem[] }
  | { id: 'experience'; title: string; items: NormalizedExperienceItem[] }
  | { id: 'projects'; title: string; items: NormalizedProjectItem[] }
  | { id: 'certifications'; title: string; items: NormalizedCertificationItem[] }
  | { id: 'leadership'; title: string; items: NormalizedLeadershipItem[] }
  | { id: 'publications'; title: string; items: NormalizedPublicationItem[] }
  | { id: 'references'; title: string; items: NormalizedReferenceItem[] };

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
  summary: 'Personal Statement',
  skills: 'Technical and Soft Skills',
  education: 'Education',
  experience: 'Work Experience',
  projects: 'Projects',
  certifications: 'Certifications',
  leadership: 'Leadership & Extracurricular Activities',
  publications: 'Research & Publications',
  references: 'References'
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

export function normalizeStructuredBullets(
  bulletItems: NestedBulletItem[] | undefined,
  legacyBullets: string[] | undefined,
  fallbackDescription: string
): NormalizedBullet[] {
  const derived = deriveEditableBulletItems(
    bulletItems,
    legacyBullets,
    fallbackDescription
  );
  const cleaned = derived
    .map((item) => ({
      text: item.text
        .replace(/\r?\n+/g, ' ')
        .replace(/\t/g, ' ')
        .replace(/^\s*(?:[•●▪◦‣⁃*]|-(?=\s))\s*/, '')
        .trim(),
      level: item.level
    }))
    .filter((item) => item.text.length > 0);

  return cleaned.map((item, idx) => ({
    text: item.text,
    level: idx === 0 ? 0 : item.level
  }));
}

export function resolveEntryDescription(
  entry: {
    descriptionFormat?: DescriptionFormat;
    bulletItems?: NestedBulletItem[];
    bullets?: string[];
    description: string;
  },
  defaultFormat: DescriptionFormat
): {
  descriptionFormat: DescriptionFormat;
  bulletItems: NormalizedBullet[];
  bullets: string[];
  paragraphs: string[];
} {
  const format: DescriptionFormat = entry.descriptionFormat ?? defaultFormat;
  if (format === 'paragraph') {
    const sourceText =
      entry.description.trim() ||
      (Array.isArray(entry.bulletItems) && entry.bulletItems.length > 0
        ? entry.bulletItems
            .map((b) => b.text.trim())
            .filter(Boolean)
            .join(' ')
        : Array.isArray(entry.bullets)
          ? entry.bullets.filter((b) => b.trim()).join(' ')
          : '');
    return {
      descriptionFormat: 'paragraph',
      bulletItems: [],
      bullets: [],
      paragraphs: normalizeParagraphBlocks(sourceText)
    };
  }
  const bulletItems = normalizeStructuredBullets(
    entry.bulletItems,
    entry.bullets,
    entry.description
  );
  return {
    descriptionFormat: 'bullets',
    bulletItems,
    bullets: bulletItems.map((item) => item.text),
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
  if (personal.phone.trim()) {
    const telHref = normalizeTelUrl(personal.phone);
    contacts.push({
      label: personal.phone.trim(),
      href: telHref || undefined
    });
  }
  if (personal.email.trim()) {
    contacts.push({
      label: personal.email.trim(),
      href: normalizeMailtoUrl(personal.email)
    });
  }
  if (personal.location.trim()) {
    contacts.push({ label: personal.location.trim() });
  }
  if (personal.linkedin.trim()) {
    contacts.push({
      label: 'LinkedIn',
      href: normalizeWebUrl(personal.linkedin)
    });
  }
  if (personal.portfolio.trim()) {
    contacts.push({
      label: 'Portfolio',
      href: normalizeWebUrl(personal.portfolio)
    });
  }
  if (personal.github.trim()) {
    contacts.push({
      label: 'GitHub',
      href: normalizeWebUrl(personal.github)
    });
  }
  if (personal.website.trim()) {
    contacts.push({
      label: 'Website',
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
    } else if (sectionId === 'skills') {
      const items: NormalizedSkillItem[] = (cv.skills ?? [])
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
    } else if (sectionId === 'education') {
      const items: NormalizedEducationItem[] = (cv.education ?? [])
        .filter(
          (item) =>
            item.degree.trim() || item.institution.trim() || item.description.trim()
        )
        .map((item) => {
          const degree = item.degree.trim();
          const institution = item.institution.trim();
          const dateRange = formatDateRange(
            item.start,
            item.end,
            Boolean(item.current)
          );
          const headingParts = [degree, institution, dateRange].filter(Boolean);
          return {
            id: item.id,
            headingParts,
            heading: headingParts.join(' | '),
            dateRange,
            meta: [item.location.trim(), item.grade.trim()].filter(Boolean).join(' | '),
            descriptionLines: normalizeParagraphBlocks(item.description)
          };
        });
      if (items.length > 0) {
        sections.push({
          id: 'education',
          title: SECTION_TITLES.education,
          items
        });
      }
    } else if (sectionId === 'experience') {
      const items: NormalizedExperienceItem[] = (cv.experience ?? [])
        .filter((item) => {
          const hasBullets =
            (Array.isArray(item.bulletItems) &&
              item.bulletItems.some((b) => b.text.trim())) ||
            (Array.isArray(item.bullets) && item.bullets.some((b) => b.trim()));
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
          const dateRange = formatDateRange(item.start, item.end, item.current);
          const headingParts = [title, company, dateRange].filter(Boolean);
          const resolved = resolveEntryDescription(item, 'bullets');
          return {
            id: item.id,
            headingParts,
            heading: headingParts.join(' | '),
            dateRange,
            meta: [item.location.trim(), item.employmentType.trim()]
              .filter(Boolean)
              .join(' | '),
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
    } else if (sectionId === 'projects') {
      const items: NormalizedProjectItem[] = (cv.projects ?? [])
        .filter((item) => {
          const hasBullets =
            (Array.isArray(item.bulletItems) &&
              item.bulletItems.some((b) => b.text.trim())) ||
            (Array.isArray(item.bullets) && item.bullets.some((b) => b.trim()));
          return (
            item.name.trim() ||
            (item.shortDescription ?? '').trim() ||
            item.description.trim() ||
            hasBullets ||
            item.technologies.trim() ||
            item.role.trim() ||
            item.url.trim()
          );
        })
        .map((item) => {
          const name = item.name.trim();
          const category = item.type.trim();
          const duration = item.dates.trim();
          const url = item.url.trim();
          const headingParts = [name, category, duration].filter(Boolean);
          const resolved = resolveEntryDescription(item, 'bullets');
          return {
            id: item.id,
            headingText: headingParts.join(' | '),
            link: url ? { label: 'GitHub', href: normalizeWebUrl(url) } : undefined,
            shortDescriptionParagraphs: normalizeParagraphBlocks(
              item.shortDescription ?? ''
            ),
            roleLine: item.role.trim(),
            technologiesLine: item.technologies.trim(),
            ...resolved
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
      const items: NormalizedCertificationItem[] = (cv.certifications ?? [])
        .filter((item) => item.name.trim() || item.issuer.trim())
        .map((item) => {
          const name = item.name.trim();
          const issuer = item.issuer.trim();
          const date = formatMonthYear(item.date);
          const base = name && issuer ? `${name} – ${issuer}` : name || issuer;
          const headingText = [base, date].filter(Boolean).join(' | ');
          const url = item.url.trim();
          return {
            id: item.id,
            headingText,
            date,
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
      const items: NormalizedLeadershipItem[] = (cv.leadership ?? [])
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
          const dateRange = formatDateRange(item.start, item.end, item.current);
          const roleOrg =
            role && organization ? `${role} – ${organization}` : role || organization;
          const headingText = [roleOrg, item.location.trim(), dateRange]
            .filter(Boolean)
            .join(' | ');
          return {
            id: item.id,
            headingText,
            dateRange,
            meta: '',
            descriptionLines: normalizeParagraphBlocks(item.description)
          };
        });
      if (items.length > 0) {
        sections.push({
          id: 'leadership',
          title: SECTION_TITLES.leadership,
          items
        });
      }
    } else if (sectionId === 'publications') {
      const items: NormalizedPublicationItem[] = (cv.publications ?? [])
        .filter(
          (item) =>
            item.title.trim() ||
            item.publisher.trim() ||
            item.url.trim() ||
            item.description.trim()
        )
        .map((item) => {
          const date = formatMonthYear(item.date);
          const headingParts = [
            item.title.trim(),
            item.publicationType.trim(),
            item.publisher.trim(),
            date
          ].filter(Boolean);
          const url = item.url.trim();
          return {
            id: item.id,
            headingText: headingParts.join(' | '),
            link: url
              ? { label: 'View Publication', href: normalizeWebUrl(url) }
              : undefined,
            descriptionLines: normalizeParagraphBlocks(item.description)
          };
        });
      if (items.length > 0) {
        sections.push({
          id: 'publications',
          title: SECTION_TITLES.publications,
          items
        });
      }
    } else if (sectionId === 'references') {
      const items: NormalizedReferenceItem[] = (cv.references ?? [])
        .filter((item) => item.name.trim())
        .map((item) => {
          const email = item.email.trim();
          const phone = item.phone.trim();
          const telHref = phone ? normalizeTelUrl(phone) : '';
          return {
            id: item.id,
            name: item.name.trim(),
            title: item.title.trim(),
            organization: item.organization.trim(),
            email: email
              ? { label: email, href: normalizeMailtoUrl(email) }
              : undefined,
            phone: phone
              ? { label: phone, href: telHref || `tel:${phone}` }
              : undefined
          };
        });
      if (items.length > 0) {
        sections.push({
          id: 'references',
          title: SECTION_TITLES.references,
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
