export type DescriptionFormat = 'bullets' | 'paragraph';

export type BulletLevel = 0 | 1;

export type NestedBulletItem = {
  id: string;
  text: string;
  level: BulletLevel;
};

export const PROJECT_CATEGORIES = [
  'Industry Project',
  'Academic – Individual Project',
  'Academic Project',
  'Personal Project'
] as const;

export type Experience = {
  id: string;
  title: string;
  company: string;
  employmentType: string;
  location: string;
  start: string;
  end: string;
  current: boolean;
  descriptionFormat?: DescriptionFormat;
  bulletItems?: NestedBulletItem[];
  bullets?: string[];
  description: string;
};

export type Education = {
  id: string;
  degree: string;
  institution: string;
  location: string;
  start: string;
  end: string;
  current?: boolean;
  grade: string;
  description: string;
};

export type Project = {
  id: string;
  name: string;
  type: string;
  dates: string;
  url: string;
  shortDescription?: string;
  role: string;
  technologies: string;
  descriptionFormat?: DescriptionFormat;
  bulletItems?: NestedBulletItem[];
  bullets?: string[];
  description: string;
  organization?: string;
};

export type Certification = {
  id: string;
  name: string;
  issuer: string;
  date: string;
  url: string;
};

export type Leadership = {
  id: string;
  role: string;
  organization: string;
  location: string;
  start: string;
  end: string;
  current: boolean;
  description: string;
};

export type PublicationEntry = {
  id: string;
  title: string;
  publicationType: string;
  publisher: string;
  date: string;
  url: string;
  description: string;
};

export type ReferenceEntry = {
  id: string;
  name: string;
  title: string;
  organization: string;
  email: string;
  phone: string;
};

export type SkillGroup = {
  id: string;
  name: string;
  skills: string;
};

export type CvSection =
  | 'summary'
  | 'skills'
  | 'education'
  | 'experience'
  | 'projects'
  | 'certifications'
  | 'leadership'
  | 'publications'
  | 'references';

export type CvTemplateId = 'classic' | 'modern' | 'compact';

export type CvFontFamily =
  | 'Arial'
  | 'Calibri'
  | 'Inter'
  | 'Roboto'
  | 'Open Sans'
  | 'Lato'
  | 'Georgia';

export type CvCustomization = {
  template: CvTemplateId;
  fontFamily: CvFontFamily;
  nameSize: number;
  headingSize: number;
  bodySize: number;
  primaryColor: string;
  accentColor: string;
  pageMargin: number;
  sectionSpacing: number;
  lineSpacing: number;
  headingSpacing: number;
  entrySpacing: number;
};

export type CVData = {
  personal: {
    name: string;
    title: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    github: string;
    portfolio: string;
    website: string;
  };
  summary: string;
  experience: Experience[];
  education: Education[];
  projects: Project[];
  certifications: Certification[];
  leadership: Leadership[];
  publications: PublicationEntry[];
  references: ReferenceEntry[];
  skills: SkillGroup[];
  sectionOrder: CvSection[];
  hiddenSections: CvSection[];
};
