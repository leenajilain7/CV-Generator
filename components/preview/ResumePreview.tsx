'use client';

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  buildDocumentData,
  type NormalizedBullet,
  type NormalizedReferenceItem,
  type NormalizedSection
} from '@/lib/export/shared/documentData';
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

type BulletGroup = {
  text: string;
  subBullets: string[];
};

function groupNestedBullets(bulletItems: NormalizedBullet[]): BulletGroup[] {
  const grouped: BulletGroup[] = [];
  for (const item of bulletItems) {
    if (item.level === 1 && grouped.length > 0) {
      grouped[grouped.length - 1].subBullets.push(item.text);
    } else {
      grouped.push({ text: item.text, subBullets: [] });
    }
  }
  return grouped;
}

function BulletGroupList({
  groups,
  isContinuation = false
}: {
  groups: BulletGroup[];
  isContinuation?: boolean;
}) {
  if (groups.length === 0) return null;
  return (
    <ul
      className={`resume-bullet-list ${
        isContinuation ? 'resume-bullet-list-continuation' : ''
      }`}
    >
      {groups.map((group, idx) => (
        <li key={idx}>
          {group.text}
          {group.subBullets.length > 0 && (
            <ul className="resume-subbullet-list">
              {group.subBullets.map((sub, subIdx) => (
                <li key={subIdx}>{sub}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function ReferenceColumn({ item }: { item: NormalizedReferenceItem }) {
  return (
    <div className="resume-reference-col">
      <div className="resume-one-line-heading">
        <strong>{item.name}</strong>
      </div>
      {item.title && <div>{item.title}</div>}
      {item.organization && <div>{item.organization}</div>}
      {item.email && (
        <div>
          <strong>Email: </strong>
          <a className="resume-inline-link normal-weight" href={item.email.href}>
            {item.email.label}
          </a>
        </div>
      )}
      {item.phone && (
        <div>
          <strong>Phone: </strong>
          <a className="resume-inline-link normal-weight" href={item.phone.href}>
            {item.phone.label}
          </a>
        </div>
      )}
    </div>
  );
}

type SectionPiece = {
  key: string;
  content: React.ReactNode;
  tightGap?: boolean;
};

function buildGranularSectionPieces(section: NormalizedSection): SectionPiece[] {
  if (section.id === 'summary') {
    return section.paragraphs.map((paragraph, index) => ({
      key: `summary-${index}`,
      content: <p className="resume-summary-paragraph">{paragraph}</p>
    }));
  }

  if (section.id === 'skills') {
    return section.items.map((item) => ({
      key: `skill-${item.id}`,
      tightGap: true,
      content: (
        <div className="resume-skill">
          <strong>{item.category}: </strong>
          {item.skills}
        </div>
      )
    }));
  }

  if (section.id === 'education') {
    return section.items.map((item) => ({
      key: `edu-${item.id}`,
      content: (
        <div className="resume-entry">
          <div className="resume-one-line-heading">
            <strong>{item.heading}</strong>
          </div>
          {item.meta && <div className="resume-meta">{item.meta}</div>}
          {item.descriptionLines.map((line, idx) => (
            <p key={idx}>{line}</p>
          ))}
        </div>
      )
    }));
  }

  if (section.id === 'experience') {
    const pieces: SectionPiece[] = [];
    for (const item of section.items) {
      if (item.descriptionFormat === 'paragraph') {
        pieces.push({
          key: `exp-${item.id}`,
          content: (
            <div className="resume-entry">
              <div className="resume-one-line-heading">
                <strong>{item.heading}</strong>
              </div>
              {item.meta && <div className="resume-meta">{item.meta}</div>}
              {item.paragraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          )
        });
        continue;
      }

      const grouped = groupNestedBullets(item.bulletItems);
      // Avoid splitting compact experience entries unnecessarily (<= 3 bullet groups stay together)
      if (grouped.length <= 3) {
        pieces.push({
          key: `exp-${item.id}`,
          content: (
            <div className="resume-entry">
              <div className="resume-one-line-heading">
                <strong>{item.heading}</strong>
              </div>
              {item.meta && <div className="resume-meta">{item.meta}</div>}
              <BulletGroupList groups={grouped} />
            </div>
          )
        });
      } else {
        const leadGroups = grouped.slice(0, 2);
        const restGroups = grouped.slice(2);
        pieces.push({
          key: `exp-${item.id}-lead`,
          tightGap: true,
          content: (
            <div className="resume-entry resume-entry-split-lead">
              <div className="resume-one-line-heading">
                <strong>{item.heading}</strong>
              </div>
              {item.meta && <div className="resume-meta">{item.meta}</div>}
              <BulletGroupList groups={leadGroups} />
            </div>
          )
        });
        restGroups.forEach((group, idx) => {
          pieces.push({
            key: `exp-${item.id}-b-${idx}`,
            tightGap: idx < restGroups.length - 1,
            content: (
              <div className="resume-entry resume-entry-split-bullet">
                <BulletGroupList groups={[group]} isContinuation />
              </div>
            )
          });
        });
      }
    }
    return pieces;
  }

  if (section.id === 'projects') {
    const pieces: SectionPiece[] = [];
    for (const item of section.items) {
      const renderLeadHeader = () => (
        <>
          <div className="resume-one-line-heading">
            {item.headingText && <strong>{item.headingText}</strong>}
            {item.headingText && item.link && <strong> | </strong>}
            {item.link && (
              <a
                className="resume-inline-link"
                href={item.link.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.link.label}
              </a>
            )}
          </div>
          {item.shortDescriptionParagraphs.map((para, idx) => (
            <p className="resume-project-summary" key={`short-${idx}`}>
              {para}
            </p>
          ))}
          {item.roleLine && (
            <div className="resume-project-labeled-line">
              <strong>Role: </strong>
              <span>{item.roleLine}</span>
            </div>
          )}
          {item.technologiesLine && (
            <div className="resume-project-labeled-line">
              <strong>Technologies: </strong>
              <span>{item.technologiesLine}</span>
            </div>
          )}
        </>
      );

      if (item.descriptionFormat === 'paragraph') {
        pieces.push({
          key: `proj-${item.id}`,
          content: (
            <div className="resume-entry resume-project-entry">
              {renderLeadHeader()}
              {item.paragraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          )
        });
        continue;
      }

      const grouped = groupNestedBullets(item.bulletItems);
      // Never split project heading from description, role, technologies, and initial bullet
      if (grouped.length <= 2) {
        pieces.push({
          key: `proj-${item.id}`,
          content: (
            <div className="resume-entry resume-project-entry">
              {renderLeadHeader()}
              <BulletGroupList groups={grouped} />
            </div>
          )
        });
      } else {
        const leadGroups = grouped.slice(0, 1);
        const restGroups = grouped.slice(1);
        pieces.push({
          key: `proj-${item.id}-lead`,
          tightGap: true,
          content: (
            <div className="resume-entry resume-project-entry resume-entry-split-lead">
              {renderLeadHeader()}
              <BulletGroupList groups={leadGroups} />
            </div>
          )
        });
        restGroups.forEach((group, idx) => {
          pieces.push({
            key: `proj-${item.id}-b-${idx}`,
            tightGap: idx < restGroups.length - 1,
            content: (
              <div className="resume-entry resume-entry-split-bullet">
                <BulletGroupList groups={[group]} isContinuation />
              </div>
            )
          });
        });
      }
    }
    return pieces;
  }

  if (section.id === 'certifications') {
    return section.items.map((item) => ({
      key: `cert-${item.id}`,
      tightGap: true,
      content: (
        <div className="resume-entry resume-compact-row">
          <div className="resume-one-line-heading">
            <strong>{item.headingText}</strong>
            {item.headingText && item.link && <strong> | </strong>}
            {item.link && (
              <a
                className="resume-inline-link"
                href={item.link.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.link.label}
              </a>
            )}
          </div>
        </div>
      )
    }));
  }

  if (section.id === 'leadership') {
    return section.items.map((item) => ({
      key: `lead-${item.id}`,
      tightGap: true,
      content: (
        <div className="resume-entry resume-compact-row">
          <div className="resume-one-line-heading">
            <strong>{item.headingText}</strong>
          </div>
          {item.descriptionLines.map((line, idx) => (
            <p key={idx}>{line}</p>
          ))}
        </div>
      )
    }));
  }

  if (section.id === 'publications') {
    return section.items.map((item) => ({
      key: `pub-${item.id}`,
      content: (
        <div className="resume-entry">
          <div className="resume-one-line-heading">
            {item.headingText && <strong>{item.headingText}</strong>}
            {item.headingText && item.link && <strong> | </strong>}
            {item.link && (
              <a
                className="resume-inline-link"
                href={item.link.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.link.label}
              </a>
            )}
          </div>
          {item.descriptionLines.map((line, idx) => (
            <p key={idx}>{line}</p>
          ))}
        </div>
      )
    }));
  }

  // References: Two-column grid rows (2 references per row)
  const pieces: SectionPiece[] = [];
  for (let i = 0; i < section.items.length; i += 2) {
    const left = section.items[i];
    const right = section.items[i + 1];
    pieces.push({
      key: `ref-row-${i}`,
      content: (
        <div className="resume-references-grid">
          <ReferenceColumn item={left} />
          {right && <ReferenceColumn item={right} />}
        </div>
      )
    });
  }
  return pieces;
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
      const pieces = buildGranularSectionPieces(section);
      if (pieces.length === 0) return [];
      const lastIdx = pieces.length - 1;
      return [
        <section
          className={`resume-block resume-section ${
            pieces.length === 1 ? 'is-section-end' : ''
          }`}
          data-preview-block
          key={`${section.id}-head`}
        >
          <h2>{section.title}</h2>
          {pieces[0].content}
        </section>,
        ...pieces.slice(1).map((piece, index) => {
          const isSectionEnd = index + 1 === lastIdx;
          return (
            <div
              className={`resume-block ${
                isSectionEnd
                  ? 'resume-section-end'
                  : piece.tightGap
                    ? 'resume-section-tight'
                    : 'resume-section-continuation'
              }`}
              data-preview-block
              key={piece.key}
            >
              {piece.content}
            </div>
          );
        })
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

  const measurePagination = useCallback(() => {
    const measure = measureRef.current;
    if (!measure) return;
    if (measure.offsetWidth < 100) return;

    const blockNodes = Array.from(
      measure.querySelectorAll<HTMLElement>('[data-preview-block]')
    );
    if (
      blockNodes.length > 0 &&
      blockNodes[0].getBoundingClientRect().height === 0
    ) {
      return;
    }

    const headerHeight =
      measure.querySelector<HTMLElement>('.resume-header')?.offsetHeight ?? 0;
    const marginPx = (docData.customization.pageMargin * 96) / 25.4;
    const footerPx = includePageNumbers ? 16 : 0;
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
  }, [docData.customization.pageMargin, includePageNumbers, onPageCountChange]);

  useLayoutEffect(() => {
    measurePagination();
  }, [blocks, docData.header, docData.customization, measurePagination]);

  useEffect(() => {
    const measure = measureRef.current;
    if (!measure) return;

    const observer = new ResizeObserver(() => {
      measurePagination();
    });
    observer.observe(measure);
    if (outerRef.current) {
      observer.observe(outerRef.current);
    }

    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => {
        if (!cancelled) measurePagination();
      });
    }
    const onWindowLoad = () => measurePagination();
    window.addEventListener('load', onWindowLoad);

    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener('load', onWindowLoad);
    };
  }, [measurePagination, blocks]);

  const header = (
    <header className="resume-header">
      <h1>{docData.header.name}</h1>
      {docData.header.title && <div className="resume-title">{docData.header.title}</div>}
      {docData.header.contacts.length > 0 && (
        <div className="resume-contact">
          {docData.header.contacts.map((contact, index) => (
            <span key={`${contact.label}-${index}`}>
              {index > 0 && <b aria-hidden="true">|</b>}
              {contact.href ? (
                <a
                  href={contact.href}
                  target={contact.href.startsWith('http') ? '_blank' : undefined}
                  rel={contact.href.startsWith('http') ? 'noopener noreferrer' : undefined}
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
