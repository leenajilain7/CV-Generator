'use client';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { moveSection as reorderSection, toggleSection as changeSectionVisibility } from '../lib/cv-actions';
import type { CVData, CvSection } from '../types/cv';

export const emptyCV: CVData = {
  personal: { name: '', title: '', email: '', phone: '', location: '', linkedin: '', github: '', portfolio: '', website: '' },
  summary: '', experience: [], education: [], projects: [], certifications: [], skills: [],
  additional: { leadership: '', publications: '', awards: '', languages: '', references: '' },
  sectionOrder: ['summary', 'experience', 'education', 'skills', 'projects', 'certifications', 'additional'], hiddenSections: []
};
export const sampleCV: CVData = {
  personal: { name: 'Maya Chen', title: 'Software Developer', email: 'maya.chen@example.com', phone: '+1 (555) 014-2086', location: 'Portland, OR', linkedin: 'linkedin.com/in/maya-chen-dev', github: 'github.com/maya-chen-dev', portfolio: 'maya-chen.example', website: '' },
  summary: 'Software developer with experience building web applications and backend services using TypeScript, React, and Node.js. Enjoys turning clear requirements into maintainable features, writing practical tests, and working closely with design and product teammates.',
  experience: [{ id: 'e1', title: 'Software Developer', company: 'Cedar Labs (fictional)', employmentType: 'Full-time', location: 'Portland, OR', start: '2023-04', end: '', current: true, description: 'Built and maintained React and TypeScript features for an internal scheduling application.\nAdded API validation and automated tests for common booking flows.\nWorked with a small product team to investigate and resolve customer-reported issues.' }, { id: 'e2', title: 'Junior Web Developer', company: 'Harborline Studio (fictional)', employmentType: 'Internship', location: 'Portland, OR', start: '2022-06', end: '2023-03', current: false, description: 'Implemented responsive page components with accessible HTML and CSS.\nHelped migrate several REST endpoints and documented setup steps for new developers.' }],
  education: [{ id: 'ed1', degree: 'B.S. Computer Science', institution: 'Oregon State University (fictional sample)', location: 'Corvallis, OR', start: '2019-09', end: '2023-06', grade: '', description: 'Coursework in data structures, databases, web development, and software engineering.' }, { id: 'ed2', degree: 'Web Development Certificate', institution: 'Portland Community Learning Center (fictional)', location: 'Portland, OR', start: '2021-01', end: '2021-08', grade: '', description: 'Project-based coursework in JavaScript, HTTP, and relational databases.' }],
  projects: [{ id: 'p1', name: 'Study Planner', type: 'Personal project', role: 'Developer', dates: '2024', description: 'A small web application for organizing assignments and tracking due dates.', technologies: 'React, TypeScript, Node.js, SQLite', url: 'github.com/maya-chen-dev/study-planner' }, { id: 'p2', name: 'Community Pantry Finder', type: 'Volunteer project', role: 'Contributor', dates: '2022', description: 'Collaborated on a searchable directory that helps residents find local food pantries.', technologies: 'JavaScript, Express, PostgreSQL', url: 'github.com/maya-chen-dev/pantry-finder' }],
  certifications: [{ id: 'c1', name: 'Cloud Fundamentals Certificate', issuer: 'Northwest Learning Lab (fictional)', date: '2024-02', url: '' }, { id: 'c2', name: 'JavaScript Foundations Certificate', issuer: 'Cascade Code Academy (fictional)', date: '2022-10', url: 'certs.example/maya/javascript-foundations' }],
  skills: [{ id: 's1', name: 'Languages', skills: 'TypeScript, JavaScript, Python, SQL' }, { id: 's2', name: 'Frontend', skills: 'React, HTML, CSS, responsive design' }, { id: 's3', name: 'Backend & tools', skills: 'Node.js, Express, PostgreSQL, Git, Jest' }],
  additional: { leadership: 'Volunteer developer, Portland Community Pantry Network (fictional sample)', publications: '', awards: '', languages: 'English (Native), Mandarin (Conversational)', references: '' },
  sectionOrder: ['summary', 'experience', 'education', 'skills', 'projects', 'certifications', 'additional'], hiddenSections: []
};
type Store = { cv: CVData; setCv: (cv: CVData) => void; update: <K extends keyof CVData>(key: K, value: CVData[K]) => void; reset: () => void; loadSample: () => void; toggleSection: (section: CvSection) => void; moveSection: (section: CvSection, direction: -1 | 1) => void };
export const useCVStore = create<Store>()(persist((set) => ({
  cv: emptyCV,
  setCv: (cv) => set({ cv }),
  update: (key, value) => set((state) => ({ cv: { ...state.cv, [key]: value } })),
  reset: () => { set({ cv: emptyCV }); if (typeof window !== 'undefined') window.localStorage.removeItem('clearcv-data'); },
  loadSample: () => set({ cv: sampleCV }),
  toggleSection: (section) => set((state) => ({ cv: changeSectionVisibility(state.cv, section) })),
  moveSection: (section, direction) => set((state) => ({ cv: reorderSection(state.cv, section, direction) }))
}), { name: 'clearcv-data', storage: createJSONStorage(() => localStorage), partialize: (state) => ({ cv: state.cv }), merge: (persisted, current) => {
  const saved = persisted as Partial<Store> | undefined;
  if (!saved?.cv) return current;
  return { ...current, ...saved, cv: { ...current.cv, ...saved.cv, personal: { ...current.cv.personal, ...saved.cv.personal }, additional: { ...current.cv.additional, ...saved.cv.additional }, sectionOrder: saved.cv.sectionOrder?.length ? saved.cv.sectionOrder : current.cv.sectionOrder, hiddenSections: saved.cv.hiddenSections ?? current.cv.hiddenSections } };
} }));
