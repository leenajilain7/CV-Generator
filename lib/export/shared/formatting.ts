export type ExportFormat = 'pdf' | 'docx';

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
] as const;

export function mmToPt(mm: number): number {
  return (mm * 72) / 25.4;
}

export function pxToPt(px: number): number {
  return px * 0.75;
}

export function mmToTwip(mm: number): number {
  return Math.round((mm * 1440) / 25.4);
}

export function ptToHalfPt(pt: number): number {
  return Math.max(2, Math.round(pt * 2));
}

export function ptToTwip(pt: number): number {
  return Math.max(0, Math.round(pt * 20));
}

export function formatMonthYear(value: string): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return '';
  const match = /^(\d{4})-(\d{1,2})$/.exec(trimmed);
  if (!match) return trimmed;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11) {
    return trimmed;
  }
  return `${SHORT_MONTHS[monthIndex]} ${year}`;
}

export function formatDateRange(start: string, end: string, current = false): string {
  const startLabel = formatMonthYear(start);
  const endLabel = current ? 'Present' : formatMonthYear(end);
  if (startLabel && endLabel) return `${startLabel} – ${endLabel}`;
  if (startLabel) return startLabel;
  if (endLabel) return endLabel;
  return '';
}

export function normalizeWebUrl(value: string): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export function normalizeMailtoUrl(email: string): string {
  const trimmed = (email ?? '').trim();
  if (!trimmed) return '';
  return /^mailto:/i.test(trimmed) ? trimmed : `mailto:${trimmed}`;
}

export function normalizeTelUrl(phone: string): string {
  const trimmed = (phone ?? '').trim();
  if (!trimmed) return '';
  if (/^tel:/i.test(trimmed)) return trimmed;
  const compact = trimmed.replace(/[^\d+]/g, '');
  return compact ? `tel:${compact}` : '';
}

export function splitDescriptionLines(text: string): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\t/g, ' ').trim().replace(/^(?:[•●▪◦*-])\s+/, '').trim())
    .filter((line) => line.length > 0);
}

const LATIN_TRANSLITERATION: Record<string, string> = {
  Ł: 'L',
  ł: 'l',
  Ø: 'O',
  ø: 'o',
  Đ: 'D',
  đ: 'd',
  ß: 'ss',
  Æ: 'AE',
  æ: 'ae',
  Œ: 'OE',
  œ: 'oe'
};

export function transliterateLatin(text: string): string {
  return text.replace(/[ŁłØøĐđßÆæŒœ]/g, (ch) => LATIN_TRANSLITERATION[ch] ?? ch);
}

export function buildExportFilename(fullName: string, format: ExportFormat): string {
  const normalized = transliterateLatin((fullName ?? '').trim())
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '_')
    .replace(/^[-_]+|[-_]+$/g, '');

  const stem = normalized ? `${normalized}_CV` : 'ClearCV_Resume';
  return `${stem}.${format}`;
}

export type ParsedColor = {
  hexWithHash: string;
  hexNoHash: string;
  r: number;
  g: number;
  b: number;
};

export function parseHexColor(value: string, fallback = '#242424'): ParsedColor {
  const candidate = (value ?? '').trim();
  const valid = /^#?[0-9a-fA-F]{6}$/.test(candidate)
    ? candidate.replace(/^#/, '')
    : fallback.replace(/^#/, '');
  const upper = valid.toUpperCase();
  const num = parseInt(upper, 16);
  return {
    hexWithHash: `#${upper.toLowerCase()}`,
    hexNoHash: upper,
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255
  };
}
