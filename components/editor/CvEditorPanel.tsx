'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  addBulletItem,
  addEntry as addCvEntry,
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
import type { CVData, CvSection, DescriptionFormat } from '@/types/cv';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Code2,
  Eye,
  EyeOff,
  FileText,
  FolderGit2,
  GraduationCap,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
  X
} from 'lucide-react';

const SECTION_META: Record<
  CvSection,
  { title: string; subtitle: string; icon: typeof UserRound }
> = {
  summary: {
    title: 'Professional Summary',
    subtitle: 'Concise overview of your background and focus',
    icon: FileText
  },
  experience: {
    title: 'Work Experience',
    subtitle: 'Roles, responsibilities, and engineering contributions',
    icon: BriefcaseBusiness
  },
  education: {
    title: 'Education',
    subtitle: 'Degrees, diplomas, and academic coursework',
    icon: GraduationCap
  },
  skills: {
    title: 'Technical Skills',
    subtitle: 'Categorised languages, frameworks, and tools',
    icon: Code2
  },
  projects: {
    title: 'Projects',
    subtitle: 'Software, mobile, web, and academic projects',
    icon: FolderGit2
  },
  certifications: {
    title: 'Certifications',
    subtitle: 'Professional certificates and credentials',
    icon: Award
  },
  leadership: {
    title: 'Leadership & Extracurricular Activities',
    subtitle: 'Clubs, volunteering, mentoring, and community roles',
    icon: Users
  },
  additional: {
    title: 'Additional Sections',
    subtitle: 'Publications, awards, languages, and references',
    icon: Layers
  }
};

const ALL_ACCORDION_IDS = [
  'personal',
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'certifications',
  'leadership',
  'additional'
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
  onLoadSample,
  onClearCv,
  onNotify,
  focusPersonalSignal
}: CvEditorPanelProps) {
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    personal: true,
    summary: true,
    experience: false,
    education: false,
    skills: false,
    projects: false,
    certifications: false,
    leadership: false,
    additional: false
  });
  const [expandedEntries, setExpandedEntries] = useState<Record<string, boolean>>({});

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

  const addEntry = <K extends EntryCollection>(key: K, item: CVData[K][number]) => {
    onUpdateField(key, addCvEntry(cv, key, item)[key]);
    setExpandedEntries((prev) => ({ ...prev, [item.id]: true }));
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

  const addBullet = <K extends DescribableCollection>(key: K, id: string) => {
    onUpdateField(key, addBulletItem(cv, key, id)[key]);
  };

  const editBullet = <K extends DescribableCollection>(
    key: K,
    id: string,
    bulletIndex: number,
    text: string
  ) => {
    onUpdateField(key, updateBulletItem(cv, key, id, bulletIndex, text)[key]);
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
    if (id === 'experience') return `${cv.experience.length}`;
    if (id === 'education') return `${cv.education.length}`;
    if (id === 'skills') return `${cv.skills.length}`;
    if (id === 'projects') return `${cv.projects.length}`;
    if (id === 'certifications') return `${cv.certifications.length}`;
    if (id === 'leadership') return `${(cv.leadership ?? []).length}`;
    const filledCount = [
      cv.additional.publications,
      cv.additional.awards,
      cv.additional.languages,
      cv.additional.references
    ].filter((val) => val.trim().length > 0).length;
    return filledCount > 0 ? `${filledCount}` : 'Optional';
  };

  const startBuildingNow = () => {
    onModeChange('editor');
    jumpToSection('personal');
    window.setTimeout(() => {
      document.querySelector<HTMLInputElement>('#edit-personal input')?.focus();
    }, 60);
  };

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
                Expand any section independently to edit your CV while watching the live A4
                preview update.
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
                Choose from three single-column ATS-friendly templates, preview multi-page A4
                output live, and export selectable PDF or editable Word documents directly in
                your browser.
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
                <ShieldCheck size={12} /> Stored locally on this device only (not synced across
                browsers or devices).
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
              1. Personal
            </button>
            {orderedSections.map((id, idx) => (
              <button
                key={id}
                type="button"
                className={`jump-pill ${expandedSections[id] ? 'active' : ''} ${
                  cv.hiddenSections.includes(id) ? 'muted' : ''
                }`}
                onClick={() => jumpToSection(id)}
              >
                {idx + 2}.{' '}
                {id === 'leadership'
                  ? 'Leadership'
                  : id === 'additional'
                    ? 'Additional'
                    : id === 'summary'
                      ? 'Summary'
                      : id === 'experience'
                        ? 'Experience'
                        : id === 'skills'
                          ? 'Skills'
                          : SECTION_META[id].title}
              </button>
            ))}
          </nav>
        </div>

        {/* 1. Personal Information */}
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
                <span className="accordion-title">1. Personal Information</span>
                <span className="accordion-subtitle">
                  Name, headline, contact details, and profile links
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
                    placeholder="e.g. Maya Chen"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">Professional title</span>
                  <input
                    {...bindProfile('title')}
                    placeholder="e.g. Software Developer | Mobile & Web"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    Email address <b className="required-mark">Required</b>
                  </span>
                  <input
                    type="email"
                    aria-invalid={Boolean(errors.email)}
                    {...bindProfile('email')}
                    placeholder="you@example.com"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">Phone number</span>
                  <input {...bindProfile('phone')} placeholder="+1 (555) 014-2086" />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">Location</span>
                  <input {...bindProfile('location')} placeholder="City, Country" />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    LinkedIn URL <small>Optional</small>
                  </span>
                  <input
                    {...bindProfile('linkedin')}
                    placeholder="linkedin.com/in/your-profile"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    GitHub URL <small>Optional</small>
                  </span>
                  <input {...bindProfile('github')} placeholder="github.com/your-handle" />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    Portfolio URL <small>Optional</small>
                  </span>
                  <input
                    {...bindProfile('portfolio')}
                    placeholder="your-portfolio.example"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-field-label">
                    Personal website <small>Optional</small>
                  </span>
                  <input {...bindProfile('website')} placeholder="yourname.dev" />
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

        {/* 2–9. Reorderable & Hideable CV Sections */}
        {orderedSections.map((id, sectionIdx) => {
          const meta = SECTION_META[id];
          const Icon = meta.icon;
          const isOpen = Boolean(expandedSections[id]);
          const isHidden = cv.hiddenSections.includes(id);
          const badge = getSectionBadge(id);

          return (
            <section
              className={`accordion-section ${isOpen ? 'is-open' : ''} ${
                isHidden ? 'is-hidden-section' : ''
              }`}
              id={`edit-${id}`}
              key={id}
            >
              <div className="accordion-header-row">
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
                    <span className="accordion-title">
                      {sectionIdx + 2}. {meta.title}
                    </span>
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
                      <span>This section is currently hidden from the CV preview and exports.</span>
                      <button type="button" onClick={() => onToggleSection(id)}>
                        Show section
                      </button>
                    </div>
                  )}

                  {id === 'summary' && (
                    <div className="editor-fields-stack">
                      <TextAreaField
                        label="Professional summary"
                        hint="2–4 concise sentences highlighting your specialization, core stack, and strengths"
                        value={cv.summary}
                        rows={6}
                        onChange={(value) => onUpdateField('summary', value.slice(0, 900))}
                        placeholder="Write a clear overview of your engineering background, core technologies, and the value you bring to software teams."
                      />
                      <div className="char-count">{cv.summary.length} / 900 characters</div>
                    </div>
                  )}

                  {id === 'experience' && (
                    <div className="repeatable-list">
                      {cv.experience.length === 0 && (
                        <EmptyState
                          icon={BriefcaseBusiness}
                          title="No work experience added yet."
                          description="Add internships, part-time, or full-time roles to highlight your engineering responsibilities and impact."
                          action="Add work experience"
                          onAdd={() =>
                            addEntry('experience', {
                              id: uid(),
                              title: '',
                              company: '',
                              employmentType: '',
                              location: '',
                              start: '',
                              end: '',
                              current: false,
                              descriptionFormat: 'bullets',
                              bullets: [''],
                              description: ''
                            })
                          }
                        />
                      )}

                      {cv.experience.map((item, idx) => {
                        const open = isEntryOpen(item.id, idx, cv.experience.length);
                        const label = item.title || item.company || `Position ${idx + 1}`;
                        const sub =
                          item.title && item.company ? item.company : item.employmentType;
                        return (
                          <EntryCard
                            key={item.id}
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
                                placeholder="e.g. Cedar Labs (Pvt) Ltd"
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
                                placeholder="City, Country or Remote"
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
                                bullets={item.bullets}
                                description={item.description}
                                bulletPlaceholder="Describe features delivered, APIs integrated, workflows improved, or team collaboration…"
                                paragraphPlaceholder="Summarise your role, responsibilities, and engineering contributions as a clear paragraph…"
                                onFormatChange={(fmt) =>
                                  changeEntryFormat('experience', item.id, fmt)
                                }
                                onAddBullet={() => addBullet('experience', item.id)}
                                onUpdateBullet={(bIdx, text) =>
                                  editBullet('experience', item.id, bIdx, text)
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
                          onClick={() =>
                            addEntry('experience', {
                              id: uid(),
                              title: '',
                              company: '',
                              employmentType: '',
                              location: '',
                              start: '',
                              end: '',
                              current: false,
                              descriptionFormat: 'bullets',
                              bullets: [''],
                              description: ''
                            })
                          }
                        >
                          Add work experience
                        </AddButton>
                      )}
                    </div>
                  )}

                  {id === 'education' && (
                    <div className="repeatable-list">
                      {cv.education.length === 0 && (
                        <EmptyState
                          icon={GraduationCap}
                          title="No education entries added yet."
                          description="Add degrees, diplomas, or academic programmes relevant to your target role."
                          action="Add education"
                          onAdd={() =>
                            addEntry('education', {
                              id: uid(),
                              degree: '',
                              institution: '',
                              location: '',
                              start: '',
                              end: '',
                              grade: '',
                              description: ''
                            })
                          }
                        />
                      )}

                      {cv.education.map((item, idx) => {
                        const open = isEntryOpen(item.id, idx, cv.education.length);
                        const label =
                          item.degree || item.institution || `Qualification ${idx + 1}`;
                        return (
                          <EntryCard
                            key={item.id}
                            index={idx}
                            count={cv.education.length}
                            title={label}
                            subtitle={item.degree && item.institution ? item.institution : ''}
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
                                placeholder="e.g. BSc (Hons) in Information Technology – Software Engineering"
                              />
                              <InputField
                                label="Institution"
                                value={item.institution}
                                onChange={(v) =>
                                  updateEntry('education', item.id, 'institution', v)
                                }
                                placeholder="University or college name"
                              />
                              <InputField
                                label="Location"
                                optional
                                value={item.location}
                                onChange={(v) =>
                                  updateEntry('education', item.id, 'location', v)
                                }
                                placeholder="City, Country"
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
                                  label="End / expected date"
                                  type="month"
                                  value={item.end}
                                  onChange={(v) =>
                                    updateEntry('education', item.id, 'end', v)
                                  }
                                />
                              </div>
                              <InputField
                                label="Grade, GPA, or honours"
                                optional
                                value={item.grade}
                                onChange={(v) =>
                                  updateEntry('education', item.id, 'grade', v)
                                }
                                placeholder="e.g. CGPA 3.7 / Dean's List"
                              />
                              <TextAreaField
                                label="Additional academic details"
                                optional
                                rows={4}
                                value={item.description}
                                onChange={(v) =>
                                  updateEntry('education', item.id, 'description', v)
                                }
                                placeholder="Relevant coursework, specialization, thesis, or academic distinction…"
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {cv.education.length > 0 && (
                        <AddButton
                          onClick={() =>
                            addEntry('education', {
                              id: uid(),
                              degree: '',
                              institution: '',
                              location: '',
                              start: '',
                              end: '',
                              grade: '',
                              description: ''
                            })
                          }
                        >
                          Add education
                        </AddButton>
                      )}
                    </div>
                  )}

                  {id === 'skills' && (
                    <div className="repeatable-list">
                      {cv.skills.length === 0 && (
                        <EmptyState
                          icon={Code2}
                          title="No skill categories added yet."
                          description="Organise your skills into clear ATS-friendly categories such as Mobile, Frontend, Backend, Databases, and Soft Skills."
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
                                placeholder="e.g. Mobile Development, Frontend, Databases, Soft Skills"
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

                  {id === 'projects' && (
                    <div className="repeatable-list">
                      {cv.projects.length === 0 && (
                        <EmptyState
                          icon={FolderGit2}
                          title="No projects added yet."
                          description="Showcase mobile, web, full-stack, or academic projects with your role, technologies, and outcomes."
                          action="Add project"
                          onAdd={() =>
                            addEntry('projects', {
                              id: uid(),
                              name: '',
                              type: '',
                              organization: '',
                              role: '',
                              dates: '',
                              descriptionFormat: 'bullets',
                              bullets: [''],
                              description: '',
                              technologies: '',
                              url: ''
                            })
                          }
                        />
                      )}

                      {cv.projects.map((item, idx) => {
                        const open = isEntryOpen(item.id, idx, cv.projects.length);
                        const label = item.name || `Project ${idx + 1}`;
                        const sub = [item.type, item.role].filter(Boolean).join(' · ');
                        return (
                          <EntryCard
                            key={item.id}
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
                              <InputField
                                label="Project title"
                                value={item.name}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'name', v)
                                }
                                placeholder="e.g. Study Planner"
                              />
                              <InputField
                                label="Project category / type"
                                value={item.type}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'type', v)
                                }
                                placeholder="e.g. Personal Project, Industry Project, Academic Project"
                              />
                              <InputField
                                label="Organization"
                                optional
                                value={item.organization ?? ''}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'organization', v)
                                }
                                placeholder="Company, university, or client (if applicable)"
                              />
                              <InputField
                                label="Start date / completion date"
                                value={item.dates}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'dates', v)
                                }
                                placeholder="e.g. Jan 2025 – Mar 2025 or 2025"
                              />
                              <InputField
                                label="GitHub URL or project URL"
                                optional
                                value={item.url}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'url', v)
                                }
                                placeholder="github.com/your-handle/project-repo"
                              />
                              <InputField
                                label="Role"
                                value={item.role}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'role', v)
                                }
                                placeholder="e.g. Mobile Developer, Full-Stack Developer"
                              />
                              <InputField
                                label="Technologies"
                                value={item.technologies}
                                onChange={(v) =>
                                  updateEntry('projects', item.id, 'technologies', v)
                                }
                                placeholder="e.g. React, TypeScript, Node.js, PostgreSQL"
                              />
                              <DescriptionEditor
                                label="Project description"
                                format={
                                  item.descriptionFormat ??
                                  ((Array.isArray(item.bullets) &&
                                    item.bullets.filter((b) => b.trim()).length > 1) ||
                                  item.description.split(/\r?\n+/).filter(Boolean)
                                    .length > 1
                                    ? 'bullets'
                                    : 'paragraph')
                                }
                                bullets={item.bullets}
                                description={item.description}
                                bulletPlaceholder="Describe a feature implemented, architectural decision, or testing outcome…"
                                paragraphPlaceholder="Describe the project objective, your role, and what you implemented in normal paragraph prose…"
                                onFormatChange={(fmt) =>
                                  changeEntryFormat('projects', item.id, fmt)
                                }
                                onAddBullet={() => addBullet('projects', item.id)}
                                onUpdateBullet={(bIdx, text) =>
                                  editBullet('projects', item.id, bIdx, text)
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
                          onClick={() =>
                            addEntry('projects', {
                              id: uid(),
                              name: '',
                              type: '',
                              organization: '',
                              role: '',
                              dates: '',
                              descriptionFormat: 'bullets',
                              bullets: [''],
                              description: '',
                              technologies: '',
                              url: ''
                            })
                          }
                        >
                          Add project
                        </AddButton>
                      )}
                    </div>
                  )}

                  {id === 'certifications' && (
                    <div className="repeatable-list">
                      {cv.certifications.length === 0 && (
                        <EmptyState
                          icon={Award}
                          title="No certifications added yet."
                          description="Add verified courses, technical credentials, and the organisations that issued them."
                          action="Add certification"
                          onAdd={() =>
                            addEntry('certifications', {
                              id: uid(),
                              name: '',
                              issuer: '',
                              date: '',
                              url: ''
                            })
                          }
                        />
                      )}

                      {cv.certifications.map((item, idx) => {
                        const open = isEntryOpen(item.id, idx, cv.certifications.length);
                        const label = item.name || `Certification ${idx + 1}`;
                        return (
                          <EntryCard
                            key={item.id}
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
                                placeholder="e.g. Cloud Fundamentals Certificate"
                              />
                              <InputField
                                label="Issuing organisation"
                                value={item.issuer}
                                onChange={(v) =>
                                  updateEntry('certifications', item.id, 'issuer', v)
                                }
                                placeholder="e.g. AWS, Coursera, University…"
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
                                value={item.url}
                                onChange={(v) =>
                                  updateEntry('certifications', item.id, 'url', v)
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
                            addEntry('certifications', {
                              id: uid(),
                              name: '',
                              issuer: '',
                              date: '',
                              url: ''
                            })
                          }
                        >
                          Add certification
                        </AddButton>
                      )}
                    </div>
                  )}

                  {id === 'leadership' && (
                    <div className="repeatable-list">
                      {(cv.leadership ?? []).length === 0 && (
                        <EmptyState
                          icon={Users}
                          title="No leadership or extracurricular entries yet."
                          description="Highlight campus clubs, committee roles, mentoring, hackathons, or community volunteering."
                          action="Add leadership role"
                          onAdd={() =>
                            addEntry('leadership', {
                              id: uid(),
                              role: '',
                              organization: '',
                              location: '',
                              start: '',
                              end: '',
                              current: false,
                              description: ''
                            })
                          }
                        />
                      )}

                      {(cv.leadership ?? []).map((item, idx) => {
                        const open = isEntryOpen(
                          item.id,
                          idx,
                          (cv.leadership ?? []).length
                        );
                        const label =
                          item.role || item.organization || `Activity ${idx + 1}`;
                        return (
                          <EntryCard
                            key={item.id}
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
                                label="Role or position"
                                value={item.role}
                                onChange={(v) =>
                                  updateEntry('leadership', item.id, 'role', v)
                                }
                                placeholder="e.g. Treasurer, Technical Lead, Volunteer Developer"
                              />
                              <InputField
                                label="Organization or community"
                                value={item.organization}
                                onChange={(v) =>
                                  updateEntry('leadership', item.id, 'organization', v)
                                }
                                placeholder="e.g. Campus Computing Society"
                              />
                              <InputField
                                label="Location"
                                optional
                                value={item.location}
                                onChange={(v) =>
                                  updateEntry('leadership', item.id, 'location', v)
                                }
                                placeholder="City, Country"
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
                                <span>Currently active in this role</span>
                              </label>
                              <TextAreaField
                                label="Contributions and highlights"
                                optional
                                rows={4}
                                value={item.description}
                                onChange={(v) =>
                                  updateEntry('leadership', item.id, 'description', v)
                                }
                                placeholder="Events organised, budgets or teams coordinated, or community outcomes…"
                              />
                            </div>
                          </EntryCard>
                        );
                      })}

                      {(cv.leadership ?? []).length > 0 && (
                        <AddButton
                          onClick={() =>
                            addEntry('leadership', {
                              id: uid(),
                              role: '',
                              organization: '',
                              location: '',
                              start: '',
                              end: '',
                              current: false,
                              description: ''
                            })
                          }
                        >
                          Add leadership role
                        </AddButton>
                      )}
                    </div>
                  )}

                  {id === 'additional' && (
                    <div className="editor-fields-stack">
                      <TextAreaField
                        label="Languages"
                        optional
                        rows={3}
                        value={cv.additional.languages}
                        onChange={(v) =>
                          onUpdateField('additional', { ...cv.additional, languages: v })
                        }
                        placeholder="e.g. English (Fluent), Mandarin (Conversational)"
                      />
                      <TextAreaField
                        label="Awards & achievements"
                        optional
                        rows={3}
                        value={cv.additional.awards}
                        onChange={(v) =>
                          onUpdateField('additional', { ...cv.additional, awards: v })
                        }
                        placeholder="Hackathon placements, scholarships, or professional recognition…"
                      />
                      <TextAreaField
                        label="Publications"
                        optional
                        rows={3}
                        value={cv.additional.publications}
                        onChange={(v) =>
                          onUpdateField('additional', {
                            ...cv.additional,
                            publications: v
                          })
                        }
                        placeholder="Articles, conference papers, or technical talks…"
                      />
                      <TextAreaField
                        label="References"
                        optional
                        rows={4}
                        value={cv.additional.references}
                        onChange={(v) =>
                          onUpdateField('additional', {
                            ...cv.additional,
                            references: v
                          })
                        }
                        placeholder='Enter referee names, titles, and contact details, or "Available upon request".'
                      />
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

function InputField({
  label,
  value,
  onChange,
  placeholder = '',
  type = 'text',
  optional = false,
  disabled = false
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  optional?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className={`editor-field ${disabled ? 'is-disabled' : ''}`}>
      <span className="editor-field-label">
        {label} {optional && <small>Optional</small>}
      </span>
      <input
        type={type}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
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
    <div className={`repeatable-entry-card ${open ? 'is-open' : ''}`}>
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
          placeholder="Type a skill (e.g. TypeScript) and press Enter"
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
