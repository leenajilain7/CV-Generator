import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
  rgb,
  setWordSpacing,
  type PDFFont,
  type PDFPage
} from 'pdf-lib';
import type { CVData, CvCustomization } from '../../../types/cv';
import {
  buildDocumentData,
  type ExportOptions,
  type NormalizedBullet,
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
  splittable?: boolean;
};

type RichRun = {
  text: string;
  font: PDFFont;
  color: ParsedColor;
  href?: string;
  underline?: boolean;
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
    pdfDoc.embedFont(
      isSerif ? StandardFonts.TimesRomanBoldItalic : StandardFonts.HelveticaBoldOblique
    )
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
  width: number;
  font: PDFFont;
  color: ParsedColor;
  href?: string;
  underline?: boolean;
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
    href?: string;
    underline?: boolean;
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
          href: run.href,
          underline: run.underline,
          spaceBefore
        });
      });
    });
    if (trailingSpace && tokens.length > 0) {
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
      currentLine = [
        {
          text: token.text,
          xOffset: 0,
          width: wordWidth,
          font: token.font,
          color: token.color,
          href: token.href,
          underline: token.underline
        }
      ];
      cursorX = wordWidth;
    } else {
      const prev = currentLine[currentLine.length - 1];
      if (
        prev &&
        prev.font === token.font &&
        prev.color.r === token.color.r &&
        prev.color.g === token.color.g &&
        prev.color.b === token.color.b &&
        prev.href === token.href &&
        Boolean(prev.underline) === Boolean(token.underline)
      ) {
        prev.text = `${prev.text}${needsSpace ? ' ' : ''}${token.text}`;
        prev.width = prev.font.widthOfTextAtSize(prev.text, fontSize);
        cursorX = prev.xOffset + prev.width;
      } else {
        if (prev && needsSpace && !prev.underline) {
          prev.text = `${prev.text} `;
          prev.width = prev.font.widthOfTextAtSize(prev.text, fontSize);
          cursorX = prev.xOffset + prev.width;
          currentLine.push({
            text: token.text,
            xOffset: cursorX,
            width: wordWidth,
            font: token.font,
            color: token.color,
            href: token.href,
            underline: token.underline
          });
          cursorX += wordWidth;
        } else {
          const startX = cursorX + spaceWidth;
          currentLine.push({
            text: token.text,
            xOffset: startX,
            width: wordWidth,
            font: token.font,
            color: token.color,
            href: token.href,
            underline: token.underline
          });
          cursorX = startX + wordWidth;
        }
      }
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

  // 1. Candidate Name (24–28 pt Bold, Accent colour)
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
          color: toRgb(styles.colors.accent)
        });
      }
    });
  }

  // 2. Professional Title (Accent colour)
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
            color: toRgb(styles.colors.accent)
          });
        }
      });
    }
  }

  // 3. Contact line(s) in Primary colour with pipe separators, no header bottom divider
  if (docData.header.contacts.length > 0) {
    items.push(makeSpacerItem(styles.titleGap));
    const separator = sanitizeText(' | ', fonts.regular, fonts.charSets);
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
              color: toRgb(styles.colors.accent)
            });
            if (item.href) {
              if (item.href.startsWith('http')) {
                page.drawLine({
                  start: { x: cursorX, y: baselineY - 1.2 },
                  end: { x: cursorX + item.width, y: baselineY - 1.2 },
                  thickness: 0.5,
                  color: toRgb(styles.colors.accent)
                });
              }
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

  // Natural spacing after header — NO horizontal divider line
  items.push(makeSpacerItem(styles.headerMarginBottom));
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
          color: toRgb(styles.colors.accent)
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
  fonts: FontSet,
  keepWithFollowing = false,
  maxWidth?: number,
  justify = false
): LayoutItem[] {
  const targetWidth = maxWidth ?? styles.contentWidth;
  const lines = wrapLines(
    text,
    font,
    fontSize,
    targetWidth,
    fonts.charSets
  );
  const lineHeight = fontSize * styles.lineSpacing;
  const maxExtraWordSpace = font.widthOfTextAtSize(' ', fontSize) * 3.5;

  return lines.map((line, index) => {
    const isLastLine = index === lines.length - 1;
    const spaceCount = (line.match(/ /g) || []).length;
    const textWidth = font.widthOfTextAtSize(line, fontSize);
    const extraWordSpace =
      justify && !isLastLine && spaceCount > 0
        ? (targetWidth - textWidth) / spaceCount
        : 0;
    const shouldJustify =
      extraWordSpace > 0.05 && extraWordSpace <= maxExtraWordSpace;

    return {
      height: lineHeight,
      keepWithNext: !isLastLine || keepWithFollowing,
      render: (page, topY) => {
        if (shouldJustify) {
          page.pushOperators(setWordSpacing(extraWordSpace));
        }
        page.drawText(line, {
          x: styles.margin,
          y: topY - fontSize * 0.86,
          size: fontSize,
          font,
          color: toRgb(color)
        });
        if (shouldJustify) {
          page.pushOperators(setWordSpacing(0));
        }
      }
    };
  });
}

function buildRichParagraphItems(
  pdfDoc: PDFDocument,
  runs: RichRun[],
  fontSize: number,
  styles: PdfResolvedStyles,
  fonts: FontSet,
  keepWithFollowing = false
): LayoutItem[] {
  const lines = wrapRichRuns(runs, fontSize, styles.contentWidth, fonts.charSets);
  const lineHeight = fontSize * styles.lineSpacing;
  return lines.map((segments, lineIdx) => ({
    height: lineHeight,
    keepWithNext:
      lineIdx < lines.length - 1 || (keepWithFollowing && lineIdx === lines.length - 1),
    render: (page, topY) => {
      const baselineY = topY - fontSize * 0.86;
      for (const seg of segments) {
        const drawX = styles.margin + seg.xOffset;
        page.drawText(seg.text, {
          x: drawX,
          y: baselineY,
          size: fontSize,
          font: seg.font,
          color: toRgb(seg.color)
        });
        if (seg.underline) {
          page.drawLine({
            start: { x: drawX, y: baselineY - 1.2 },
            end: { x: drawX + seg.width, y: baselineY - 1.2 },
            thickness: 0.6,
            color: toRgb(styles.colors.accent)
          });
        }
        if (seg.href) {
          addUriLinkAnnotation(
            pdfDoc,
            page,
            {
              x: drawX,
              y: baselineY - fontSize * 0.22,
              width: seg.width,
              height: fontSize * 1.18
            },
            seg.href
          );
        }
      }
    }
  }));
}

function buildOneLineHeadingWithOptionalLink(
  pdfDoc: PDFDocument,
  headingText: string,
  link: { label: string; href: string } | undefined,
  keepWithFollowing: boolean,
  styles: PdfResolvedStyles,
  fonts: FontSet
): LayoutItem[] {
  const runs: RichRun[] = [];
  if (headingText.trim()) {
    runs.push({
      text: headingText.trim(),
      font: fonts.bold,
      color: styles.colors.primary
    });
  }
  if (link) {
    if (runs.length > 0) {
      runs.push({
        text: ' | ',
        font: fonts.bold,
        color: styles.colors.primary
      });
    }
    runs.push({
      text: link.label,
      font: fonts.bold,
      color: styles.colors.primary,
      href: link.href,
      underline: true
    });
  }
  if (runs.length === 0) return [];
  return buildRichParagraphItems(
    pdfDoc,
    runs,
    styles.bodySize,
    styles,
    fonts,
    keepWithFollowing
  );
}

function buildNestedBulletListItems(
  bulletItems: NormalizedBullet[],
  styles: PdfResolvedStyles,
  fonts: FontSet,
  keepInitialBullets = 0
): LayoutItem[] {
  if (bulletItems.length === 0) return [];
  const items: LayoutItem[] = [{ ...makeSpacerItem(1.5), keepWithNext: true }];
  const mainGlyph = sanitizeText('•', fonts.regular, fonts.charSets) || '-';
  const nestedOffset = 13;
  const lineHeight = styles.bodySize * styles.lineSpacing;

  bulletItems.forEach((bulletItem, bulletIdx) => {
    const isNested = bulletItem.level === 1;
    const indent = styles.bulletIndent + (isNested ? nestedOffset : 0);
    const textWidth = styles.contentWidth - indent;
    const lines = wrapLines(
      bulletItem.text,
      fonts.regular,
      styles.bodySize,
      textWidth,
      fonts.charSets
    );
    const keepBulletIntact = lines.length <= 4;
    const chainToNextBullet = bulletIdx + 1 < keepInitialBullets;

    lines.forEach((line, lineIdx) => {
      const isLastLine = lineIdx === lines.length - 1;
      const extraGap =
        isLastLine && bulletIdx < bulletItems.length - 1 ? styles.bulletGap : 0;
      items.push({
        height: lineHeight + extraGap,
        keepWithNext: (keepBulletIntact && !isLastLine) || (isLastLine && chainToNextBullet),
        render: (page, topY) => {
          const baselineY = topY - styles.bodySize * 0.86;
          if (lineIdx === 0) {
            if (isNested) {
              page.drawCircle({
                x: styles.margin + nestedOffset + 4,
                y: baselineY + styles.bodySize * 0.28,
                size: 1.45,
                borderWidth: 0.65,
                borderColor: toRgb(styles.colors.primary)
              });
            } else {
              page.drawText(mainGlyph, {
                x: styles.margin + 2,
                y: baselineY,
                size: styles.bodySize,
                font: fonts.regular,
                color: toRgb(styles.colors.primary)
              });
            }
          }
          page.drawText(line, {
            x: styles.margin + indent,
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

type ColumnDrawLine = {
  height: number;
  draw: (page: PDFPage, baseX: number, topY: number) => void;
};

function buildReferenceColumnLines(
  pdfDoc: PDFDocument,
  item: {
    name: string;
    title: string;
    organization: string;
    email?: { label: string; href: string };
    phone?: { label: string; href: string };
  },
  colWidth: number,
  styles: PdfResolvedStyles,
  fonts: FontSet
): ColumnDrawLine[] {
  const linesOut: ColumnDrawLine[] = [];
  const fontSize = styles.bodySize;
  const lineHeight = fontSize * styles.lineSpacing;

  const pushPlain = (text: string, font: PDFFont) => {
    const wrapped = wrapLines(text, font, fontSize, colWidth, fonts.charSets);
    for (const line of wrapped) {
      linesOut.push({
        height: lineHeight,
        draw: (page, baseX, topY) => {
          page.drawText(line, {
            x: baseX,
            y: topY - fontSize * 0.86,
            size: fontSize,
            font,
            color: toRgb(styles.colors.primary)
          });
        }
      });
    }
  };

  const pushRich = (runs: RichRun[]) => {
    const wrapped = wrapRichRuns(runs, fontSize, colWidth, fonts.charSets);
    for (const segments of wrapped) {
      linesOut.push({
        height: lineHeight,
        draw: (page, baseX, topY) => {
          const baselineY = topY - fontSize * 0.86;
          for (const seg of segments) {
            const drawX = baseX + seg.xOffset;
            page.drawText(seg.text, {
              x: drawX,
              y: baselineY,
              size: fontSize,
              font: seg.font,
              color: toRgb(seg.color)
            });
            if (seg.underline) {
              page.drawLine({
                start: { x: drawX, y: baselineY - 1.2 },
                end: { x: drawX + seg.width, y: baselineY - 1.2 },
                thickness: 0.6,
                color: toRgb(styles.colors.accent)
              });
            }
            if (seg.href) {
              addUriLinkAnnotation(
                pdfDoc,
                page,
                {
                  x: drawX,
                  y: baselineY - fontSize * 0.22,
                  width: seg.width,
                  height: fontSize * 1.18
                },
                seg.href
              );
            }
          }
        }
      });
    }
  };

  pushPlain(item.name, fonts.bold);
  if (item.title) pushPlain(item.title, fonts.regular);
  if (item.organization) pushPlain(item.organization, fonts.regular);
  if (item.email) {
    pushRich([
      { text: 'Email: ', font: fonts.bold, color: styles.colors.primary },
      {
        text: item.email.label,
        font: fonts.regular,
        color: styles.colors.primary,
        href: item.email.href,
        underline: true
      }
    ]);
  }
  if (item.phone) {
    pushRich([
      { text: 'Phone: ', font: fonts.bold, color: styles.colors.primary },
      {
        text: item.phone.label,
        font: fonts.regular,
        color: styles.colors.primary,
        href: item.phone.href
      }
    ]);
  }

  return linesOut;
}

function buildTwoColumnReferenceRowItem(
  pdfDoc: PDFDocument,
  leftItem: {
    name: string;
    title: string;
    organization: string;
    email?: { label: string; href: string };
    phone?: { label: string; href: string };
  },
  rightItem:
    | {
        name: string;
        title: string;
        organization: string;
        email?: { label: string; href: string };
        phone?: { label: string; href: string };
      }
    | undefined,
  styles: PdfResolvedStyles,
  fonts: FontSet,
  rowBottomGap: number
): LayoutItem {
  const colGap = 18;
  const colWidth = (styles.contentWidth - colGap) / 2;
  const leftLines = buildReferenceColumnLines(pdfDoc, leftItem, colWidth, styles, fonts);
  const rightLines = rightItem
    ? buildReferenceColumnLines(pdfDoc, rightItem, colWidth, styles, fonts)
    : [];

  const leftHeight = leftLines.reduce((sum, l) => sum + l.height, 0);
  const rightHeight = rightLines.reduce((sum, l) => sum + l.height, 0);
  const totalHeight = Math.max(leftHeight, rightHeight) + rowBottomGap;

  return {
    height: totalHeight,
    render: (page, topY) => {
      let yLeft = topY;
      for (const line of leftLines) {
        line.draw(page, styles.margin, yLeft);
        yLeft -= line.height;
      }
      if (rightLines.length > 0) {
        let yRight = topY;
        const rightX = styles.margin + colWidth + colGap;
        for (const line of rightLines) {
          line.draw(page, rightX, yRight);
          yRight -= line.height;
        }
      }
    }
  };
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
            fonts,
            false,
            undefined,
            true
          )
        );
      });
    } else if (section.id === 'skills') {
      section.items.forEach((item) => {
        const richItems = buildRichParagraphItems(
          pdfDoc,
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
    } else if (section.id === 'education') {
      section.items.forEach((item) => {
        const hasFollowing = Boolean(item.meta) || item.descriptionLines.length > 0;
        const entryItems: LayoutItem[] = [
          ...buildOneLineHeadingWithOptionalLink(
            pdfDoc,
            item.heading,
            undefined,
            hasFollowing,
            styles,
            fonts
          )
        ];
        if (item.meta) {
          entryItems.push(
            ...buildParagraphItems(
              item.meta,
              fonts.regular,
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
    } else if (section.id === 'experience') {
      section.items.forEach((item) => {
        const hasBody =
          item.descriptionFormat === 'paragraph'
            ? item.paragraphs.length > 0
            : item.bulletItems.length > 0;
        const entryItems: LayoutItem[] = [
          ...buildOneLineHeadingWithOptionalLink(
            pdfDoc,
            item.heading,
            undefined,
            Boolean(item.meta) || hasBody,
            styles,
            fonts
          )
        ];
        if (item.meta) {
          entryItems.push(
            ...buildParagraphItems(
              item.meta,
              fonts.regular,
              styles.metaSize,
              styles.colors.primary,
              styles,
              fonts,
              hasBody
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
          entryItems.push(
            ...buildNestedBulletListItems(item.bulletItems, styles, fonts, 1)
          );
        }
        if (entryItems.length > 0) entryItemGroups.push(entryItems);
      });
    } else if (section.id === 'projects') {
      section.items.forEach((item) => {
        const hasBody =
          item.descriptionFormat === 'paragraph'
            ? item.paragraphs.length > 0
            : item.bulletItems.length > 0;
        const hasMoreAfterHeading =
          item.shortDescriptionParagraphs.length > 0 ||
          Boolean(item.roleLine) ||
          Boolean(item.technologiesLine) ||
          hasBody;

        const entryItems: LayoutItem[] = [
          ...buildOneLineHeadingWithOptionalLink(
            pdfDoc,
            item.headingText,
            item.link,
            hasMoreAfterHeading,
            styles,
            fonts
          )
        ];

        item.shortDescriptionParagraphs.forEach((paragraph, idx) => {
          const isLastShort = idx === item.shortDescriptionParagraphs.length - 1;
          const keepNext =
            !isLastShort ||
            Boolean(item.roleLine) ||
            Boolean(item.technologiesLine) ||
            hasBody;
          entryItems.push(
            ...buildParagraphItems(
              paragraph,
              fonts.regular,
              styles.bodySize,
              styles.colors.primary,
              styles,
              fonts,
              keepNext
            )
          );
        });

        if (item.roleLine) {
          entryItems.push(
            ...buildRichParagraphItems(
              pdfDoc,
              [
                { text: 'Role: ', font: fonts.bold, color: styles.colors.primary },
                { text: item.roleLine, font: fonts.regular, color: styles.colors.primary }
              ],
              styles.bodySize,
              styles,
              fonts,
              Boolean(item.technologiesLine) || hasBody
            )
          );
        }

        if (item.technologiesLine) {
          entryItems.push(
            ...buildRichParagraphItems(
              pdfDoc,
              [
                {
                  text: 'Technologies: ',
                  font: fonts.bold,
                  color: styles.colors.primary
                },
                {
                  text: item.technologiesLine,
                  font: fonts.regular,
                  color: styles.colors.primary
                }
              ],
              styles.bodySize,
              styles,
              fonts,
              hasBody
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
        } else if (item.bulletItems.length > 0) {
          entryItems.push(
            ...buildNestedBulletListItems(item.bulletItems, styles, fonts, 1)
          );
        }

        if (entryItems.length > 0) entryItemGroups.push(entryItems);
      });
    } else if (section.id === 'certifications') {
      section.items.forEach((item) => {
        const entryItems = buildOneLineHeadingWithOptionalLink(
          pdfDoc,
          item.headingText,
          item.link,
          false,
          styles,
          fonts
        );
        if (entryItems.length > 0) entryItemGroups.push(entryItems);
      });
    } else if (section.id === 'leadership') {
      section.items.forEach((item) => {
        const hasFollowing = Boolean(item.meta) || item.descriptionLines.length > 0;
        const entryItems: LayoutItem[] = [
          ...buildOneLineHeadingWithOptionalLink(
            pdfDoc,
            item.headingText,
            undefined,
            hasFollowing,
            styles,
            fonts
          )
        ];
        if (item.meta) {
          entryItems.push(
            ...buildParagraphItems(
              item.meta,
              fonts.regular,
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
    } else if (section.id === 'publications') {
      section.items.forEach((item) => {
        const entryItems: LayoutItem[] = [
          ...buildOneLineHeadingWithOptionalLink(
            pdfDoc,
            item.headingText,
            item.link,
            item.descriptionLines.length > 0,
            styles,
            fonts
          )
        ];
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
    } else if (section.id === 'references') {
      const rowCount = Math.ceil(section.items.length / 2);
      const allRefRows: LayoutItem[] = [];
      for (let i = 0; i < section.items.length; i += 2) {
        const isLastRow = i + 2 >= section.items.length;
        const rowItem = buildTwoColumnReferenceRowItem(
          pdfDoc,
          section.items[i],
          section.items[i + 1],
          styles,
          fonts,
          isLastRow ? 0 : Math.max(4, styles.entrySpacing)
        );
        allRefRows.push(rowItem);
      }
      if (rowCount === 1 || rowCount === 2) {
        // Group 1-4 references together when possible, keeping Row 1 with heading cleanly
        entryItemGroups.push(allRefRows);
      } else {
        for (const row of allRefRows) {
          entryItemGroups.push([row]);
        }
      }
    }

    if (entryItemGroups.length === 0) continue;

    const intraEntryGap =
      section.id === 'skills' ||
      section.id === 'certifications' ||
      section.id === 'leadership'
        ? Math.min(2.5, styles.entrySpacing)
        : styles.entrySpacing;

    entryItemGroups.forEach((group, idx) => {
      const combinedItems = idx === 0 ? [...headingItems, ...group] : group;
      const totalHeight = combinedItems.reduce((sum, item) => sum + item.height, 0);
      const isLastInSection = idx === entryItemGroups.length - 1;
      const isSplittable =
        section.id === 'projects' ||
        section.id === 'experience' ||
        section.id === 'references';
      blocks.push({
        items: combinedItems,
        totalHeight,
        marginBottom: isLastInSection ? styles.sectionSpacing : intraEntryGap,
        splittable: isSplittable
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

  for (const item of headerItems) {
    if (cursorY - item.height < bottomBound - 0.5 && cursorY < topBound - 0.5) {
      currentPage = createPage();
      cursorY = topBound;
    }
    item.render(currentPage, cursorY);
    cursorY -= item.height;
  }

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

    // Compute the indivisible leading cluster height (e.g. heading + project info + initial bullet)
    let leadClusterHeight = 0;
    for (let k = 0; k < block.items.length; k += 1) {
      leadClusterHeight += block.items[k].height;
      if (!block.items[k].keepWithNext) break;
    }

    const canSplitOnCurrentPage =
      Boolean(block.splittable) && leadClusterHeight <= available + 0.5;

    if (pageHasContent && block.totalHeight <= fullPageCapacity && !canSplitOnCurrentPage) {
      currentPage = createPage();
      cursorY = topBound;
      for (const item of block.items) {
        item.render(currentPage, cursorY);
        cursorY -= item.height;
      }
      cursorY = Math.max(bottomBound, cursorY - block.marginBottom);
      continue;
    }

    if (pageHasContent && leadClusterHeight > available + 0.5) {
      currentPage = createPage();
      cursorY = topBound;
    }

    for (let i = 0; i < block.items.length; i += 1) {
      const item = block.items[i];
      let keepClusterHeight = item.height;
      let j = i;
      while (block.items[j]?.keepWithNext && block.items[j + 1]) {
        keepClusterHeight += block.items[j + 1].height;
        j += 1;
      }
      if (
        cursorY - keepClusterHeight < bottomBound - 0.5 &&
        cursorY < topBound - 0.5 &&
        keepClusterHeight <= fullPageCapacity
      ) {
        currentPage = createPage();
        cursorY = topBound;
      } else if (cursorY - item.height < bottomBound - 0.5 && cursorY < topBound - 0.5) {
        currentPage = createPage();
        cursorY = topBound;
      }
      item.render(currentPage, cursorY);
      cursorY -= item.height;
    }
    cursorY = Math.max(bottomBound, cursorY - block.marginBottom);
  }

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
