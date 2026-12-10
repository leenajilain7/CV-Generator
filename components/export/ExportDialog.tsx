'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Loader2,
  X
} from 'lucide-react';
import type { CVData, CvCustomization, CvTemplateId } from '@/types/cv';
import {
  buildDocumentData,
  buildExportFilename,
  generateCvDocx,
  generateCvPdf,
  triggerBrowserDownload,
  type ExportFormat
} from '@/lib/export';

const TEMPLATE_OPTIONS: { id: CvTemplateId; name: string; summary: string }[] = [
  { id: 'classic', name: 'Classic Professional', summary: 'Centred header, traditional rules' },
  { id: 'modern', name: 'Modern Professional', summary: 'Left-aligned accent hierarchy' },
  { id: 'compact', name: 'Compact Professional', summary: 'Space-efficient for longer CVs' }
];

type ExportDialogProps = {
  cv: CVData;
  customization: CvCustomization;
  previewPageCount: number;
  includePageNumbers: boolean;
  onTogglePageNumbers: (include: boolean) => void;
  onSelectTemplate: (template: CvTemplateId) => void;
  onReviewPreview: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  onClose: () => void;
};

export function ExportDialog({
  cv,
  customization,
  previewPageCount,
  includePageNumbers,
  onTogglePageNumbers,
  onSelectTemplate,
  onReviewPreview,
  onSuccess,
  onError,
  onClose
}: ExportDialogProps) {
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [estimatedPages, setEstimatedPages] = useState<number>(Math.max(1, previewPageCount));
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [lastExported, setLastExported] = useState<string>('');
  const inFlightRef = useRef(false);

  const docSummary = useMemo(
    () => buildDocumentData(cv, customization, { includePageNumbers }),
    [cv, customization, includePageNumbers]
  );

  const pdfFilename = useMemo(() => buildExportFilename(cv.personal.name, 'pdf'), [cv.personal.name]);
  const docxFilename = useMemo(() => buildExportFilename(cv.personal.name, 'docx'), [cv.personal.name]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !inFlightRef.current) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    generateCvPdf(cv, customization, { includePageNumbers })
      .then((result) => {
        if (!cancelled) {
          setEstimatedPages(result.pageCount);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEstimatedPages(Math.max(1, previewPageCount));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cv, customization, includePageNumbers, previewPageCount]);

  const handleExport = async (format: ExportFormat) => {
    if (inFlightRef.current || exportingFormat !== null) {
      return;
    }
    inFlightRef.current = true;
    setExportingFormat(format);
    setErrorMessage('');
    setLastExported('');

    try {
      // Yield one frame so the loading spinner paints immediately
      await new Promise<void>((resolve) => window.setTimeout(resolve, 16));

      if (format === 'pdf') {
        const result = await generateCvPdf(cv, customization, { includePageNumbers });
        setEstimatedPages(result.pageCount);
        triggerBrowserDownload(result.bytes, result.filename, 'pdf');
        setLastExported(result.filename);
        onSuccess(`Downloaded ${result.filename}`);
      } else {
        const result = await generateCvDocx(cv, customization, { includePageNumbers });
        triggerBrowserDownload(result.bytes, result.filename, 'docx');
        setLastExported(result.filename);
        onSuccess(`Downloaded ${result.filename}`);
      }
    } catch (error) {
      const detail =
        error instanceof Error && error.message
          ? error.message
          : 'Unable to generate your CV document. Please check your entries and try again.';
      setErrorMessage(detail);
      onError(`Export failed: ${detail}`);
    } finally {
      inFlightRef.current = false;
      setExportingFormat(null);
    }
  };

  const isBusy = exportingFormat !== null;
  const isEmptyCv = !cv.personal.name.trim() && docSummary.sections.length === 0;

  return (
    <div
      className="custom-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <section
        className="custom-dialog export-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
      >
        <header className="dialog-header">
          <div>
            <span className="eyebrow">EXPORT DOCUMENT</span>
            <h2 id="export-dialog-title">Download your CV</h2>
            <p>
              Export a print-ready A4 PDF or an editable Microsoft Word document using your current
              template and style settings.
            </p>
          </div>
          <button
            className="dialog-close"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Close export dialog"
          >
            <X size={18} />
          </button>
        </header>

        <div className="export-summary-card">
          <div className="export-summary-main">
            <div>
              <span className="export-summary-label">Document summary</span>
              <strong className="export-summary-title">{docSummary.header.name}</strong>
              <span className="export-summary-meta">
                {customization.fontFamily} · {customization.bodySize}pt body · {customization.pageMargin}mm margins ·{' '}
                {docSummary.sections.length}{' '}
                {docSummary.sections.length === 1 ? 'visible section' : 'visible sections'}
              </span>
            </div>
            <div className="export-page-badge" aria-live="polite">
              <strong>
                {estimatedPages} {estimatedPages === 1 ? 'page' : 'pages'}
              </strong>
              <span>Estimated A4 length</span>
            </div>
          </div>

          <div className="export-summary-actions">
            <span className="export-filename-hint">
              Files: <code>{pdfFilename}</code> · <code>{docxFilename}</code>
            </span>
            <button
              type="button"
              className="export-review-button"
              onClick={onReviewPreview}
              disabled={isBusy}
            >
              <Eye size={14} /> Review live preview
            </button>
          </div>
        </div>

        {isEmptyCv && (
          <div className="export-empty-note" role="note">
            Your CV currently has no filled sections. You can still export a starter template, or load
            the sample CV first.
          </div>
        )}

        {estimatedPages > 2 && (
          <div className="export-empty-note" role="status">
            This CV currently spans <strong>{estimatedPages} A4 pages</strong>. For the recommended
            2-page layout, try tightening descriptions or reducing spacing/margins in Customize — all
            your content is still preserved in this export.
          </div>
        )}

        <div className="export-section">
          <span className="export-section-label">Confirm template</span>
          <div className="export-template-pills" role="radiogroup" aria-label="Confirm export template">
            {TEMPLATE_OPTIONS.map((option) => {
              const selected = customization.template === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={isBusy}
                  className={`export-template-pill ${selected ? 'selected' : ''}`}
                  onClick={() => onSelectTemplate(option.id)}
                >
                  <span className="export-pill-top">
                    <strong>{option.name}</strong>
                    {selected && <Check size={14} />}
                  </span>
                  <small>{option.summary}</small>
                </button>
              );
            })}
          </div>
        </div>

        <div className="export-options-row">
          <label className="export-checkbox-label">
            <input
              type="checkbox"
              checked={includePageNumbers}
              disabled={isBusy}
              onChange={(event) => onTogglePageNumbers(event.target.checked)}
            />
            <span>
              <strong>Include page numbers</strong>
              <small>Adds &ldquo;Page X of Y&rdquo; in the bottom-right footer of PDF and Word exports.</small>
            </span>
          </label>
        </div>

        {errorMessage && (
          <div className="export-alert export-alert-error" role="alert">
            <AlertCircle size={16} />
            <span>{errorMessage}</span>
          </div>
        )}

        {lastExported && !errorMessage && (
          <div className="export-alert export-alert-success" role="status" aria-live="polite">
            <Check size={16} />
            <span>
              Ready! <strong>{lastExported}</strong> has been downloaded.
            </span>
          </div>
        )}

        <div className="export-formats-grid">
          <div className="export-format-card">
            <div className="export-format-head">
              <span className="export-format-icon pdf">
                <FileText size={18} />
              </span>
              <div>
                <h3>PDF Document (.pdf)</h3>
                <span className="export-format-tag">Recommended for applications</span>
              </div>
            </div>
            <p>
              Print-ready A4 layout with selectable ATS-friendly text, clickable links, and accurate
              multi-page breaks.
            </p>
            <button
              type="button"
              className="export-download-btn primary"
              disabled={isBusy}
              aria-busy={exportingFormat === 'pdf'}
              onClick={() => handleExport('pdf')}
            >
              {exportingFormat === 'pdf' ? (
                <>
                  <Loader2 size={15} className="spin-icon" /> Generating PDF…
                </>
              ) : (
                <>
                  <Download size={15} /> Download PDF
                </>
              )}
            </button>
          </div>

          <div className="export-format-card">
            <div className="export-format-head">
              <span className="export-format-icon docx">
                <FileSpreadsheet size={18} />
              </span>
              <div>
                <h3>Microsoft Word (.docx)</h3>
                <span className="export-format-tag">Editable document</span>
              </div>
            </div>
            <p>
              Native Word paragraphs, heading styles, bullet lists, and hyperlinks ready to edit in
              Word, LibreOffice, or Google Docs.
            </p>
            <button
              type="button"
              className="export-download-btn secondary"
              disabled={isBusy}
              aria-busy={exportingFormat === 'docx'}
              onClick={() => handleExport('docx')}
            >
              {exportingFormat === 'docx' ? (
                <>
                  <Loader2 size={15} className="spin-icon" /> Generating Word (.docx)…
                </>
              ) : (
                <>
                  <Download size={15} /> Download Word (.docx)
                </>
              )}
            </button>
          </div>
        </div>

        <footer className="dialog-footer">
          <span className="selected-template-note">
            ATS-compatible single-column output · No account required
          </span>
          <button className="done-button" onClick={onClose} disabled={isBusy}>
            Close
          </button>
        </footer>
      </section>
    </div>
  );
}
