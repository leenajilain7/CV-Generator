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
    accent: ParsedColor;
    ink: ParsedColor;
    muted: ParsedColor;
    subtle: ParsedColor;
  };
};

export function resolvePdfStyles(
  customization: CvCustomization,
  includePageNumbers: boolean
): PdfResolvedStyles {
  const accent = parseHexColor(customization.accentColor, '#242424');
  const ink = parseHexColor('#242424');
  const muted = parseHexColor('#454545');
  const subtle = parseHexColor('#777777');

  const margin = mmToPt(customization.pageMargin);
  const isCompact = customization.template === 'compact';
  const isModern = customization.template === 'modern';
  const compactFactor = isCompact ? 0.84 : 1;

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
    titleSize: Math.max(9.5, Math.min(13, customization.bodySize + 1)),
    contactSize: Math.max(8.5, customization.bodySize - 1),
    headingSize: customization.headingSize,
    bodySize: customization.bodySize,
    metaSize: Math.max(8.5, customization.bodySize - 1),
    footerSize: 8,
    lineSpacing: customization.lineSpacing,
    headerAlign: isModern ? 'left' : 'center',
    headerRuleWidth: isModern ? 1.5 : 0.75,
    headerRuleColor: isModern ? accent : subtle,
    headerPaddingBottom: isCompact ? 6.75 : isModern ? 9 : 10.5,
    headerMarginBottom: isCompact ? 8.25 : 12,
    titleGap: isCompact ? 3 : 5.25,
    sectionRuleWidth: isModern ? 1.15 : 0.75,
    sectionRulePadding: isCompact ? 2 : 3,
    sectionSpacing: Math.max(2.5, pxToPt(customization.sectionSpacing) * compactFactor),
    headingSpacing: Math.max(2, pxToPt(customization.headingSpacing) * compactFactor),
    entrySpacing: Math.max(2, pxToPt(customization.entrySpacing) * compactFactor),
    bulletIndent: isCompact ? 10.5 : 12,
    bulletGap: isCompact ? 1.1 : 1.8,
    colors: {
      accent,
      ink,
      muted,
      subtle
    }
  };
}
