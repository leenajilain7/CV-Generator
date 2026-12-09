const test = require('node:test');
const assert = require('node:assert/strict');
const { sampleCV } = require('../.test-build/store/cv-store.js');
const { addEntry, moveEntry, moveSection, removeEntry, toggleSection, updateEntry, visibleSections } = require('../.test-build/lib/cv-actions.js');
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

test('old localStorage data keeps its CV and receives default customisation', () => {
  const oldData = { cv: { ...sampleCV, hiddenSections: ['experience'], sectionOrder: ['projects', 'summary', 'experience', 'education', 'skills', 'certifications', 'additional'] } };
  const restored = mergePersistedState(oldData, { cv: require('../.test-build/store/cv-store.js').emptyCV, customization: DEFAULT_CV_CUSTOMIZATION });
  assert.deepEqual(restored.cv.experience, sampleCV.experience);
  assert.deepEqual(restored.cv.hiddenSections, ['experience']);
  assert.deepEqual(restored.cv.sectionOrder, oldData.cv.sectionOrder);
  assert.deepEqual(restored.customization, DEFAULT_CV_CUSTOMIZATION);
});

test('pagination makes no extra pages for short content and splits long content at block boundaries', () => {
  assert.deepEqual(paginateBlocks([], 100, 100), [[]]);
  assert.deepEqual(paginateBlocks([20, 25, 60, 30], 50, 100), [[0, 1], [2, 3]]);
  assert.deepEqual(paginateBlocks([90, 20, 95], 100, 100), [[0], [1], [2]]);
});
