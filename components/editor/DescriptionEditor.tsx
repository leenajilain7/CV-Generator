'use client';

import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  CornerDownRight,
  IndentDecrease,
  IndentIncrease,
  List,
  Plus,
  Trash2
} from 'lucide-react';
import { deriveEditableBulletItems } from '@/lib/cv-actions';
import type { BulletLevel, DescriptionFormat, NestedBulletItem } from '@/types/cv';

export type DescriptionEditorProps = {
  label: string;
  format: DescriptionFormat;
  bulletItems?: NestedBulletItem[];
  bullets: string[] | undefined;
  description: string;
  allowNesting?: boolean;
  bulletPlaceholder?: string;
  paragraphPlaceholder?: string;
  onFormatChange: (format: DescriptionFormat) => void;
  onAddBullet: (level?: BulletLevel, afterIndex?: number) => void;
  onUpdateBullet: (index: number, value: string) => void;
  onIndentBullet?: (index: number, level: BulletLevel) => void;
  onRemoveBullet: (index: number) => void;
  onMoveBullet: (index: number, direction: -1 | 1) => void;
  onParagraphChange: (value: string) => void;
};

export function DescriptionEditor({
  label,
  format,
  bulletItems,
  bullets,
  description,
  allowNesting = true,
  bulletPlaceholder = 'Describe a concrete feature, contribution, or engineering outcome…',
  paragraphPlaceholder = 'Write a clear paragraph describing this work without bullet symbols…',
  onFormatChange,
  onAddBullet,
  onUpdateBullet,
  onIndentBullet,
  onRemoveBullet,
  onMoveBullet,
  onParagraphChange
}: DescriptionEditorProps) {
  const editableItems = deriveEditableBulletItems(bulletItems, bullets, description);

  return (
    <div className="description-editor-block">
      <div className="description-editor-header">
        <div className="description-label-group">
          <span className="editor-field-label">{label}</span>
          <span className="editor-field-hint">
            {format === 'bullets'
              ? allowNesting
                ? 'Add main or nested sub-bullets, indent/outdent, or reorder items. Press Enter to add a new bullet.'
                : 'Add, edit, remove, or reorder independent bullet points.'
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
          {editableItems.map((item, index) => {
            const isNested = allowNesting && item.level === 1;
            return (
              <div
                className={`bullet-item-row ${isNested ? 'is-nested' : ''}`}
                key={item.id || `bullet-${index}`}
              >
                <span
                  className={`bullet-marker-badge ${isNested ? 'nested' : ''}`}
                  aria-hidden="true"
                >
                  {isNested ? '◦' : '•'}
                </span>
                <textarea
                  rows={2}
                  value={item.text}
                  aria-label={`${label} ${isNested ? 'nested ' : ''}bullet ${index + 1}`}
                  placeholder={
                    isNested
                      ? 'Nested detail or sub-feature under the main bullet above…'
                      : bulletPlaceholder
                  }
                  onChange={(e) => onUpdateBullet(index, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      onAddBullet(isNested ? 1 : 0, index);
                    } else if (
                      allowNesting &&
                      onIndentBullet &&
                      e.key === 'Tab' &&
                      index > 0
                    ) {
                      e.preventDefault();
                      onIndentBullet(index, e.shiftKey ? 0 : 1);
                    }
                  }}
                />
                <div className="bullet-item-actions">
                  {allowNesting && onIndentBullet && (
                    <div className="bullet-indent-pair">
                      <button
                        type="button"
                        className="bullet-action-btn"
                        title="Outdent to main bullet"
                        aria-label={`Outdent bullet ${index + 1} to main bullet`}
                        disabled={!isNested}
                        onClick={() => onIndentBullet(index, 0)}
                      >
                        <IndentDecrease size={13} />
                      </button>
                      <button
                        type="button"
                        className="bullet-action-btn"
                        title="Indent as nested sub-bullet"
                        aria-label={`Indent bullet ${index + 1} as nested sub-bullet`}
                        disabled={index === 0 || isNested}
                        onClick={() => onIndentBullet(index, 1)}
                      >
                        <IndentIncrease size={13} />
                      </button>
                    </div>
                  )}
                  <div className="bullet-indent-pair">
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
                      disabled={index === editableItems.length - 1}
                      onClick={() => onMoveBullet(index, 1)}
                    >
                      <ArrowDown size={13} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="bullet-action-btn danger"
                    title={
                      editableItems.length === 1 ? 'Clear bullet' : 'Remove bullet'
                    }
                    aria-label={
                      editableItems.length === 1
                        ? `Clear bullet ${index + 1}`
                        : `Remove bullet ${index + 1}`
                    }
                    onClick={() => onRemoveBullet(index)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}

          <div className="bullet-add-actions">
            <button
              type="button"
              className="add-bullet-btn"
              onClick={() => onAddBullet(0)}
            >
              <Plus size={15} /> Add bullet point
            </button>
            {allowNesting && editableItems.length > 0 && (
              <button
                type="button"
                className="add-bullet-btn secondary"
                onClick={() => onAddBullet(1)}
              >
                <CornerDownRight size={14} /> Add nested sub-bullet
              </button>
            )}
          </div>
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
