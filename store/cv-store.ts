'use client';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { CVData, CvSection } from '@/types/cv';

export const emptyCV: CVData = {
  personal: { name: '', title: '', email: '', phone: '', location: '', linkedin: '', github: '', portfolio: '', website: '' },
  summary: '', experience: [], education: [], projects: [], certifications: [], skills: [],
  additional: { leadership: '', publications: '', awards: '', languages: '', references: '' },
  sectionOrder: ['summary', 'experience', 'education', 'skills', 'projects', 'certifications', 'additional'], hiddenSections: []
};
export const sampleCV: CVData = {
  personal: { name: 'Alex Morgan', title: 'Product Designer', email: 'alex.morgan@email.com', phone: '+1 (415) 555-0138', location: 'San Francisco, CA', linkedin: 'linkedin.com/in/alexmorgan', github: 'github.com/alexmorgan', portfolio: 'alexmorgan.design', website: '' },
  summary: 'Product designer with 6+ years of experience turning complex problems into clear, intuitive digital experiences. Skilled at bringing teams together around thoughtful design and measurable outcomes.',
  experience: [{ id: 'e1', title: 'Senior Product Designer', company: 'Northstar Labs', employmentType: 'Full-time', location: 'San Francisco, CA', start: '2022-03', end: '', current: true, description: 'Led end-to-end design for core platform experiences, increasing activation by 28%.\nBuilt a shared design system that reduced delivery time by 35%.\nPartnered with product and engineering to ship 12 customer-focused improvements.' }, { id: 'e2', title: 'Product Designer', company: 'Fieldwork', employmentType: 'Full-time', location: 'Oakland, CA', start: '2019-06', end: '2022-02', current: false, description: 'Redesigned onboarding, improving completion rates by 19%.\nRan customer interviews and usability tests to guide product decisions.' }],
  education: [{ id: 'ed1', degree: 'BFA, Interaction Design', institution: 'California College of the Arts', location: 'San Francisco, CA', start: '2015-08', end: '2019-05', grade: 'Magna Cum Laude', description: '' }],
  projects: [{ id: 'p1', name: 'Open Source Design Kit', type: 'Open source', role: 'Creator', dates: '2023', description: 'A practical, accessible UI kit for early-stage product teams.', technologies: 'Figma, React', url: 'github.com/alexmorgan/design-kit' }],
  certifications: [{ id: 'c1', name: 'Accessibility for UX', issuer: 'Interaction Design Foundation', date: '2023', url: '' }],
  skills: [{ id: 's1', name: 'Design', skills: 'Product design, UX research, Prototyping, Design systems' }, { id: 's2', name: 'Tools', skills: 'Figma, FigJam, Adobe Creative Suite, HTML & CSS' }],
  additional: { leadership: 'Design mentor, Ladies that UX San Francisco', publications: '', awards: 'Awwwards Honorable Mention, 2023', languages: 'English (Native), Spanish (Conversational)', references: '' },
  sectionOrder: ['summary', 'experience', 'education', 'skills', 'projects', 'certifications', 'additional'], hiddenSections: []
};
type Store = { cv: CVData; setCv: (cv: CVData) => void; update: <K extends keyof CVData>(key: K, value: CVData[K]) => void; reset: () => void; loadSample: () => void; toggleSection: (section: CvSection) => void; moveSection: (section: CvSection, direction: -1 | 1) => void };
export const useCVStore = create<Store>()(persist((set) => ({
  cv: emptyCV,
  setCv: (cv) => set({ cv }),
  update: (key, value) => set((state) => ({ cv: { ...state.cv, [key]: value } })),
  reset: () => set({ cv: emptyCV }),
  loadSample: () => set({ cv: sampleCV }),
  toggleSection: (section) => set((state) => ({ cv: { ...state.cv, hiddenSections: state.cv.hiddenSections.includes(section) ? state.cv.hiddenSections.filter((s) => s !== section) : [...state.cv.hiddenSections, section] } })),
  moveSection: (section, direction) => set((state) => { const arr = [...state.cv.sectionOrder]; const i = arr.indexOf(section); const j = i + direction; if (j < 0 || j >= arr.length) return state; [arr[i], arr[j]] = [arr[j], arr[i]]; return { cv: { ...state.cv, sectionOrder: arr } }; })
}), { name: 'clearcv-data', storage: createJSONStorage(() => localStorage), partialize: (state) => ({ cv: state.cv }) }));
