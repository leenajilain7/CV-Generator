import { mergePersistedCustomization } from './cv-customization';
import type { CVData, CvCustomization } from '../types/cv';

export type PersistedCvState = { cv: CVData; customization: CvCustomization };

export function mergePersistedState(persisted: unknown, current: PersistedCvState): PersistedCvState {
  const saved = (persisted ?? {}) as { cv?: Partial<CVData>; customization?: Partial<CvCustomization> };
  const savedCv = saved.cv;
  const cv = savedCv ? {
    ...current.cv, ...savedCv,
    personal: { ...current.cv.personal, ...savedCv.personal },
    additional: { ...current.cv.additional, ...savedCv.additional },
    sectionOrder: savedCv.sectionOrder?.length ? savedCv.sectionOrder : current.cv.sectionOrder,
    hiddenSections: savedCv.hiddenSections ?? current.cv.hiddenSections
  } : current.cv;
  return { cv, customization: mergePersistedCustomization(saved.customization) };
}
