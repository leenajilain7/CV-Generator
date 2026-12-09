const test = require('node:test');
const assert = require('node:assert/strict');
const { sampleCV } = require('../.test-build/store/cv-store.js');
const { addEntry, moveEntry, moveSection, removeEntry, toggleSection, updateEntry } = require('../.test-build/lib/cv-actions.js');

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
});
