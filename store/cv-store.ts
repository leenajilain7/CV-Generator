'use client';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import {
  DEFAULT_SECTION_ORDER,
  moveSection as reorderSection,
  toggleSection as changeSectionVisibility
} from '../lib/cv-actions';
import { clampCustomization, DEFAULT_CV_CUSTOMIZATION } from '../lib/cv-customization';
import { mergePersistedState } from '../lib/cv-persistence';
import type { CVData, CvCustomization, CvSection, CvTemplateId } from '../types/cv';

export const emptyCV: CVData = {
  personal: {
    name: '',
    title: '',
    email: '',
    phone: '',
    location: '',
    linkedin: '',
    github: '',
    portfolio: '',
    website: ''
  },
  summary: '',
  experience: [],
  education: [],
  projects: [],
  certifications: [],
  leadership: [],
  skills: [],
  additional: {
    leadership: '',
    publications: '',
    awards: '',
    languages: '',
    references: ''
  },
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  hiddenSections: []
};

export const sampleCV: CVData = {
  personal: {
    name: 'Maya Chen',
    title: 'Software Developer',
    email: 'maya.chen@example.com',
    phone: '+1 (555) 014-2086',
    location: 'Portland, OR',
    linkedin: 'linkedin.com/in/maya-chen-dev',
    github: 'github.com/maya-chen-dev',
    portfolio: 'maya-chen.example',
    website: ''
  },
  summary:
    'Software developer with experience building web applications and backend services using TypeScript, React, and Node.js. Enjoys turning clear requirements into maintainable features, writing practical tests, and working closely with design and product teammates.',
  experience: [
    {
      id: 'e1',
      title: 'Software Developer',
      company: 'Cedar Labs (fictional)',
      employmentType: 'Full-time',
      location: 'Portland, OR',
      start: '2023-04',
      end: '',
      current: true,
      descriptionFormat: 'bullets',
      bullets: [
        'Built and maintained React and TypeScript features for an internal scheduling application.',
        'Added API validation and automated tests for common booking flows.',
        'Worked with a small product team to investigate and resolve customer-reported issues.'
      ],
      description:
        'Built and maintained React and TypeScript features for an internal scheduling application.\nAdded API validation and automated tests for common booking flows.\nWorked with a small product team to investigate and resolve customer-reported issues.'
    },
    {
      id: 'e2',
      title: 'Junior Web Developer',
      company: 'Harborline Studio (fictional)',
      employmentType: 'Internship',
      location: 'Portland, OR',
      start: '2022-06',
      end: '2023-03',
      current: false,
      descriptionFormat: 'bullets',
      bullets: [
        'Implemented responsive page components with accessible HTML and CSS.',
        'Helped migrate several REST endpoints and documented setup steps for new developers.'
      ],
      description:
        'Implemented responsive page components with accessible HTML and CSS.\nHelped migrate several REST endpoints and documented setup steps for new developers.'
    }
  ],
  education: [
    {
      id: 'ed1',
      degree: 'B.S. Computer Science',
      institution: 'Oregon State University (fictional sample)',
      location: 'Corvallis, OR',
      start: '2019-09',
      end: '2023-06',
      grade: '',
      description:
        'Coursework in data structures, databases, web development, and software engineering.'
    },
    {
      id: 'ed2',
      degree: 'Web Development Certificate',
      institution: 'Portland Community Learning Center (fictional)',
      location: 'Portland, OR',
      start: '2021-01',
      end: '2021-08',
      grade: '',
      description: 'Project-based coursework in JavaScript, HTTP, and relational databases.'
    }
  ],
  projects: [
    {
      id: 'p1',
      name: 'Study Planner',
      type: 'Personal project',
      organization: '',
      role: 'Developer',
      dates: '2024',
      descriptionFormat: 'bullets',
      bullets: [
        'Built a responsive study planner for organizing course assignments and tracking weekly deadlines.',
        'Added local state persistence and automated unit tests for schedule conflict checks.'
      ],
      description:
        'Built a responsive study planner for organizing course assignments and tracking weekly deadlines.\nAdded local state persistence and automated unit tests for schedule conflict checks.',
      technologies: 'React, TypeScript, Node.js, SQLite',
      url: 'github.com/maya-chen-dev/study-planner'
    },
    {
      id: 'p2',
      name: 'Community Pantry Finder',
      type: 'Volunteer project',
      organization: 'Portland Community Pantry Network (fictional)',
      role: 'Contributor',
      dates: '2022',
      descriptionFormat: 'paragraph',
      bullets: [
        'Collaborated on a searchable directory that helps residents find local food pantries and operating hours.'
      ],
      description:
        'Collaborated on a searchable directory that helps residents find local food pantries and operating hours.',
      technologies: 'JavaScript, Express, PostgreSQL',
      url: 'github.com/maya-chen-dev/pantry-finder'
    }
  ],
  certifications: [
    {
      id: 'c1',
      name: 'Cloud Fundamentals Certificate',
      issuer: 'Northwest Learning Lab (fictional)',
      date: '2024-02',
      url: ''
    },
    {
      id: 'c2',
      name: 'JavaScript Foundations Certificate',
      issuer: 'Cascade Code Academy (fictional)',
      date: '2022-10',
      url: 'certs.example/maya/javascript-foundations'
    }
  ],
  leadership: [
    {
      id: 'l1',
      role: 'Volunteer Web Developer',
      organization: 'Portland Community Pantry Network (fictional sample)',
      location: 'Portland, OR',
      start: '2022-04',
      end: '',
      current: true,
      description:
        'Maintains public directory pages and coordinates seasonal accessibility updates with volunteer organizers.'
    }
  ],
  skills: [
    { id: 's1', name: 'Languages', skills: 'TypeScript, JavaScript, Python, SQL' },
    { id: 's2', name: 'Frontend', skills: 'React, HTML, CSS, responsive design' },
    { id: 's3', name: 'Backend & tools', skills: 'Node.js, Express, PostgreSQL, Git, Jest' }
  ],
  additional: {
    leadership: '',
    publications: '',
    awards: '',
    languages: 'English (Native), Mandarin (Conversational)',
    references: 'Available upon request'
  },
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  hiddenSections: []
};

type Store = {
  cv: CVData;
  customization: CvCustomization;
  setCv: (cv: CVData) => void;
  update: <K extends keyof CVData>(key: K, value: CVData[K]) => void;
  reset: () => void;
  loadSample: () => void;
  setCustomization: (values: Partial<CvCustomization>) => void;
  setTemplate: (template: CvTemplateId) => void;
  resetCustomization: () => void;
  toggleSection: (section: CvSection) => void;
  moveSection: (section: CvSection, direction: -1 | 1) => void;
};

export const useCVStore = create<Store>()(
  persist(
    (set) => ({
      cv: emptyCV,
      customization: DEFAULT_CV_CUSTOMIZATION,
      setCv: (cv) => set({ cv }),
      update: (key, value) => set((state) => ({ cv: { ...state.cv, [key]: value } })),
      reset: () => set({ cv: emptyCV }),
      loadSample: () => set({ cv: sampleCV }),
      setCustomization: (values) =>
        set((state) => ({
          customization: clampCustomization({ ...state.customization, ...values })
        })),
      setTemplate: (template) =>
        set((state) => ({ customization: { ...state.customization, template } })),
      resetCustomization: () => set({ customization: DEFAULT_CV_CUSTOMIZATION }),
      toggleSection: (section) =>
        set((state) => ({ cv: changeSectionVisibility(state.cv, section) })),
      moveSection: (section, direction) =>
        set((state) => ({ cv: reorderSection(state.cv, section, direction) }))
    }),
    {
      name: 'clearcv-data',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ cv: state.cv, customization: state.customization }),
      merge: (persisted, current) => ({
        ...current,
        ...mergePersistedState(persisted, current)
      })
    }
  )
);
