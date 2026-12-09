'use client';

import { AlignLeft, ArrowDown, ArrowUp, List, Plus, Trash2 } from 'lucide-react';
import { deriveEditableBullets } from '@/lib/cv-actions';
import type { DescriptionFormat } from '@/types/cv';

export type DescriptionEditorProps = {
  label: string;
  format: DescriptionFormat;
  bullets: string[] | undefined;
  description: string;
  bulletPlaceholder?: string;
  paragraphPlaceholder?: string;
  onFormatChange: (format: DescriptionFormat) => void;
  onAddBullet: () => void;
  onUpdateBullet: (index: number, value: string) => void;
  onRemoveBullet: (index: number) => void;
  onMoveBullet: (index: number, direction: -1 | 1) => void;
  onParagraphChange: (value: string) => void;
};

export function DescriptionEditor({
  label,
  format,
  bullets,
  description,
  bulletPlaceholder = 'Describe a concrete feature, contribution, or measurable engineering outcome…',
  paragraphPlaceholder = 'Write a clear paragraph describing this work without bullet symbols…',
  onFormatChange,
  onAddBullet,
  onUpdateBullet,
  onRemoveBullet,
  onMoveBullet,
  onParagraphChange
}: DescriptionEditorProps) {
  const editableBullets = deriveEditableBullets(bullets, description);

  return (
    <div className="description-editor-block">
      <div className="description-editor-header">
        <div className="description-label-group">
          <span className="editor-field-label">{label}</span>
          <span className="editor-field-hint">
            {format === 'bullets'
              ? 'Add, edit, remove, or reorder independent bullet points.'
              : 'Normal multiline paragraph without bullet characters.'}
          </span>
        </div>

        <div
          className="format-segmented-control"
          role="radiogroup"
          aria-label={`${label} format`}
        >
          <button
            type="button"
            role="radio"
            aria-checked={format === 'bullets'}
            className={`format-segment-btn ${format === 'bullets' ? 'active' : ''}`}
            onClick={() => onFormatChange('bullets')}
          >
            <List size={14} /> Bullet List
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={format === 'paragraph'}
            className={`format-segment-btn ${format === 'paragraph' ? 'active' : ''}`}
            onClick={() => onFormatChange('paragraph')}
          >
            <AlignLeft size={14} /> Paragraph
          </button>
        </div>
      </div>

      {format === 'bullets' ? (
        <div className="bullet-items-list">
          {editableBullets.map((bulletText, index) => (
            <div className="bullet-item-row" key={`bullet-${index}`}>
              <span className="bullet-marker-badge" aria-hidden="true">
                •
              </span>
              <textarea
                rows={2}
                value={bulletText}
                aria-label={`${label} bullet ${index + 1}`}
                placeholder={bulletPlaceholder}
                onChange={(e) => onUpdateBullet(index, e.target.value)}
              />
              <div className="bullet-item-actions">
                <button
                  type="button"
                  className="bullet-action-btn"
                  title="Move bullet up"
                  aria-label={`Move bullet ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() => onMoveBullet(index, -1)}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  className="bullet-action-btn"
                  title="Move bullet down"
                  aria-label={`Move bullet ${index + 1} down`}
                  disabled={index === editableBullets.length - 1}
                  onClick={() => onMoveBullet(index, 1)}
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  className="bullet-action-btn danger"
                  title={
                    editableBullets.length === 1 ? 'Clear bullet' : 'Remove bullet'
                  }
                  aria-label={
                    editableBullets.length === 1
                      ? `Clear bullet ${index + 1}`
                      : `Remove bullet ${index + 1}`
                  }
                  onClick={() => onRemoveBullet(index)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            className="add-bullet-btn"
            onClick={onAddBullet}
          >
            <Plus size={15} /> Add bullet point
          </button>
        </div>
      ) : (
        <label className="editor-field paragraph-mode-field">
          <textarea
            rows={5}
            value={description}
            aria-label={`${label} paragraph`}
            placeholder={paragraphPlaceholder}
            onChange={(e) => onParagraphChange(e.target.value)}
          />
        </label>
      )}
    </div>
  );
}
