const test = require('node:test');
const assert = require('node:assert/strict');
const { emptyCV, sampleCV } = require('../.test-build/store/cv-store.js');
const {
  addBulletItem,
  addEntry,
  indentBulletItem,
  insertEntryAfter,
  moveBulletItem,
  moveEntry,
  moveSection,
  removeBulletItem,
  removeEntry,
  reorderSections,
  setEntryDescriptionFormat,
  setEntryParagraphText,
  toggleSection,
  updateBulletItem,
  updateEntry,
  visibleSections
} = require('../.test-build/lib/cv-actions.js');
const {
  DEFAULT_CV_CUSTOMIZATION,
  mergePersistedCustomization
} = require('../.test-build/lib/cv-customization.js');
const { mergePersistedState } = require('../.test-build/lib/cv-persistence.js');
const { paginateBlocks } = require('../.test-build/lib/pagination.js');

test('Sri Lankan sample CV contains fictional Maya Perera profile across all structured sections', () => {
  assert.equal(sampleCV.personal.name, 'Maya Perera');
  assert.equal(sampleCV.personal.email, 'maya.perera@example.com');
  assert.equal(sampleCV.personal.phone, '+94 71 234 5678');
  assert.equal(sampleCV.personal.location, 'Colombo, Sri Lanka');
  assert.ok(sampleCV.experience.length >= 2);
  assert.ok(sampleCV.education.length >= 2);
  assert.ok(sampleCV.projects.length >= 3);
  assert.ok(sampleCV.leadership.length >= 2);
  assert.ok(sampleCV.publications.length >= 1);
  assert.ok(sampleCV.references.length >= 2);
  assert.ok(!sampleCV.sectionOrder.includes('additional'));
  assert.ok(sampleCV.sectionOrder.includes('publications'));
  assert.ok(sampleCV.sectionOrder.includes('references'));
});

test('work entries can be added, edited, reordered and removed immutably', () => {
  const added = addEntry(sampleCV, 'experience', {
    id: 'test-3',
    title: 'Software Engineer',
    company: 'Colombo Cloud Labs (fictional)',
    employmentType: 'Full-time',
    location: 'Colombo',
    start: '2024-01',
    end: '',
    current: false,
    description: ''
  });
  assert.equal(sampleCV.experience.length, 2);
  assert.equal(added.experience.length, 3);

  const edited = updateEntry(added, 'experience', 'test-3', 'current', true);
  assert.equal(edited.experience[2].current, true);
  const reordered = moveEntry(edited, 'experience', 'test-3', -1);
  assert.deepEqual(
    reordered.experience.map((entry) => entry.id),
    ['e1', 'test-3', 'e2']
  );
  const removed = removeEntry(reordered, 'experience', 'test-3');
  assert.deepEqual(
    removed.experience.map((entry) => entry.id),
    ['e1', 'e2']
  );
  assert.equal(
    moveEntry(sampleCV, 'experience', 'e1', -1),
    sampleCV,
    'moving the first entry up is a no-op'
  );
});

test('education, projects, publications, and references support structured independent entries', () => {
  const education = addEntry(sampleCV, 'education', {
    id: 'ed3',
    degree: 'Diploma in Software Engineering',
    institution: 'Colombo Tech Institute (fictional)',
    location: 'Colombo',
    start: '2021-01',
    end: '2022-01',
    current: false,
    grade: 'Distinction',
    description: 'Distributed systems'
  });
  const editedEducation = updateEntry(
    education,
    'education',
    'ed3',
    'description',
    'Distributed systems and relational databases'
  );
  assert.match(editedEducation.education.at(-1).description, /relational databases/);

  const project = addEntry(sampleCV, 'projects', {
    id: 'p4',
    name: 'Bus Tracker LK',
    type: 'Academic – Individual Project',
    dates: '2025',
    url: 'https://github.com/maya-perera-dev/bus-tracker-lk',
    shortDescription: 'Real-time commuter route assistant.',
    role: 'Mobile Developer',
    technologies: 'Flutter, Dart, Firebase',
    description: ''
  });
  assert.equal(project.projects.at(-1).type, 'Academic – Individual Project');
  assert.equal(project.projects.at(-1).shortDescription, 'Real-time commuter route assistant.');

  // Enter-key insertEntryAfter creates a separate independent row right after the active entry
  const withInsertedLead = insertEntryAfter(project, 'leadership', 'l1', {
    id: 'l-inserted',
    role: 'Treasurer',
    organization: 'Mozilla Campus Club of SLIIT (fictional sample)',
    location: 'Malabe',
    start: '2025-05',
    end: '2026-06',
    current: false,
    description: ''
  });
  assert.deepEqual(
    withInsertedLead.leadership.map((item) => item.id),
    ['l1', 'l-inserted', 'l2']
  );

  const withRef = addEntry(withInsertedLead, 'references', {
    id: 'ref3',
    name: 'Dr. Kavinda Silva (fictional)',
    title: 'Senior Lecturer',
    organization: 'Faculty of Computing, SLIIT',
    email: 'kavinda.silva@example.com',
    phone: '+94 11 234 5699'
  });
  assert.equal(withRef.references.length, 3);

  const withPub = addEntry(withRef, 'publications', {
    id: 'pub2',
    title: 'Low-Latency State Sync in Flutter Apps',
    publicationType: 'Journal Article',
    publisher: 'Ceylon Computing Review (fictional)',
    date: '2025-06',
    url: 'https://doi.org/10.1000/example-flutter-sync',
    description: 'Benchmarked offline queue throughput.'
  });
  assert.equal(withPub.publications.length, 2);
});

test('sections support drag-and-drop reordering, step movement, and visibility toggles', () => {
  const hidden = toggleSection(sampleCV, 'experience');
  assert.ok(hidden.hiddenSections.includes('experience'));
  const shown = toggleSection(hidden, 'experience');
  assert.ok(!shown.hiddenSections.includes('experience'));

  // Drag Projects above Work Experience
  const dragged = reorderSections(shown, 'projects', 'experience');
  const projIdx = dragged.sectionOrder.indexOf('projects');
  const expIdx = dragged.sectionOrder.indexOf('experience');
  assert.ok(projIdx >= 0 && expIdx >= 0 && projIdx < expIdx);

  // Drag References above Research & Publications
  const draggedRefs = reorderSections(dragged, 'references', 'publications');
  assert.ok(
    draggedRefs.sectionOrder.indexOf('references') <
      draggedRefs.sectionOrder.indexOf('publications')
  );

  assert.equal(moveSection(shown, 'summary', -1), shown);
  assert.ok(!visibleSections(hidden).includes('experience'));
  assert.deepEqual(visibleSections(shown), shown.sectionOrder);
});

test('project descriptions support main bullets, nested sub-bullets, indent/outdent, and paragraph mode', () => {
  let cv = setEntryDescriptionFormat(sampleCV, 'projects', 'p2', 'bullets');
  cv = addBulletItem(
    cv,
    'projects',
    'p2',
    '• Implemented timetable clash detection.',
    1,
    0
  );
  assert.equal(cv.projects[1].bulletItems[1].level, 1);
  assert.equal(
    cv.projects[1].bulletItems[1].text,
    'Implemented timetable clash detection.'
  );

  // First bullet cannot be indented to level 1 without a parent bullet
  cv = indentBulletItem(cv, 'projects', 'p2', 0, 1);
  assert.equal(cv.projects[1].bulletItems[0].level, 0);

  // Outdent nested bullet back to level 0, then re-indent to level 1
  cv = indentBulletItem(cv, 'projects', 'p2', 1, 0);
  assert.equal(cv.projects[1].bulletItems[1].level, 0);
  cv = indentBulletItem(cv, 'projects', 'p2', 1, 1);
  assert.equal(cv.projects[1].bulletItems[1].level, 1);

  // Reorder, edit, and remove bullets
  cv = moveBulletItem(cv, 'projects', 'p2', 2, -1);
  cv = updateBulletItem(
    cv,
    'projects',
    'p2',
    1,
    'Added downloadable semester timetable PDF exports.'
  );
  assert.equal(
    cv.projects[1].bulletItems[1].text,
    'Added downloadable semester timetable PDF exports.'
  );
  cv = removeBulletItem(cv, 'projects', 'p2', 2);
  assert.equal(cv.projects[1].bulletItems.length, 2);

  // Switch third project to paragraph mode without affecting projects 1 & 2
  cv = setEntryDescriptionFormat(cv, 'projects', 'p3', 'paragraph');
  cv = setEntryParagraphText(
    cv,
    'projects',
    'p3',
    '• Built an offline-first LKR expense tracker.\n- Verified flows with automated unit tests.'
  );
  assert.equal(cv.projects[0].descriptionFormat, 'bullets');
  assert.equal(cv.projects[2].descriptionFormat, 'paragraph');
  assert.doesNotMatch(cv.projects[2].description, /^[•-]/m);
});

test('skills can be edited and removed by category', () => {
  const edited = updateEntry(sampleCV, 'skills', 's1', 'skills', 'Dart, TypeScript, Rust');
  assert.equal(edited.skills[0].skills, 'Dart, TypeScript, Rust');
  const removed = removeEntry(edited, 'skills', 's1');
  assert.equal(removed.skills.length, sampleCV.skills.length - 1);
});

test('template changes preserve CV data and custom styles can reset independently', () => {
  const store = require('../.test-build/store/cv-store.js').useCVStore;
  store.getState().setCv(sampleCV);
  store.getState().setTemplate('modern');
  assert.equal(store.getState().customization.template, 'modern');
  assert.equal(store.getState().cv, sampleCV);
  store.getState().setCustomization({
    fontFamily: 'Roboto',
    nameSize: 28,
    headingSize: 11,
    bodySize: 9.5,
    primaryColor: '#1E293B',
    accentColor: '#147d80',
    pageMargin: 22,
    sectionSpacing: 18,
    lineSpacing: 1.6
  });
  assert.equal(store.getState().customization.fontFamily, 'Roboto');
  assert.equal(store.getState().customization.primaryColor, '#1E293B');
  assert.equal(store.getState().customization.accentColor, '#147D80');
  store.getState().reorderSections('projects', 'skills');
  assert.equal(store.getState().cv.sectionOrder[1], 'projects');
  store.getState().resetCustomization();
  assert.deepEqual(store.getState().customization, DEFAULT_CV_CUSTOMIZATION);
});

test('custom values are kept inside strict 2-size typography and 2-colour ranges', () => {
  const settings = mergePersistedCustomization({
    template: 'compact',
    fontFamily: 'Georgia',
    nameSize: 100,
    headingSize: 18,
    bodySize: 14,
    pageMargin: 0,
    lineSpacing: 2.5,
    primaryColor: 'invalid',
    accentColor: 'url(fake)'
  });
  assert.equal(settings.template, 'compact');
  assert.equal(settings.fontFamily, 'Georgia');
  assert.equal(settings.nameSize, 28);
  assert.equal(settings.headingSize, 11);
  assert.equal(settings.bodySize, 10);
  assert.equal(settings.pageMargin, 10);
  assert.equal(settings.lineSpacing, 1.65);
  assert.equal(settings.primaryColor, '#242333');
  assert.equal(settings.accentColor, '#7657D8');
});

test('legacy localStorage data removes Additional Information and migrates leadership, publications, and references', () => {
  const legacyPersisted = {
    cv: {
      personal: sampleCV.personal,
      summary: sampleCV.summary,
      experience: sampleCV.experience,
      education: sampleCV.education,
      projects: [
        {
          id: 'legacy-p1',
          name: 'Legacy Project',
          type: 'Personal Project',
          role: 'Developer',
          dates: '2023',
          descriptionFormat: 'paragraph',
          description: 'Single sentence legacy project summary.',
          technologies: 'React, Node.js',
          url: 'github.com/example/legacy'
        }
      ],
      certifications: sampleCV.certifications,
      skills: sampleCV.skills,
      additional: {
        leadership: 'Treasurer, Mozilla Campus Club of SLIIT',
        publications: 'Edge Caching Study (2024)',
        awards: '',
        languages: 'English, Sinhala, Tamil',
        references: 'Dr. Aruni Silva — Senior Lecturer — SLIIT'
      },
      hiddenSections: ['experience', 'additional'],
      sectionOrder: [
        'summary',
        'experience',
        'education',
        'skills',
        'projects',
        'certifications',
        'additional'
      ]
    }
  };

  const restored = mergePersistedState(legacyPersisted, {
    cv: emptyCV,
    customization: DEFAULT_CV_CUSTOMIZATION
  });

  assert.ok(!restored.cv.sectionOrder.includes('additional'));
  assert.ok(!restored.cv.hiddenSections.includes('additional'));
  assert.ok(restored.cv.sectionOrder.includes('publications'));
  assert.ok(restored.cv.sectionOrder.includes('references'));
  assert.equal(restored.cv.leadership[0].role, 'Treasurer');
  assert.equal(restored.cv.leadership[0].organization, 'Mozilla Campus Club of SLIIT');
  assert.equal(restored.cv.publications[0].title, 'Edge Caching Study (2024)');
  assert.equal(restored.cv.references[0].name, 'Dr. Aruni Silva');
  assert.equal(
    restored.cv.projects[0].shortDescription,
    'Single sentence legacy project summary.'
  );
  assert.ok(restored.cv.skills.some((g) => g.skills.includes('Sinhala')));
});

test('pagination makes no extra pages for short content and splits long content at block boundaries', () => {
  assert.deepEqual(paginateBlocks([], 100, 100), [[]]);
  assert.deepEqual(paginateBlocks([20, 25, 60, 30], 50, 100), [
    [0, 1],
    [2, 3]
  ]);
  assert.deepEqual(paginateBlocks([90, 20, 95], 100, 100), [[0], [1], [2]]);
});
