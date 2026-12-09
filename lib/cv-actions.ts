import type { CVData, CvSection, DescriptionFormat } from '../types/cv';

export type EntryCollection =
  | 'experience'
  | 'education'
  | 'projects'
  | 'certifications'
  | 'skills'
  | 'leadership';

export type DescribableCollection = 'experience' | 'projects';

type Entry<K extends EntryCollection> = CVData[K][number];

export const DEFAULT_SECTION_ORDER: CvSection[] = [
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'certifications',
  'leadership',
  'additional'
];

export function stripLeadingBulletMarker(text: string): string {
  return text.replace(/^\s*(?:[•●▪◦‣⁃*]|-(?=\s))\s*/, '');
}

export function deriveEditableBullets(
  bullets: string[] | undefined,
  fallbackDescription: string
): string[] {
  if (Array.isArray(bullets) && bullets.length > 0) {
    return bullets.map((item) => stripLeadingBulletMarker(item));
  }
  const fromDesc = fallbackDescription
    .split(/\r?\n+/)
    .map((line) => stripLeadingBulletMarker(line).trim())
    .filter(Boolean);
  return fromDesc.length > 0 ? fromDesc : [''];
}

export function syncDescriptionFromBullets(bullets: string[]): string {
  return bullets
    .map((item) => stripLeadingBulletMarker(item).replace(/\r?\n+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function setEntryDescriptionFormat<K extends DescribableCollection>(
  cv: CVData,
  key: K,
  id: string,
  format: DescriptionFormat
): CVData {
  const updated = cv[key].map((entry) => {
    if (entry.id !== id) return entry;
    if (format === 'bullets') {
      const nextBullets = deriveEditableBullets(entry.bullets, entry.description);
      return {
        ...entry,
        descriptionFormat: 'bullets',
        bullets: nextBullets,
        description: syncDescriptionFromBullets(nextBullets)
      } as Entry<K>;
    }
    const cleanParagraph = (
      entry.description.trim()
        ? entry.description
            .split(/\r?\n+/)
            .map((line) => stripLeadingBulletMarker(line).trim())
            .filter(Boolean)
            .join('\n')
        : Array.isArray(entry.bullets)
          ? entry.bullets
              .map((line) => stripLeadingBulletMarker(line).trim())
              .filter(Boolean)
              .join(' ')
          : ''
    );
    return {
      ...entry,
      descriptionFormat: 'paragraph',
      description: cleanParagraph
    } as Entry<K>;
  });
  return { ...cv, [key]: updated };
}

export function setEntryParagraphText<K extends DescribableCollection>(
  cv: CVData,
  key: K,
  id: string,
  paragraphText: string
): CVData {
  const sanitized = paragraphText
    .split(/\r?\n/)
    .map((line) => stripLeadingBulletMarker(line))
    .join('\n');
  const derivedBullets = sanitized
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const updated = cv[key].map((entry) =>
    entry.id === id
      ? ({
          ...entry,
          descriptionFormat: 'paragraph',
          description: sanitized,
          bullets: derivedBullets.length > 0 ? derivedBullets : entry.bullets
        } as Entry<K>)
      : entry
  );
  return { ...cv, [key]: updated };
}

export function addBulletItem<K extends DescribableCollection>(
  cv: CVData,
  key: K,
  id: string,
  initialText = ''
): CVData {
  const updated = cv[key].map((entry) => {
    if (entry.id !== id) return entry;
    const current = deriveEditableBullets(entry.bullets, entry.description);
    const nextBullets = [...current, stripLeadingBulletMarker(initialText)];
    return {
      ...entry,
      descriptionFormat: 'bullets',
      bullets: nextBullets,
      description: syncDescriptionFromBullets(nextBullets)
    } as Entry<K>;
  });
  return { ...cv, [key]: updated };
}

export function updateBulletItem<K extends DescribableCollection>(
  cv: CVData,
  key: K,
  id: string,
  bulletIndex: number,
  text: string
): CVData {
  const updated = cv[key].map((entry) => {
    if (entry.id !== id) return entry;
    const current = deriveEditableBullets(entry.bullets, entry.description);
    if (bulletIndex < 0 || bulletIndex >= current.length) return entry;
    const nextBullets = current.map((item, idx) =>
      idx === bulletIndex ? stripLeadingBulletMarker(text) : item
    );
    return {
      ...entry,
      descriptionFormat: 'bullets',
      bullets: nextBullets,
      description: syncDescriptionFromBullets(nextBullets)
    } as Entry<K>;
  });
  return { ...cv, [key]: updated };
}

export function removeBulletItem<K extends DescribableCollection>(
  cv: CVData,
  key: K,
  id: string,
  bulletIndex: number
): CVData {
  const updated = cv[key].map((entry) => {
    if (entry.id !== id) return entry;
    const current = deriveEditableBullets(entry.bullets, entry.description);
    if (bulletIndex < 0 || bulletIndex >= current.length) return entry;
    const filtered = current.filter((_, idx) => idx !== bulletIndex);
    const nextBullets = filtered.length > 0 ? filtered : [''];
    return {
      ...entry,
      descriptionFormat: 'bullets',
      bullets: nextBullets,
      description: syncDescriptionFromBullets(nextBullets)
    } as Entry<K>;
  });
  return { ...cv, [key]: updated };
}

export function moveBulletItem<K extends DescribableCollection>(
  cv: CVData,
  key: K,
  id: string,
  bulletIndex: number,
  direction: -1 | 1
): CVData {
  const updated = cv[key].map((entry) => {
    if (entry.id !== id) return entry;
    const current = [...deriveEditableBullets(entry.bullets, entry.description)];
    const targetIndex = bulletIndex + direction;
    if (
      bulletIndex < 0 ||
      bulletIndex >= current.length ||
      targetIndex < 0 ||
      targetIndex >= current.length
    ) {
      return entry;
    }
    [current[bulletIndex], current[targetIndex]] = [
      current[targetIndex],
      current[bulletIndex]
    ];
    return {
      ...entry,
      descriptionFormat: 'bullets',
      bullets: current,
      description: syncDescriptionFromBullets(current)
    } as Entry<K>;
  });
  return { ...cv, [key]: updated };
}

export function normalizeSectionOrder(order?: readonly string[]): CvSection[] {
  const validSet = new Set<CvSection>(DEFAULT_SECTION_ORDER);
  const seen = new Set<CvSection>();
  const result: CvSection[] = [];

  if (Array.isArray(order)) {
    for (const item of order) {
      if (validSet.has(item as CvSection) && !seen.has(item as CvSection)) {
        seen.add(item as CvSection);
        result.push(item as CvSection);
      }
    }
  }

  if (result.length === 0) {
    return [...DEFAULT_SECTION_ORDER];
  }

  for (const canonical of DEFAULT_SECTION_ORDER) {
    if (!seen.has(canonical)) {
      if (canonical === 'leadership') {
        const additionalIdx = result.indexOf('additional');
        if (additionalIdx >= 0) {
          result.splice(additionalIdx, 0, 'leadership');
          seen.add(canonical);
          continue;
        }
      }
      result.push(canonical);
      seen.add(canonical);
    }
  }

  return result;
}

export function addEntry<K extends EntryCollection>(
  cv: CVData,
  key: K,
  entry: Entry<K>
): CVData {
  return { ...cv, [key]: [...cv[key], entry] };
}

export function updateEntry<K extends EntryCollection, F extends keyof Entry<K>>(
  cv: CVData,
  key: K,
  id: string,
  field: F,
  value: Entry<K>[F]
): CVData {
  const updated = cv[key].map((entry) =>
    entry.id === id ? ({ ...entry, [field]: value } as Entry<K>) : entry
  );
  return { ...cv, [key]: updated };
}

export function patchEntry<K extends EntryCollection>(
  cv: CVData,
  key: K,
  id: string,
  patch: Partial<Entry<K>>
): CVData {
  const updated = cv[key].map((entry) =>
    entry.id === id ? ({ ...entry, ...patch } as Entry<K>) : entry
  );
  return { ...cv, [key]: updated };
}

export function removeEntry<K extends EntryCollection>(
  cv: CVData,
  key: K,
  id: string
): CVData {
  return { ...cv, [key]: cv[key].filter((entry) => entry.id !== id) };
}

export function moveEntry<K extends EntryCollection>(
  cv: CVData,
  key: K,
  id: string,
  direction: -1 | 1
): CVData {
  const entries = [...cv[key]];
  const from = entries.findIndex((entry) => entry.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= entries.length) return cv;
  [entries[from], entries[to]] = [entries[to], entries[from]];
  return { ...cv, [key]: entries };
}

export function toggleSection(cv: CVData, section: CvSection): CVData {
  const hiddenSections = cv.hiddenSections.includes(section)
    ? cv.hiddenSections.filter((item) => item !== section)
    : [...cv.hiddenSections, section];
  return { ...cv, hiddenSections };
}

export function moveSection(
  cv: CVData,
  section: CvSection,
  direction: -1 | 1
): CVData {
  const sectionOrder = [...cv.sectionOrder];
  const from = sectionOrder.indexOf(section);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= sectionOrder.length) return cv;
  [sectionOrder[from], sectionOrder[to]] = [sectionOrder[to], sectionOrder[from]];
  return { ...cv, sectionOrder };
}

export function visibleSections(cv: CVData): CvSection[] {
  return normalizeSectionOrder(cv.sectionOrder).filter(
    (section) => !cv.hiddenSections.includes(section)
  );
}
