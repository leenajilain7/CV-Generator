import type { CvCustomization, CvFontFamily, CvTemplateId } from '../types/cv';

export const DEFAULT_CV_CUSTOMIZATION: CvCustomization = {
  template: 'classic', fontFamily: 'Arial', nameSize: 24, headingSize: 11, bodySize: 10,
  accentColor: '#242424', pageMargin: 18, sectionSpacing: 11, lineSpacing: 1.48, headingSpacing: 8, entrySpacing: 8
};

export const FONT_FAMILIES: CvFontFamily[] = ['Arial', 'Calibri', 'Inter', 'Roboto', 'Open Sans', 'Lato', 'Georgia'];
export const TEMPLATE_IDS: CvTemplateId[] = ['classic', 'modern', 'compact'];
export const ACCENT_COLORS = [
  { name: 'Black', value: '#1f1f1f' }, { name: 'Charcoal', value: '#343a40' }, { name: 'Navy', value: '#1f3a5f' },
  { name: 'Teal', value: '#147d80' }, { name: 'Purple', value: '#7159d9' }, { name: 'Dark Green', value: '#28634a' }, { name: 'Burgundy', value: '#7a3447' }
] as const;

const bounds = {
  nameSize: [20, 34], headingSize: [9, 16], bodySize: [9, 12], pageMargin: [12, 25],
  sectionSpacing: [4, 22], lineSpacing: [1.3, 1.7], headingSpacing: [3, 14], entrySpacing: [3, 14]
} as const;

export function clampCustomization(value: Partial<CvCustomization>): CvCustomization {
  const merged = { ...DEFAULT_CV_CUSTOMIZATION, ...value };
  const clamp = (key: keyof typeof bounds, input: number) => Math.min(bounds[key][1], Math.max(bounds[key][0], Number.isFinite(input) ? input : DEFAULT_CV_CUSTOMIZATION[key] as number));
  const template = TEMPLATE_IDS.includes(merged.template) ? merged.template : DEFAULT_CV_CUSTOMIZATION.template;
  const fontFamily = FONT_FAMILIES.includes(merged.fontFamily) ? merged.fontFamily : DEFAULT_CV_CUSTOMIZATION.fontFamily;
  const accentColor = /^#[0-9a-fA-F]{6}$/.test(merged.accentColor) ? merged.accentColor : DEFAULT_CV_CUSTOMIZATION.accentColor;
  return { ...merged, template, fontFamily, accentColor, nameSize: clamp('nameSize', merged.nameSize), headingSize: clamp('headingSize', merged.headingSize), bodySize: clamp('bodySize', merged.bodySize), pageMargin: clamp('pageMargin', merged.pageMargin), sectionSpacing: clamp('sectionSpacing', merged.sectionSpacing), lineSpacing: clamp('lineSpacing', merged.lineSpacing), headingSpacing: clamp('headingSpacing', merged.headingSpacing), entrySpacing: clamp('entrySpacing', merged.entrySpacing) };
}

export function mergePersistedCustomization(value?: Partial<CvCustomization> | null): CvCustomization {
  return clampCustomization(value ?? {});
}
