'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Check, RotateCcw, X } from 'lucide-react';
import {
  ACCENT_COLORS,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_PRIMARY_COLOR,
  FIXED_HEADING_SIZE_PT,
  FONT_FAMILIES,
  getContrastRatioOnWhite,
  normalizeHexColorInput,
  PRIMARY_COLORS
} from '@/lib/cv-customization';
import type { CvCustomization } from '@/types/cv';

type NumericSetting =
  | 'nameSize'
  | 'bodySize'
  | 'pageMargin'
  | 'sectionSpacing'
  | 'lineSpacing'
  | 'headingSpacing'
  | 'entrySpacing';

type RangeSetting = {
  key: NumericSetting;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  help: string;
};

const typeSettings: RangeSetting[] = [
  {
    key: 'nameSize',
    label: 'Candidate name size',
    min: 24,
    max: 28,
    step: 1,
    unit: 'pt',
    help: 'Bold header name (24–28 pt) — the sole size exception.'
  },
  {
    key: 'bodySize',
    label: 'All CV content size',
    min: 9,
    max: 10,
    step: 0.5,
    unit: 'pt',
    help: 'Applied uniformly to body text, dates, metadata, labels, and bullets (9–10 pt).'
  }
];

const layoutSettings: RangeSetting[] = [
  {
    key: 'pageMargin',
    label: 'Page margins',
    min: 10,
    max: 25,
    step: 1,
    unit: 'mm',
    help: 'Applied evenly to all four A4 edges.'
  },
  {
    key: 'sectionSpacing',
    label: 'Section spacing',
    min: 4,
    max: 22,
    step: 1,
    unit: 'px',
    help: 'Vertical space between main CV sections.'
  },
  {
    key: 'lineSpacing',
    label: 'Line spacing',
    min: 1.2,
    max: 1.65,
    step: 0.05,
    unit: '×',
    help: 'Space between lines of text.'
  },
  {
    key: 'headingSpacing',
    label: 'Heading spacing',
    min: 2,
    max: 14,
    step: 1,
    unit: 'px',
    help: 'Space between a section divider and its first entry.'
  },
  {
    key: 'entrySpacing',
    label: 'Entry spacing',
    min: 2,
    max: 14,
    step: 1,
    unit: 'px',
    help: 'Space between jobs, projects, and qualifications.'
  }
];

export function CustomizationPanel({
  value,
  onChange,
  onReset,
  onClose
}: {
  value: CvCustomization;
  onChange: (values: Partial<CvCustomization>) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [primaryHexDraft, setPrimaryHexDraft] = useState(value.primaryColor.toUpperCase());
  const [accentHexDraft, setAccentHexDraft] = useState(value.accentColor.toUpperCase());
  const [primaryHexError, setPrimaryHexError] = useState('');
  const [accentHexError, setAccentHexError] = useState('');

  useEffect(() => {
    setPrimaryHexDraft(value.primaryColor.toUpperCase());
    setPrimaryHexError('');
  }, [value.primaryColor]);

  useEffect(() => {
    setAccentHexDraft(value.accentColor.toUpperCase());
    setAccentHexError('');
  }, [value.accentColor]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  const handleHexChange = (
    raw: string,
    field: 'primaryColor' | 'accentColor',
    setDraft: (v: string) => void,
    setError: (v: string) => void
  ) => {
    setDraft(raw);
    const normalized = normalizeHexColorInput(raw);
    if (normalized) {
      setError('');
      onChange({ [field]: normalized });
    } else {
      setError('Enter a 6-digit hex colour such as #242333.');
    }
  };

  const resetColorsOnly = () => {
    onChange({
      primaryColor: DEFAULT_PRIMARY_COLOR,
      accentColor: DEFAULT_ACCENT_COLOR
    });
  };

  const primaryContrast = getContrastRatioOnWhite(value.primaryColor);
  const accentContrast = getContrastRatioOnWhite(value.accentColor);

  return (
    <div
      className="custom-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="custom-dialog customize-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customize-dialog-title"
      >
        <header className="dialog-header">
          <div>
            <span className="eyebrow">TYPOGRAPHY &amp; TWO-COLOUR SYSTEM</span>
            <h2 id="customize-dialog-title">Customise your CV</h2>
            <p>
              Strict single-font, two-size ATS hierarchy with a clean two-colour palette on white A4
              pages.
            </p>
          </div>
          <button
            className="dialog-close"
            onClick={onClose}
            aria-label="Close customisation"
          >
            <X size={18} />
          </button>
        </header>

        <div className="custom-controls">
          <label className="custom-select-label">
            Single CV font family
            <span>
              Applied uniformly across headings, body text, dates, technologies, and descriptions.
              Inter and Arial are recommended for ATS clarity.
            </span>
            <select
              value={value.fontFamily}
              onChange={(event) =>
                onChange({
                  fontFamily: event.target.value as CvCustomization['fontFamily']
                })
              }
            >
              {FONT_FAMILIES.map((font) => (
                <option key={font} value={font}>
                  {font}
                  {font === 'Inter' || font === 'Arial' ? ' (Recommended)' : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="custom-group">
            <h3>Strict two-size typography</h3>
            <div className="fixed-type-badge">
              <span>
                <strong>Section headings</strong>
                <small>Fixed bold uppercase size for consistent ATS hierarchy.</small>
              </span>
              <strong>{FIXED_HEADING_SIZE_PT}pt Bold</strong>
            </div>
            {typeSettings.map((setting) => (
              <RangeControl
                key={setting.key}
                setting={setting}
                value={value[setting.key]}
                onChange={onChange}
              />
            ))}
          </div>

          <div className="custom-group">
            <div className="color-section-header">
              <div>
                <h3>Two-colour CV palette</h3>
                <p className="color-section-sub">
                  Accent controls your name, headline, contact bar, section headings, and dividers;
                  Primary controls all body content, entries, and bullets.
                </p>
              </div>
              <button
                type="button"
                className="reset-colors-btn"
                onClick={resetColorsOnly}
              >
                <RotateCcw size={13} /> Reset to default colours
              </button>
            </div>

            <div className="two-color-grid">
              {/* Primary Colour */}
              <fieldset className="color-card">
                <legend>1. Primary colour (All body content &amp; bullets)</legend>
                <div className="color-swatches">
                  {PRIMARY_COLORS.map((color) => {
                    const selected =
                      value.primaryColor.toLowerCase() === color.value.toLowerCase();
                    return (
                      <button
                        key={color.value}
                        type="button"
                        className={`color-swatch ${selected ? 'selected' : ''}`}
                        style={{ '--swatch': color.value } as React.CSSProperties}
                        title={color.name}
                        aria-label={`${color.name} primary${selected ? ', selected' : ''}`}
                        aria-pressed={selected}
                        onClick={() => onChange({ primaryColor: color.value })}
                      />
                    );
                  })}
                </div>
                <div className="color-picker-row">
                  <label className="picker-input-wrap">
                    <input
                      type="color"
                      value={value.primaryColor}
                      aria-label="Primary colour picker"
                      onChange={(event) =>
                        onChange({ primaryColor: event.target.value.toUpperCase() })
                      }
                    />
                    <span>Picker</span>
                  </label>
                  <label className="hex-input-wrap">
                    <span>Hex</span>
                    <input
                      type="text"
                      value={primaryHexDraft}
                      aria-label="Primary hexadecimal colour"
                      aria-invalid={Boolean(primaryHexError)}
                      maxLength={7}
                      placeholder="#242333"
                      onChange={(event) =>
                        handleHexChange(
                          event.target.value,
                          'primaryColor',
                          setPrimaryHexDraft,
                          setPrimaryHexError
                        )
                      }
                    />
                  </label>
                </div>
                {primaryHexError && (
                  <p className="color-validation-msg error" role="alert">
                    {primaryHexError}
                  </p>
                )}
                {!primaryHexError && (
                  <p
                    className={`color-validation-msg ${
                      primaryContrast < 4.5 ? 'warn' : 'ok'
                    }`}
                  >
                    {primaryContrast < 4.5 ? (
                      <>
                        <AlertTriangle size={12} /> Low contrast ({primaryContrast}:1 on white) —
                        choose a darker primary colour for legible body text.
                      </>
                    ) : (
                      <>
                        <Check size={12} /> Readable contrast ({primaryContrast}:1 on white)
                      </>
                    )}
                  </p>
                )}
              </fieldset>

              {/* Accent Colour */}
              <fieldset className="color-card">
                <legend>2. Accent colour (Identity, headings &amp; dividers)</legend>
                <div className="color-swatches">
                  {ACCENT_COLORS.map((color) => {
                    const selected =
                      value.accentColor.toLowerCase() === color.value.toLowerCase();
                    return (
                      <button
                        key={color.value}
                        type="button"
                        className={`color-swatch ${selected ? 'selected' : ''}`}
                        style={{ '--swatch': color.value } as React.CSSProperties}
                        title={color.name}
                        aria-label={`${color.name} accent${selected ? ', selected' : ''}`}
                        aria-pressed={selected}
                        onClick={() => onChange({ accentColor: color.value })}
                      />
                    );
                  })}
                </div>
                <div className="color-picker-row">
                  <label className="picker-input-wrap">
                    <input
                      type="color"
                      value={value.accentColor}
                      aria-label="Accent colour picker"
                      onChange={(event) =>
                        onChange({ accentColor: event.target.value.toUpperCase() })
                      }
                    />
                    <span>Picker</span>
                  </label>
                  <label className="hex-input-wrap">
                    <span>Hex</span>
                    <input
                      type="text"
                      value={accentHexDraft}
                      aria-label="Accent hexadecimal colour"
                      aria-invalid={Boolean(accentHexError)}
                      maxLength={7}
                      placeholder="#7657D8"
                      onChange={(event) =>
                        handleHexChange(
                          event.target.value,
                          'accentColor',
                          setAccentHexDraft,
                          setAccentHexError
                        )
                      }
                    />
                  </label>
                </div>
                {accentHexError && (
                  <p className="color-validation-msg error" role="alert">
                    {accentHexError}
                  </p>
                )}
                {!accentHexError && (
                  <p
                    className={`color-validation-msg ${
                      accentContrast < 3 ? 'warn' : 'ok'
                    }`}
                  >
                    {accentContrast < 3 ? (
                      <>
                        <AlertTriangle size={12} /> Low contrast ({accentContrast}:1 on white) —
                        choose a deeper accent colour for legible headings and contact details.
                      </>
                    ) : (
                      <>
                        <Check size={12} /> Readable heading contrast ({accentContrast}:1 on white)
                      </>
                    )}
                  </p>
                )}
              </fieldset>
            </div>
          </div>

          <div className="custom-group">
            <h3>Page layout &amp; spacing</h3>
            {layoutSettings.map((setting) => (
              <RangeControl
                key={setting.key}
                setting={setting}
                value={value[setting.key]}
                onChange={onChange}
              />
            ))}
          </div>
        </div>

        <footer className="dialog-footer">
          <button className="reset-style" onClick={onReset}>
            <RotateCcw size={14} /> Reset all style settings
          </button>
          <button className="done-button" onClick={onClose}>
            Done
          </button>
        </footer>
      </section>
    </div>
  );
}

function RangeControl({
  setting,
  value,
  onChange
}: {
  setting: RangeSetting;
  value: number;
  onChange: (values: Partial<CvCustomization>) => void;
}) {
  return (
    <label className="range-control">
      <span className="range-top">
        <span>
          {setting.label}
          <small>{setting.help}</small>
        </span>
        <strong>
          {value}
          {setting.unit}
        </strong>
      </span>
      <input
        type="range"
        min={setting.min}
        max={setting.max}
        step={setting.step}
        value={value}
        aria-label={setting.label}
        onChange={(event) => onChange({ [setting.key]: Number(event.target.value) })}
      />
    </label>
  );
}
