import { normalizeSectionOrder } from './cv-actions';
import { mergePersistedCustomization } from './cv-customization';
import type { CVData, CvCustomization, Leadership } from '../types/cv';

export type PersistedCvState = { cv: CVData; customization: CvCustomization };

export function mergePersistedState(
  persisted: unknown,
  current: PersistedCvState
): PersistedCvState {
  const saved = (persisted ?? {}) as {
    cv?: Partial<CVData>;
    customization?: Partial<CvCustomization>;
  };
  const savedCv = saved.cv;

  if (!savedCv) {
    return {
      cv: current.cv,
      customization: mergePersistedCustomization(saved.customization)
    };
  }

  const mergedAdditional = {
    ...current.cv.additional,
    ...savedCv.additional
  };

  let leadership: Leadership[] = Array.isArray(savedCv.leadership)
    ? savedCv.leadership
    : current.cv.leadership;

  // Migrate legacy plain-text additional.leadership into structured leadership entries
  if (
    !Array.isArray(savedCv.leadership) &&
    typeof mergedAdditional.leadership === 'string' &&
    mergedAdditional.leadership.trim().length > 0
  ) {
    const lines = mergedAdditional.leadership
      .split(/\r?\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
    leadership = lines.map((line, index) => {
      const commaIdx = line.indexOf(',');
      if (commaIdx > 0) {
        return {
          id: `legacy-lead-${index + 1}`,
          role: line.slice(0, commaIdx).trim(),
          organization: line.slice(commaIdx + 1).trim(),
          location: '',
          start: '',
          end: '',
          current: false,
          description: ''
        };
      }
      return {
        id: `legacy-lead-${index + 1}`,
        role: line,
        organization: '',
        location: '',
        start: '',
        end: '',
        current: false,
        description: ''
      };
    });
    mergedAdditional.leadership = '';
  }

  const cv: CVData = {
    ...current.cv,
    ...savedCv,
    personal: { ...current.cv.personal, ...savedCv.personal },
    experience: Array.isArray(savedCv.experience) ? savedCv.experience : current.cv.experience,
    education: Array.isArray(savedCv.education) ? savedCv.education : current.cv.education,
    projects: Array.isArray(savedCv.projects)
      ? savedCv.projects.map((project) => ({
          organization: '',
          ...project
        }))
      : current.cv.projects,
    certifications: Array.isArray(savedCv.certifications)
      ? savedCv.certifications
      : current.cv.certifications,
    leadership,
    skills: Array.isArray(savedCv.skills) ? savedCv.skills : current.cv.skills,
    additional: mergedAdditional,
    sectionOrder: savedCv.sectionOrder?.length
      ? normalizeSectionOrder(savedCv.sectionOrder)
      : current.cv.sectionOrder,
    hiddenSections: Array.isArray(savedCv.hiddenSections)
      ? savedCv.hiddenSections
      : current.cv.hiddenSections
  };

  return {
    cv,
    customization: mergePersistedCustomization(saved.customization)
  };
}
