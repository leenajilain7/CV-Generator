'use client';
import { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import type { CvTemplateId } from '@/types/cv';

const templates: { id: CvTemplateId; name: string; description: string }[] = [
  { id: 'classic', name: 'Classic Professional', description: 'Traditional, clear and dependable. A strong fit for corporate and technical roles.' },
  { id: 'modern', name: 'Modern Professional', description: 'A fresh visual hierarchy with subtle accent headings and clean dividers.' },
  { id: 'compact', name: 'Compact Professional', description: 'Tighter spacing that gives longer work histories room to breathe.' }
];

export function TemplateSelector({ value, onChange, onClose }: { value: CvTemplateId; onChange: (template: CvTemplateId) => void; onClose: () => void }) {
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, [onClose]);
  return <div className="custom-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="custom-dialog template-dialog" role="dialog" aria-modal="true" aria-labelledby="template-dialog-title"><header className="dialog-header"><div><span className="eyebrow">DOCUMENT STYLE</span><h2 id="template-dialog-title">Choose a template</h2><p>Your CV content stays the same when you switch styles.</p></div><button className="dialog-close" onClick={onClose} aria-label="Close template selector"><X size={18}/></button></header><div className="template-grid">{templates.map((template) => <button key={template.id} className={`template-option ${value === template.id ? 'selected' : ''}`} aria-pressed={value === template.id} onClick={() => onChange(template.id)}><span className={`template-thumb template-thumb-${template.id}`} aria-hidden="true"><span className="thumb-name"/><span className="thumb-meta"/><span className="thumb-rule"/><span className="thumb-heading"/><span className="thumb-line long"/><span className="thumb-line"/><span className="thumb-heading second"/><span className="thumb-line long"/><span className="thumb-line short"/></span><span className="template-option-title">{template.name}{value === template.id && <Check size={15}/>}</span><span className="template-option-description">{template.description}</span></button>)}</div><footer className="dialog-footer"><span className="selected-template-note">Selected: {templates.find((template) => template.id === value)?.name}</span><button className="done-button" onClick={onClose}>Done</button></footer></section></div>;
}
