export type DescriptionFormat = 'bullets' | 'paragraph';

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
  grade: string;
  description: string;
};

export type Project = {
  id: string;
  name: string;
  type: string;
  organization?: string;
  role: string;
  dates: string;
  descriptionFormat?: DescriptionFormat;
  bullets?: string[];
  description: string;
  technologies: string;
  url: string;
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

export type SkillGroup = {
  id: string;
  name: string;
  skills: string;
};

export type CvSection =
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'certifications'
  | 'leadership'
  | 'additional';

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
  skills: SkillGroup[];
  additional: {
    leadership: string;
    publications: string;
    awards: string;
    languages: string;
    references: string;
  };
  sectionOrder: CvSection[];
  hiddenSections: CvSection[];
};
