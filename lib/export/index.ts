export { generateCvPdf, type PdfExportResult } from './pdf/generatePdf';
export { generateCvDocx, type DocxExportResult } from './docx/generateDocx';
export {
  buildDocumentData,
  SECTION_TITLES,
  type ExportOptions,
  type NormalizedCvDocument
} from './shared/documentData';
export {
  A4_HEIGHT_MM,
  A4_HEIGHT_PT,
  A4_WIDTH_MM,
  A4_WIDTH_PT,
  buildExportFilename,
  formatDateRange,
  formatMonthYear,
  normalizeWebUrl,
  splitDescriptionLines,
  type ExportFormat
} from './shared/formatting';

const MIME_TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
} as const;

export function triggerBrowserDownload(
  bytes: Uint8Array,
  filename: string,
  format: 'pdf' | 'docx'
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Browser download is only available in a browser environment.');
  }
  const safeBuffer = new Uint8Array(bytes.byteLength);
  safeBuffer.set(bytes);
  const blob = new Blob([safeBuffer.buffer], { type: MIME_TYPES[format] });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    // Allow 30s before revoking so mobile browser download confirmation sheets can read the blob
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 30000);
  }
}
