'use client';

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buildDocumentData, type NormalizedSection } from '@/lib/export/shared/documentData';
import { paginateBlocks } from '@/lib/pagination';
import type { CVData, CvCustomization, CvFontFamily } from '@/types/cv';

const PAGE_WIDTH = 794;
const PAGE_HEIGHT = 1123;

const FONT_STACK: Record<CvFontFamily, string> = {
  Arial: 'Arial, Helvetica, sans-serif',
  Calibri: 'Calibri, Candara, sans-serif',
  Inter: 'Inter, Arial, sans-serif',
  Roboto: 'Roboto, Arial, sans-serif',
  'Open Sans': '"Open Sans", Arial, sans-serif',
  Lato: 'Lato, Arial, sans-serif',
  Georgia: 'Georgia, serif'
};

export function buildPreviewDocumentStyle(settings: CvCustomization): React.CSSProperties {
  return {
    '--cv-font-family': FONT_STACK[settings.fontFamily],
    '--cv-name-size': `${settings.nameSize}pt`,
    '--cv-heading-size': '11pt',
    '--cv-body-size': `${settings.bodySize}pt`,
    '--cv-primary': settings.primaryColor,
    '--cv-accent': settings.accentColor,
    '--cv-margin': `${settings.pageMargin}mm`,
    '--cv-section-spacing': `${settings.sectionSpacing}px`,
    '--cv-line-spacing': settings.lineSpacing,
    '--cv-heading-spacing': `${settings.headingSpacing}px`,
    '--cv-entry-spacing': `${settings.entrySpacing}px`
  } as React.CSSProperties;
}

function renderSectionItems(section: NormalizedSection): React.ReactNode[] {
  if (section.id === 'summary') {
    return section.paragraphs.map((paragraph, index) => (
      <p key={`summary-${index}`}>{paragraph}</p>
    ));
  }

  if (section.id === 'experience') {
    return section.items.map((item) => (
      <div className="resume-entry" key={item.id}>
        <div className="resume-entry-top">
          <strong>{item.heading}</strong>
          {item.dateRange && <span>{item.dateRange}</span>}
        </div>
        {item.meta && <div className="resume-meta">{item.meta}</div>}
        {item.descriptionFormat === 'paragraph' ? (
          item.paragraphs.map((paragraph, idx) => <p key={idx}>{paragraph}</p>)
        ) : (
          item.bullets.length > 0 && (
            <ul>
              {item.bullets.map((bullet, idx) => (
                <li key={idx}>{bullet}</li>
              ))}
            </ul>
          )
        )}
      </div>
    ));
  }

  if (section.id === 'education') {
    return section.items.map((item) => (
      <div className="resume-entry" key={item.id}>
        <div className="resume-entry-top">
          <strong>{item.heading}</strong>
          {item.dateRange && <span>{item.dateRange}</span>}
        </div>
        {item.meta && <div className="resume-meta">{item.meta}</div>}
        {item.descriptionLines.map((line, idx) => (
          <p key={idx}>{line}</p>
        ))}
      </div>
    ));
  }

  if (section.id === 'skills') {
    return section.items.map((item) => (
      <div className="resume-skill" key={item.id}>
        <strong>{item.category}: </strong>
        {item.skills}
      </div>
    ));
  }

  if (section.id === 'projects') {
    return section.items.map((item) => (
      <div className="resume-entry" key={item.id}>
        <div className="resume-entry-top">
          <strong>{item.heading}</strong>
          {item.dateRange && <span>{item.dateRange}</span>}
        </div>
        {item.meta && <div className="resume-meta">{item.meta}</div>}
        {item.link && (
          <div>
            <a
              className="resume-link"
              href={item.link.href}
              target="_blank"
              rel="noreferrer"
            >
              {item.link.label}
            </a>
          </div>
        )}
        {item.descriptionFormat === 'paragraph' ? (
          item.paragraphs.map((paragraph, idx) => <p key={idx}>{paragraph}</p>)
        ) : (
          item.bullets.length > 0 && (
            <ul>
              {item.bullets.map((bullet, idx) => (
                <li key={idx}>{bullet}</li>
              ))}
            </ul>
          )
        )}
        {item.technologies && <div className="resume-meta">{item.technologies}</div>}
      </div>
    ));
  }

  if (section.id === 'certifications') {
    return section.items.map((item) => (
      <div className="resume-entry" key={item.id}>
        <div className="resume-entry-top">
          <strong>{item.heading}</strong>
          {item.date && <span>{item.date}</span>}
        </div>
        {item.link && (
          <div>
            <a
              className="resume-link"
              href={item.link.href}
              target="_blank"
              rel="noreferrer"
            >
              {item.link.label}
            </a>
          </div>
        )}
      </div>
    ));
  }

  if (section.id === 'leadership') {
    return section.items.map((item) => (
      <div className="resume-entry" key={item.id}>
        <div className="resume-entry-top">
          <strong>{item.heading}</strong>
          {item.dateRange && <span>{item.dateRange}</span>}
        </div>
        {item.meta && <div className="resume-meta">{item.meta}</div>}
        {item.descriptionLines.map((line, idx) => (
          <p key={idx}>{line}</p>
        ))}
      </div>
    ));
  }

  return section.items.map((item) => (
    <p className="resume-additional" key={item.label}>
      <strong>{item.label}: </strong>
      {item.value}
    </p>
  ));
}

export const ResumePreview = memo(function ResumePreview({
  cv,
  customization,
  includePageNumbers = true,
  onPageCountChange
}: {
  cv: CVData;
  customization: CvCustomization;
  includePageNumbers?: boolean;
  onPageCountChange?: (count: number) => void;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [pageBlocks, setPageBlocks] = useState<number[][]>([[]]);

  const docData = useMemo(
    () => buildDocumentData(cv, customization, { includePageNumbers }),
    [cv, customization, includePageNumbers]
  );

  const blocks = useMemo(() => {
    return docData.sections.flatMap((section) => {
      const items = renderSectionItems(section);
      if (items.length === 0) return [];
      return [
        <section
          className="resume-block resume-section"
          data-preview-block
          key={`${section.id}-head`}
        >
          <h2>{section.title}</h2>
          {items[0]}
        </section>,
        ...items.slice(1).map((item, index) => (
          <div
            className="resume-block resume-section-continuation"
            data-preview-block
            key={`${section.id}-${index + 1}`}
          >
            {item}
          </div>
        ))
      ];
    });
  }, [docData.sections]);

  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;
    const updateScale = () => {
      const computed = window.getComputedStyle(outer);
      const padX =
        (parseFloat(computed.paddingLeft) || 0) + (parseFloat(computed.paddingRight) || 0);
      const available = Math.max(200, outer.clientWidth - padX - 4);
      setScale((current) => {
        const next = Math.min(1, available / PAGE_WIDTH);
        return Math.abs(current - next) < 0.005 ? current : next;
      });
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(outer);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const measure = measureRef.current;
    if (!measure) return;
    const blockNodes = Array.from(
      measure.querySelectorAll<HTMLElement>('[data-preview-block]')
    );
    const headerHeight = measure.querySelector<HTMLElement>('.resume-header')?.offsetHeight ?? 0;
    const marginPx = (docData.customization.pageMargin * 96) / 25.4;
    const footerPx = includePageNumbers ? 20 : 0;
    const firstLimit = PAGE_HEIGHT - marginPx * 2 - headerHeight - footerPx;
    const otherLimit = PAGE_HEIGHT - marginPx * 2 - footerPx;
    const heights = blockNodes.map((node) => {
      const style = window.getComputedStyle(node);
      return node.getBoundingClientRect().height + parseFloat(style.marginBottom || '0');
    });
    const next = paginateBlocks(heights, firstLimit, otherLimit);
    setPageBlocks((current) =>
      current.length === next.length &&
      current.every(
        (page, pageIndex) =>
          page.length === next[pageIndex]?.length &&
          page.every((blockIndex, index) => blockIndex === next[pageIndex][index])
      )
        ? current
        : next
    );
    onPageCountChange?.(next.length);
  }, [blocks, docData.header, docData.customization, includePageNumbers, onPageCountChange]);

  const header = (
    <header className="resume-header">
      <h1>{docData.header.name}</h1>
      {docData.header.title && <div className="resume-title">{docData.header.title}</div>}
      {docData.header.contacts.length > 0 && (
        <div className="resume-contact">
          {docData.header.contacts.map((contact, index) => (
            <span key={`${contact.label}-${index}`}>
              {index > 0 && <b>·</b>}
              {contact.href ? (
                <a
                  href={contact.href}
                  target={contact.href.startsWith('http') ? '_blank' : undefined}
                  rel="noreferrer"
                >
                  {contact.label}
                </a>
              ) : (
                contact.label
              )}
            </span>
          ))}
        </div>
      )}
    </header>
  );

  const style = buildPreviewDocumentStyle(docData.customization);

  return (
    <div className="paper-outer" ref={outerRef}>
      <div
        className="paper-scale"
        style={{
          width: PAGE_WIDTH * scale,
          height:
            (pageBlocks.length * PAGE_HEIGHT + Math.max(0, pageBlocks.length - 1) * 18) *
            scale
        }}
      >
        <div className="resume-pages" style={{ transform: `scale(${scale})` }}>
          {pageBlocks.map((page, pageIndex) => (
            <article
              className={`resume-page template-${docData.customization.template}`}
              style={style}
              key={pageIndex}
            >
              {pageIndex === 0 && header}
              <div className="resume-page-content">
                {page.map((blockIndex) => blocks[blockIndex])}
              </div>
              {includePageNumbers && (
                <div className="resume-page-number">
                  Page {pageIndex + 1} of {pageBlocks.length}
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
      <div
        className={`resume-measure template-${docData.customization.template}`}
        style={style}
        ref={measureRef}
        aria-hidden="true"
      >
        {header}
        {blocks}
      </div>
    </div>
  );
});
