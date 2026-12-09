'use client';
import { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { ACCENT_COLORS, FONT_FAMILIES } from '@/lib/cv-customization';
import type { CvCustomization } from '@/types/cv';

type NumericSetting = 'nameSize' | 'headingSize' | 'bodySize' | 'pageMargin' | 'sectionSpacing' | 'lineSpacing' | 'headingSpacing' | 'entrySpacing';
type RangeSetting = { key: NumericSetting; label: string; min: number; max: number; step: number; unit: string; help: string };
const typeSettings: RangeSetting[] = [
  { key: 'nameSize', label: 'Name size', min: 20, max: 34, step: 1, unit: 'pt', help: 'Your name at the top of the CV.' },
  { key: 'headingSize', label: 'Section heading size', min: 9, max: 16, step: 1, unit: 'pt', help: 'Section titles such as Experience and Education.' },
  { key: 'bodySize', label: 'Body text size', min: 9, max: 12, step: 0.5, unit: 'pt', help: 'Minimum 9 pt to keep the document readable.' }
];
const layoutSettings: RangeSetting[] = [
  { key: 'pageMargin', label: 'Page margins', min: 12, max: 25, step: 1, unit: 'mm', help: 'Applied evenly to all four edges.' },
  { key: 'sectionSpacing', label: 'Section spacing', min: 4, max: 22, step: 1, unit: 'px', help: 'Space between main CV sections.' },
  { key: 'lineSpacing', label: 'Line spacing', min: 1.3, max: 1.7, step: 0.05, unit: '×', help: 'Space between lines of text.' },
  { key: 'headingSpacing', label: 'Heading spacing', min: 3, max: 14, step: 1, unit: 'px', help: 'Space between a section title and its first entry.' },
  { key: 'entrySpacing', label: 'Entry spacing', min: 3, max: 14, step: 1, unit: 'px', help: 'Space between jobs, projects and qualifications.' }
];

export function CustomizationPanel({ value, onChange, onReset, onClose }: { value: CvCustomization; onChange: (values: Partial<CvCustomization>) => void; onReset: () => void; onClose: () => void }) {
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, [onClose]);
  return <div className="custom-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="custom-dialog customize-dialog" role="dialog" aria-modal="true" aria-labelledby="customize-dialog-title"><header className="dialog-header"><div><span className="eyebrow">YOUR STYLE</span><h2 id="customize-dialog-title">Customise your CV</h2><p>Changes appear in the preview and save automatically.</p></div><button className="dialog-close" onClick={onClose} aria-label="Close customisation"><X size={18}/></button></header><div className="custom-controls"><label className="custom-select-label">Font family<span>Choose a professional typeface. Similar system fonts are used if it is unavailable.</span><select value={value.fontFamily} onChange={(event) => onChange({ fontFamily: event.target.value as CvCustomization['fontFamily'] })}>{FONT_FAMILIES.map((font) => <option key={font} value={font}>{font}</option>)}</select></label>
      <div className="custom-group"><h3>Typography</h3>{typeSettings.map((setting) => <RangeControl key={setting.key} setting={setting} value={value[setting.key]} onChange={onChange}/>)}</div>
      <fieldset className="color-fieldset"><legend>Accent colour</legend><p>Used for headings and subtle separators. Body text stays dark for readability.</p><div className="color-swatches">{ACCENT_COLORS.map((color) => <button key={color.value} className={`color-swatch ${value.accentColor.toLowerCase() === color.value.toLowerCase() ? 'selected' : ''}`} style={{ '--swatch': color.value } as React.CSSProperties} title={color.name} aria-label={`${color.name} accent${value.accentColor.toLowerCase() === color.value.toLowerCase() ? ', selected' : ''}`} aria-pressed={value.accentColor.toLowerCase() === color.value.toLowerCase()} onClick={() => onChange({ accentColor: color.value })}/>)}</div><label className="custom-color-label">Custom colour<input type="color" value={value.accentColor} aria-label="Custom accent colour" onChange={(event) => onChange({ accentColor: event.target.value })}/></label></fieldset>
      <div className="custom-group"><h3>Page layout</h3>{layoutSettings.map((setting) => <RangeControl key={setting.key} setting={setting} value={value[setting.key]} onChange={onChange}/>)}</div></div><footer className="dialog-footer"><button className="reset-style" onClick={onReset}><RotateCcw size={14}/> Reset style settings</button><button className="done-button" onClick={onClose}>Done</button></footer></section></div>;
}

function RangeControl({ setting, value, onChange }: { setting: RangeSetting; value: number; onChange: (values: Partial<CvCustomization>) => void }) {
  return <label className="range-control"><span className="range-top"><span>{setting.label}<small>{setting.help}</small></span><strong>{value}{setting.unit}</strong></span><input type="range" min={setting.min} max={setting.max} step={setting.step} value={value} aria-label={setting.label} onChange={(event) => onChange({ [setting.key]: Number(event.target.value) })}/></label>;
}
