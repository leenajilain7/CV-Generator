'use client';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import {
  DEFAULT_SECTION_ORDER,
  moveSection as reorderSectionByStep,
  reorderSections as reorderSectionDragDrop,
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
  publications: [],
  references: [],
  skills: [],
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  hiddenSections: []
};

export const sampleCV: CVData = {
  personal: {
    name: 'Maya Perera',
    title: 'Software Engineer | Mobile & Web Developer',
    email: 'maya.perera@example.com',
    phone: '+94 71 234 5678',
    location: 'Colombo, Sri Lanka',
    linkedin: 'linkedin.com/in/maya-perera-dev',
    github: 'github.com/maya-perera-dev',
    portfolio: 'mayaperera.example.com',
    website: ''
  },
  summary:
    'Software Engineer and IT undergraduate at SLIIT with practical experience developing cross-platform Flutter mobile applications and full-stack TypeScript web platforms. Skilled in REST API integration, clean UI implementation from Figma designs, relational and cloud databases, and automated testing across agile software teams.',
  skills: [
    {
      id: 's1',
      name: 'Programming Languages',
      skills: 'Dart, TypeScript, JavaScript, Java, Python, SQL'
    },
    {
      id: 's2',
      name: 'Mobile Development',
      skills: 'Flutter, React Native, Responsive Mobile UI, Offline Storage'
    },
    {
      id: 's3',
      name: 'Frontend & Web',
      skills: 'React, Next.js, Tailwind CSS, HTML5, CSS3'
    },
    {
      id: 's4',
      name: 'Backend & Databases',
      skills: 'Node.js, Express.js, PostgreSQL, Firebase, SQLite, REST APIs'
    },
    {
      id: 's5',
      name: 'Tools & Testing',
      skills: 'Git, GitHub, Jira, Figma, Postman, Unit & Widget Testing'
    },
    {
      id: 's6',
      name: 'Soft Skills',
      skills: 'Problem Solving, Agile Collaboration, Technical Communication, Leadership'
    }
  ],
  education: [
    {
      id: 'ed1',
      degree: 'BSc (Hons) in Information Technology',
      institution: 'Sri Lanka Institute of Information Technology (SLIIT)',
      location: 'Malabe, Sri Lanka',
      start: '2022-06',
      end: '',
      current: true,
      grade: 'CGPA 3.68 / 4.00 (fictional sample)',
      description: 'Faculty of Computing — Specialising in Software Engineering.'
    },
    {
      id: 'ed2',
      degree: 'G.C.E. Advanced Level (Physical Science Stream)',
      institution: 'Colombo Central College (fictional sample)',
      location: 'Colombo, Sri Lanka',
      start: '2019-01',
      end: '2021-08',
      current: false,
      grade: '',
      description: 'Combined Mathematics, Physics, and Information & Communication Technology.'
    }
  ],
  experience: [
    {
      id: 'e1',
      title: 'Associate Software Engineer',
      company: 'LankaTech Solutions (Pvt) Ltd (fictional)',
      employmentType: 'Full-time',
      location: 'Colombo, Sri Lanka',
      start: '2025-01',
      end: '',
      current: true,
      descriptionFormat: 'bullets',
      bulletItems: [
        {
          id: 'e1-b1',
          text: 'Developed and maintained Flutter mobile workflows and Next.js administrative dashboards for merchant operations.',
          level: 0
        },
        {
          id: 'e1-b2',
          text: 'Integrated authenticated REST APIs for order fulfilment, stock updates, and role-based user access.',
          level: 0
        },
        {
          id: 'e1-b3',
          text: 'Collaborated with designers and QA engineers using Figma, GitHub, and Jira to deliver sprint releases reliably.',
          level: 0
        }
      ],
      bullets: [
        'Developed and maintained Flutter mobile workflows and Next.js administrative dashboards for merchant operations.',
        'Integrated authenticated REST APIs for order fulfilment, stock updates, and role-based user access.',
        'Collaborated with designers and QA engineers using Figma, GitHub, and Jira to deliver sprint releases reliably.'
      ],
      description:
        'Developed and maintained Flutter mobile workflows and Next.js administrative dashboards for merchant operations.\nIntegrated authenticated REST APIs for order fulfilment, stock updates, and role-based user access.\nCollaborated with designers and QA engineers using Figma, GitHub, and Jira to deliver sprint releases reliably.'
    },
    {
      id: 'e2',
      title: 'Software Engineering Intern',
      company: 'Ceylon Digital Systems (fictional)',
      employmentType: 'Internship',
      location: 'Colombo, Sri Lanka',
      start: '2024-06',
      end: '2024-12',
      current: false,
      descriptionFormat: 'bullets',
      bulletItems: [
        {
          id: 'e2-b1',
          text: 'Built reusable React and TypeScript UI components and improved form validation across client service portals.',
          level: 0
        },
        {
          id: 'e2-b2',
          text: 'Wrote PostgreSQL query migrations and automated API integration tests for core booking endpoints.',
          level: 0
        }
      ],
      bullets: [
        'Built reusable React and TypeScript UI components and improved form validation across client service portals.',
        'Wrote PostgreSQL query migrations and automated API integration tests for core booking endpoints.'
      ],
      description:
        'Built reusable React and TypeScript UI components and improved form validation across client service portals.\nWrote PostgreSQL query migrations and automated API integration tests for core booking endpoints.'
    }
  ],
  projects: [
    {
      id: 'p1',
      name: 'E-Commerce Mobile Application',
      type: 'Industry Project',
      dates: '2025',
      url: 'github.com/maya-perera-dev/lanka-commerce-mobile',
      shortDescription:
        'Developed a cross-platform mobile commerce and inventory management application for retail merchants and customers.',
      role: 'Mobile Developer',
      technologies: 'Flutter, Dart, Firebase, REST APIs, Figma',
      descriptionFormat: 'bullets',
      bulletItems: [
        {
          id: 'p1-b1',
          text: 'Developed inventory and order management functionality across merchant workflows.',
          level: 0
        },
        {
          id: 'p1-b2',
          text: 'Implemented Goods Receiving and supplier batch logging.',
          level: 1
        },
        {
          id: 'p1-b3',
          text: 'Implemented Stock Adjustments, Returns, and low-stock notifications.',
          level: 1
        },
        {
          id: 'p1-b4',
          text: 'Built responsive product catalogue, cart, and order tracking screens from Figma designs.',
          level: 0
        }
      ],
      bullets: [
        'Developed inventory and order management functionality across merchant workflows.',
        'Implemented Goods Receiving and supplier batch logging.',
        'Implemented Stock Adjustments, Returns, and low-stock notifications.',
        'Built responsive product catalogue, cart, and order tracking screens from Figma designs.'
      ],
      description:
        'Developed inventory and order management functionality across merchant workflows.\n  Implemented Goods Receiving and supplier batch logging.\n  Implemented Stock Adjustments, Returns, and low-stock notifications.\nBuilt responsive product catalogue, cart, and order tracking screens from Figma designs.'
    },
    {
      id: 'p2',
      name: 'Smart Campus Management System',
      type: 'Academic Project',
      dates: '2024',
      url: 'github.com/maya-perera-dev/smart-campus-portal',
      shortDescription:
        'Built a full-stack web platform for lecture hall reservations, timetable scheduling, and student academic service requests.',
      role: 'Full-Stack Developer',
      technologies: 'Next.js, React, TypeScript, Node.js, PostgreSQL',
      descriptionFormat: 'bullets',
      bulletItems: [
        {
          id: 'p2-b1',
          text: 'Implemented role-based dashboards for students, lecturers, and faculty administrators.',
          level: 0
        },
        {
          id: 'p2-b2',
          text: 'Designed conflict-free room booking APIs backed by PostgreSQL transactions and downloadable schedule exports.',
          level: 0
        }
      ],
      bullets: [
        'Implemented role-based dashboards for students, lecturers, and faculty administrators.',
        'Designed conflict-free room booking APIs backed by PostgreSQL transactions and downloadable schedule exports.'
      ],
      description:
        'Implemented role-based dashboards for students, lecturers, and faculty administrators.\nDesigned conflict-free room booking APIs backed by PostgreSQL transactions and downloadable schedule exports.'
    },
    {
      id: 'p3',
      name: 'Personal Finance Tracker',
      type: 'Personal Project',
      dates: '2024',
      url: 'github.com/maya-perera-dev/lkr-finance-tracker',
      shortDescription:
        'Created an offline-first mobile expense and monthly budget tracker with category insights and recurring bill reminders.',
      role: 'Mobile Developer',
      technologies: 'Flutter, Dart, SQLite, Clean Architecture',
      descriptionFormat: 'bullets',
      bulletItems: [
        {
          id: 'p3-b1',
          text: 'Implemented local SQLite persistence, monthly budget alerts, and visual spending breakdowns.',
          level: 0
        },
        {
          id: 'p3-b2',
          text: 'Verified core transaction and backup flows with 36 automated unit and widget tests.',
          level: 0
        }
      ],
      bullets: [
        'Implemented local SQLite persistence, monthly budget alerts, and visual spending breakdowns.',
        'Verified core transaction and backup flows with 36 automated unit and widget tests.'
      ],
      description:
        'Implemented local SQLite persistence, monthly budget alerts, and visual spending breakdowns.\nVerified core transaction and backup flows with 36 automated unit and widget tests.'
    }
  ],
  certifications: [
    {
      id: 'c1',
      name: 'Cloud Foundations & Distributed Systems Certificate',
      issuer: 'AWS Training Academy (fictional cohort)',
      date: '2024-11',
      url: ''
    },
    {
      id: 'c2',
      name: 'Modern Full-Stack TypeScript Engineering',
      issuer: 'Colombo Software Engineering Forum (fictional)',
      date: '2024-05',
      url: 'https://certs.example.com/maya-perera/fullstack-ts'
    }
  ],
  leadership: [
    {
      id: 'l1',
      role: 'Member',
      organization: 'IEEE Student Branch of SLIIT',
      location: 'Malabe, Sri Lanka',
      start: '2024-03',
      end: '',
      current: true,
      description: ''
    },
    {
      id: 'l2',
      role: 'Coordinator of Editorial Team',
      organization: 'SLIIT Computing Society (fictional sample)',
      location: 'Malabe, Sri Lanka',
      start: '2023-05',
      end: '2024-06',
      current: false,
      description: ''
    }
  ],
  publications: [
    {
      id: 'pub1',
      title: 'Offline-First Synchronization Patterns for Mobile Retail Applications',
      publicationType: 'Undergraduate Symposium Paper',
      publisher: 'SLIIT Faculty of Computing Research Symposium (fictional sample)',
      date: '2025-02',
      url: 'https://publications.example.com/offline-first-mobile-retail',
      description:
        'Evaluated conflict-resolution and queue retry strategies for intermittent mobile connectivity.'
    }
  ],
  references: [
    {
      id: 'ref1',
      name: 'Dr. Nimal Jayawardena (fictional)',
      title: 'Senior Lecturer',
      organization: 'Department of Information Technology, Faculty of Computing, SLIIT',
      email: 'nimal.jayawardena@example.com',
      phone: '+94 11 234 5601'
    },
    {
      id: 'ref2',
      name: 'Ms. Tharushi Wickramasinghe (fictional)',
      title: 'Engineering Lead',
      organization: 'LankaTech Solutions (Pvt) Ltd',
      email: 'tharushi.w@example.com',
      phone: '+94 71 987 6543'
    }
  ],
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
  reorderSections: (fromSection: CvSection, toSection: CvSection) => void;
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
        set((state) => ({ cv: reorderSectionByStep(state.cv, section, direction) })),
      reorderSections: (fromSection, toSection) =>
        set((state) => ({
          cv: reorderSectionDragDrop(state.cv, fromSection, toSection)
        }))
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
