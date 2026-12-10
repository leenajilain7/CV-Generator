import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_PRIMARY_COLOR,
  FIXED_HEADING_SIZE_PT
} from '../../cv-customization';
import type { CvCustomization, CvFontFamily } from '../../../types/cv';
import {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  mmToPt,
  parseHexColor,
  pxToPt,
  type ParsedColor
} from '../shared/formatting';

export type PdfFontGroup = 'sans' | 'serif';

export type PdfResolvedStyles = {
  template: CvCustomization['template'];
  requestedFont: CvFontFamily;
  fontGroup: PdfFontGroup;
  pageWidth: number;
  pageHeight: number;
  margin: number;
  contentWidth: number;
  footerReserve: number;
  nameSize: number;
  titleSize: number;
  contactSize: number;
  headingSize: number;
  bodySize: number;
  metaSize: number;
  footerSize: number;
  lineSpacing: number;
  headerAlign: 'center' | 'left';
  headerRuleWidth: number;
  headerRuleColor: ParsedColor;
  headerPaddingBottom: number;
  headerMarginBottom: number;
  titleGap: number;
  sectionRuleWidth: number;
  sectionRulePadding: number;
  sectionSpacing: number;
  headingSpacing: number;
  entrySpacing: number;
  bulletIndent: number;
  bulletGap: number;
  colors: {
    primary: ParsedColor;
    accent: ParsedColor;
  };
};

export function resolvePdfStyles(
  customization: CvCustomization,
  includePageNumbers: boolean
): PdfResolvedStyles {
  const primary = parseHexColor(customization.primaryColor, DEFAULT_PRIMARY_COLOR);
  const accent = parseHexColor(customization.accentColor, DEFAULT_ACCENT_COLOR);

  const margin = mmToPt(customization.pageMargin);
  const isCompact = customization.template === 'compact';
  const isModern = customization.template === 'modern';
  const compactFactor = isCompact ? 0.84 : 1;

  // Strict 2-size content typography: 11pt headings + uniform bodySize (9–10pt) for all other content
  const contentPt = customization.bodySize;

  return {
    template: customization.template,
    requestedFont: customization.fontFamily,
    fontGroup: customization.fontFamily === 'Georgia' ? 'serif' : 'sans',
    pageWidth: A4_WIDTH_PT,
    pageHeight: A4_HEIGHT_PT,
    margin,
    contentWidth: A4_WIDTH_PT - margin * 2,
    footerReserve: includePageNumbers ? 4 : 0,
    nameSize: customization.nameSize,
    titleSize: contentPt,
    contactSize: contentPt,
    headingSize: FIXED_HEADING_SIZE_PT,
    bodySize: contentPt,
    metaSize: contentPt,
    footerSize: contentPt,
    lineSpacing: customization.lineSpacing,
    headerAlign: isModern ? 'left' : 'center',
    headerRuleWidth: isModern ? 1.5 : 0.85,
    headerRuleColor: accent,
    headerPaddingBottom: isCompact ? 6.75 : isModern ? 9 : 10.5,
    headerMarginBottom: isCompact ? 8.25 : 12,
    titleGap: isCompact ? 3 : 4.5,
    sectionRuleWidth: isModern ? 1.2 : 0.85,
    sectionRulePadding: isCompact ? 2 : 3,
    sectionSpacing: Math.max(2.5, pxToPt(customization.sectionSpacing) * compactFactor),
    headingSpacing: Math.max(2, pxToPt(customization.headingSpacing) * compactFactor),
    entrySpacing: Math.max(2, pxToPt(customization.entrySpacing) * compactFactor),
    bulletIndent: isCompact ? 10.5 : 12,
    bulletGap: isCompact ? 1.1 : 1.8,
    colors: {
      primary,
      accent
    }
  };
}
