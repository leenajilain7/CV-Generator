const test = require('node:test');
const assert = require('node:assert/strict');
const { sampleCV } = require('../.test-build/store/cv-store.js');
const {
  addBulletItem,
  addEntry,
  moveBulletItem,
  moveEntry,
  moveSection,
  removeBulletItem,
  removeEntry,
  setEntryDescriptionFormat,
  setEntryParagraphText,
  toggleSection,
  updateBulletItem,
  updateEntry,
  visibleSections
} = require('../.test-build/lib/cv-actions.js');
const { DEFAULT_CV_CUSTOMIZATION, mergePersistedCustomization } = require('../.test-build/lib/cv-customization.js');
const { mergePersistedState } = require('../.test-build/lib/cv-persistence.js');
const { paginateBlocks } = require('../.test-build/lib/pagination.js');

test('work entries can be added, edited, reordered and removed immutably', () => {
  const added = addEntry(sampleCV, 'experience', { id: 'test-3', title: 'Developer', company: '', employmentType: '', location: '', start: '', end: '', current: false, description: '' });
  assert.equal(sampleCV.experience.length, 2);
  assert.equal(added.experience.length, 3);

  const edited = updateEntry(added, 'experience', 'test-3', 'current', true);
  assert.equal(edited.experience[2].current, true);
  const reordered = moveEntry(edited, 'experience', 'test-3', -1);
  assert.deepEqual(reordered.experience.map((entry) => entry.id), ['e1', 'test-3', 'e2']);
  const removed = removeEntry(reordered, 'experience', 'test-3');
  assert.deepEqual(removed.experience.map((entry) => entry.id), ['e1', 'e2']);
  assert.equal(moveEntry(sampleCV, 'experience', 'e1', -1), sampleCV, 'moving the first entry up is a no-op');
});

test('education and project edits keep their dates, descriptions, and links', () => {
  const education = addEntry(sampleCV, 'education', { id: 'ed3', degree: 'MSc', institution: 'Example University', location: 'Portland', start: '2024-09', end: '2026-06', grade: '', description: 'Distributed systems' });
  const editedEducation = updateEntry(education, 'education', 'ed3', 'description', 'Distributed systems and databases');
  assert.match(editedEducation.education[1].description, /databases/);

  const project = addEntry(sampleCV, 'projects', { id: 'p3', name: 'API Demo', type: 'Personal', role: 'Developer', dates: '2025', description: '', technologies: 'TypeScript', url: 'https://example.test' });
  assert.equal(project.projects.at(-1).url, 'https://example.test');
  assert.equal(project.projects.at(-1).technologies, 'TypeScript');
});

test('skills can be edited and removed by category', () => {
  const edited = updateEntry(sampleCV, 'skills', 's1', 'skills', 'TypeScript, Rust');
  assert.equal(edited.skills[0].skills, 'TypeScript, Rust');
  const removed = removeEntry(edited, 'skills', 's1');
  assert.deepEqual(removed.skills.map((group) => group.id), ['s2', 's3']);
});

test('sections can be hidden, shown, and reordered', () => {
  const hidden = toggleSection(sampleCV, 'experience');
  assert.ok(hidden.hiddenSections.includes('experience'));
  const shown = toggleSection(hidden, 'experience');
  assert.ok(!shown.hiddenSections.includes('experience'));
  const moved = moveSection(shown, 'projects', -1);
  assert.deepEqual(moved.sectionOrder.slice(3, 5), ['projects', 'skills']);
  assert.equal(moveSection(shown, 'summary', -1), shown);
  assert.ok(!visibleSections(hidden).includes('experience'));
  assert.deepEqual(visibleSections(shown), shown.sectionOrder);
});

test('template changes preserve CV data and custom styles can reset independently', () => {
  const store = require('../.test-build/store/cv-store.js').useCVStore;
  store.getState().setCv(sampleCV);
  store.getState().setTemplate('modern');
  assert.equal(store.getState().customization.template, 'modern');
  assert.equal(store.getState().cv, sampleCV);
  store.getState().setCustomization({ fontFamily: 'Roboto', nameSize: 28, headingSize: 11, bodySize: 9.5, primaryColor: '#1E293B', accentColor: '#147d80', pageMargin: 22, sectionSpacing: 18, lineSpacing: 1.6 });
  assert.equal(store.getState().customization.fontFamily, 'Roboto');
  assert.equal(store.getState().customization.primaryColor, '#1E293B');
  assert.equal(store.getState().customization.accentColor, '#147D80');
  assert.equal(store.getState().customization.pageMargin, 22);
  store.getState().resetCustomization();
  assert.deepEqual(store.getState().customization, DEFAULT_CV_CUSTOMIZATION);
  assert.equal(store.getState().cv, sampleCV);
});

test('custom values are kept inside strict 2-size typography and 2-colour ranges', () => {
  const settings = mergePersistedCustomization({ template: 'compact', fontFamily: 'Georgia', nameSize: 100, headingSize: 18, bodySize: 14, pageMargin: 0, lineSpacing: 2.5, primaryColor: 'invalid', accentColor: 'url(fake)' });
  assert.equal(settings.template, 'compact');
  assert.equal(settings.fontFamily, 'Georgia');
  assert.equal(settings.nameSize, 28);
  assert.equal(settings.headingSize, 11);
  assert.equal(settings.bodySize, 10);
  assert.equal(settings.pageMargin, 12);
  assert.equal(settings.lineSpacing, 1.7);
  assert.equal(settings.primaryColor, '#242333');
  assert.equal(settings.accentColor, '#7657D8');
});

test('old localStorage data keeps its CV, migrates legacy leadership, and receives default customisation', () => {
  const legacySample = {
    ...sampleCV,
    leadership: undefined,
    additional: {
      ...sampleCV.additional,
      leadership: 'Treasurer, Campus Computing Club'
    },
    hiddenSections: ['experience'],
    sectionOrder: ['projects', 'summary', 'experience', 'education', 'skills', 'certifications', 'additional']
  };
  const oldData = { cv: legacySample };
  const restored = mergePersistedState(oldData, { cv: require('../.test-build/store/cv-store.js').emptyCV, customization: DEFAULT_CV_CUSTOMIZATION });
  assert.deepEqual(restored.cv.experience, sampleCV.experience);
  assert.deepEqual(restored.cv.hiddenSections, ['experience']);
  assert.deepEqual(restored.cv.sectionOrder, ['projects', 'summary', 'experience', 'education', 'skills', 'certifications', 'leadership', 'additional']);
  assert.equal(restored.cv.leadership.length, 1);
  assert.equal(restored.cv.leadership[0].role, 'Treasurer');
  assert.equal(restored.cv.leadership[0].organization, 'Campus Computing Club');
  assert.equal(restored.cv.additional.leadership, '');
  assert.deepEqual(restored.customization, DEFAULT_CV_CUSTOMIZATION);
});

test('leadership entries and project organization fields can be added, edited, reordered and removed', () => {
  const withSecondLead = addEntry(sampleCV, 'leadership', {
    id: 'l2',
    role: 'Treasurer',
    organization: 'Campus Tech Club',
    location: 'Portland, OR',
    start: '2024-05',
    end: '2025-06',
    current: false,
    description: 'Managed annual club budget and sponsorships.'
  });
  assert.equal(withSecondLead.leadership.length, 2);
  const movedLead = moveEntry(withSecondLead, 'leadership', 'l2', -1);
  assert.deepEqual(movedLead.leadership.map((item) => item.id), ['l2', 'l1']);
  const editedProj = updateEntry(movedLead, 'projects', 'p1', 'organization', 'State University Lab');
  assert.equal(editedProj.projects[0].organization, 'State University Lab');
  const removedLead = removeEntry(editedProj, 'leadership', 'l2');
  assert.deepEqual(removedLead.leadership.map((item) => item.id), ['l1']);
});

test('pagination makes no extra pages for short content and splits long content at block boundaries', () => {
  assert.deepEqual(paginateBlocks([], 100, 100), [[]]);
  assert.deepEqual(paginateBlocks([20, 25, 60, 30], 50, 100), [[0, 1], [2, 3]]);
  assert.deepEqual(paginateBlocks([90, 20, 95], 100, 100), [[0], [1], [2]]);
});


test('project and experience descriptions support independent bullet lists and clean paragraphs', () => {
  let cv = setEntryDescriptionFormat(sampleCV, 'projects', 'p1', 'bullets');
  cv = addBulletItem(cv, 'projects', 'p1', '• Added offline local caching and 32 automated tests.');
  assert.equal(cv.projects[0].descriptionFormat, 'bullets');
  assert.equal(cv.projects[0].bullets.length, 3);
  assert.equal(
    cv.projects[0].bullets[2],
    'Added offline local caching and 32 automated tests.',
    'leading bullet marker should be stripped on storage'
  );

  // Second project retains paragraph format independently
  assert.equal(cv.projects[1].descriptionFormat, 'paragraph');

  // Reorder, edit, and remove bullets
  cv = moveBulletItem(cv, 'projects', 'p1', 2, -1);
  assert.match(cv.projects[0].bullets[1], /offline local caching/);
  cv = updateBulletItem(cv, 'projects', 'p1', 1, 'Implemented offline caching and 46 unit/UI tests.');
  assert.equal(cv.projects[0].bullets[1], 'Implemented offline caching and 46 unit/UI tests.');
  cv = removeBulletItem(cv, 'projects', 'p1', 0);
  assert.equal(cv.projects[0].bullets.length, 2);

  // Switch a project to paragraph mode and ensure bullet characters are stripped
  cv = setEntryDescriptionFormat(cv, 'projects', 'p2', 'paragraph');
  cv = setEntryParagraphText(
    cv,
    'projects',
    'p2',
    '• Full-stack community directory built with Express and PostgreSQL.\n- Includes accessible search and neighborhood filters.'
  );
  assert.equal(cv.projects[1].descriptionFormat, 'paragraph');
  assert.doesNotMatch(cv.projects[1].description, /^[•-]/m);
});
