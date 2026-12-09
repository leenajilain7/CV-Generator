'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BriefcaseBusiness,
  Check,
  Code2,
  FileCheck2,
  FileText,
  HelpCircle,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
  X
} from 'lucide-react';
import type { CVData } from '@/types/cv';
import {
  applyApprovedSkill,
  applyEducationDescription,
  applyExperienceDescription,
  applyGrammarImprovement,
  applyJobMatchContentSuggestion,
  applyProjectImprovement,
  applySingleExperienceBullet,
  applySummarySuggestion,
  buildJobMatchSnapshot,
  buildSkillsPayload,
  buildSummaryPayload,
  type GrammarTargetKey
} from '@/lib/ai/applySuggestions';
import {
  fetchImproveSuggestions,
  fetchJobMatchAnalysis,
  fetchSkillsSuggestions,
  fetchSummarySuggestions
} from '@/lib/ai/client';
import type {
  ImproveResponse,
  JobMatchResponse,
  SkillsResponse,
  SummaryResponse
} from '@/lib/ai/schemas';

export type AiTabId = 'summary' | 'improve' | 'skills' | 'grammar' | 'job-match';

export type AiLaunchContext = {
  tab: AiTabId;
  entryType?: 'experience' | 'project' | 'education';
  entryId?: string;
  grammarField?: GrammarTargetKey;
};

type AiAssistantDialogProps = {
  cv: CVData;
  initialContext?: AiLaunchContext;
  onUpdateCv: (nextCv: CVData, feedbackMessage: string) => void;
  onClose: () => void;
};

const GRAMMAR_TARGETS: { key: GrammarTargetKey; label: string }[] = [
  { key: 'summary', label: 'Professional summary' },
  { key: 'additional.leadership', label: 'Leadership & activities' },
  { key: 'additional.publications', label: 'Publications' },
  { key: 'additional.awards', label: 'Awards & achievements' },
  { key: 'additional.languages', label: 'Languages' },
  { key: 'additional.references', label: 'References' }
];

function readGrammarFieldText(cv: CVData, key: GrammarTargetKey): string {
  if (key === 'summary') return cv.summary;
  const sub = key.slice('additional.'.length) as keyof CVData['additional'];
  return cv.additional[sub] ?? '';
}

export function AiAssistantDialog({
  cv,
  initialContext,
  onUpdateCv,
  onClose
}: AiAssistantDialogProps) {
  const [activeTab, setActiveTab] = useState<AiTabId>(initialContext?.tab ?? 'summary');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // 1. Summary tab state
  const [targetJobTitle, setTargetJobTitle] = useState(cv.personal.title);
  const [yearsOfExperience, setYearsOfExperience] = useState('');
  const [summaryInstructions, setSummaryInstructions] = useState('');
  const [summaryResult, setSummaryResult] = useState<SummaryResponse | null>(null);
  const [selectedVariationId, setSelectedVariationId] = useState<
    'concise' | 'technical' | 'achievement'
  >('concise');
  const [summaryDraft, setSummaryDraft] = useState('');

  // 2. Improve Entry tab state
  const allEntries = useMemo(() => {
    const items: Array<{
      compositeKey: string;
      type: 'experience' | 'project' | 'education';
      id: string;
      label: string;
      description: string;
    }> = [];
    cv.experience.forEach((exp, i) => {
      items.push({
        compositeKey: `experience:${exp.id}`,
        type: 'experience',
        id: exp.id,
        label: `Work: ${exp.title || exp.company || `Position ${i + 1}`}${
          exp.company && exp.title ? ` — ${exp.company}` : ''
        }`,
        description: exp.description
      });
    });
    cv.projects.forEach((proj, i) => {
      items.push({
        compositeKey: `project:${proj.id}`,
        type: 'project',
        id: proj.id,
        label: `Project: ${proj.name || `Project ${i + 1}`}`,
        description: proj.description
      });
    });
    cv.education.forEach((edu, i) => {
      items.push({
        compositeKey: `education:${edu.id}`,
        type: 'education',
        id: edu.id,
        label: `Education: ${edu.degree || edu.institution || `Qualification ${i + 1}`}`,
        description: edu.description
      });
    });
    return items;
  }, [cv.experience, cv.projects, cv.education]);

  const defaultCompositeKey = useMemo(() => {
    if (initialContext?.entryType && initialContext?.entryId) {
      const target = `${initialContext.entryType}:${initialContext.entryId}`;
      if (allEntries.some((item) => item.compositeKey === target)) return target;
    }
    return allEntries[0]?.compositeKey ?? '';
  }, [allEntries, initialContext]);

  const [selectedEntryKey, setSelectedEntryKey] = useState(defaultCompositeKey);
  const [experienceMode, setExperienceMode] = useState<'bullets' | 'polish' | 'grammar'>(
    'bullets'
  );
  const [improveInstructions, setImproveInstructions] = useState('');
  const [improveResult, setImproveResult] = useState<ImproveResponse | null>(null);
  const [improveDraftText, setImproveDraftText] = useState('');
  const [editableBullets, setEditableBullets] = useState<
    Array<{ id: string; original: string; suggested: string; rationale: string; accepted?: boolean }>
  >([]);
  const [applySuggestedTech, setApplySuggestedTech] = useState(true);

  // 3. Skills tab state
  const [skillsJobTitle, setSkillsJobTitle] = useState(cv.personal.title);
  const [skillsResult, setSkillsResult] = useState<SkillsResponse | null>(null);
  const [dismissedSkills, setDismissedSkills] = useState<Record<string, boolean>>({});

  // 4. Grammar tab state
  const [grammarField, setGrammarField] = useState<GrammarTargetKey>(
    initialContext?.grammarField ?? 'summary'
  );
  const [grammarFocus, setGrammarFocus] = useState<'grammar' | 'clarity' | 'concise'>('grammar');
  const [grammarResult, setGrammarResult] = useState<ImproveResponse | null>(null);
  const [grammarDraft, setGrammarDraft] = useState('');

  // 5. Job Match tab state
  const [jobDescription, setJobDescription] = useState('');
  const [jobMatchResult, setJobMatchResult] = useState<JobMatchResponse | null>(null);
  const [jobSuggestionDrafts, setJobSuggestionDrafts] = useState<Record<string, string>>({});
  const [dismissedJobSuggestions, setDismissedJobSuggestions] = useState<Record<string, boolean>>(
    {}
  );
  const [confirmedMissingSkills, setConfirmedMissingSkills] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loading, onClose]);

  useEffect(() => {
    if (!allEntries.some((item) => item.compositeKey === selectedEntryKey)) {
      setSelectedEntryKey(allEntries[0]?.compositeKey ?? '');
    }
  }, [allEntries, selectedEntryKey]);

  const selectedEntry = useMemo(
    () => allEntries.find((item) => item.compositeKey === selectedEntryKey) ?? null,
    [allEntries, selectedEntryKey]
  );

  const existingSkillSet = useMemo(() => {
    const set = new Set<string>();
    for (const group of cv.skills) {
      group.skills
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .forEach((s) => set.add(s));
    }
    return set;
  }, [cv.skills]);

  const switchTab = (nextTab: AiTabId) => {
    if (loading) return;
    setActiveTab(nextTab);
    setErrorMessage('');
    setStatusMessage('');
  };

  // Action handlers
  const handleGenerateSummary = async () => {
    if (loading) return;
    setLoading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const payload = buildSummaryPayload(cv, {
        targetJobTitle,
        yearsOfExperience,
        additionalInstructions: summaryInstructions
      });
      const res = await fetchSummarySuggestions(payload);
      setSummaryResult(res);
      setSelectedVariationId('concise');
      const first = res.variations.find((v) => v.id === 'concise') ?? res.variations[0];
      setSummaryDraft(first?.summary ?? '');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to generate summary suggestions.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSelectVariation = (id: 'concise' | 'technical' | 'achievement') => {
    setSelectedVariationId(id);
    const found = summaryResult?.variations.find((v) => v.id === id);
    if (found) {
      setSummaryDraft(found.summary);
    }
  };

  const handleAcceptSummary = () => {
    const trimmed = summaryDraft.trim();
    if (!trimmed) return;
    const next = applySummarySuggestion(cv, trimmed);
    onUpdateCv(next, 'Professional summary updated');
    setSummaryResult(null);
    setStatusMessage('Approved summary applied to your CV.');
  };

  const handleImproveEntry = async () => {
    if (loading || !selectedEntry) return;
    setLoading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      if (selectedEntry.type === 'experience') {
        const exp = cv.experience.find((item) => item.id === selectedEntry.id);
        if (!exp) throw new Error('Selected work experience entry was not found.');
        const res = await fetchImproveSuggestions({
          target: 'experience',
          entryId: exp.id,
          jobTitle: exp.title,
          company: exp.company,
          employmentType: exp.employmentType,
          description: exp.description,
          mode: experienceMode,
          additionalInstructions: improveInstructions
        });
        setImproveResult(res);
        setImproveDraftText(res.improvedText);
        setEditableBullets(
          res.bullets.map((b) => ({
            id: b.id,
            original: b.original ?? '',
            suggested: b.suggested,
            rationale: b.rationale ?? ''
          }))
        );
      } else if (selectedEntry.type === 'project') {
        const proj = cv.projects.find((item) => item.id === selectedEntry.id);
        if (!proj) throw new Error('Selected project entry was not found.');
        const res = await fetchImproveSuggestions({
          target: 'project',
          entryId: proj.id,
          name: proj.name,
          projectType: proj.type,
          role: proj.role,
          technologies: proj.technologies,
          description: proj.description,
          additionalInstructions: improveInstructions
        });
        setImproveResult(res);
        setImproveDraftText(res.improvedText);
        setEditableBullets(
          res.bullets.map((b) => ({
            id: b.id,
            original: b.original ?? '',
            suggested: b.suggested,
            rationale: b.rationale ?? ''
          }))
        );
      } else {
        const edu = cv.education.find((item) => item.id === selectedEntry.id);
        if (!edu) throw new Error('Selected education entry was not found.');
        const res = await fetchImproveSuggestions({
          target: 'education',
          entryId: edu.id,
          degree: edu.degree,
          institution: edu.institution,
          grade: edu.grade,
          description: edu.description,
          additionalInstructions: improveInstructions
        });
        setImproveResult(res);
        setImproveDraftText(res.improvedText);
        setEditableBullets([]);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to improve the selected entry.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptSingleBullet = (bulletId: string) => {
    if (!selectedEntry || selectedEntry.type !== 'experience') return;
    const target = editableBullets.find((b) => b.id === bulletId);
    if (!target || !target.suggested.trim()) return;
    const next = applySingleExperienceBullet(
      cv,
      selectedEntry.id,
      target.suggested,
      target.original
    );
    onUpdateCv(next, 'Bullet point applied to work experience');
    setEditableBullets((prev) =>
      prev.map((b) => (b.id === bulletId ? { ...b, accepted: true } : b))
    );
    setStatusMessage('Bullet applied to your CV.');
  };

  const handleRejectSingleBullet = (bulletId: string) => {
    setEditableBullets((prev) => {
      const remaining = prev.filter((b) => b.id !== bulletId);
      setImproveDraftText(remaining.map((b) => b.suggested).join('\n'));
      return remaining;
    });
  };

  const handleAcceptAllEntryChanges = () => {
    if (!selectedEntry) return;
    const finalText =
      selectedEntry.type === 'experience' && editableBullets.length > 0
        ? editableBullets
            .map((b) => b.suggested.trim())
            .filter(Boolean)
            .join('\n')
        : improveDraftText.trim();
    if (!finalText) return;

    if (selectedEntry.type === 'experience') {
      const next = applyExperienceDescription(cv, selectedEntry.id, finalText);
      onUpdateCv(next, 'Work experience description updated');
    } else if (selectedEntry.type === 'project') {
      const techToApply =
        applySuggestedTech && improveResult?.suggestedTechnologies
          ? improveResult.suggestedTechnologies
          : undefined;
      const next = applyProjectImprovement(cv, selectedEntry.id, finalText, techToApply);
      onUpdateCv(next, 'Project description updated');
    } else {
      const next = applyEducationDescription(cv, selectedEntry.id, finalText);
      onUpdateCv(next, 'Education details updated');
    }

    setImproveResult(null);
    setEditableBullets([]);
    setStatusMessage('Approved improvement applied to your CV.');
  };

  const handleSuggestSkills = async () => {
    if (loading) return;
    setLoading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const payload = buildSkillsPayload(cv, skillsJobTitle);
      const res = await fetchSkillsSuggestions(payload);
      setSkillsResult(res);
      setDismissedSkills({});
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to generate skill suggestions.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleApproveSkill = (category: string, skill: string) => {
    const next = applyApprovedSkill(cv, category, skill);
    onUpdateCv(next, `Added "${skill}" to ${category}`);
    setStatusMessage(`Added "${skill}" under ${category}.`);
  };

  const handleCheckGrammar = async () => {
    if (loading) return;
    const currentText = readGrammarFieldText(cv, grammarField);
    const label =
      GRAMMAR_TARGETS.find((t) => t.key === grammarField)?.label ?? 'CV text';
    setLoading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await fetchImproveSuggestions({
        target: 'grammar',
        sectionKey: grammarField,
        sectionLabel: label,
        text: currentText,
        focus: grammarFocus
      });
      setGrammarResult(res);
      setGrammarDraft(res.improvedText);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to run grammar and writing check.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptGrammar = () => {
    const trimmed = grammarDraft.trim();
    if (!trimmed) return;
    const next = applyGrammarImprovement(cv, grammarField, trimmed);
    const label =
      GRAMMAR_TARGETS.find((t) => t.key === grammarField)?.label ?? 'Section';
    onUpdateCv(next, `${label} updated`);
    setGrammarResult(null);
    setStatusMessage(`Approved writing improvements applied to ${label}.`);
  };

  const handleAnalyzeJob = async () => {
    if (loading) return;
    setLoading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await fetchJobMatchAnalysis({
        jobDescription,
        cv: buildJobMatchSnapshot(cv)
      });
      setJobMatchResult(res);
      const drafts: Record<string, string> = {};
      res.contentSuggestions.forEach((item) => {
        drafts[item.id] = item.suggestedText;
      });
      setJobSuggestionDrafts(drafts);
      setDismissedJobSuggestions({});
      setConfirmedMissingSkills({});
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to compare job description.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptJobSuggestion = (
    suggestion: JobMatchResponse['contentSuggestions'][number]
  ) => {
    const draft = jobSuggestionDrafts[suggestion.id] ?? suggestion.suggestedText;
    const next = applyJobMatchContentSuggestion(cv, suggestion, draft);
    onUpdateCv(next, `Applied tailored suggestion to ${suggestion.targetLabel}`);
    setDismissedJobSuggestions((prev) => ({ ...prev, [suggestion.id]: true }));
    setStatusMessage(`Updated ${suggestion.targetLabel} in your CV.`);
  };

  const currentGrammarOriginal = readGrammarFieldText(cv, grammarField);

  return (
    <div
      className="custom-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <section
        className="custom-dialog ai-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-assistant-title"
      >
        <header className="dialog-header ai-dialog-header">
          <div>
            <span className="eyebrow">AI WRITING ASSISTANT</span>
            <h2 id="ai-assistant-title">Strengthen your CV content</h2>
            <p>
              Improve clarity, action verbs, and ATS phrasing using only your real experience. You
              review and approve every change before it updates your CV.
            </p>
          </div>
          <button
            className="dialog-close"
            onClick={onClose}
            disabled={loading}
            aria-label="Close AI Writing Assistant"
          >
            <X size={18} />
          </button>
        </header>

        <div className="ai-privacy-banner" role="note">
          <ShieldCheck size={15} />
          <span>
            <strong>Privacy &amp; control:</strong> Only the text needed for the selected AI action
            (never your full name, email, or phone number) is sent to OpenAI via ClearCV&rsquo;s
            server. Nothing is changed automatically.
          </span>
        </div>

        <nav className="ai-tabs" role="tablist" aria-label="AI Assistant capabilities">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            className={`ai-tab ${activeTab === 'summary' ? 'active' : ''}`}
            onClick={() => switchTab('summary')}
          >
            <FileText size={14} /> Summary
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'improve'}
            className={`ai-tab ${activeTab === 'improve' ? 'active' : ''}`}
            onClick={() => switchTab('improve')}
          >
            <BriefcaseBusiness size={14} /> Improve Entry
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'skills'}
            className={`ai-tab ${activeTab === 'skills' ? 'active' : ''}`}
            onClick={() => switchTab('skills')}
          >
            <Code2 size={14} /> Suggest Skills
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'grammar'}
            className={`ai-tab ${activeTab === 'grammar' ? 'active' : ''}`}
            onClick={() => switchTab('grammar')}
          >
            <FileCheck2 size={14} /> Grammar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'job-match'}
            className={`ai-tab ${activeTab === 'job-match' ? 'active' : ''}`}
            onClick={() => switchTab('job-match')}
          >
            <Target size={14} /> Tailor to Job
          </button>
        </nav>

        {errorMessage && (
          <div className="export-alert export-alert-error ai-alert" role="alert">
            <AlertCircle size={16} />
            <span>{errorMessage}</span>
          </div>
        )}

        {statusMessage && !errorMessage && (
          <div
            className="export-alert export-alert-success ai-alert"
            role="status"
            aria-live="polite"
          >
            <Check size={16} />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="ai-body">
          {/* TAB 1: SUMMARY */}
          {activeTab === 'summary' && (
            <div className="ai-pane">
              <div className="ai-context-box">
                <span className="ai-box-label">Current professional summary</span>
                <p className="ai-original-preview">
                  {cv.summary.trim() || 'No professional summary written yet.'}
                </p>
              </div>

              <div className="form-grid ai-form-grid">
                <label className="field">
                  <span>Target job title</span>
                  <input
                    type="text"
                    value={targetJobTitle}
                    onChange={(e) => setTargetJobTitle(e.target.value)}
                    placeholder="e.g. Software Developer"
                  />
                </label>
                <label className="field">
                  <span>
                    Years of experience <small>Optional</small>
                  </span>
                  <input
                    type="text"
                    value={yearsOfExperience}
                    onChange={(e) => setYearsOfExperience(e.target.value)}
                    placeholder="e.g. 2+ years"
                  />
                </label>
                <label className="field wide">
                  <span>
                    Additional focus <small>Optional</small>
                  </span>
                  <input
                    type="text"
                    value={summaryInstructions}
                    onChange={(e) => setSummaryInstructions(e.target.value)}
                    placeholder="e.g. Emphasise TypeScript, backend APIs, and testing"
                  />
                </label>
              </div>

              <button
                type="button"
                className="ai-primary-btn"
                disabled={loading}
                onClick={handleGenerateSummary}
              >
                {loading ? (
                  <>
                    <Loader2 size={15} className="spin-icon" /> Generating 3 summary variations…
                  </>
                ) : (
                  <>
                    <Sparkles size={15} /> Generate Summary Variations
                  </>
                )}
              </button>

              {summaryResult && (
                <div className="ai-results">
                  <span className="ai-section-heading">Choose a variation to review &amp; edit</span>
                  <div className="ai-variation-cards">
                    {summaryResult.variations.map((variation) => {
                      const active = selectedVariationId === variation.id;
                      return (
                        <button
                          key={variation.id}
                          type="button"
                          className={`ai-variation-card ${active ? 'selected' : ''}`}
                          onClick={() => handleSelectVariation(variation.id)}
                        >
                          <div className="ai-variation-top">
                            <strong>{variation.label}</strong>
                            {active && <Check size={14} />}
                          </div>
                          <p>{variation.summary}</p>
                        </button>
                      );
                    })}
                  </div>

                  {summaryResult.clarificationQuestions.length > 0 && (
                    <div className="ai-questions-box">
                      <div className="ai-questions-head">
                        <HelpCircle size={14} />
                        <strong>Optional details you could clarify</strong>
                      </div>
                      <ul>
                        {summaryResult.clarificationQuestions.map((q, idx) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="ai-comparison-grid">
                    <div className="ai-compare-col">
                      <span className="ai-box-label">Original summary</span>
                      <div className="ai-readonly-card">
                        {cv.summary.trim() || 'Empty (new summary will be added)'}
                      </div>
                    </div>
                    <div className="ai-compare-col">
                      <span className="ai-box-label">Suggested summary (editable)</span>
                      <textarea
                        aria-label="Edit suggested professional summary"
                        className="ai-edit-textarea"
                        rows={5}
                        value={summaryDraft}
                        onChange={(e) => setSummaryDraft(e.target.value.slice(0, 600))}
                      />
                      <div className="char-count">{summaryDraft.length} / 600 characters</div>
                    </div>
                  </div>

                  <div className="ai-decision-bar">
                    <button
                      type="button"
                      className="ai-reject-btn"
                      onClick={() => {
                        setSummaryResult(null);
                        setStatusMessage('Suggestion discarded. Your CV was not changed.');
                      }}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="ai-accept-btn"
                      disabled={!summaryDraft.trim()}
                      onClick={handleAcceptSummary}
                    >
                      <Check size={14} /> Accept &amp; update summary
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: IMPROVE ENTRY (EXPERIENCE, PROJECT, EDUCATION) */}
          {activeTab === 'improve' && (
            <div className="ai-pane">
              {allEntries.length === 0 ? (
                <div className="ai-empty-box">
                  Add at least one Work Experience, Project, or Education entry in the editor first
                  to improve its description with AI.
                </div>
              ) : (
                <>
                  <div className="form-grid ai-form-grid">
                    <label className="field wide">
                      <span>Select entry to improve</span>
                      <select
                        className="ai-select"
                        value={selectedEntryKey}
                        onChange={(e) => {
                          setSelectedEntryKey(e.target.value);
                          setImproveResult(null);
                          setEditableBullets([]);
                        }}
                      >
                        {allEntries.map((item) => (
                          <option key={item.compositeKey} value={item.compositeKey}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    {selectedEntry?.type === 'experience' && (
                      <div className="field wide">
                        <span>Improvement style</span>
                        <div className="ai-pill-row">
                          {(
                            [
                              ['bullets', 'Achievement bullets'],
                              ['polish', 'Polish clarity'],
                              ['grammar', 'Fix grammar only']
                            ] as const
                          ).map(([id, label]) => (
                            <button
                              key={id}
                              type="button"
                              className={`ai-mode-pill ${experienceMode === id ? 'selected' : ''}`}
                              onClick={() => setExperienceMode(id)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <label className="field wide">
                      <span>
                        Additional guidance <small>Optional</small>
                      </span>
                      <input
                        type="text"
                        value={improveInstructions}
                        onChange={(e) => setImproveInstructions(e.target.value)}
                        placeholder="e.g. Focus on backend reliability and automated testing"
                      />
                    </label>
                  </div>

                  {selectedEntry && (
                    <div className="ai-context-box">
                      <span className="ai-box-label">Current entry description</span>
                      <p className="ai-original-preview">
                        {selectedEntry.description.trim() ||
                          'No description written yet — add a rough draft in the editor first.'}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    className="ai-primary-btn"
                    disabled={loading || !selectedEntry}
                    onClick={handleImproveEntry}
                  >
                    {loading ? (
                      <>
                        <Loader2 size={15} className="spin-icon" /> Improving description…
                      </>
                    ) : (
                      <>
                        <Sparkles size={15} /> Improve Description
                      </>
                    )}
                  </button>

                  {improveResult && selectedEntry && (
                    <div className="ai-results">
                      <div className="ai-summary-note">{improveResult.changesSummary}</div>

                      {selectedEntry.type === 'experience' && editableBullets.length > 0 ? (
                        <div className="ai-bullets-review">
                          <span className="ai-section-heading">
                            Review, edit, or accept individual bullet points
                          </span>
                          {editableBullets.map((bullet, idx) => (
                            <div key={bullet.id} className="ai-bullet-card">
                              {bullet.original && (
                                <div className="ai-bullet-original">
                                  <span>Original:</span> {bullet.original}
                                </div>
                              )}
                              <textarea
                                aria-label={`Suggested bullet ${idx + 1}`}
                                className="ai-edit-textarea compact"
                                rows={2}
                                value={bullet.suggested}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditableBullets((prev) => {
                                    const next = prev.map((b) =>
                                      b.id === bullet.id ? { ...b, suggested: val } : b
                                    );
                                    setImproveDraftText(next.map((b) => b.suggested).join('\n'));
                                    return next;
                                  });
                                }}
                              />
                              <div className="ai-bullet-footer">
                                <small>{bullet.rationale}</small>
                                <div className="ai-bullet-actions">
                                  <button
                                    type="button"
                                    className="ai-mini-reject"
                                    onClick={() => handleRejectSingleBullet(bullet.id)}
                                  >
                                    Reject
                                  </button>
                                  <button
                                    type="button"
                                    className="ai-mini-accept"
                                    disabled={!bullet.suggested.trim()}
                                    onClick={() => handleAcceptSingleBullet(bullet.id)}
                                  >
                                    {bullet.accepted ? 'Applied ✓' : 'Accept bullet'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="ai-comparison-grid">
                          <div className="ai-compare-col">
                            <span className="ai-box-label">Original description</span>
                            <div className="ai-readonly-card">{selectedEntry.description}</div>
                          </div>
                          <div className="ai-compare-col">
                            <span className="ai-box-label">Suggested version (editable)</span>
                            <textarea
                              aria-label="Edit suggested entry description"
                              className="ai-edit-textarea"
                              rows={5}
                              value={improveDraftText}
                              onChange={(e) => setImproveDraftText(e.target.value)}
                            />
                          </div>
                        </div>
                      )}

                      {selectedEntry.type === 'project' &&
                        Boolean(improveResult.suggestedTechnologies) && (
                          <label className="export-checkbox-label ai-tech-check">
                            <input
                              type="checkbox"
                              checked={applySuggestedTech}
                              onChange={(e) => setApplySuggestedTech(e.target.checked)}
                            />
                            <span>
                              <strong>
                                Format technologies as: {improveResult.suggestedTechnologies}
                              </strong>
                              <small>Uses only technologies you already listed.</small>
                            </span>
                          </label>
                        )}

                      {improveResult.clarificationQuestions.length > 0 && (
                        <div className="ai-questions-box">
                          <div className="ai-questions-head">
                            <HelpCircle size={14} />
                            <strong>Questions to help add measurable evidence</strong>
                          </div>
                          <ul>
                            {improveResult.clarificationQuestions.map((q, idx) => (
                              <li key={idx}>{q}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="ai-decision-bar">
                        <button
                          type="button"
                          className="ai-reject-btn"
                          onClick={() => {
                            setImproveResult(null);
                            setEditableBullets([]);
                            setStatusMessage('Suggestions rejected. Your CV was not changed.');
                          }}
                        >
                          Reject all
                        </button>
                        <button
                          type="button"
                          className="ai-accept-btn"
                          onClick={handleAcceptAllEntryChanges}
                        >
                          <Check size={14} />{' '}
                          {selectedEntry.type === 'experience' && editableBullets.length > 0
                            ? 'Accept all bullets'
                            : 'Accept & update entry'}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 3: SKILLS SUGGESTIONS */}
          {activeTab === 'skills' && (
            <div className="ai-pane">
              <div className="form-grid ai-form-grid">
                <label className="field wide">
                  <span>
                    Target job title <small>Optional context</small>
                  </span>
                  <input
                    type="text"
                    value={skillsJobTitle}
                    onChange={(e) => setSkillsJobTitle(e.target.value)}
                    placeholder="e.g. Full-Stack Software Developer"
                  />
                </label>
              </div>

              <button
                type="button"
                className="ai-primary-btn"
                disabled={loading}
                onClick={handleSuggestSkills}
              >
                {loading ? (
                  <>
                    <Loader2 size={15} className="spin-icon" /> Analysing your experience &amp;
                    projects…
                  </>
                ) : (
                  <>
                    <Sparkles size={15} /> Suggest Relevant Skills
                  </>
                )}
              </button>

              {skillsResult && (
                <div className="ai-results">
                  {skillsResult.alreadyPresent.length > 0 && (
                    <div className="ai-context-box">
                      <span className="ai-box-label">
                        Skills already present ({skillsResult.alreadyPresent.length})
                      </span>
                      <div className="ai-tag-list">
                        {skillsResult.alreadyPresent.map((skill) => (
                          <span key={skill} className="ai-tag muted">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {skillsResult.categories.length === 0 ? (
                    <div className="ai-empty-box">
                      Your Skills section already covers the technologies evidenced in your CV
                      entries.
                    </div>
                  ) : (
                    skillsResult.categories.map((group) => {
                      const visibleItems = group.suggestions.filter(
                        (s) => !dismissedSkills[`${group.category}:${s.skill}`]
                      );
                      if (visibleItems.length === 0) return null;
                      return (
                        <div key={group.category} className="ai-skill-group">
                          <h3>{group.category}</h3>
                          <div className="ai-skill-cards">
                            {visibleItems.map((item) => {
                              const alreadyAdded = existingSkillSet.has(
                                item.skill.trim().toLowerCase()
                              );
                              return (
                                <div key={item.skill} className="ai-skill-card">
                                  <div className="ai-skill-info">
                                    <strong>{item.skill}</strong>
                                    <p>{item.reason}</p>
                                    <small>Evidence: {item.sourceEvidence}</small>
                                  </div>
                                  <div className="ai-skill-actions">
                                    {alreadyAdded ? (
                                      <span className="ai-added-pill">
                                        <Check size={13} /> Added
                                      </span>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          className="ai-mini-reject"
                                          onClick={() =>
                                            setDismissedSkills((prev) => ({
                                              ...prev,
                                              [`${group.category}:${item.skill}`]: true
                                            }))
                                          }
                                        >
                                          Dismiss
                                        </button>
                                        <button
                                          type="button"
                                          className="ai-mini-accept"
                                          onClick={() =>
                                            handleApproveSkill(group.category, item.skill)
                                          }
                                        >
                                          <Plus size={13} /> Add skill
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: GRAMMAR & WRITING */}
          {activeTab === 'grammar' && (
            <div className="ai-pane">
              <div className="form-grid ai-form-grid">
                <label className="field wide">
                  <span>Select text section</span>
                  <select
                    className="ai-select"
                    value={grammarField}
                    onChange={(e) => {
                      setGrammarField(e.target.value as GrammarTargetKey);
                      setGrammarResult(null);
                    }}
                  >
                    {GRAMMAR_TARGETS.map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="field wide">
                  <span>Writing focus</span>
                  <div className="ai-pill-row">
                    {(
                      [
                        ['grammar', 'Grammar & spelling'],
                        ['clarity', 'Clarity & tone'],
                        ['concise', 'Concise phrasing']
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`ai-mode-pill ${grammarFocus === id ? 'selected' : ''}`}
                        onClick={() => setGrammarFocus(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="ai-context-box">
                <span className="ai-box-label">Current text</span>
                <p className="ai-original-preview">
                  {currentGrammarOriginal.trim() ||
                    'This field is currently empty. Add text in the editor first.'}
                </p>
              </div>

              <button
                type="button"
                className="ai-primary-btn"
                disabled={loading}
                onClick={handleCheckGrammar}
              >
                {loading ? (
                  <>
                    <Loader2 size={15} className="spin-icon" /> Checking grammar &amp; clarity…
                  </>
                ) : (
                  <>
                    <Sparkles size={15} /> Check Grammar &amp; Improve Writing
                  </>
                )}
              </button>

              {grammarResult && (
                <div className="ai-results">
                  <div className="ai-summary-note">{grammarResult.changesSummary}</div>

                  <div className="ai-comparison-grid">
                    <div className="ai-compare-col">
                      <span className="ai-box-label">Original text</span>
                      <div className="ai-readonly-card">{currentGrammarOriginal}</div>
                    </div>
                    <div className="ai-compare-col">
                      <span className="ai-box-label">Improved text (editable)</span>
                      <textarea
                        aria-label="Edit grammar-improved text"
                        className="ai-edit-textarea"
                        rows={5}
                        value={grammarDraft}
                        onChange={(e) => setGrammarDraft(e.target.value)}
                      />
                    </div>
                  </div>

                  {grammarResult.corrections.length > 0 && (
                    <div className="ai-corrections-list">
                      <span className="ai-box-label">Key refinements</span>
                      <ul>
                        {grammarResult.corrections.map((c, idx) => (
                          <li key={idx}>
                            <del>{c.original}</del> → <strong>{c.corrected}</strong> — {c.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="ai-decision-bar">
                    <button
                      type="button"
                      className="ai-reject-btn"
                      onClick={() => {
                        setGrammarResult(null);
                        setStatusMessage('Changes discarded. Your CV was not modified.');
                      }}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="ai-accept-btn"
                      disabled={!grammarDraft.trim()}
                      onClick={handleAcceptGrammar}
                    >
                      <Check size={14} /> Accept changes
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: JOB DESCRIPTION TAILORING */}
          {activeTab === 'job-match' && (
            <div className="ai-pane">
              <label className="field">
                <span>Paste target job description</span>
                <textarea
                  rows={5}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value.slice(0, 8000))}
                  placeholder="Paste the job posting responsibilities, required skills, and qualifications here…"
                />
              </label>
              <div className="char-count">{jobDescription.length} / 8,000 characters</div>

              <button
                type="button"
                className="ai-primary-btn"
                disabled={loading}
                onClick={handleAnalyzeJob}
              >
                {loading ? (
                  <>
                    <Loader2 size={15} className="spin-icon" /> Comparing job description with your
                    CV…
                  </>
                ) : (
                  <>
                    <Target size={15} /> Analyse &amp; Suggest Tailoring
                  </>
                )}
              </button>

              {jobMatchResult && (
                <div className="ai-results">
                  <div className="ai-summary-note">
                    <strong>Target role:</strong> {jobMatchResult.analyzedRole.jobTitle}
                  </div>

                  <div className="ai-job-grid">
                    <div className="ai-context-box">
                      <span className="ai-box-label">
                        1. Matching skills in your CV ({jobMatchResult.matchingSkills.length})
                      </span>
                      <div className="ai-tag-list">
                        {jobMatchResult.matchingSkills.length === 0 ? (
                          <span className="ai-muted-text">No direct skill matches detected yet.</span>
                        ) : (
                          jobMatchResult.matchingSkills.map((skill) => (
                            <span key={skill} className="ai-tag match">
                              {skill}
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="ai-context-box">
                      <span className="ai-box-label">2. Relevant experience already present</span>
                      {jobMatchResult.relevantExperience.length === 0 ? (
                        <p className="ai-muted-text">No matching experience entries highlighted.</p>
                      ) : (
                        <ul className="ai-compact-list">
                          {jobMatchResult.relevantExperience.map((item, idx) => (
                            <li key={idx}>
                              <strong>{item.entryTitle}:</strong> {item.relevance}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {jobMatchResult.missingKeywords.length > 0 && (
                    <div className="ai-context-box">
                      <span className="ai-box-label">
                        3. Keywords in job description missing from your CV
                      </span>
                      <p className="ai-muted-text">
                        Missing keywords are never added automatically. Confirm only skills you
                        genuinely have experience with:
                      </p>
                      <div className="ai-missing-list">
                        {jobMatchResult.missingKeywords.map((mk) => {
                          const alreadyInCv = existingSkillSet.has(
                            mk.keyword.trim().toLowerCase()
                          );
                          const confirmed = Boolean(confirmedMissingSkills[mk.keyword]);
                          return (
                            <div key={mk.keyword} className="ai-missing-item">
                              <div>
                                <div className="ai-missing-head">
                                  <strong>{mk.keyword}</strong>
                                  <span className={`ai-badge ${mk.importance}`}>
                                    {mk.importance}
                                  </span>
                                </div>
                                <small>{mk.note}</small>
                              </div>
                              <div className="ai-missing-actions">
                                {alreadyInCv ? (
                                  <span className="ai-added-pill">
                                    <Check size={13} /> Added
                                  </span>
                                ) : (
                                  <>
                                    <label className="ai-confirm-skill">
                                      <input
                                        type="checkbox"
                                        checked={confirmed}
                                        onChange={(e) =>
                                          setConfirmedMissingSkills((prev) => ({
                                            ...prev,
                                            [mk.keyword]: e.target.checked
                                          }))
                                        }
                                      />
                                      I have this skill
                                    </label>
                                    <button
                                      type="button"
                                      className="ai-mini-accept"
                                      disabled={!confirmed}
                                      onClick={() =>
                                        handleApproveSkill('Relevant Skills', mk.keyword)
                                      }
                                    >
                                      <Plus size={12} /> Add
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {jobMatchResult.sectionsToImprove.length > 0 && (
                    <div className="ai-context-box">
                      <span className="ai-box-label">4. Sections that could be improved</span>
                      <ul className="ai-compact-list">
                        {jobMatchResult.sectionsToImprove.map((sec, idx) => (
                          <li key={idx}>
                            <strong>{sec.section}:</strong> {sec.recommendation}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {jobMatchResult.contentSuggestions.filter(
                    (s) => !dismissedJobSuggestions[s.id]
                  ).length > 0 && (
                    <div className="ai-job-rewrites">
                      <span className="ai-section-heading">
                        5. Tailored rewrites of your existing content (review &amp; approve)
                      </span>
                      {jobMatchResult.contentSuggestions
                        .filter((s) => !dismissedJobSuggestions[s.id])
                        .map((suggestion) => (
                          <div key={suggestion.id} className="ai-rewrite-card">
                            <div className="ai-rewrite-top">
                              <strong>{suggestion.targetLabel}</strong>
                              <small>{suggestion.rationale}</small>
                            </div>
                            <div className="ai-comparison-grid">
                              <div className="ai-compare-col">
                                <span className="ai-box-label">Original</span>
                                <div className="ai-readonly-card">
                                  {suggestion.originalText || 'Current section content'}
                                </div>
                              </div>
                              <div className="ai-compare-col">
                                <span className="ai-box-label">Suggested (editable)</span>
                                <textarea
                                  aria-label={`Edit tailored suggestion for ${suggestion.targetLabel}`}
                                  className="ai-edit-textarea compact"
                                  rows={4}
                                  value={
                                    jobSuggestionDrafts[suggestion.id] ?? suggestion.suggestedText
                                  }
                                  onChange={(e) =>
                                    setJobSuggestionDrafts((prev) => ({
                                      ...prev,
                                      [suggestion.id]: e.target.value
                                    }))
                                  }
                                />
                              </div>
                            </div>
                            <div className="ai-decision-bar compact">
                              <button
                                type="button"
                                className="ai-mini-reject"
                                onClick={() =>
                                  setDismissedJobSuggestions((prev) => ({
                                    ...prev,
                                    [suggestion.id]: true
                                  }))
                                }
                              >
                                Reject
                              </button>
                              <button
                                type="button"
                                className="ai-mini-accept"
                                onClick={() => handleAcceptJobSuggestion(suggestion)}
                              >
                                <Check size={13} /> Accept &amp; apply
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}

                  {jobMatchResult.evidenceNeeded.length > 0 && (
                    <div className="ai-questions-box">
                      <div className="ai-questions-head">
                        <HelpCircle size={14} />
                        <strong>6. Requirements needing additional real-world evidence</strong>
                      </div>
                      <ul>
                        {jobMatchResult.evidenceNeeded.map((ev, idx) => (
                          <li key={idx}>{ev}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="ai-disclaimer">{jobMatchResult.disclaimer}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="dialog-footer">
          <span className="selected-template-note">
            Grounded AI · Never invents metrics or skills · Saves automatically on approval
          </span>
          <button className="done-button" onClick={onClose} disabled={loading}>
            Done
          </button>
        </footer>
      </section>
    </div>
  );
}
