import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage
} from 'pdf-lib';
import type { CVData, CvCustomization } from '../../../types/cv';
import {
  buildDocumentData,
  type ContactItem,
  type ExportOptions,
  type NormalizedCvDocument
} from '../shared/documentData';
import {
  buildExportFilename,
  transliterateLatin,
  type ParsedColor
} from '../shared/formatting';
import { resolvePdfStyles, type PdfResolvedStyles } from './pdfStyles';

export type PdfExportResult = {
  bytes: Uint8Array;
  pageCount: number;
  filename: string;
};

type FontSet = {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
  charSets: Map<PDFFont, Set<number>>;
};

type LayoutItem = {
  height: number;
  keepWithNext?: boolean;
  render: (page: PDFPage, topY: number) => void;
};

type LayoutBlock = {
  items: LayoutItem[];
  totalHeight: number;
  marginBottom: number;
};

type RichRun = {
  text: string;
  font: PDFFont;
  color: ParsedColor;
};

function toRgb(color: ParsedColor) {
  return rgb(color.r, color.g, color.b);
}

async function loadFonts(pdfDoc: PDFDocument, styles: PdfResolvedStyles): Promise<FontSet> {
  const isSerif = styles.fontGroup === 'serif';
  const [regular, bold, italic, boldItalic] = await Promise.all([
    pdfDoc.embedFont(isSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica),
    pdfDoc.embedFont(isSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold),
    pdfDoc.embedFont(isSerif ? StandardFonts.TimesRomanItalic : StandardFonts.HelveticaOblique),
    pdfDoc.embedFont(isSerif ? StandardFonts.TimesRomanBoldItalic : StandardFonts.HelveticaBoldOblique)
  ]);

  const charSets = new Map<PDFFont, Set<number>>();
  for (const font of [regular, bold, italic, boldItalic]) {
    charSets.set(font, new Set(font.getCharacterSet()));
  }

  return { regular, bold, italic, boldItalic, charSets };
}

function sanitizeText(raw: string, font: PDFFont, charSets: Map<PDFFont, Set<number>>): string {
  if (!raw) return '';
  const allowed = charSets.get(font);
  const preNormalized = raw
    .replace(/[\u2010\u2011\u2012\u2212]/g, '-')
    .replace(/[\u00A0\u202F\u2009]/g, ' ')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/[\u200B-\u200D\uFEFF\uFE0E\uFE0F]/g, '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  if (!allowed) return preNormalized;

  let out = '';
  for (const ch of Array.from(preNormalized)) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (allowed.has(cp)) {
      out += ch;
      continue;
    }
    const decomposed = transliterateLatin(ch).normalize('NFKD');
    let matched = false;
    for (const sub of Array.from(decomposed)) {
      const subCp = sub.codePointAt(0);
      if (subCp !== undefined && allowed.has(subCp)) {
        out += sub;
        matched = true;
      }
    }
    if (!matched && allowed.has(63)) {
      if (!/[\u0300-\u036f]/.test(ch)) {
        out += '?';
      }
    }
  }
  return out;
}

function breakOversizedToken(
  token: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  if (!token) return [];
  if (font.widthOfTextAtSize(token, fontSize) <= maxWidth) {
    return [token];
  }

  // Split first by natural URL / identifier delimiters while keeping delimiters attached
  const naturalParts = token.match(/[^/\-_?&=.:]+[/\-_?&=.:]*|[/\-_?&=.:]+/g) ?? [token];
  const segments: string[] = [];

  const splitByChar = (piece: string): string[] => {
    const chars: string[] = [];
    let current = '';
    for (const ch of piece) {
      const candidate = current + ch;
      if (current && font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
        chars.push(current);
        current = ch;
      } else {
        current = candidate;
      }
    }
    if (current) chars.push(current);
    return chars;
  };

  let current = '';
  for (const part of naturalParts) {
    if (font.widthOfTextAtSize(part, fontSize) > maxWidth) {
      if (current) {
        segments.push(current);
        current = '';
      }
      const charPieces = splitByChar(part);
      for (let i = 0; i < charPieces.length - 1; i += 1) {
        segments.push(charPieces[i]);
      }
      current = charPieces[charPieces.length - 1] ?? '';
      continue;
    }

    const candidate = current + part;
    if (current && font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
      segments.push(current);
      current = part;
    } else {
      current = candidate;
    }
  }
  if (current) segments.push(current);
  return segments;
}

function wrapLines(
  rawText: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  charSets: Map<PDFFont, Set<number>>,
  firstLineMaxWidth?: number
): string[] {
  const safe = sanitizeText(rawText, font, charSets).trim();
  if (!safe) return [];

  const safeMax = Math.max(40, maxWidth);
  const firstMax = Math.max(40, firstLineMaxWidth ?? safeMax);

  const rawWords = safe.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let currentLine = '';

  const pushWord = (word: string) => {
    const activeLimit = lines.length === 0 ? firstMax : safeMax;
    if (!currentLine) {
      if (font.widthOfTextAtSize(word, fontSize) <= activeLimit) {
        currentLine = word;
      } else {
        const broken = breakOversizedToken(word, font, fontSize, activeLimit);
        for (let i = 0; i < broken.length - 1; i += 1) {
          lines.push(broken[i]);
        }
        currentLine = broken[broken.length - 1] ?? '';
      }
      return;
    }

    const candidate = `${currentLine} ${word}`;
    if (font.widthOfTextAtSize(candidate, fontSize) <= activeLimit) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = '';
      pushWord(word);
    }
  };

  for (const word of rawWords) {
    pushWord(word);
  }
  if (currentLine) {
    lines.push(currentLine);
  }
  return lines;
}

type PositionedSegment = {
  text: string;
  xOffset: number;
  font: PDFFont;
  color: ParsedColor;
};

function wrapRichRuns(
  runs: RichRun[],
  fontSize: number,
  maxWidth: number,
  charSets: Map<PDFFont, Set<number>>
): PositionedSegment[][] {
  type Token = {
    text: string;
    font: PDFFont;
    color: ParsedColor;
    spaceBefore: boolean;
  };

  const tokens: Token[] = [];
  const safeMax = Math.max(40, maxWidth);

  for (const run of runs) {
    const safe = sanitizeText(run.text, run.font, charSets);
    if (!safe) continue;
    const leadingSpace = /^\s/.test(safe);
    const trailingSpace = /\s$/.test(safe);
    const parts = safe.trim().split(/\s+/).filter(Boolean);
    parts.forEach((part, index) => {
      const pieces = breakOversizedToken(part, run.font, fontSize, safeMax);
      pieces.forEach((piece, pieceIdx) => {
        const spaceBefore =
          pieceIdx === 0 && (index > 0 || (tokens.length > 0 && leadingSpace));
        tokens.push({
          text: piece,
          font: run.font,
          color: run.color,
          spaceBefore
        });
      });
    });
    if (trailingSpace && tokens.length > 0) {
      // Mark that a subsequent run should have a space before its first token
      tokens.push({
        text: '',
        font: run.font,
        color: run.color,
        spaceBefore: true
      });
    }
  }

  const lines: PositionedSegment[][] = [];
  let currentLine: PositionedSegment[] = [];
  let cursorX = 0;
  let pendingSpace = false;

  for (const token of tokens) {
    if (!token.text) {
      pendingSpace = true;
      continue;
    }
    const needsSpace = currentLine.length > 0 && (token.spaceBefore || pendingSpace);
    pendingSpace = false;
    const spaceWidth = needsSpace ? token.font.widthOfTextAtSize(' ', fontSize) : 0;
    const wordWidth = token.font.widthOfTextAtSize(token.text, fontSize);

    if (currentLine.length > 0 && cursorX + spaceWidth + wordWidth > safeMax) {
      lines.push(currentLine);
      currentLine = [{ text: token.text, xOffset: 0, font: token.font, color: token.color }];
      cursorX = wordWidth;
    } else {
      const startX = cursorX + spaceWidth;
      currentLine.push({
        text: token.text,
        xOffset: startX,
        font: token.font,
        color: token.color
      });
      cursorX = startX + wordWidth;
    }
  }

  if (currentLine.length > 0) {
    lines.push(currentLine);
  }
  return lines;
}

function addUriLinkAnnotation(
  pdfDoc: PDFDocument,
  page: PDFPage,
  rect: { x: number; y: number; width: number; height: number },
  uri: string
) {
  const trimmed = uri.trim();
  if (!trimmed || rect.width <= 0 || rect.height <= 0) return;

  const annotRef = pdfDoc.context.register(
    pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [rect.x, rect.y, rect.x + rect.width, rect.y + rect.height],
      Border: [0, 0, 0],
      A: {
        Type: 'Action',
        S: 'URI',
        URI: PDFString.of(trimmed)
      }
    })
  );

  const existing = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (existing) {
    existing.push(annotRef);
  } else {
    page.node.set(PDFName.of('Annots'), pdfDoc.context.obj([annotRef]));
  }
}

function makeSpacerItem(height: number): LayoutItem {
  return {
    height: Math.max(0, height),
    render: () => {}
  };
}

function buildHeaderItems(
  pdfDoc: PDFDocument,
  docData: NormalizedCvDocument,
  styles: PdfResolvedStyles,
  fonts: FontSet
): LayoutItem[] {
  const items: LayoutItem[] = [];
  const { margin, contentWidth, headerAlign } = styles;

  // 1. Name (H1)
  const nameLines = wrapLines(
    docData.header.name,
    fonts.bold,
    styles.nameSize,
    contentWidth,
    fonts.charSets
  );
  const nameLineHeight = styles.nameSize * 1.18;
  for (const line of nameLines) {
    const lineWidth = fonts.bold.widthOfTextAtSize(line, styles.nameSize);
    items.push({
      height: nameLineHeight,
      render: (page, topY) => {
        const x =
          headerAlign === 'center'
            ? margin + Math.max(0, (contentWidth - lineWidth) / 2)
            : margin;
        const baselineY = topY - styles.nameSize * 0.88;
        page.drawText(line, {
          x,
          y: baselineY,
          size: styles.nameSize,
          font: fonts.bold,
          color: toRgb(styles.colors.primary)
        });
      }
    });
  }

  // 2. Professional Title
  if (docData.header.title) {
    items.push(makeSpacerItem(2));
    const titleLines = wrapLines(
      docData.header.title,
      fonts.bold,
      styles.titleSize,
      contentWidth,
      fonts.charSets
    );
    const titleLineHeight = styles.titleSize * 1.32;
    for (const line of titleLines) {
      const lineWidth = fonts.bold.widthOfTextAtSize(line, styles.titleSize);
      items.push({
        height: titleLineHeight,
        render: (page, topY) => {
          const x =
            headerAlign === 'center'
              ? margin + Math.max(0, (contentWidth - lineWidth) / 2)
              : margin;
          const baselineY = topY - styles.titleSize * 0.86;
          page.drawText(line, {
            x,
            y: baselineY,
            size: styles.titleSize,
            font: fonts.bold,
            color: toRgb(styles.colors.primary)
          });
        }
      });
    }
  }

  // 3. Contact line(s) with clickable links
  if (docData.header.contacts.length > 0) {
    items.push(makeSpacerItem(styles.titleGap));
    const separator = sanitizeText(' · ', fonts.regular, fonts.charSets);
    const sepWidth = fonts.regular.widthOfTextAtSize(separator, styles.contactSize);

    type PreparedContact = {
      text: string;
      width: number;
      href?: string;
      isContinuation?: boolean;
    };

    const prepared: PreparedContact[] = [];
    for (const contact of docData.header.contacts) {
      const safeLabel = sanitizeText(contact.label, fonts.regular, fonts.charSets).trim();
      if (!safeLabel) continue;
      const pieces = breakOversizedToken(
        safeLabel,
        fonts.regular,
        styles.contactSize,
        contentWidth
      );
      pieces.forEach((piece, pieceIdx) => {
        prepared.push({
          text: piece,
          width: fonts.regular.widthOfTextAtSize(piece, styles.contactSize),
          href: contact.href,
          isContinuation: pieceIdx > 0
        });
      });
    }

    // Group contacts into lines that fit contentWidth
    const contactLines: PreparedContact[][] = [];
    let currentLine: PreparedContact[] = [];
    let currentWidth = 0;

    for (const item of prepared) {
      const needsSep = currentLine.length > 0 && !item.isContinuation;
      const addedWidth = (needsSep ? sepWidth : 0) + item.width;
      if (currentLine.length > 0 && currentWidth + addedWidth > contentWidth) {
        contactLines.push(currentLine);
        currentLine = [item];
        currentWidth = item.width;
      } else {
        currentLine.push(item);
        currentWidth += addedWidth;
      }
    }
    if (currentLine.length > 0) {
      contactLines.push(currentLine);
    }

    const contactLineHeight = styles.contactSize * 1.38;
    for (const lineItems of contactLines) {
      const totalLineWidth = lineItems.reduce(
        (acc, item, idx) =>
          acc + item.width + (idx > 0 && !item.isContinuation ? sepWidth : 0),
        0
      );
      items.push({
        height: contactLineHeight,
        render: (page, topY) => {
          let cursorX =
            headerAlign === 'center'
              ? margin + Math.max(0, (contentWidth - totalLineWidth) / 2)
              : margin;
          const baselineY = topY - styles.contactSize * 0.85;

          lineItems.forEach((item, idx) => {
            if (idx > 0 && !item.isContinuation) {
              page.drawText(separator, {
                x: cursorX,
                y: baselineY,
                size: styles.contactSize,
                font: fonts.regular,
                color: toRgb(styles.colors.accent)
              });
              cursorX += sepWidth;
            }
            page.drawText(item.text, {
              x: cursorX,
              y: baselineY,
              size: styles.contactSize,
              font: fonts.regular,
              color: toRgb(styles.colors.primary)
            });
            if (item.href) {
              addUriLinkAnnotation(
                pdfDoc,
                page,
                {
                  x: cursorX,
                  y: baselineY - styles.contactSize * 0.22,
                  width: item.width,
                  height: styles.contactSize * 1.18
                },
                item.href
              );
            }
            cursorX += item.width;
          });
        }
      });
    }
  }

  // 4. Header bottom border & margin bottom
  const ruleBlockHeight = styles.headerPaddingBottom + styles.headerRuleWidth + styles.headerMarginBottom;
  items.push({
    height: ruleBlockHeight,
    render: (page, topY) => {
      const lineY = topY - styles.headerPaddingBottom;
      page.drawLine({
        start: { x: margin, y: lineY },
        end: { x: margin + contentWidth, y: lineY },
        thickness: styles.headerRuleWidth,
        color: toRgb(styles.headerRuleColor)
      });
    }
  });

  return items;
}

function buildSectionHeadingItems(
  title: string,
  styles: PdfResolvedStyles,
  fonts: FontSet
): LayoutItem[] {
  const upperTitle = title.toUpperCase();
  const lines = wrapLines(
    upperTitle,
    fonts.bold,
    styles.headingSize,
    styles.contentWidth,
    fonts.charSets
  );
  const lineHeight = styles.headingSize * 1.25;
  const items: LayoutItem[] = [];

  lines.forEach((line, index) => {
    const isLast = index === lines.length - 1;
    const extraHeight = isLast
      ? styles.sectionRulePadding + styles.sectionRuleWidth + styles.headingSpacing
      : 0;
    items.push({
      height: lineHeight + extraHeight,
      keepWithNext: true,
      render: (page, topY) => {
        const baselineY = topY - styles.headingSize * 0.86;
        page.drawText(line, {
          x: styles.margin,
          y: baselineY,
          size: styles.headingSize,
          font: fonts.bold,
          color: toRgb(styles.colors.primary)
        });
        if (isLast) {
          const ruleY = baselineY - styles.sectionRulePadding - 1;
          page.drawLine({
            start: { x: styles.margin, y: ruleY },
            end: { x: styles.margin + styles.contentWidth, y: ruleY },
            thickness: styles.sectionRuleWidth,
            color: toRgb(styles.colors.accent)
          });
        }
      }
    });
  });

  return items;
}

function buildParagraphItems(
  text: string,
  font: PDFFont,
  fontSize: number,
  color: ParsedColor,
  styles: PdfResolvedStyles,
  fonts: FontSet
): LayoutItem[] {
  const lines = wrapLines(text, font, fontSize, styles.contentWidth, fonts.charSets);
  const lineHeight = fontSize * styles.lineSpacing;
  return lines.map((line) => ({
    height: lineHeight,
    render: (page, topY) => {
      page.drawText(line, {
        x: styles.margin,
        y: topY - fontSize * 0.86,
        size: fontSize,
        font,
        color: toRgb(color)
      });
    }
  }));
}

function buildEntryTopItems(
  heading: string,
  dateRange: string,
  styles: PdfResolvedStyles,
  fonts: FontSet
): LayoutItem[] {
  const safeDate = sanitizeText(dateRange, fonts.regular, fonts.charSets).trim();
  const dateWidth = safeDate
    ? fonts.regular.widthOfTextAtSize(safeDate, styles.metaSize)
    : 0;
  const dateFitsInline = dateWidth > 0 && dateWidth <= styles.contentWidth * 0.44;
  const firstLineMaxWidth = dateFitsInline
    ? styles.contentWidth - dateWidth - 10
    : styles.contentWidth;

  const headingLines = heading.trim()
    ? wrapLines(
        heading,
        fonts.bold,
        styles.bodySize,
        styles.contentWidth,
        fonts.charSets,
        firstLineMaxWidth
      )
    : safeDate
      ? ['']
      : [];

  const lineHeight = styles.bodySize * styles.lineSpacing;
  const items: LayoutItem[] = [];

  headingLines.forEach((line, index) => {
    items.push({
      height: lineHeight,
      keepWithNext: index === 0,
      render: (page, topY) => {
        const baselineY = topY - styles.bodySize * 0.86;
        if (line) {
          page.drawText(line, {
            x: styles.margin,
            y: baselineY,
            size: styles.bodySize,
            font: fonts.bold,
            color: toRgb(styles.colors.primary)
          });
        }
        if (index === 0 && safeDate && dateFitsInline) {
          page.drawText(safeDate, {
            x: styles.margin + styles.contentWidth - dateWidth,
            y: baselineY,
            size: styles.metaSize,
            font: fonts.regular,
            color: toRgb(styles.colors.primary)
          });
        }
      }
    });
  });

  if (safeDate && !dateFitsInline) {
    items.push(
      ...buildParagraphItems(
        safeDate,
        fonts.regular,
        styles.metaSize,
        styles.colors.primary,
        styles,
        fonts
      )
    );
  }

  return items;
}

function buildLinkItems(
  pdfDoc: PDFDocument,
  label: string,
  href: string,
  styles: PdfResolvedStyles,
  fonts: FontSet
): LayoutItem[] {
  const lines = wrapLines(
    label,
    fonts.regular,
    styles.metaSize,
    styles.contentWidth,
    fonts.charSets
  );
  const lineHeight = styles.metaSize * styles.lineSpacing;
  return lines.map((line) => {
    const width = fonts.regular.widthOfTextAtSize(line, styles.metaSize);
    return {
      height: lineHeight,
      render: (page, topY) => {
        const baselineY = topY - styles.metaSize * 0.86;
        page.drawText(line, {
          x: styles.margin,
          y: baselineY,
          size: styles.metaSize,
          font: fonts.regular,
          color: toRgb(styles.colors.primary)
        });
        page.drawLine({
          start: { x: styles.margin, y: baselineY - 1.2 },
          end: { x: styles.margin + width, y: baselineY - 1.2 },
          thickness: 0.5,
          color: toRgb(styles.colors.accent)
        });
        addUriLinkAnnotation(
          pdfDoc,
          page,
          {
            x: styles.margin,
            y: baselineY - styles.metaSize * 0.22,
            width,
            height: styles.metaSize * 1.18
          },
          href
        );
      }
    };
  });
}

function buildBulletListItems(
  bullets: string[],
  styles: PdfResolvedStyles,
  fonts: FontSet
): LayoutItem[] {
  if (bullets.length === 0) return [];
  const items: LayoutItem[] = [makeSpacerItem(2)];
  const bulletGlyph = sanitizeText('•', fonts.regular, fonts.charSets) || '-';
  const textWidth = styles.contentWidth - styles.bulletIndent;
  const lineHeight = styles.bodySize * styles.lineSpacing;

  bullets.forEach((bullet, bulletIdx) => {
    const lines = wrapLines(
      bullet,
      fonts.regular,
      styles.bodySize,
      textWidth,
      fonts.charSets
    );
    // Keep individual short/medium bullet points together across page boundaries
    const keepBulletIntact = lines.length <= 4;
    lines.forEach((line, lineIdx) => {
      const isLastLine = lineIdx === lines.length - 1;
      const extraGap = isLastLine && bulletIdx < bullets.length - 1 ? styles.bulletGap : 0;
      items.push({
        height: lineHeight + extraGap,
        keepWithNext: keepBulletIntact && !isLastLine,
        render: (page, topY) => {
          const baselineY = topY - styles.bodySize * 0.86;
          if (lineIdx === 0) {
            page.drawText(bulletGlyph, {
              x: styles.margin + 2,
              y: baselineY,
              size: styles.bodySize,
              font: fonts.regular,
              color: toRgb(styles.colors.primary)
            });
          }
          page.drawText(line, {
            x: styles.margin + styles.bulletIndent,
            y: baselineY,
            size: styles.bodySize,
            font: fonts.regular,
            color: toRgb(styles.colors.primary)
          });
        }
      });
    });
  });

  return items;
}

function buildRichParagraphItems(
  runs: RichRun[],
  fontSize: number,
  styles: PdfResolvedStyles,
  fonts: FontSet
): LayoutItem[] {
  const lines = wrapRichRuns(runs, fontSize, styles.contentWidth, fonts.charSets);
  const lineHeight = fontSize * styles.lineSpacing;
  return lines.map((segments) => ({
    height: lineHeight,
    render: (page, topY) => {
      const baselineY = topY - fontSize * 0.86;
      for (const seg of segments) {
        page.drawText(seg.text, {
          x: styles.margin + seg.xOffset,
          y: baselineY,
          size: fontSize,
          font: seg.font,
          color: toRgb(seg.color)
        });
      }
    }
  }));
}

function buildSectionBlocks(
  pdfDoc: PDFDocument,
  docData: NormalizedCvDocument,
  styles: PdfResolvedStyles,
  fonts: FontSet
): LayoutBlock[] {
  const blocks: LayoutBlock[] = [];

  for (const section of docData.sections) {
    const headingItems = buildSectionHeadingItems(section.title, styles, fonts);
    const entryItemGroups: LayoutItem[][] = [];

    if (section.id === 'summary') {
      section.paragraphs.forEach((paragraph) => {
        entryItemGroups.push(
          buildParagraphItems(
            paragraph,
            fonts.regular,
            styles.bodySize,
            styles.colors.primary,
            styles,
            fonts
          )
        );
      });
    } else if (section.id === 'experience') {
      section.items.forEach((item) => {
        const entryItems: LayoutItem[] = [
          ...buildEntryTopItems(item.heading, item.dateRange, styles, fonts)
        ];
        if (item.meta) {
          entryItems.push(
            ...buildParagraphItems(
              item.meta,
              fonts.italic,
              styles.metaSize,
              styles.colors.primary,
              styles,
              fonts
            )
          );
        }
        if (item.descriptionFormat === 'paragraph') {
          item.paragraphs.forEach((paragraph) => {
            entryItems.push(
              ...buildParagraphItems(
                paragraph,
                fonts.regular,
                styles.bodySize,
                styles.colors.primary,
                styles,
                fonts
              )
            );
          });
        } else {
          entryItems.push(...buildBulletListItems(item.bullets, styles, fonts));
        }
        if (entryItems.length > 0) entryItemGroups.push(entryItems);
      });
    } else if (section.id === 'education') {
      section.items.forEach((item) => {
        const entryItems: LayoutItem[] = [
          ...buildEntryTopItems(item.heading, item.dateRange, styles, fonts)
        ];
        if (item.meta) {
          entryItems.push(
            ...buildParagraphItems(
              item.meta,
              fonts.italic,
              styles.metaSize,
              styles.colors.primary,
              styles,
              fonts
            )
          );
        }
        item.descriptionLines.forEach((line) => {
          entryItems.push(
            ...buildParagraphItems(
              line,
              fonts.regular,
              styles.bodySize,
              styles.colors.primary,
              styles,
              fonts
            )
          );
        });
        if (entryItems.length > 0) entryItemGroups.push(entryItems);
      });
    } else if (section.id === 'skills') {
      section.items.forEach((item) => {
        const richItems = buildRichParagraphItems(
          [
            { text: `${item.category}: `, font: fonts.bold, color: styles.colors.primary },
            { text: item.skills, font: fonts.regular, color: styles.colors.primary }
          ],
          styles.bodySize,
          styles,
          fonts
        );
        if (richItems.length > 0) entryItemGroups.push(richItems);
      });
    } else if (section.id === 'projects') {
      section.items.forEach((item) => {
        const entryItems: LayoutItem[] = [
          ...buildEntryTopItems(item.heading, item.dateRange, styles, fonts)
        ];
        if (item.meta) {
          entryItems.push(
            ...buildParagraphItems(
              item.meta,
              fonts.italic,
              styles.metaSize,
              styles.colors.primary,
              styles,
              fonts
            )
          );
        }
        if (item.link) {
          entryItems.push(
            ...buildLinkItems(pdfDoc, item.link.label, item.link.href, styles, fonts)
          );
        }
        if (item.descriptionFormat === 'paragraph') {
          item.paragraphs.forEach((paragraph) => {
            entryItems.push(
              ...buildParagraphItems(
                paragraph,
                fonts.regular,
                styles.bodySize,
                styles.colors.primary,
                styles,
                fonts
              )
            );
          });
        } else if (item.bullets.length > 0) {
          entryItems.push(...buildBulletListItems(item.bullets, styles, fonts));
        }
        if (item.technologies) {
          entryItems.push(
            ...buildParagraphItems(
              item.technologies,
              fonts.italic,
              styles.metaSize,
              styles.colors.primary,
              styles,
              fonts
            )
          );
        }
        if (entryItems.length > 0) entryItemGroups.push(entryItems);
      });
    } else if (section.id === 'certifications') {
      section.items.forEach((item) => {
        const entryItems: LayoutItem[] = [
          ...buildEntryTopItems(item.heading, item.date, styles, fonts)
        ];
        if (item.link) {
          entryItems.push(
            ...buildLinkItems(pdfDoc, item.link.label, item.link.href, styles, fonts)
          );
        }
        if (entryItems.length > 0) entryItemGroups.push(entryItems);
      });
    } else if (section.id === 'leadership') {
      section.items.forEach((item) => {
        const entryItems: LayoutItem[] = [
          ...buildEntryTopItems(item.heading, item.dateRange, styles, fonts)
        ];
        if (item.meta) {
          entryItems.push(
            ...buildParagraphItems(
              item.meta,
              fonts.italic,
              styles.metaSize,
              styles.colors.primary,
              styles,
              fonts
            )
          );
        }
        item.descriptionLines.forEach((line) => {
          entryItems.push(
            ...buildParagraphItems(
              line,
              fonts.regular,
              styles.bodySize,
              styles.colors.primary,
              styles,
              fonts
            )
          );
        });
        if (entryItems.length > 0) entryItemGroups.push(entryItems);
      });
    } else if (section.id === 'additional') {
      section.items.forEach((item) => {
        const richItems = buildRichParagraphItems(
          [
            { text: `${item.label}: `, font: fonts.bold, color: styles.colors.primary },
            { text: item.value, font: fonts.regular, color: styles.colors.primary }
          ],
          styles.bodySize,
          styles,
          fonts
        );
        if (richItems.length > 0) entryItemGroups.push(richItems);
      });
    }

    if (entryItemGroups.length === 0) continue;

    const intraEntryGap =
      section.id === 'skills' || section.id === 'additional'
        ? Math.min(3, styles.entrySpacing)
        : styles.entrySpacing;

    entryItemGroups.forEach((group, idx) => {
      const combinedItems = idx === 0 ? [...headingItems, ...group] : group;
      const totalHeight = combinedItems.reduce((sum, item) => sum + item.height, 0);
      const isLastInSection = idx === entryItemGroups.length - 1;
      blocks.push({
        items: combinedItems,
        totalHeight,
        marginBottom: isLastInSection ? styles.sectionSpacing : intraEntryGap
      });
    });
  }

  return blocks;
}

export async function generateCvPdf(
  cv: CVData,
  customization: CvCustomization,
  options?: ExportOptions
): Promise<PdfExportResult> {
  const docData = buildDocumentData(cv, customization, options);
  const styles = resolvePdfStyles(docData.customization, docData.options.includePageNumbers);

  const pdfDoc = await PDFDocument.create();
  const fonts = await loadFonts(pdfDoc, styles);

  pdfDoc.setTitle(`${docData.header.name} — CV`);
  pdfDoc.setAuthor(docData.header.name);
  pdfDoc.setSubject('Curriculum Vitae');
  pdfDoc.setCreator('ClearCV');
  pdfDoc.setProducer(`ClearCV (${styles.requestedFont}, ${styles.template})`);

  const headerItems = buildHeaderItems(pdfDoc, docData, styles, fonts);
  const blocks = buildSectionBlocks(pdfDoc, docData, styles, fonts);

  const topBound = styles.pageHeight - styles.margin;
  const bottomBound = styles.margin + styles.footerReserve;
  const fullPageCapacity = Math.max(120, topBound - bottomBound);

  const pages: PDFPage[] = [];
  const createPage = () => {
    const page = pdfDoc.addPage([styles.pageWidth, styles.pageHeight]);
    pages.push(page);
    return page;
  };

  let currentPage = createPage();
  let cursorY = topBound;

  // Render header on page 1 (flows onto page 2 only if header itself is extraordinarily long)
  for (const item of headerItems) {
    if (cursorY - item.height < bottomBound - 0.5 && cursorY < topBound - 0.5) {
      currentPage = createPage();
      cursorY = topBound;
    }
    item.render(currentPage, cursorY);
    cursorY -= item.height;
  }

  // Render blocks with keep-together rules for headings + entries
  for (const block of blocks) {
    const available = cursorY - bottomBound;
    const pageHasContent = cursorY < topBound - 0.5;

    if (block.totalHeight <= available + 0.5) {
      for (const item of block.items) {
        item.render(currentPage, cursorY);
        cursorY -= item.height;
      }
      cursorY = Math.max(bottomBound, cursorY - block.marginBottom);
      continue;
    }

    if (pageHasContent && block.totalHeight <= fullPageCapacity) {
      currentPage = createPage();
      cursorY = topBound;
      for (const item of block.items) {
        item.render(currentPage, cursorY);
        cursorY -= item.height;
      }
      cursorY = Math.max(bottomBound, cursorY - block.marginBottom);
      continue;
    }

    // Oversized block (> 1 full page): ensure section heading is not orphaned at bottom
    if (pageHasContent) {
      let minLeadHeight = 0;
      let countAfterKeep = 0;
      for (const item of block.items) {
        minLeadHeight += item.height;
        if (!item.keepWithNext) {
          countAfterKeep += 1;
          if (countAfterKeep >= 2) break;
        }
      }
      if (minLeadHeight > available + 0.5) {
        currentPage = createPage();
        cursorY = topBound;
      }
    }

    for (let i = 0; i < block.items.length; i += 1) {
      const item = block.items[i];
      const nextHeight = item.keepWithNext ? block.items[i + 1]?.height ?? 0 : 0;
      if (cursorY - (item.height + nextHeight) < bottomBound - 0.5 && cursorY < topBound - 0.5) {
        currentPage = createPage();
        cursorY = topBound;
      }
      item.render(currentPage, cursorY);
      cursorY -= item.height;
    }
    cursorY = Math.max(bottomBound, cursorY - block.marginBottom);
  }

  // Render optional page numbers ("Page X of Y")
  if (docData.options.includePageNumbers) {
    const totalPages = pages.length;
    const footerY = Math.max(14, styles.margin - 12);
    pages.forEach((page, index) => {
      const label = sanitizeText(
        `Page ${index + 1} of ${totalPages}`,
        fonts.regular,
        fonts.charSets
      );
      const labelWidth = fonts.regular.widthOfTextAtSize(label, styles.footerSize);
      page.drawText(label, {
        x: styles.margin + styles.contentWidth - labelWidth,
        y: footerY,
        size: styles.footerSize,
        font: fonts.regular,
        color: toRgb(styles.colors.primary)
      });
    });
  }

  const bytes = await pdfDoc.save({ useObjectStreams: false });
  return {
    bytes,
    pageCount: pages.length,
    filename: buildExportFilename(cv.personal.name, 'pdf')
  };
}
