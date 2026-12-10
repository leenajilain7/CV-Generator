import type { CvCustomization, CvFontFamily, CvTemplateId } from '../types/cv';

export const DEFAULT_PRIMARY_COLOR = '#242333';
export const DEFAULT_ACCENT_COLOR = '#7657D8';
export const FIXED_HEADING_SIZE_PT = 11;

export const DEFAULT_CV_CUSTOMIZATION: CvCustomization = {
  template: 'classic',
  fontFamily: 'Inter',
  nameSize: 25,
  headingSize: FIXED_HEADING_SIZE_PT,
  bodySize: 9.5,
  primaryColor: DEFAULT_PRIMARY_COLOR,
  accentColor: DEFAULT_ACCENT_COLOR,
  pageMargin: 12,
  sectionSpacing: 7,
  lineSpacing: 1.28,
  headingSpacing: 4,
  entrySpacing: 5
};

export const FONT_FAMILIES: CvFontFamily[] = [
  'Inter',
  'Arial',
  'Calibri',
  'Roboto',
  'Open Sans',
  'Lato',
  'Georgia'
];

export const TEMPLATE_IDS: CvTemplateId[] = ['classic', 'modern', 'compact'];

export const PRIMARY_COLORS = [
  { name: 'Deep Ink (Default)', value: '#242333' },
  { name: 'Classic Black', value: '#1F1F1F' },
  { name: 'Slate Charcoal', value: '#1E293B' },
  { name: 'Executive Navy', value: '#1B365D' },
  { name: 'Graphite', value: '#2D3139' }
] as const;

export const ACCENT_COLORS = [
  { name: 'ClearCV Purple (Default)', value: '#7657D8' },
  { name: 'Royal Blue', value: '#1E5AA8' },
  { name: 'Teal', value: '#147D80' },
  { name: 'Navy', value: '#1F3A5F' },
  { name: 'Dark Green', value: '#28634A' },
  { name: 'Burgundy', value: '#7A3447' },
  { name: 'Charcoal', value: '#343A40' }
] as const;

const bounds = {
  nameSize: [24, 28],
  headingSize: [FIXED_HEADING_SIZE_PT, FIXED_HEADING_SIZE_PT],
  bodySize: [9, 10],
  pageMargin: [10, 25],
  sectionSpacing: [4, 22],
  lineSpacing: [1.2, 1.65],
  headingSpacing: [2, 14],
  entrySpacing: [2, 14]
} as const;

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test((value ?? '').trim());
}

export function normalizeHexColorInput(value: string): string | null {
  const trimmed = (value ?? '').trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (!/^#[0-9a-fA-F]{6}$/.test(withHash)) return null;
  return withHash.toUpperCase();
}

function channelToLinear(c8: number): number {
  const s = c8 / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Computes WCAG 2.1 contrast ratio against pure white (#FFFFFF) CV paper.
 */
export function getContrastRatioOnWhite(hex: string): number {
  const normalized = normalizeHexColorInput(hex);
  if (!normalized) return 1;
  const num = parseInt(normalized.slice(1), 16);
  const r = channelToLinear((num >> 16) & 255);
  const g = channelToLinear((num >> 8) & 255);
  const b = channelToLinear(num & 255);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return Number(((1.05) / (luminance + 0.05)).toFixed(2));
}

export function clampCustomization(value: Partial<CvCustomization>): CvCustomization {
  const merged = { ...DEFAULT_CV_CUSTOMIZATION, ...value };
  const clamp = (key: keyof typeof bounds, input: number) =>
    Math.min(
      bounds[key][1],
      Math.max(
        bounds[key][0],
        Number.isFinite(input) ? input : (DEFAULT_CV_CUSTOMIZATION[key] as number)
      )
    );

  const template = TEMPLATE_IDS.includes(merged.template)
    ? merged.template
    : DEFAULT_CV_CUSTOMIZATION.template;
  const fontFamily = FONT_FAMILIES.includes(merged.fontFamily)
    ? merged.fontFamily
    : DEFAULT_CV_CUSTOMIZATION.fontFamily;
  const primaryColor =
    normalizeHexColorInput(merged.primaryColor) ?? DEFAULT_CV_CUSTOMIZATION.primaryColor;
  const accentColor =
    normalizeHexColorInput(merged.accentColor) ?? DEFAULT_CV_CUSTOMIZATION.accentColor;

  return {
    ...merged,
    template,
    fontFamily,
    primaryColor,
    accentColor,
    nameSize: Math.round(clamp('nameSize', merged.nameSize)),
    headingSize: FIXED_HEADING_SIZE_PT,
    bodySize: Math.round(clamp('bodySize', merged.bodySize) * 2) / 2,
    pageMargin: clamp('pageMargin', merged.pageMargin),
    sectionSpacing: clamp('sectionSpacing', merged.sectionSpacing),
    lineSpacing: clamp('lineSpacing', merged.lineSpacing),
    headingSpacing: clamp('headingSpacing', merged.headingSpacing),
    entrySpacing: clamp('entrySpacing', merged.entrySpacing)
  };
}

export function mergePersistedCustomization(
  value?: Partial<CvCustomization> | null
): CvCustomization {
  return clampCustomization(value ?? {});
}
