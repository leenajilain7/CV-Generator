import type {
  BulletLevel,
  CVData,
  CvSection,
  DescriptionFormat,
  NestedBulletItem
} from '../types/cv';

export type EntryCollection =
  | 'experience'
  | 'education'
  | 'projects'
  | 'certifications'
  | 'skills'
  | 'leadership'
  | 'publications'
  | 'references';

export type DescribableCollection = 'experience' | 'projects';

type Entry<K extends EntryCollection> = CVData[K][number];

export const DEFAULT_SECTION_ORDER: CvSection[] = [
  'summary',
  'skills',
  'education',
  'experience',
  'projects',
  'certifications',
  'leadership',
  'publications',
  'references'
];

function makeBulletId(index: number): string {
  return `b-${index + 1}-${Math.random().toString(36).slice(2, 7)}`;
}

export function stripLeadingBulletMarker(text: string): string {
  return text.replace(/^\s*(?:[•●▪◦‣⁃*]|-(?=\s))\s*/, '');
}

export function deriveEditableBulletItems(
  bulletItems: NestedBulletItem[] | undefined,
  legacyBullets: string[] | undefined,
  fallbackDescription: string
): NestedBulletItem[] {
  if (Array.isArray(bulletItems) && bulletItems.length > 0) {
    return bulletItems.map((item, idx) => ({
      id: item.id || `b-${idx + 1}`,
      text: stripLeadingBulletMarker(item.text ?? ''),
      level: (item.level === 1 ? 1 : 0) as BulletLevel
    }));
  }
  if (Array.isArray(legacyBullets) && legacyBullets.length > 0) {
    return legacyBullets.map((item, idx) => ({
      id: `b-${idx + 1}`,
      text: stripLeadingBulletMarker(item),
      level: 0
    }));
  }
  const fromDesc = fallbackDescription
    .split(/\r?\n+/)
    .map((raw, idx) => {
      const indented = /^\s{2,}/.test(raw);
      return {
        id: `b-${idx + 1}`,
        text: stripLeadingBulletMarker(raw).trim(),
        level: (indented ? 1 : 0) as BulletLevel
      };
    })
    .filter((item) => item.text.length > 0);

  return fromDesc.length > 0
    ? fromDesc.map((item, idx) =>
        idx === 0 && item.level === 1 ? { ...item, level: 0 } : item
      )
    : [{ id: 'b-1', text: '', level: 0 }];
}

export function deriveEditableBullets(
  bullets: string[] | undefined,
  fallbackDescription: string,
  bulletItems?: NestedBulletItem[]
): string[] {
  return deriveEditableBulletItems(bulletItems, bullets, fallbackDescription).map(
    (item) => item.text
  );
}

export function normalizeBulletHierarchy(items: NestedBulletItem[]): NestedBulletItem[] {
  return items.map((item, index) => ({
    ...item,
    level: index === 0 ? 0 : item.level
  }));
}

export function syncFromBulletItems(items: NestedBulletItem[]): {
  bulletItems: NestedBulletItem[];
  bullets: string[];
  description: string;
} {
  const normalized = normalizeBulletHierarchy(items);
  const bullets = normalized.map((item) => item.text);
  const description = normalized
    .filter((item) => item.text.trim().length > 0)
    .map((item) =>
      `${item.level === 1 ? '  ' : ''}${stripLeadingBulletMarker(item.text)
        .replace(/\r?\n+/g, ' ')
        .trim()}`
    )
    .join('\n');
  return { bulletItems: normalized, bullets, description };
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
      const items = deriveEditableBulletItems(
        entry.bulletItems,
        entry.bullets,
        entry.description
      );
      const synced = syncFromBulletItems(items);
      return {
        ...entry,
        descriptionFormat: 'bullets',
        ...synced
      } as Entry<K>;
    }
    const cleanParagraph = entry.description.trim()
      ? entry.description
          .split(/\r?\n+/)
          .map((line) => stripLeadingBulletMarker(line).trim())
          .filter(Boolean)
          .join('\n')
      : Array.isArray(entry.bulletItems) && entry.bulletItems.length > 0
        ? entry.bulletItems
            .map((item) => stripLeadingBulletMarker(item.text).trim())
            .filter(Boolean)
            .join(' ')
        : Array.isArray(entry.bullets)
          ? entry.bullets
              .map((line) => stripLeadingBulletMarker(line).trim())
              .filter(Boolean)
              .join(' ')
          : '';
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
  const lines = sanitized
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const updated = cv[key].map((entry) =>
    entry.id === id
      ? ({
          ...entry,
          descriptionFormat: 'paragraph',
          description: sanitized,
          bullets: lines.length > 0 ? lines : entry.bullets,
          bulletItems:
            lines.length > 0
              ? lines.map((text, idx) => ({ id: `b-${idx + 1}`, text, level: 0 }))
              : entry.bulletItems
        } as Entry<K>)
      : entry
  );
  return { ...cv, [key]: updated };
}

export function addBulletItem<K extends DescribableCollection>(
  cv: CVData,
  key: K,
  id: string,
  initialText = '',
  level: BulletLevel = 0,
  afterIndex?: number
): CVData {
  const updated = cv[key].map((entry) => {
    if (entry.id !== id) return entry;
    const current = deriveEditableBulletItems(
      entry.bulletItems,
      entry.bullets,
      entry.description
    );
    const newItem: NestedBulletItem = {
      id: makeBulletId(current.length),
      text: stripLeadingBulletMarker(initialText),
      level
    };
    const next = [...current];
    if (
      typeof afterIndex === 'number' &&
      afterIndex >= 0 &&
      afterIndex < next.length
    ) {
      next.splice(afterIndex + 1, 0, newItem);
    } else {
      next.push(newItem);
    }
    return {
      ...entry,
      descriptionFormat: 'bullets',
      ...syncFromBulletItems(next)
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
    const current = deriveEditableBulletItems(
      entry.bulletItems,
      entry.bullets,
      entry.description
    );
    if (bulletIndex < 0 || bulletIndex >= current.length) return entry;
    const next = current.map((item, idx) =>
      idx === bulletIndex ? { ...item, text: stripLeadingBulletMarker(text) } : item
    );
    return {
      ...entry,
      descriptionFormat: 'bullets',
      ...syncFromBulletItems(next)
    } as Entry<K>;
  });
  return { ...cv, [key]: updated };
}

export function indentBulletItem<K extends DescribableCollection>(
  cv: CVData,
  key: K,
  id: string,
  bulletIndex: number,
  level: BulletLevel
): CVData {
  const updated = cv[key].map((entry) => {
    if (entry.id !== id) return entry;
    const current = deriveEditableBulletItems(
      entry.bulletItems,
      entry.bullets,
      entry.description
    );
    if (bulletIndex < 0 || bulletIndex >= current.length) return entry;
    // First bullet cannot be nested without a parent bullet above it
    const targetLevel: BulletLevel = bulletIndex === 0 ? 0 : level;
    const next = current.map((item, idx) =>
      idx === bulletIndex ? { ...item, level: targetLevel } : item
    );
    return {
      ...entry,
      descriptionFormat: 'bullets',
      ...syncFromBulletItems(next)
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
    const current = deriveEditableBulletItems(
      entry.bulletItems,
      entry.bullets,
      entry.description
    );
    if (bulletIndex < 0 || bulletIndex >= current.length) return entry;
    const filtered = current.filter((_, idx) => idx !== bulletIndex);
    const next =
      filtered.length > 0
        ? filtered
        : [{ id: makeBulletId(0), text: '', level: 0 as BulletLevel }];
    return {
      ...entry,
      descriptionFormat: 'bullets',
      ...syncFromBulletItems(next)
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
    const current = [
      ...deriveEditableBulletItems(
        entry.bulletItems,
        entry.bullets,
        entry.description
      )
    ];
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
      ...syncFromBulletItems(current)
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
      result.push(canonical);
      seen.add(canonical);
    }
  }

  return result;
}

export function reorderSections(
  cv: CVData,
  fromSection: CvSection,
  toSection: CvSection
): CVData {
  if (fromSection === toSection) return cv;
  const order = normalizeSectionOrder(cv.sectionOrder);
  const fromIdx = order.indexOf(fromSection);
  const toIdx = order.indexOf(toSection);
  if (fromIdx < 0 || toIdx < 0) return cv;
  const next = [...order];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return { ...cv, sectionOrder: next };
}

export function addEntry<K extends EntryCollection>(
  cv: CVData,
  key: K,
  entry: Entry<K>
): CVData {
  return { ...cv, [key]: [...cv[key], entry] };
}

export function insertEntryAfter<K extends EntryCollection>(
  cv: CVData,
  key: K,
  afterId: string,
  entry: Entry<K>
): CVData {
  const list = [...cv[key]];
  const index = list.findIndex((item) => item.id === afterId);
  if (index < 0) {
    return { ...cv, [key]: [...list, entry] };
  }
  list.splice(index + 1, 0, entry);
  return { ...cv, [key]: list };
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
  const sectionOrder = [...normalizeSectionOrder(cv.sectionOrder)];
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
