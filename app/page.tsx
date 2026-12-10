'use client';

import { useEffect, useRef, useState } from 'react';
import { useCVStore } from '@/store/cv-store';
import { CustomizationPanel } from '@/components/customization/CustomizationPanel';
import { CvEditorPanel } from '@/components/editor/CvEditorPanel';
import { ExportDialog } from '@/components/export/ExportDialog';
import { ResumePreview } from '@/components/preview/ResumePreview';
import { TemplateSelector } from '@/components/templates/TemplateSelector';
import type { CVData, CvTemplateId } from '@/types/cv';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronRight,
  Download,
  FileText,
  LayoutTemplate,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X
} from 'lucide-react';

const templateLabel: Record<CvTemplateId, string> = {
  classic: 'Classic Professional',
  modern: 'Modern Professional',
  compact: 'Compact Professional'
};

export default function Home() {
  const {
    cv,
    customization,
    update,
    reset,
    loadSample,
    setCustomization,
    setTemplate,
    resetCustomization,
    toggleSection,
    moveSection,
    reorderSections
  } = useCVStore();

  const [mode, setMode] = useState<'editor' | 'preview'>('editor');
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [toast, setToast] = useState('');
  const [toastTone, setToastTone] = useState<'success' | 'error'>('success');
  const [openPanel, setOpenPanel] = useState<'templates' | 'customize' | 'export' | null>(
    null
  );
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [previewPageCount, setPreviewPageCount] = useState(1);
  const [focusPersonalSignal, setFocusPersonalSignal] = useState(0);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    setSaved(false);
    const timer = window.setTimeout(() => setSaved(true), 450);
    return () => window.clearTimeout(timer);
  }, [cv, customization, ready]);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastTone(tone);
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2800);
  };

  const setField = <K extends keyof CVData>(key: K, value: CVData[K]) => update(key, value);

  const startBuilding = () => {
    setMode('editor');
    setFocusPersonalSignal((count) => count + 1);
  };

  const clearCV = () => {
    if (window.confirm('Clear all saved CV data?')) {
      reset();
      notify('Saved CV data cleared');
    }
  };

  const useSample = () => {
    loadSample();
    notify('Software developer sample loaded');
  };

  if (!ready) {
    return <div className="loading">Preparing your workspace…</div>;
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a
          className="brand"
          href="#edit-personal"
          onClick={(e) => {
            e.preventDefault();
            startBuilding();
          }}
        >
          <span className="brand-mark">
            <FileText size={19} />
          </span>
          <span>
            clear<span className="brand-accent">cv</span>
          </span>
        </a>

        <div className="top-middle">
          <span className="doc-name">{cv.personal.name || 'Untitled resume'}</span>
          <span className="save-status">
            <i className={saved ? 'green-dot' : 'pulse-dot'} />
            {saved ? 'Saved locally' : 'Saving…'}
          </span>
        </div>

        <div className="top-actions">
          <button
            type="button"
            className={`top-button ${openPanel === 'templates' ? 'top-active' : ''}`}
            onClick={() => setOpenPanel('templates')}
            aria-haspopup="dialog"
          >
            <LayoutTemplate size={15} /> Templates
          </button>
          <button
            type="button"
            className={`top-button ${openPanel === 'customize' ? 'top-active' : ''}`}
            onClick={() => setOpenPanel('customize')}
            aria-haspopup="dialog"
          >
            <SlidersHorizontal size={15} /> Customize
          </button>
          <button
            type="button"
            className={`top-button top-export-button ${
              openPanel === 'export' ? 'top-active' : ''
            }`}
            onClick={() => setOpenPanel('export')}
            aria-haspopup="dialog"
          >
            <Download size={15} /> Export
          </button>
        </div>
      </header>

      <div className="subbar">
        <div>
          <span className="crumb-muted">My resumes</span>
          <ChevronRight size={14} />
          <span>{cv.personal.name || 'Untitled resume'}</span>
        </div>
        <div className="sub-actions">
          <button
            type="button"
            onClick={() => setShowPrivacy(!showPrivacy)}
            aria-expanded={showPrivacy}
          >
            <ShieldCheck size={14} /> Privacy
          </button>
          <button type="button" onClick={clearCV}>
            <RotateCcw size={14} /> Reset
          </button>
          <button type="button" onClick={useSample}>
            <Sparkles size={14} /> Load sample
          </button>
        </div>
      </div>

      {showPrivacy && (
        <div
          className="notice"
          role="region"
          aria-label="Local browser storage privacy notice"
        >
          <ShieldCheck size={16} />
          <span>
            <strong>Local browser storage:</strong> Your CV is saved automatically in this
            browser&rsquo;s <code>localStorage</code> and is never sent to any external
            server. Data does not automatically transfer across different browsers or
            devices — export a PDF or Word (.docx) copy to back up or share your CV.
          </span>
          <button
            type="button"
            onClick={() => setShowPrivacy(false)}
            aria-label="Dismiss privacy notice"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {toast && (
        <div
          className={`toast ${toastTone === 'error' ? 'toast-error' : ''}`}
          role={toastTone === 'error' ? 'alert' : 'status'}
          aria-live="polite"
        >
          {toastTone === 'error' ? <AlertCircle size={15} /> : <Check size={15} />}
          {toast}
        </div>
      )}

      <div className="workspace">
        <CvEditorPanel
          cv={cv}
          mode={mode}
          onModeChange={setMode}
          showIntro={showIntro}
          onDismissIntro={() => setShowIntro(false)}
          onTogglePrivacy={() => setShowPrivacy((prev) => !prev)}
          onUpdateField={setField}
          onToggleSection={toggleSection}
          onMoveSection={moveSection}
          onReorderSections={reorderSections}
          onLoadSample={useSample}
          onClearCv={clearCV}
          onNotify={notify}
          focusPersonalSignal={focusPersonalSignal}
        />

        <section
          className={`preview-panel ${mode === 'editor' ? 'mobile-hidden' : ''}`}
        >
          <div className="preview-toolbar">
            <div>
              <span className="preview-label">LIVE PREVIEW</span>
              <span className="preview-sub">{templateLabel[customization.template]}</span>
            </div>
            <div className="preview-actions">
              <div className="preview-mobile-tabs" role="tablist" aria-label="Workspace view">
                <button
                  type="button"
                  role="tab"
                  aria-selected={false}
                  onClick={() => setMode('editor')}
                >
                  Editor
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={true}
                  className="selected"
                  onClick={() => setMode('preview')}
                >
                  Preview
                </button>
              </div>
            </div>
          </div>

          <ResumePreview
            cv={cv}
            customization={customization}
            includePageNumbers={includePageNumbers}
            onPageCountChange={setPreviewPageCount}
          />

          {previewPageCount > 2 && (
            <div className="page-limit-advisory" role="status" aria-live="polite">
              <AlertTriangle size={14} />
              <span>
                This CV spans <strong>{previewPageCount} A4 pages</strong>. ClearCV recommends
                fitting within <strong>2 pages</strong> — tighten descriptions, adjust spacing in
                Customize, or hide optional sections (no data is removed).
              </span>
            </div>
          )}

          <div className="preview-bottom">
            <span>
              <span className="page-dot" /> A4 · {cv.personal.name || 'Untitled resume'}
            </span>
            <span className={previewPageCount > 2 ? 'page-count-warn' : ''}>
              {templateLabel[customization.template]} · {previewPageCount}{' '}
              {previewPageCount === 1 ? 'page' : 'pages'}
            </span>
          </div>
        </section>
      </div>

      {openPanel === 'templates' && (
        <TemplateSelector
          value={customization.template}
          onChange={(template) => {
            setTemplate(template);
            setOpenPanel(null);
          }}
          onClose={() => setOpenPanel(null)}
        />
      )}

      {openPanel === 'customize' && (
        <CustomizationPanel
          value={customization}
          onChange={setCustomization}
          onReset={() => {
            resetCustomization();
            notify('Style settings reset');
          }}
          onClose={() => setOpenPanel(null)}
        />
      )}

      {openPanel === 'export' && (
        <ExportDialog
          cv={cv}
          customization={customization}
          previewPageCount={previewPageCount}
          includePageNumbers={includePageNumbers}
          onTogglePageNumbers={setIncludePageNumbers}
          onSelectTemplate={setTemplate}
          onReviewPreview={() => {
            setOpenPanel(null);
            setMode('preview');
          }}
          onSuccess={(msg) => notify(msg, 'success')}
          onError={(msg) => notify(msg, 'error')}
          onClose={() => setOpenPanel(null)}
        />
      )}
    </main>
  );
}
