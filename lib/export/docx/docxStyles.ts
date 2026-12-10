import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_PRIMARY_COLOR,
  FIXED_HEADING_SIZE_PT
} from '../../cv-customization';
import type { CvCustomization, CvFontFamily } from '../../../types/cv';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  mmToTwip,
  parseHexColor,
  ptToHalfPt,
  ptToTwip,
  pxToPt
} from '../shared/formatting';

export type DocxResolvedStyles = {
  template: CvCustomization['template'];
  fontFamily: CvFontFamily;
  pageWidthTwip: number;
  pageHeightTwip: number;
  marginTwip: number;
  contentWidthTwip: number;
  nameHalfPt: number;
  titleHalfPt: number;
  contactHalfPt: number;
  headingHalfPt: number;
  bodyHalfPt: number;
  metaHalfPt: number;
  footerHalfPt: number;
  lineRule240: number;
  headerAlign: 'center' | 'left';
  headerBorderSizeEighths: number;
  headerBorderColorHex: string;
  headerAfterTwip: number;
  headerPaddingBottomPt: number;
  titleAfterTwip: number;
  sectionBorderSizeEighths: number;
  sectionBeforeTwip: number;
  headingAfterTwip: number;
  entryAfterTwip: number;
  bulletAfterTwip: number;
  colors: {
    primaryHex: string;
    accentHex: string;
  };
};

export function resolveDocxStyles(customization: CvCustomization): DocxResolvedStyles {
  const primaryHex = parseHexColor(customization.primaryColor, DEFAULT_PRIMARY_COLOR).hexNoHash;
  const accentHex = parseHexColor(customization.accentColor, DEFAULT_ACCENT_COLOR).hexNoHash;

  const pageWidthTwip = mmToTwip(A4_WIDTH_MM);
  const pageHeightTwip = mmToTwip(A4_HEIGHT_MM);
  const marginTwip = mmToTwip(customization.pageMargin);
  const isCompact = customization.template === 'compact';
  const isModern = customization.template === 'modern';
  const compactFactor = isCompact ? 0.84 : 1;

  // Strict 2-size content typography: 11pt headings + uniform bodySize (9–10pt) for all other content
  const contentHalfPt = ptToHalfPt(customization.bodySize);

  return {
    template: customization.template,
    fontFamily: customization.fontFamily,
    pageWidthTwip,
    pageHeightTwip,
    marginTwip,
    contentWidthTwip: pageWidthTwip - marginTwip * 2,
    nameHalfPt: ptToHalfPt(customization.nameSize),
    titleHalfPt: contentHalfPt,
    contactHalfPt: contentHalfPt,
    headingHalfPt: ptToHalfPt(FIXED_HEADING_SIZE_PT),
    bodyHalfPt: contentHalfPt,
    metaHalfPt: contentHalfPt,
    footerHalfPt: contentHalfPt,
    lineRule240: Math.round(customization.lineSpacing * 240),
    headerAlign: isModern ? 'left' : 'center',
    headerBorderSizeEighths: isModern ? 12 : 6,
    headerBorderColorHex: accentHex,
    headerAfterTwip: ptToTwip(isCompact ? 8.25 : 12),
    headerPaddingBottomPt: isCompact ? 5 : isModern ? 7 : 8,
    titleAfterTwip: ptToTwip(isCompact ? 3 : 5),
    sectionBorderSizeEighths: isModern ? 10 : 6,
    sectionBeforeTwip: ptToTwip(Math.max(3, pxToPt(customization.sectionSpacing) * compactFactor)),
    headingAfterTwip: ptToTwip(Math.max(2, pxToPt(customization.headingSpacing) * compactFactor)),
    entryAfterTwip: ptToTwip(Math.max(2.5, pxToPt(customization.entrySpacing) * compactFactor)),
    bulletAfterTwip: ptToTwip(isCompact ? 1.2 : 2),
    colors: {
      primaryHex,
      accentHex
    }
  };
}
