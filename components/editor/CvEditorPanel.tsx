'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  addBulletItem,
  addEntry as addCvEntry,
  indentBulletItem,
  insertEntryAfter,
  moveBulletItem,
  moveEntry as moveCvEntry,
  normalizeSectionOrder,
  removeBulletItem,
  removeEntry as removeCvEntry,
  setEntryDescriptionFormat,
  setEntryParagraphText,
  updateBulletItem,
  updateEntry as updateCvEntry,
  type DescribableCollection,
  type EntryCollection
} from '@/lib/cv-actions';
import { DescriptionEditor } from '@/components/editor/DescriptionEditor';
import {
  PROJECT_CATEGORIES,
  type BulletLevel,
  type CVData,
  type CvSection,
  type DescriptionFormat
} from '@/types/cv';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Code2,
  ContactRound,
  Eye,
  EyeOff,
  FileText,
  FolderGit2,
  GraduationCap,
  GripVertical,
  Plus,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
  X
} from 'lucide-react';

const SECTION_META: Record<
  CvSection,
  { title: string; shortTitle: string; subtitle: string; icon: typeof UserRound }
> = {
  summary: {
    title: 'Personal Statement',
    shortTitle: 'Statement',
    subtitle: 'Concise overview of your background and engineering focus',
    icon: FileText
  },
  skills: {
    title: 'Technical and Soft Skills',
    shortTitle: 'Skills',
    subtitle: 'Categorised programming languages, frameworks, tools, and soft skills',
    icon: Code2
  },
  education: {
    title: 'Education',
    shortTitle: 'Education',
    subtitle: 'Degrees, diplomas, institutions, and academic timelines',
    icon: GraduationCap
  },
  experience: {
    title: 'Work Experience',
    shortTitle: 'Experience',
    subtitle: 'Roles, responsibilities, and engineering contributions',
    icon: BriefcaseBusiness
  },
  projects: {
    title: 'Projects',
    shortTitle: 'Projects',
    subtitle: 'One-row heading, short description, role, stack, and nested bullets',
    icon: FolderGit2
  },
  certifications: {
    title: 'Certifications',
    shortTitle: 'Certifications',
    subtitle: 'Professional certificates and issuing institutions',
    icon: Award
  },
  leadership: {
    title: 'Leadership & Extracurricular Activities',
    shortTitle: 'Leadership',
    subtitle: 'Clubs, societies, volunteering, and committee positions',
    icon: Users
  },
  publications: {
    title: 'Research & Publications',
    shortTitle: 'Publications',
    subtitle: 'Optional papers, symposium research, articles, and DOI/URL links',
    icon: BookOpen
  },
  references: {
    title: 'References',
    shortTitle: 'References',
    subtitle: 'Structured academic and professional referees',
    icon: ContactRound
  }
};

const ALL_ACCORDION_IDS = [
  'personal',
  'summary',
  'skills',
  'education',
  'experience',
  'projects',
  'certifications',
  'leadership',
  'publications',
  'references'
] as const;

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Add your full name').max(100),
  title: z.string().max(120),
  email: z
    .string()
    .trim()
    .min(1, 'Add an email address')
    .email('Enter a valid email address'),
  phone: z.string().max(40),
  location: z.string().max(100),
  linkedin: z.string().max(200),
  github: z.string().max(200),
  portfolio: z.string().max(200),
  website: z.string().max(200)
});

type Profile = z.infer<typeof profileSchema>;

const uid = () => Math.random().toString(36).slice(2, 10);

export type CvEditorPanelProps = {
  cv: CVData;
  mode: 'editor' | 'preview';
  onModeChange: (mode: 'editor' | 'preview') => void;
  showIntro: boolean;
  onDismissIntro: () => void;
  onTogglePrivacy: () => void;
  onUpdateField: <K extends keyof CVData>(key: K, value: CVData[K]) => void;
  onToggleSection: (section: CvSection) => void;
  onMoveSection: (section: CvSection, direction: -1 | 1) => void;
  onReorderSections: (fromSection: CvSection, toSection: CvSection) => void;
  onLoadSample: () => void;
  onClearCv: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
  focusPersonalSignal: number;
};

export function CvEditorPanel({
  cv,
  mode,
  onModeChange,
  showIntro,
  onDismissIntro,
  onTogglePrivacy,
  onUpdateField,
  onToggleSection,
  onMoveSection,
  onReorderSections,
  onLoadSample,
  onClearCv,
  onNotify,
  focusPersonalSignal
}: CvEditorPanelProps) {
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    personal: true,
    summary: true,
    skills: false,
    education: false,
    experience: false,
    projects: false,
    certifications: false,
    leadership: false,
    publications: false,
    references: false
  });
  const [expandedEntries, setExpandedEntries] = useState<Record<string, boolean>>({});
  const [draggingSection, setDraggingSection] = useState<CvSection | null>(null);
  const [dragOverSection, setDragOverSection] = useState<CvSection | null>(null);
  const pointerDragRef = useRef<{
    activeId: CvSection | null;
    pointerId: number | null;
  }>({ activeId: null, pointerId: null });

  const {
    register,
    reset: resetProfile,
    getValues,
    formState: { errors }
  } = useForm<Profile>({
    resolver: zodResolver(profileSchema),
    defaultValues: cv.personal,
    mode: 'onChange'
  });

  useEffect(() => {
    if (JSON.stringify(getValues()) !== JSON.stringify(cv.personal)) {
      resetProfile(cv.personal);
    }
  }, [cv.personal, getValues, resetProfile]);

  useEffect(() => {
    if (focusPersonalSignal === 0) return;
    setExpandedSections((prev) => ({ ...prev, personal: true }));
    window.setTimeout(() => {
      document.getElementById('edit-personal')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
      document.querySelector<HTMLInputElement>('#edit-personal input')?.focus();
    }, 40);
  }, [focusPersonalSignal]);

  const bindProfile = (field: keyof Profile) => {
    const input = register(field);
    return {
      ...input,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        input.onChange(event);
        onUpdateField('personal', {
          ...cv.personal,
          [field]: event.currentTarget.value
        });
      }
    };
  };

  const toggleAccordion = (id: string) => {
    setExpandedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const orderedSections = normalizeSectionOrder(cv.sectionOrder);
  const allExpanded = ALL_ACCORDION_IDS.every((id) => Boolean(expandedSections[id]));

  const toggleAllAccordions = () => {
    const nextValue = !allExpanded;
    const nextState: Record<string, boolean> = {};
    for (const id of ALL_ACCORDION_IDS) {
      nextState[id] = nextValue;
    }
    setExpandedSections(nextState);
  };

  const jumpToSection = (id: string) => {
    setExpandedSections((prev) => ({ ...prev, [id]: true }));
    window.setTimeout(() => {
      document.getElementById(`edit-${id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }, 25);
  };

  const isEntryOpen = (id: string, index: number, total: number) => {
    if (id in expandedEntries) return expandedEntries[id];
    return total === 1 && index === 0;
  };

  const toggleEntryOpen = (id: string, currentlyOpen: boolean) => {
    setExpandedEntries((prev) => ({ ...prev, [id]: !currentlyOpen }));
  };

  const addEntry = <K extends EntryCollection>(
    key: K,
    item: CVData[K][number],
    afterId?: string
  ) => {
    const nextCv = afterId
      ? insertEntryAfter(cv, key, afterId, item)
      : addCvEntry(cv, key, item);
    onUpdateField(key, nextCv[key]);
    setExpandedEntries((prev) => ({ ...prev, [item.id]: true }));
    window.setTimeout(() => {
      const card = document.querySelector<HTMLInputElement>(
        `[data-entry-id="${item.id}"] input`
      );
      card?.focus();
    }, 35);
  };

  const updateEntry = <K extends EntryCollection, F extends keyof CVData[K][number]>(
    key: K,
    id: string,
    field: F,
    value: CVData[K][number][F]
  ) => {
    onUpdateField(key, updateCvEntry(cv, key, id, field, value)[key]);
  };

  const removeEntry = <K extends EntryCollection>(
    key: K,
    id: string,
    label: string
  ) => {
    if (window.confirm(`Remove "${label}" from your CV?`)) {
      onUpdateField(key, removeCvEntry(cv, key, id)[key]);
      onNotify('Entry removed');
    }
  };

  const moveEntry = <K extends EntryCollection>(
    key: K,
    id: string,
    direction: -1 | 1
  ) => {
    onUpdateField(key, moveCvEntry(cv, key, id, direction)[key]);
  };

  const changeEntryFormat = <K extends DescribableCollection>(
    key: K,
    id: string,
    format: DescriptionFormat
  ) => {
    onUpdateField(key, setEntryDescriptionFormat(cv, key, id, format)[key]);
  };

  const changeEntryParagraph = <K extends DescribableCollection>(
    key: K,
    id: string,
    text: string
  ) => {
    onUpdateField(key, setEntryParagraphText(cv, key, id, text)[key]);
  };

  const addBullet = <K extends DescribableCollection>(
    key: K,
    id: string,
    level: BulletLevel = 0,
    afterIndex?: number
  ) => {
    onUpdateField(key, addBulletItem(cv, key, id, '', level, afterIndex)[key]);
  };

  const editBullet = <K extends DescribableCollection>(
    key: K,
    id: string,
    bulletIndex: number,
    text: string
  ) => {
    onUpdateField(key, updateBulletItem(cv, key, id, bulletIndex, text)[key]);
  };

  const changeBulletIndent = <K extends DescribableCollection>(
    key: K,
    id: string,
    bulletIndex: number,
    level: BulletLevel
  ) => {
    onUpdateField(key, indentBulletItem(cv, key, id, bulletIndex, level)[key]);
  };

  const deleteBullet = <K extends DescribableCollection>(
    key: K,
    id: string,
    bulletIndex: number
  ) => {
    onUpdateField(key, removeBulletItem(cv, key, id, bulletIndex)[key]);
  };

  const reorderBullet = <K extends DescribableCollection>(
    key: K,
    id: string,
    bulletIndex: number,
    direction: -1 | 1
  ) => {
    onUpdateField(key, moveBulletItem(cv, key, id, bulletIndex, direction)[key]);
  };

  // Pointer-based drag-and-drop for mouse + touch screens
  const handleHandlePointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
    sectionId: CvSection
  ) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerDragRef.current = { activeId: sectionId, pointerId: event.pointerId };
    setDraggingSection(sectionId);
    setDragOverSection(sectionId);
  };

  const handleHandlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const activeId = pointerDragRef.current.activeId;
    if (!activeId) return;
    const sectionNodes = Array.from(
      document.querySelectorAll<HTMLElement>('[data-reorderable-section]')
    );
    for (const node of sectionNodes) {
      const targetId = node.dataset.reorderableSection as CvSection | undefined;
      if (!targetId) continue;
      const rect = node.getBoundingClientRect();
      if (event.clientY >= rect.top && event.clientY <= rect.bottom) {
        setDragOverSection(targetId);
        if (targetId !== activeId) {
          onReorderSections(activeId, targetId);
        }
        break;
      }
    }
  };

  const finishPointerDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (
      pointerDragRef.current.pointerId !== null &&
      event.currentTarget.hasPointerCapture(pointerDragRef.current.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(pointerDragRef.current.pointerId);
    }
    pointerDragRef.current = { activeId: null, pointerId: null };
    setDraggingSection(null);
    setDragOverSection(null);
  };

  const completenessChecks = [
    Boolean(cv.personal.name.trim()),
    Boolean(cv.personal.email.trim()),
    Boolean(cv.summary.trim()),
    cv.experience.length > 0,
    cv.education.length > 0,
    cv.skills.length > 0
  ];
  const completenessPct = Math.min(
    100,
    Math.round(
      (completenessChecks.filter(Boolean).length / completenessChecks.length) * 100
    )
  );

  const getSectionBadge = (id: CvSection): string => {
    if (id === 'summary') return cv.summary.trim() ? 'Filled' : 'Empty';
    if (id === 'skills') return `${cv.skills.length}`;
    if (id === 'education') return `${cv.education.length}`;
    if (id === 'experience') return `${cv.experience.length}`;
    if (id === 'projects') return `${cv.projects.length}`;
    if (id === 'certifications') return `${cv.certifications.length}`;
    if (id === 'leadership') return `${(cv.leadership ?? []).length}`;
    if (id === 'publications') {
      const len = (cv.publications ?? []).length;
      return len > 0 ? `${len}` : 'Optional';
    }
    return `${(cv.references ?? []).length}`;
  };

  const startBuildingNow = () => {
    onModeChange('editor');
    jumpToSection('personal');
    window.setTimeout(() => {
      document.querySelector<HTMLInputElement>('#edit-personal input')?.focus();
    }, 60);
  };

  const createBlankExperience = () => ({
    id: uid(),
    title: '',
    company: '',
    employmentType: '',
    location: '',
    start: '',
    end: '',
    current: false,
    descriptionFormat: 'bullets' as const,
    bulletItems: [{ id: `b-${uid()}`, text: '', level: 0 as BulletLevel }],
    bullets: [''],
    description: ''
  });

  const createBlankEducation = () => ({
    id: uid(),
    degree: '',
    institution: '',
    location: '',
    start: '',
    end: '',
    current: false,
    grade: '',
    description: ''
  });

  const createBlankProject = () => ({
    id: uid(),
    name: '',
    type: 'Personal Project',
    dates: '',
    url: '',
    shortDescription: '',
    role: '',
    technologies: '',
    descriptionFormat: 'bullets' as const,
    bulletItems: [{ id: `b-${uid()}`, text: '', level: 0 as BulletLevel }],
    bullets: [''],
    description: ''
  });

  const createBlankCertification = () => ({
    id: uid(),
    name: '',
    issuer: '',
    date: '',
    url: ''
  });

  const createBlankLeadership = () => ({
    id: uid(),
    role: '',
    organization: '',
    location: '',
    start: '',
    end: '',
    current: false,
    description: ''
  });

  const createBlankPublication = () => ({
    id: uid(),
    title: '',
    publicationType: '',
    publisher: '',
    date: '',
    url: '',
    description: ''
  });

  const createBlankReference = () => ({
    id: uid(),
    name: '',
    title: '',
    organization: '',
    email: '',
    phone: ''
  });

  return (
    <aside className={`editor-panel ${mode === 'preview' ? 'mobile-hidden' : ''}`}>
      <div className="mobile-tabs-bar">
        <div className="mobile-tabs" role="tablist" aria-label="Workspace view">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'editor'}
            className={mode === 'editor' ? 'selected' : ''}
            onClick={() => onModeChange('editor')}
          >
            Editor
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'preview'}
            className={mode === 'preview' ? 'selected' : ''}
            onClick={() => onModeChange('preview')}
          >
            Preview
          </button>
        </div>
      </div>

      <div className="editor-scroll">
        <div className="editor-top-card">
          <div className="editor-heading-row">
            <div>
              <div className="eyebrow">FREE ATS-FRIENDLY CV BUILDER</div>
              <h1>CV Content Editor</h1>
              <p>
                Expand sections independently or drag the grip handle on any section to
                rearrange your CV layout live.
              </p>
            </div>
            <button
              type="button"
              className="help-button"
              onClick={onTogglePrivacy}
              aria-label="Local storage privacy details"
              title="Your CV is stored locally in this browser"
            >
              <ShieldCheck size={17} />
            </button>
          </div>

          {showIntro && (
            <div className="public-intro-card editor-intro-inline">
              <div className="public-intro-head">
                <strong>Create a clean, recruiter-ready CV in minutes</strong>
                <button
                  type="button"
                  className="intro-dismiss"
                  onClick={onDismissIntro}
                  aria-label="Hide welcome card"
                >
                  <X size={14} />
                </button>
              </div>
              <p>
                Choose from three single-column ATS-friendly templates, drag sections into
                your preferred order, and export selectable PDF or editable Word documents
                directly in your browser.
              </p>
              <div className="public-intro-actions">
                <button
                  type="button"
                  className="start-cv-button"
                  onClick={startBuildingNow}
                >
                  Start Building Your CV <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  className="sample-cv-button"
                  onClick={onLoadSample}
                >
                  Try sample CV
                </button>
              </div>
              <small className="privacy-inline-note">
                <ShieldCheck size={12} /> Stored locally on this device only (not synced
                across browsers or devices).
              </small>
            </div>
          )}

          <div className="editor-status-bar">
            <div className="editor-progress-compact">
              <div className="progress-label-row">
                <span>Core profile completeness</span>
                <strong>{completenessPct}%</strong>
              </div>
              <div className="progress-track">
                <i style={{ width: `${completenessPct}%` }} />
              </div>
            </div>
            <button
              type="button"
              className="expand-all-btn"
              onClick={toggleAllAccordions}
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp size={14} /> Collapse all
                </>
              ) : (
                <>
                  <ChevronsUpDown size={14} /> Expand all
                </>
              )}
            </button>
          </div>

          <nav className="quick-jump-pills" aria-label="Jump to CV section">
            <button
              type="button"
              className={`jump-pill ${expandedSections.personal ? 'active' : ''}`}
              onClick={() => jumpToSection('personal')}
            >
              Personal
            </button>
            {orderedSections.map((id) => (
              <button
                key={id}
                type="button"
                className={`jump-pill ${expandedSections[id] ? 'active' : ''} ${
                  cv.hiddenSections.includes(id) ? 'muted' : ''
                }`}
                onClick={() => jumpToSection(id)}
              >
                {SECTION_META[id].shortTitle}
              </button>
            ))}
          </nav>
        </div>

        {/* Fixed Top Header Card: Personal Information */}
        <section
          className={`accordion-section ${expandedSections.personal ? 'is-open' : ''}`}
          id="edit-personal"
        >
          <div className="accordion-header-row">
            <button
              type="button"
              className="accordion-trigger"
              aria-expanded={Boolean(expandedSections.personal)}
              onClick={() => toggleAccordion('personal')}
            >
              <span className="accordion-icon primary">
                <UserRound size={17} />
              </span>
              <span className="accordion-title-group">
                <span className="accordion-title">Personal Information</span>
                <span className="accordion-subtitle">
                  Candidate name, headline, phone, email, and profile links
                </span>
              </span>
              {cv.personal.name.trim() && cv.personal.email.trim() && (
                <span className="section-pill complete">
                  <Check size={12} /> Ready
                </span>
              )}
              <span className="accordion-chevron">
                {expandedSections.personal ? (
                  <ChevronDown size={18} />
                ) : (
                  <ChevronRight size={18} />
                )}
              </span>
            </button>
          </div>

          {expandedSections.personal && (
            <div className="accordion-body">
              <div className="editor-fields-stack">
                <label className="editor-field">
                  <span className="editor-field-label">
                    Full name <b className="required-mark">Required</b>
                  </span>
                  <input
                    aria-invalid={Boolean(errors.name)}
                    {...bindProfile('name')}
                    placeholder="e.g. Maya Perera"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">Professional title</span>
                  <input
                    {...bindProfile('title')}
                    placeholder="e.g. Software Engineer | Mobile & Web Developer"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">Phone number</span>
                  <input {...bindProfile('phone')} placeholder="+94 71 234 5678" />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    Email address <b className="required-mark">Required</b>
                  </span>
                  <input
                    type="email"
                    aria-invalid={Boolean(errors.email)}
                    {...bindProfile('email')}
                    placeholder="maya.perera@example.com"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">Location</span>
                  <input {...bindProfile('location')} placeholder="Colombo, Sri Lanka" />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    LinkedIn URL <small>Optional — displays as &ldquo;LinkedIn&rdquo;</small>
                  </span>
                  <input
                    {...bindProfile('linkedin')}
                    placeholder="linkedin.com/in/your-profile"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    Portfolio URL <small>Optional — displays as &ldquo;Portfolio&rdquo;</small>
                  </span>
                  <input
                    {...bindProfile('portfolio')}
                    placeholder="yourportfolio.example.com"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    GitHub URL <small>Optional — displays as &ldquo;GitHub&rdquo;</small>
                  </span>
                  <input {...bindProfile('github')} placeholder="github.com/your-handle" />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    Personal website <small>Optional</small>
                  </span>
                  <input {...bindProfile('website')} placeholder="yourname.example.com" />
                </label>
              </div>

              {(errors.name || errors.email) && (
                <div className="validation-errors" role="alert">
                  {errors.name && <p className="error-text">{errors.name.message}</p>}
                  {errors.email && <p className="error-text">{errors.email.message}</p>}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Draggable & Reorderable Main CV Sections */}
        {orderedSections.map((id, sectionIdx) => {
          const meta = SECTION_META[id];
          const Icon = meta.icon;
          const isOpen = Boolean(expandedSections[id]);
          const isHidden = cv.hiddenSections.includes(id);
          const isDragging = draggingSection === id;
          const isDragOver = dragOverSection === id && draggingSection !== id;
          const badge = getSectionBadge(id);

          return (
            <section
              className={`accordion-section ${isOpen ? 'is-open' : ''} ${
                isHidden ? 'is-hidden-section' : ''
              } ${isDragging ? 'is-dragging' : ''} ${
                isDragOver ? 'is-drop-target' : ''
              }`}
              id={`edit-${id}`}
              key={id}
              data-reorderable-section={id}
              onDragOver={(e) => {
                if (!draggingSection) return;
                e.preventDefault();
                setDragOverSection(id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (draggingSection && draggingSection !== id) {
                  onReorderSections(draggingSection, id);
                }
                setDraggingSection(null);
                setDragOverSection(null);
              }}
            >
              <div className="accordion-header-row">
                <button
                  type="button"
                  className="section-drag-handle"
                  draggable
                  aria-label={`Drag or use arrow keys to reorder ${meta.title}`}
                  title={`Drag to reorder ${meta.title} (or press Up/Down arrows)`}
                  onPointerDown={(e) => handleHandlePointerDown(e, id)}
                  onPointerMove={handleHandlePointerMove}
                  onPointerUp={finishPointerDrag}
                  onPointerCancel={finishPointerDrag}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', id);
                    setDraggingSection(id);
                  }}
                  onDragEnd={() => {
                    setDraggingSection(null);
                    setDragOverSection(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' && sectionIdx > 0) {
                      e.preventDefault();
                      onMoveSection(id, -1);
                    } else if (
                      e.key === 'ArrowDown' &&
                      sectionIdx < orderedSections.length - 1
                    ) {
                      e.preventDefault();
                      onMoveSection(id, 1);
                    }
                  }}
                >
                  <GripVertical size={16} />
                </button>

                <button
                  type="button"
                  className="accordion-trigger"
                  aria-expanded={isOpen}
                  onClick={() => toggleAccordion(id)}
                >
                  <span className="accordion-icon">
                    <Icon size={17} />
                  </span>
                  <span className="accordion-title-group">
                    <span className="accordion-title">{meta.title}</span>
                    <span className="accordion-subtitle">{meta.subtitle}</span>
                  </span>
                  <span className={`section-pill ${isHidden ? 'hidden-pill' : ''}`}>
                    {isHidden ? 'Hidden' : badge}
                  </span>
                  <span className="accordion-chevron">
                    {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  </span>
                </button>

                <div className="accordion-actions">
                  <button
                    type="button"
                    title={`Move ${meta.title} up`}
                    aria-label={`Move ${meta.title} up`}
                    disabled={sectionIdx === 0}
                    onClick={() => onMoveSection(id, -1)}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    title={`Move ${meta.title} down`}
                    aria-label={`Move ${meta.title} down`}
                    disabled={sectionIdx === orderedSections.length - 1}
                    onClick={() => onMoveSection(id, 1)}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    title={isHidden ? `Show ${meta.title}` : `Hide ${meta.title}`}
                    aria-label={isHidden ? `Show ${meta.title}` : `Hide ${meta.title}`}
                    className={isHidden ? 'visibility-off' : ''}
                    onClick={() => onToggleSection(id)}
                  >
                    {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="accordion-body">
                  {isHidden && (
                    <div className="hidden-section-banner">
                      <span>
                        This section is currently hidden from the CV preview and exports.
                      </span>
                      <button type="button" onClick={() => onToggleSection(id)}>
                        Show section
                      </button>
                    </div>
                  )}

                  {/* Personal Statement */}
                  {id === 'summary' && (
                    <div className="editor-fields-stack">
                      <TextAreaField
                        label="Personal statement"
                        hint="2–4 concise sentences summarising your engineering background, specialization, and core strengths"
                        value={cv.summary}
                        rows={5}
                        onChange={(value) => onUpdateField('summary', value.slice(0, 900))}
                        placeholder="Software Engineer and IT undergraduate with hands-on experience in mobile and full-stack web development…"
                      />
                      <div className="char-count">{cv.summary.length} / 900 characters</div>
                    </div>
                  )}

                  {/* Technical and Soft Skills */}
                  {id === 'skills' && (
                    <div className="repeatable-list">
                      {cv.skills.length === 0 && (
                        <EmptyState
                          icon={Code2}
                          title="No skill categories added yet."
                          description="Group your technical and soft skills into clear ATS-friendly rows such as Programming Languages, Mobile Development, Frontend, Databases, and Soft Skills."
                          action="Add skill category"
                          onAdd={() =>
                            addEntry('skills', { id: uid(), name: '', skills: '' })
                          }
                        />
                      )}

                      {cv.skills.map((item, idx) => {
                        const open = isEntryOpen(item.id, idx, cv.skills.length);
                        const label = item.name || `Skill category ${idx + 1}`;
                        return (
                          <EntryCard
                            key={item.id}
                            entryId={item.id}
                            index={idx}
                            count={cv.skills.length}
                            title={label}
                            subtitle={item.skills}
                            open={open}
                            onToggle={() => toggleEntryOpen(item.id, open)}
                            onMoveUp={() => moveEntry('skills', item.id, -1)}
                            onMoveDown={() => moveEntry('skills', item.id, 1)}
                            onRemove={() => removeEntry('skills', item.id, label)}
                          >
                            <div className="editor-fields-stack">
                              <InputField
                                label="Category name"
                                value={item.name}
                                onChange={(v) =>
                                  updateEntry('skills', item.id, 'name', v)
                                }
                                placeholder="e.g. Programming Languages, Mobile Development, Soft Skills"
                              />
                              <SkillEditor
                                value={item.skills}
                                onChange={(v) =>
                                  updateEntry('skills', item.id, 'skills', v)
                                }
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {cv.skills.length > 0 && (
                        <AddButton
                          onClick={() =>
                            addEntry('skills', { id: uid(), name: '', skills: '' })
                          }
                        >
                          Add skill category
                        </AddButton>
                      )}
                    </div>
                  )}

                  {/* Education */}
                  {id === 'education' && (
                    <div className="repeatable-list">
                      {cv.education.length === 0 && (
                        <EmptyState
                          icon={GraduationCap}
                          title="No education entries added yet."
                          description="Add each degree, diploma, or academic qualification as its own independent row."
                          action="Add education"
                          onAdd={() => addEntry('education', createBlankEducation())}
                        />
                      )}

                      {cv.education.map((item, idx) => {
                        const open = isEntryOpen(item.id, idx, cv.education.length);
                        const label =
                          item.degree || item.institution || `Qualification ${idx + 1}`;
                        return (
                          <EntryCard
                            key={item.id}
                            entryId={item.id}
                            index={idx}
                            count={cv.education.length}
                            title={label}
                            subtitle={
                              item.degree && item.institution ? item.institution : ''
                            }
                            open={open}
                            onToggle={() => toggleEntryOpen(item.id, open)}
                            onMoveUp={() => moveEntry('education', item.id, -1)}
                            onMoveDown={() => moveEntry('education', item.id, 1)}
                            onRemove={() => removeEntry('education', item.id, label)}
                          >
                            <div className="editor-fields-stack">
                              <InputField
                                label="Degree or qualification"
                                value={item.degree}
                                onChange={(v) =>
                                  updateEntry('education', item.id, 'degree', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('education', createBlankEducation(), item.id)
                                }
                                placeholder="e.g. BSc (Hons) in Information Technology"
                              />
                              <InputField
                                label="Institution"
                                value={item.institution}
                                onChange={(v) =>
                                  updateEntry('education', item.id, 'institution', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('education', createBlankEducation(), item.id)
                                }
                                placeholder="e.g. Sri Lanka Institute of Information Technology (SLIIT)"
                              />
                              <InputField
                                label="Location"
                                optional
                                value={item.location}
                                onChange={(v) =>
                                  updateEntry('education', item.id, 'location', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('education', createBlankEducation(), item.id)
                                }
                                placeholder="e.g. Malabe, Sri Lanka"
                              />
                              <div className="date-pair-stack">
                                <InputField
                                  label="Start date"
                                  type="month"
                                  value={item.start}
                                  onChange={(v) =>
                                    updateEntry('education', item.id, 'start', v)
                                  }
                                />
                                <InputField
                                  label="End / graduation date"
                                  type="month"
                                  disabled={Boolean(item.current)}
                                  value={item.current ? '' : item.end}
                                  onChange={(v) =>
                                    updateEntry('education', item.id, 'end', v)
                                  }
                                />
                              </div>
                              <label className="editor-checkbox">
                                <input
                                  type="checkbox"
                                  checked={Boolean(item.current)}
                                  onChange={(e) =>
                                    updateEntry(
                                      'education',
                                      item.id,
                                      'current',
                                      e.target.checked
                                    )
                                  }
                                />
                                <span>Currently studying here (Present)</span>
                              </label>
                              <InputField
                                label="Grade, CGPA, or honours"
                                optional
                                value={item.grade}
                                onChange={(v) =>
                                  updateEntry('education', item.id, 'grade', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('education', createBlankEducation(), item.id)
                                }
                                placeholder="e.g. CGPA 3.68 / 4.00"
                              />
                              <TextAreaField
                                label="Faculty or academic details"
                                optional
                                rows={3}
                                value={item.description}
                                onChange={(v) =>
                                  updateEntry('education', item.id, 'description', v)
                                }
                                placeholder="e.g. Faculty of Computing — Specialising in Software Engineering"
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {cv.education.length > 0 && (
                        <AddButton
                          onClick={() => addEntry('education', createBlankEducation())}
                        >
                          Add education
                        </AddButton>
                      )}
                    </div>
                  )}

                  {/* Work Experience */}
                  {id === 'experience' && (
                    <div className="repeatable-list">
                      {cv.experience.length === 0 && (
                        <EmptyState
                          icon={BriefcaseBusiness}
                          title="No work experience added yet."
                          description="Add internships, trainee roles, or full-time positions as separate entries."
                          action="Add work experience"
                          onAdd={() => addEntry('experience', createBlankExperience())}
                        />
                      )}

                      {cv.experience.map((item, idx) => {
                        const open = isEntryOpen(item.id, idx, cv.experience.length);
                        const label =
                          item.title || item.company || `Position ${idx + 1}`;
                        const sub =
                          item.title && item.company ? item.company : item.employmentType;
                        return (
                          <EntryCard
                            key={item.id}
                            entryId={item.id}
                            index={idx}
                            count={cv.experience.length}
                            title={label}
                            subtitle={sub}
                            open={open}
                            onToggle={() => toggleEntryOpen(item.id, open)}
                            onMoveUp={() => moveEntry('experience', item.id, -1)}
                            onMoveDown={() => moveEntry('experience', item.id, 1)}
                            onRemove={() => removeEntry('experience', item.id, label)}
                          >
                            <div className="editor-fields-stack">
                              <InputField
                                label="Job title"
                                value={item.title}
                                onChange={(v) =>
                                  updateEntry('experience', item.id, 'title', v)
                                }
                                placeholder="e.g. Associate Software Engineer"
                              />
                              <InputField
                                label="Company"
                                value={item.company}
                                onChange={(v) =>
                                  updateEntry('experience', item.id, 'company', v)
                                }
                                placeholder="e.g. LankaTech Solutions (Pvt) Ltd"
                              />
                              <InputField
                                label="Employment type"
                                optional
                                value={item.employmentType}
                                onChange={(v) =>
                                  updateEntry('experience', item.id, 'employmentType', v)
                                }
                                placeholder="Full-time, Internship, Contract…"
                              />
                              <InputField
                                label="Location"
                                optional
                                value={item.location}
                                onChange={(v) =>
                                  updateEntry('experience', item.id, 'location', v)
                                }
                                placeholder="e.g. Colombo, Sri Lanka"
                              />
                              <div className="date-pair-stack">
                                <InputField
                                  label="Start date"
                                  type="month"
                                  value={item.start}
                                  onChange={(v) =>
                                    updateEntry('experience', item.id, 'start', v)
                                  }
                                />
                                <InputField
                                  label="End date"
                                  type="month"
                                  disabled={item.current}
                                  value={item.current ? '' : item.end}
                                  onChange={(v) =>
                                    updateEntry('experience', item.id, 'end', v)
                                  }
                                />
                              </div>
                              <label className="editor-checkbox">
                                <input
                                  type="checkbox"
                                  checked={item.current}
                                  onChange={(e) =>
                                    updateEntry(
                                      'experience',
                                      item.id,
                                      'current',
                                      e.target.checked
                                    )
                                  }
                                />
                                <span>I currently work in this role</span>
                              </label>
                              <DescriptionEditor
                                label="Responsibilities and achievements"
                                format={item.descriptionFormat ?? 'bullets'}
                                bulletItems={item.bulletItems}
                                bullets={item.bullets}
                                description={item.description}
                                allowNesting={true}
                                bulletPlaceholder="Describe features delivered, APIs integrated, workflows improved, or team collaboration…"
                                paragraphPlaceholder="Summarise your role, responsibilities, and engineering contributions as a clear paragraph…"
                                onFormatChange={(fmt) =>
                                  changeEntryFormat('experience', item.id, fmt)
                                }
                                onAddBullet={(lvl, afterIdx) =>
                                  addBullet('experience', item.id, lvl, afterIdx)
                                }
                                onUpdateBullet={(bIdx, text) =>
                                  editBullet('experience', item.id, bIdx, text)
                                }
                                onIndentBullet={(bIdx, lvl) =>
                                  changeBulletIndent('experience', item.id, bIdx, lvl)
                                }
                                onRemoveBullet={(bIdx) =>
                                  deleteBullet('experience', item.id, bIdx)
                                }
                                onMoveBullet={(bIdx, dir) =>
                                  reorderBullet('experience', item.id, bIdx, dir)
                                }
                                onParagraphChange={(text) =>
                                  changeEntryParagraph('experience', item.id, text)
                                }
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {cv.experience.length > 0 && (
                        <AddButton
                          onClick={() => addEntry('experience', createBlankExperience())}
                        >
                          Add work experience
                        </AddButton>
                      )}
                    </div>
                  )}

                  {/* Projects — Redesigned to match Leena_Jilain_SE(6).pdf */}
                  {id === 'projects' && (
                    <div className="repeatable-list">
                      {cv.projects.length === 0 && (
                        <EmptyState
                          icon={FolderGit2}
                          title="No projects added yet."
                          description="Add projects with automatic one-row headings (Project Name | Category | Duration | GitHub), short descriptions, role, technologies, and nested bullets."
                          action="Add project"
                          onAdd={() => addEntry('projects', createBlankProject())}
                        />
                      )}

                      {cv.projects.map((item, idx) => {
                        const open = isEntryOpen(item.id, idx, cv.projects.length);
                        const label = item.name || `Project ${idx + 1}`;
                        const sub = [item.type, item.dates].filter(Boolean).join(' | ');
                        return (
                          <EntryCard
                            key={item.id}
                            entryId={item.id}
                            index={idx}
                            count={cv.projects.length}
                            title={label}
                            subtitle={sub}
                            open={open}
                            onToggle={() => toggleEntryOpen(item.id, open)}
                            onMoveUp={() => moveEntry('projects', item.id, -1)}
                            onMoveDown={() => moveEntry('projects', item.id, 1)}
                            onRemove={() => removeEntry('projects', item.id, label)}
                          >
                            <div className="editor-fields-stack">
                              <div className="project-heading-preview-note">
                                Automatically formatted on one CV row:{' '}
                                <strong>
                                  {[
                                    item.name.trim() || 'Project Name',
                                    item.type.trim() || 'Category',
                                    item.dates.trim() || 'Year',
                                    item.url.trim() ? 'GitHub' : ''
                                  ]
                                    .filter(Boolean)
                                    .join(' | ')}
                                </strong>
                              </div>

                              <InputField
                                label="Project Name"
                                value={item.name}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'name', v)
                                }
                                placeholder="e.g. TaskFlow – Task Management App"
                              />

                              <ProjectCategoryField
                                value={item.type}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'type', v)
                                }
                              />

                              <InputField
                                label="Duration / Year"
                                value={item.dates}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'dates', v)
                                }
                                placeholder="e.g. 2025 or Jan 2025 – Jun 2025"
                              />

                              <InputField
                                label="GitHub URL / Project URL"
                                optional
                                hint='Displays cleanly as the clickable word "GitHub" on the project heading row'
                                value={item.url}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'url', v)
                                }
                                placeholder="https://github.com/your-handle/repository"
                              />

                              <TextAreaField
                                label="Short Project Description"
                                hint="Displayed as a normal paragraph directly below the project heading (not a bullet point)"
                                rows={3}
                                value={item.shortDescription ?? ''}
                                onChange={(v) =>
                                  updateEntry(
                                    'projects',
                                    item.id,
                                    'shortDescription',
                                    v
                                  )
                                }
                                placeholder="e.g. Developed a cross-platform mobile commerce and inventory management application using Flutter and Firebase."
                              />

                              <InputField
                                label="Role"
                                hint='Displayed on its own line (e.g. "Role: Mobile Developer")'
                                value={item.role}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'role', v)
                                }
                                placeholder="e.g. Mobile Developer, Full-Stack Developer"
                              />

                              <InputField
                                label="Technologies"
                                hint='Displayed on its own line (e.g. "Technologies: Flutter, Dart, Firebase")'
                                value={item.technologies}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'technologies', v)
                                }
                                placeholder="e.g. Flutter, Dart, React, Next.js, PostgreSQL"
                              />

                              <DescriptionEditor
                                label="Responsibilities / Contributions"
                                format={item.descriptionFormat ?? 'bullets'}
                                bulletItems={item.bulletItems}
                                bullets={item.bullets}
                                description={item.description}
                                allowNesting={true}
                                bulletPlaceholder="Describe a feature implemented, workflow built, or test verification outcome…"
                                paragraphPlaceholder="Write your project contributions as a clean paragraph without bullet markers…"
                                onFormatChange={(fmt) =>
                                  changeEntryFormat('projects', item.id, fmt)
                                }
                                onAddBullet={(lvl, afterIdx) =>
                                  addBullet('projects', item.id, lvl, afterIdx)
                                }
                                onUpdateBullet={(bIdx, text) =>
                                  editBullet('projects', item.id, bIdx, text)
                                }
                                onIndentBullet={(bIdx, lvl) =>
                                  changeBulletIndent('projects', item.id, bIdx, lvl)
                                }
                                onRemoveBullet={(bIdx) =>
                                  deleteBullet('projects', item.id, bIdx)
                                }
                                onMoveBullet={(bIdx, dir) =>
                                  reorderBullet('projects', item.id, bIdx, dir)
                                }
                                onParagraphChange={(text) =>
                                  changeEntryParagraph('projects', item.id, text)
                                }
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {cv.projects.length > 0 && (
                        <AddButton
                          onClick={() => addEntry('projects', createBlankProject())}
                        >
                          Add project
                        </AddButton>
                      )}
                    </div>
                  )}

                  {/* Certifications */}
                  {id === 'certifications' && (
                    <div className="repeatable-list">
                      {cv.certifications.length === 0 && (
                        <EmptyState
                          icon={Award}
                          title="No certifications added yet."
                          description="Add each certificate on its own separate row with issuing organisation and optional credential URL."
                          action="Add certification"
                          onAdd={() =>
                            addEntry('certifications', createBlankCertification())
                          }
                        />
                      )}

                      {cv.certifications.map((item, idx) => {
                        const open = isEntryOpen(
                          item.id,
                          idx,
                          cv.certifications.length
                        );
                        const label = item.name || `Certification ${idx + 1}`;
                        return (
                          <EntryCard
                            key={item.id}
                            entryId={item.id}
                            index={idx}
                            count={cv.certifications.length}
                            title={label}
                            subtitle={item.issuer}
                            open={open}
                            onToggle={() => toggleEntryOpen(item.id, open)}
                            onMoveUp={() => moveEntry('certifications', item.id, -1)}
                            onMoveDown={() => moveEntry('certifications', item.id, 1)}
                            onRemove={() => removeEntry('certifications', item.id, label)}
                          >
                            <div className="editor-fields-stack">
                              <InputField
                                label="Certificate name"
                                value={item.name}
                                onChange={(v) =>
                                  updateEntry('certifications', item.id, 'name', v)
                                }
                                onEnterAdd={() =>
                                  addEntry(
                                    'certifications',
                                    createBlankCertification(),
                                    item.id
                                  )
                                }
                                placeholder="e.g. AWS SimuLearn: Cloud Computing Solutions"
                              />
                              <InputField
                                label="Issuing organisation"
                                value={item.issuer}
                                onChange={(v) =>
                                  updateEntry('certifications', item.id, 'issuer', v)
                                }
                                onEnterAdd={() =>
                                  addEntry(
                                    'certifications',
                                    createBlankCertification(),
                                    item.id
                                  )
                                }
                                placeholder="e.g. AWS Academy, Microsoft Learn, Coursera"
                              />
                              <InputField
                                label="Issue date"
                                type="month"
                                optional
                                value={item.date}
                                onChange={(v) =>
                                  updateEntry('certifications', item.id, 'date', v)
                                }
                              />
                              <InputField
                                label="Credential URL"
                                optional
                                hint="Press Enter to create another certification entry"
                                value={item.url}
                                onChange={(v) =>
                                  updateEntry('certifications', item.id, 'url', v)
                                }
                                onEnterAdd={() =>
                                  addEntry(
                                    'certifications',
                                    createBlankCertification(),
                                    item.id
                                  )
                                }
                                placeholder="https://…"
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {cv.certifications.length > 0 && (
                        <AddButton
                          onClick={() =>
                            addEntry('certifications', createBlankCertification())
                          }
                        >
                          Add certification
                        </AddButton>
                      )}
                    </div>
                  )}

                  {/* Leadership & Extracurricular Activities */}
                  {id === 'leadership' && (
                    <div className="repeatable-list">
                      {(cv.leadership ?? []).length === 0 && (
                        <EmptyState
                          icon={Users}
                          title="No leadership or extracurricular entries yet."
                          description="Add each position (e.g. Treasurer, Committee Member, IEEE Member) as its own separate entry row."
                          action="Add leadership entry"
                          onAdd={() => addEntry('leadership', createBlankLeadership())}
                        />
                      )}

                      {(cv.leadership ?? []).map((item, idx) => {
                        const open = isEntryOpen(
                          item.id,
                          idx,
                          (cv.leadership ?? []).length
                        );
                        const label =
                          item.role || item.organization || `Leadership ${idx + 1}`;
                        return (
                          <EntryCard
                            key={item.id}
                            entryId={item.id}
                            index={idx}
                            count={(cv.leadership ?? []).length}
                            title={label}
                            subtitle={
                              item.role && item.organization ? item.organization : ''
                            }
                            open={open}
                            onToggle={() => toggleEntryOpen(item.id, open)}
                            onMoveUp={() => moveEntry('leadership', item.id, -1)}
                            onMoveDown={() => moveEntry('leadership', item.id, 1)}
                            onRemove={() => removeEntry('leadership', item.id, label)}
                          >
                            <div className="editor-fields-stack">
                              <InputField
                                label="Position / Role"
                                value={item.role}
                                onChange={(v) =>
                                  updateEntry('leadership', item.id, 'role', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('leadership', createBlankLeadership(), item.id)
                                }
                                placeholder="e.g. Treasurer, Coordinator of Editorial Team, Member"
                              />
                              <InputField
                                label="Organization / Club"
                                value={item.organization}
                                onChange={(v) =>
                                  updateEntry('leadership', item.id, 'organization', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('leadership', createBlankLeadership(), item.id)
                                }
                                placeholder="e.g. IEEE Student Branch of SLIIT"
                              />
                              <InputField
                                label="Location"
                                optional
                                value={item.location}
                                onChange={(v) =>
                                  updateEntry('leadership', item.id, 'location', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('leadership', createBlankLeadership(), item.id)
                                }
                                placeholder="e.g. Malabe, Sri Lanka"
                              />
                              <div className="date-pair-stack">
                                <InputField
                                  label="Start date"
                                  type="month"
                                  value={item.start}
                                  onChange={(v) =>
                                    updateEntry('leadership', item.id, 'start', v)
                                  }
                                />
                                <InputField
                                  label="End date"
                                  type="month"
                                  disabled={item.current}
                                  value={item.current ? '' : item.end}
                                  onChange={(v) =>
                                    updateEntry('leadership', item.id, 'end', v)
                                  }
                                />
                              </div>
                              <label className="editor-checkbox">
                                <input
                                  type="checkbox"
                                  checked={item.current}
                                  onChange={(e) =>
                                    updateEntry(
                                      'leadership',
                                      item.id,
                                      'current',
                                      e.target.checked
                                    )
                                  }
                                />
                                <span>Currently active in this position</span>
                              </label>
                              <TextAreaField
                                label="Optional details"
                                optional
                                rows={2}
                                value={item.description}
                                onChange={(v) =>
                                  updateEntry('leadership', item.id, 'description', v)
                                }
                                placeholder="Optional details about events or initiatives (leave blank for a clean one-line row)"
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {(cv.leadership ?? []).length > 0 && (
                        <AddButton
                          onClick={() => addEntry('leadership', createBlankLeadership())}
                        >
                          Add leadership entry
                        </AddButton>
                      )}
                    </div>
                  )}

                  {/* Research & Publications (Optional — hidden automatically when empty) */}
                  {id === 'publications' && (
                    <div className="repeatable-list">
                      {(cv.publications ?? []).length === 0 && (
                        <EmptyState
                          icon={BookOpen}
                          title="No research or publications added."
                          description="This optional section stays hidden from your CV when empty. Add papers, symposium research, or articles here."
                          action="Add publication"
                          onAdd={() =>
                            addEntry('publications', createBlankPublication())
                          }
                        />
                      )}

                      {(cv.publications ?? []).map((item, idx) => {
                        const open = isEntryOpen(
                          item.id,
                          idx,
                          (cv.publications ?? []).length
                        );
                        const label = item.title || `Publication ${idx + 1}`;
                        return (
                          <EntryCard
                            key={item.id}
                            entryId={item.id}
                            index={idx}
                            count={(cv.publications ?? []).length}
                            title={label}
                            subtitle={
                              [item.publicationType, item.publisher]
                                .filter(Boolean)
                                .join(' · ')
                            }
                            open={open}
                            onToggle={() => toggleEntryOpen(item.id, open)}
                            onMoveUp={() => moveEntry('publications', item.id, -1)}
                            onMoveDown={() => moveEntry('publications', item.id, 1)}
                            onRemove={() => removeEntry('publications', item.id, label)}
                          >
                            <div className="editor-fields-stack">
                              <InputField
                                label="Research / Publication Title"
                                value={item.title}
                                onChange={(v) =>
                                  updateEntry('publications', item.id, 'title', v)
                                }
                                onEnterAdd={() =>
                                  addEntry(
                                    'publications',
                                    createBlankPublication(),
                                    item.id
                                  )
                                }
                                placeholder="e.g. Offline-First Synchronization Patterns for Mobile Retail Applications"
                              />
                              <InputField
                                label="Publication Type"
                                optional
                                value={item.publicationType}
                                onChange={(v) =>
                                  updateEntry(
                                    'publications',
                                    item.id,
                                    'publicationType',
                                    v
                                  )
                                }
                                onEnterAdd={() =>
                                  addEntry(
                                    'publications',
                                    createBlankPublication(),
                                    item.id
                                  )
                                }
                                placeholder="e.g. Conference Paper, Journal Article, Symposium Paper"
                              />
                              <InputField
                                label="Organization / Publisher"
                                optional
                                value={item.publisher}
                                onChange={(v) =>
                                  updateEntry('publications', item.id, 'publisher', v)
                                }
                                onEnterAdd={() =>
                                  addEntry(
                                    'publications',
                                    createBlankPublication(),
                                    item.id
                                  )
                                }
                                placeholder="e.g. IEEE / Faculty Research Symposium"
                              />
                              <InputField
                                label="Publication Date"
                                type="month"
                                optional
                                value={item.date}
                                onChange={(v) =>
                                  updateEntry('publications', item.id, 'date', v)
                                }
                              />
                              <InputField
                                label="URL / DOI"
                                optional
                                hint='Displays cleanly as a short clickable "View Publication" link'
                                value={item.url}
                                onChange={(v) =>
                                  updateEntry('publications', item.id, 'url', v)
                                }
                                onEnterAdd={() =>
                                  addEntry(
                                    'publications',
                                    createBlankPublication(),
                                    item.id
                                  )
                                }
                                placeholder="https://doi.org/… or publication URL"
                              />
                              <TextAreaField
                                label="Short Description"
                                optional
                                rows={3}
                                value={item.description}
                                onChange={(v) =>
                                  updateEntry('publications', item.id, 'description', v)
                                }
                                placeholder="Brief summary of the research objective or findings…"
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {(cv.publications ?? []).length > 0 && (
                        <AddButton
                          onClick={() =>
                            addEntry('publications', createBlankPublication())
                          }
                        >
                          Add publication
                        </AddButton>
                      )}
                    </div>
                  )}

                  {/* References (Dedicated structured section) */}
                  {id === 'references' && (
                    <div className="repeatable-list">
                      {(cv.references ?? []).length === 0 && (
                        <EmptyState
                          icon={ContactRound}
                          title="No references added yet."
                          description="Add academic or professional referees as separate structured entries. Empty sections are hidden automatically."
                          action="Add reference"
                          onAdd={() => addEntry('references', createBlankReference())}
                        />
                      )}

                      {(cv.references ?? []).map((item, idx) => {
                        const open = isEntryOpen(
                          item.id,
                          idx,
                          (cv.references ?? []).length
                        );
                        const label = item.name || `Reference ${idx + 1}`;
                        const sub = [item.title, item.organization]
                          .filter(Boolean)
                          .join(' · ');
                        return (
                          <EntryCard
                            key={item.id}
                            entryId={item.id}
                            index={idx}
                            count={(cv.references ?? []).length}
                            title={label}
                            subtitle={sub}
                            open={open}
                            onToggle={() => toggleEntryOpen(item.id, open)}
                            onMoveUp={() => moveEntry('references', item.id, -1)}
                            onMoveDown={() => moveEntry('references', item.id, 1)}
                            onRemove={() => removeEntry('references', item.id, label)}
                          >
                            <div className="editor-fields-stack">
                              <InputField
                                label="Full Name"
                                requiredBadge
                                value={item.name}
                                onChange={(v) =>
                                  updateEntry('references', item.id, 'name', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('references', createBlankReference(), item.id)
                                }
                                placeholder="e.g. Dr. Nimal Jayawardena"
                              />
                              <InputField
                                label="Job Title / Designation"
                                optional
                                value={item.title}
                                onChange={(v) =>
                                  updateEntry('references', item.id, 'title', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('references', createBlankReference(), item.id)
                                }
                                placeholder="e.g. Senior Lecturer / Engineering Lead"
                              />
                              <InputField
                                label="Organization"
                                optional
                                value={item.organization}
                                onChange={(v) =>
                                  updateEntry('references', item.id, 'organization', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('references', createBlankReference(), item.id)
                                }
                                placeholder="e.g. Department of IT, Faculty of Computing, SLIIT"
                              />
                              <InputField
                                label="Email Address"
                                type="email"
                                optional
                                value={item.email}
                                onChange={(v) =>
                                  updateEntry('references', item.id, 'email', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('references', createBlankReference(), item.id)
                                }
                                placeholder="referee@example.com"
                              />
                              <InputField
                                label="Phone Number"
                                optional
                                hint="Press Enter to create another reference entry"
                                value={item.phone}
                                onChange={(v) =>
                                  updateEntry('references', item.id, 'phone', v)
                                }
                                onEnterAdd={() =>
                                  addEntry('references', createBlankReference(), item.id)
                                }
                                placeholder="+94 71 987 6543"
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {(cv.references ?? []).length > 0 && (
                        <AddButton
                          onClick={() => addEntry('references', createBlankReference())}
                        >
                          Add reference
                        </AddButton>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="editor-footer">
        <span>
          <i className="green-dot" /> Saved locally in this browser only
        </span>
        <button type="button" onClick={onClearCv}>
          Clear CV data
        </button>
      </div>
    </aside>
  );
}

function ProjectCategoryField({
  value,
  onChange
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const isPreset = (PROJECT_CATEGORIES as readonly string[]).includes(value);
  const [customActive, setCustomActive] = useState(!isPreset && value.trim().length > 0);

  useEffect(() => {
    if (!isPreset && value.trim().length > 0) {
      setCustomActive(true);
    }
  }, [isPreset, value]);

  const selectValue = customActive ? '__custom__' : isPreset ? value : '';

  return (
    <div className="editor-field">
      <label className="editor-field-inner">
        <span className="editor-field-label">Project Category</span>
        <select
          className="editor-select"
          aria-label="Project Category"
          value={selectValue}
          onChange={(e) => {
            const chosen = e.target.value;
            if (chosen === '__custom__') {
              setCustomActive(true);
              if (isPreset) onChange('');
            } else {
              setCustomActive(false);
              onChange(chosen);
            }
          }}
        >
          <option value="">Select a category…</option>
          {PROJECT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
          <option value="__custom__">Custom category…</option>
        </select>
      </label>

      {customActive && (
        <input
          type="text"
          aria-label="Custom project category"
          value={value}
          placeholder="Enter custom category (e.g. Open Source Project, Client Project)"
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

function InputField({
  label,
  value,
  onChange,
  onEnterAdd,
  placeholder = '',
  type = 'text',
  optional = false,
  requiredBadge = false,
  disabled = false,
  hint
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onEnterAdd?: () => void;
  placeholder?: string;
  type?: string;
  optional?: boolean;
  requiredBadge?: boolean;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <label className={`editor-field ${disabled ? 'is-disabled' : ''}`}>
      <span className="editor-field-label">
        {label}
        {requiredBadge && <b className="required-mark">Required</b>}
        {optional && <small>Optional</small>}
      </span>
      {hint && <span className="editor-field-hint">{hint}</span>}
      <input
        type={type}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onEnterAdd && type !== 'month') {
            e.preventDefault();
            onEnterAdd();
          }
        }}
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  placeholder = '',
  rows = 5,
  optional = false,
  hint
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  optional?: boolean;
  hint?: string;
}) {
  return (
    <label className="editor-field">
      <span className="editor-field-label">
        {label} {optional && <small>Optional</small>}
      </span>
      {hint && <span className="editor-field-hint">{hint}</span>}
      <textarea
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function EntryCard({
  entryId,
  title,
  subtitle,
  open,
  onToggle,
  onRemove,
  onMoveUp,
  onMoveDown,
  index,
  count,
  children
}: {
  entryId: string;
  title: string;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  index: number;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`repeatable-entry-card ${open ? 'is-open' : ''}`}
      data-entry-id={entryId}
    >
      <div className="repeatable-entry-head">
        <button
          type="button"
          className="repeatable-entry-toggle"
          aria-expanded={open}
          onClick={onToggle}
        >
          <span className="entry-index-badge">{index + 1}</span>
          <span className="repeatable-entry-titles">
            <strong>{title}</strong>
            {subtitle && <small>{subtitle}</small>}
          </span>
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        <div className="repeatable-entry-tools">
          <button
            type="button"
            className="entry-tool-btn"
            title="Move entry up"
            aria-label={`Move ${title} up`}
            disabled={index === 0}
            onClick={onMoveUp}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            className="entry-tool-btn"
            title="Move entry down"
            aria-label={`Move ${title} down`}
            disabled={index === count - 1}
            onClick={onMoveDown}
          >
            <ArrowDown size={14} />
          </button>
          <button
            type="button"
            className="entry-tool-btn danger"
            title="Delete entry"
            aria-label={`Delete ${title}`}
            onClick={onRemove}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      {open && <div className="repeatable-entry-body">{children}</div>}
    </div>
  );
}

function AddButton({
  children,
  onClick
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className="add-entry-button" onClick={onClick}>
      <Plus size={16} />
      {children}
    </button>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  onAdd
}: {
  icon: typeof UserRound;
  title: string;
  description: string;
  action: string;
  onAdd: () => void;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={18} />
      </span>
      <strong>{title}</strong>
      <p>{description}</p>
      <AddButton onClick={onAdd}>{action}</AddButton>
    </div>
  );
}

function SkillEditor({
  value,
  onChange
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const skills = value
    .split(',')
    .map((skill) => skill.trim())
    .filter(Boolean);

  const add = () => {
    const next = draft.trim().replace(/,$/, '');
    if (
      next &&
      !skills.some((skill) => skill.toLowerCase() === next.toLowerCase())
    ) {
      onChange([...skills, next].join(', '));
    }
    setDraft('');
  };

  return (
    <div className="editor-field skill-editor">
      <span className="editor-field-label">Skills in this category</span>
      {skills.length > 0 && (
        <div className="skill-chips">
          {skills.map((skill) => (
            <span className="skill-chip" key={skill}>
              {skill}
              <button
                type="button"
                aria-label={`Remove ${skill}`}
                onClick={() =>
                  onChange(skills.filter((item) => item !== skill).join(', '))
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="skill-add">
        <input
          aria-label="Add a skill"
          value={draft}
          placeholder="Type a skill (e.g. Flutter) and press Enter"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          className="skill-add-button"
          onClick={add}
          aria-label="Add skill"
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}
