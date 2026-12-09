const test = require('node:test');
const assert = require('node:assert/strict');
const { emptyCV, sampleCV, useCVStore } = require('../.test-build/store/cv-store.js');
const { DEFAULT_CV_CUSTOMIZATION } = require('../.test-build/lib/cv-customization.js');
const { buildDocumentData } = require('../.test-build/lib/export/index.js');
const {
  analyzeJobMatch,
  generateSummarySuggestions,
  improveCvContent,
  suggestCvSkills
} = require('../.test-build/lib/ai/cvAssistant.js');
const { AiServiceError } = require('../.test-build/lib/ai/openai.js');
const { handleAiPostRequest, MAX_AI_REQUEST_BYTES } = require('../.test-build/lib/ai/httpHandler.js');
const { resetRateLimiter } = require('../.test-build/lib/ai/rateLimit.js');
const {
  applyApprovedSkill,
  applyEducationDescription,
  applyExperienceDescription,
  applyGrammarImprovement,
  applyJobMatchContentSuggestion,
  applyProjectImprovement,
  applySingleExperienceBullet,
  applySummarySuggestion,
  buildJobMatchSnapshot,
  buildSkillsPayload,
  buildSummaryPayload
} = require('../.test-build/lib/ai/applySuggestions.js');

function makeMockOpenAiFetch(jsonPayload, status = 200, captureCalls = []) {
  return async (url, init) => {
    captureCalls.push({
      url,
      init,
      parsedBody: init?.body ? JSON.parse(init.body) : null
    });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () =>
        status >= 200 && status < 300
          ? {
              choices: [
                {
                  message: {
                    content:
                      typeof jsonPayload === 'string'
                        ? jsonPayload
                        : JSON.stringify(jsonPayload)
                  }
                }
              ]
            }
          : { error: { message: 'Upstream failure' } }
    };
  };
}

test('AI payload builders omit personal PII (name, email, phone, location, profile URLs)', () => {
  const summaryPayload = buildSummaryPayload(sampleCV);
  const skillsPayload = buildSkillsPayload(sampleCV);
  const jobSnapshot = buildJobMatchSnapshot(sampleCV);

  for (const payload of [summaryPayload, skillsPayload, jobSnapshot]) {
    const serialized = JSON.stringify(payload);
    assert.doesNotMatch(serialized, /Maya Chen/);
    assert.doesNotMatch(serialized, /maya\.chen@example\.com/);
    assert.doesNotMatch(serialized, /014-2086/);
    assert.doesNotMatch(serialized, /linkedin\.com\/in\/maya-chen-dev/);
  }
});

test('missing API key, upstream errors, malformed AI JSON, and invalid inputs are handled safely', async () => {
  resetRateLimiter();

  // 1. Missing API key
  await assert.rejects(
    () =>
      generateSummarySuggestions(buildSummaryPayload(sampleCV), {
        apiKey: ''
      }),
    (err) => err instanceof AiServiceError && err.code === 'AI_NOT_CONFIGURED' && err.status === 503
  );

  // 2. Invalid/empty inputs rejected before calling OpenAI
  let called = false;
  const spyFetch = async () => {
    called = true;
    throw new Error('Should not call fetch on invalid input');
  };

  await assert.rejects(
    () =>
      generateSummarySuggestions(buildSummaryPayload(emptyCV), {
        apiKey: 'test-key',
        fetchImpl: spyFetch
      }),
    (err) => err instanceof AiServiceError && err.code === 'VALIDATION_ERROR' && err.status === 400
  );

  await assert.rejects(
    () =>
      improveCvContent(
        { target: 'experience', description: 'hi' },
        { apiKey: 'test-key', fetchImpl: spyFetch }
      ),
    (err) => err instanceof AiServiceError && err.code === 'VALIDATION_ERROR' && err.status === 400
  );

  await assert.rejects(
    () =>
      analyzeJobMatch(
        { jobDescription: 'too short', cv: buildJobMatchSnapshot(sampleCV) },
        { apiKey: 'test-key', fetchImpl: spyFetch }
      ),
    (err) => err instanceof AiServiceError && err.code === 'VALIDATION_ERROR' && err.status === 400
  );
  assert.equal(called, false, 'OpenAI must not be called when request validation fails');

  // 3. Upstream 429 rate limit
  await assert.rejects(
    () =>
      generateSummarySuggestions(buildSummaryPayload(sampleCV), {
        apiKey: 'test-key',
        fetchImpl: makeMockOpenAiFetch({}, 429)
      }),
    (err) =>
      err instanceof AiServiceError &&
      err.code === 'UPSTREAM_RATE_LIMITED' &&
      err.status === 429
  );

  // 4. Upstream 500 server failure
  await assert.rejects(
    () =>
      generateSummarySuggestions(buildSummaryPayload(sampleCV), {
        apiKey: 'test-key',
        fetchImpl: makeMockOpenAiFetch({}, 500)
      }),
    (err) => err instanceof AiServiceError && err.code === 'AI_UNAVAILABLE' && err.status === 502
  );

  // 5. Malformed JSON and schema-invalid AI response
  await assert.rejects(
    () =>
      generateSummarySuggestions(buildSummaryPayload(sampleCV), {
        apiKey: 'test-key',
        fetchImpl: makeMockOpenAiFetch('not valid json {{{')
      }),
    (err) =>
      err instanceof AiServiceError && err.code === 'AI_RESPONSE_INVALID' && err.status === 502
  );

  await assert.rejects(
    () =>
      generateSummarySuggestions(buildSummaryPayload(sampleCV), {
        apiKey: 'test-key',
        fetchImpl: makeMockOpenAiFetch({ variations: [{ id: 'concise', label: 'Only 1', summary: 'Too few variations returned here.' }] })
      }),
    (err) =>
      err instanceof AiServiceError && err.code === 'AI_RESPONSE_INVALID' && err.status === 502
  );
});

test('HTTP route wrapper enforces payload size limits, rate limiting, and no-store headers', async () => {
  resetRateLimiter();

  // Oversized body -> 413
  const hugePayload = JSON.stringify({ text: 'x'.repeat(MAX_AI_REQUEST_BYTES + 200) });
  const hugeReq = new Request('http://localhost/api/ai/improve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.1' },
    body: hugePayload
  });
  const hugeRes = await handleAiPostRequest(hugeReq, improveCvContent, { apiKey: 'test-key' });
  assert.equal(hugeRes.status, 413);
  assert.equal(hugeRes.headers.get('Cache-Control'), 'no-store');
  const hugeJson = await hugeRes.json();
  assert.equal(hugeJson.error.code, 'PAYLOAD_TOO_LARGE');

  // Rate limit exceeded after 15 requests from same IP -> 429
  const mockSummaryOut = {
    variations: [
      { id: 'concise', label: 'Professional & concise', summary: 'Software developer skilled in TypeScript, React, and Node.js web services.' },
      { id: 'technical', label: 'Technical & skill-focused', summary: 'TypeScript, React, Node.js, and PostgreSQL developer focused on API validation and testing.' },
      { id: 'achievement', label: 'Achievement-focused', summary: 'Built internal scheduling features, REST migrations, and automated booking flow tests.' }
    ],
    clarificationQuestions: [],
    groundingNote: 'Based on user experience and skills.'
  };

  for (let i = 0; i < 15; i += 1) {
    const req = new Request('http://localhost/api/ai/summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.99' },
      body: JSON.stringify(buildSummaryPayload(sampleCV))
    });
    const res = await handleAiPostRequest(req, generateSummarySuggestions, {
      apiKey: 'test-key',
      fetchImpl: makeMockOpenAiFetch(mockSummaryOut)
    });
    assert.equal(res.status, 200);
  }

  const blockedReq = new Request('http://localhost/api/ai/summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.99' },
    body: JSON.stringify(buildSummaryPayload(sampleCV))
  });
  const blockedRes = await handleAiPostRequest(blockedReq, generateSummarySuggestions, {
    apiKey: 'test-key',
    fetchImpl: makeMockOpenAiFetch(mockSummaryOut)
  });
  assert.equal(blockedRes.status, 429);
  assert.ok(Number(blockedRes.headers.get('Retry-After')) >= 1);
  resetRateLimiter();
});

test('summary generation, work/project/education/grammar improvements, skills deduplication, and job match work with mocked OpenAI', async () => {
  const calls = [];

  // 1. Summary generation with custom model configuration
  const summaryRes = await generateSummarySuggestions(
    buildSummaryPayload(sampleCV, {
      targetJobTitle: 'Full-Stack Developer',
      yearsOfExperience: '2 years'
    }),
    {
      apiKey: 'test-key',
      model: 'gpt-4o-mini-custom',
      fetchImpl: makeMockOpenAiFetch(
        {
          variations: [
            {
              id: 'technical',
              label: 'Technical & skill-focused',
              summary: 'Full-stack developer experienced with TypeScript, React, Node.js, Express, and PostgreSQL.'
            },
            {
              id: 'concise',
              label: 'Professional & concise',
              summary: 'Full-stack software developer with 2 years of experience building maintainable web applications.'
            },
            {
              id: 'achievement',
              label: 'Achievement-focused',
              summary: 'Delivered scheduling features, automated booking validation tests, and REST API migrations.'
            }
          ],
          clarificationQuestions: ['Which industry domains have your web applications served?'],
          groundingNote: 'Grounded in Cedar Labs and Harborline Studio entries.'
        },
        200,
        calls
      )
    }
  );

  assert.equal(calls[0].parsedBody.model, 'gpt-4o-mini-custom');
  assert.deepEqual(
    summaryRes.variations.map((v) => v.id),
    ['concise', 'technical', 'achievement']
  );

  // 2. Work experience improvement (strips bullet prefixes and returns clarification questions)
  const expRes = await improveCvContent(
    {
      target: 'experience',
      jobTitle: 'Mobile Developer',
      company: 'App Studio',
      description: 'Worked on Flutter app and fixed bugs.',
      mode: 'bullets'
    },
    {
      apiKey: 'test-key',
      fetchImpl: makeMockOpenAiFetch({
        target: 'experience',
        improvedText: '• Developed and maintained Flutter application features.\n- Resolved functional defects to improve application stability.',
        bullets: [
          {
            id: 'b1',
            original: 'Worked on Flutter app and fixed bugs.',
            suggested: '• Developed and maintained Flutter application features while resolving functional issues.',
            rationale: 'Uses stronger action verbs without inventing metrics.'
          }
        ],
        clarificationQuestions: ['Which user-facing workflows or modules did you work on in the Flutter app?'],
        changesSummary: 'Rewrote duties into an action-oriented bullet without adding unsupported metrics.'
      })
    }
  );

  assert.equal(
    expRes.bullets[0].suggested,
    'Developed and maintained Flutter application features while resolving functional issues.'
  );
  assert.equal(expRes.clarificationQuestions.length, 1);

  // 3. Project & grammar improvement
  const projRes = await improveCvContent(
    {
      target: 'project',
      name: 'Study Planner',
      role: 'Developer',
      technologies: 'React, TypeScript, Node.js, SQLite',
      description: 'A small web application for organizing assignments and tracking due dates.'
    },
    {
      apiKey: 'test-key',
      fetchImpl: makeMockOpenAiFetch({
        target: 'project',
        improvedText: 'Developed a full-stack web application for organising academic assignments and tracking submission deadlines using React, TypeScript, Node.js, and SQLite.',
        bullets: [],
        suggestedTechnologies: 'React, TypeScript, Node.js, SQLite',
        clarificationQuestions: [],
        changesSummary: 'Clarified role and technical stack.'
      })
    }
  );
  assert.match(projRes.improvedText, /organising academic assignments/);

  const grammarRes = await improveCvContent(
    {
      target: 'grammar',
      sectionKey: 'summary',
      sectionLabel: 'Professional summary',
      text: 'Software developer who build web apps and fixing bugs.',
      focus: 'grammar'
    },
    {
      apiKey: 'test-key',
      fetchImpl: makeMockOpenAiFetch({
        target: 'grammar',
        improvedText: 'Software developer who builds web applications and resolves software defects.',
        corrections: [
          { original: 'who build', corrected: 'who builds', reason: 'Subject-verb agreement' }
        ],
        clarificationQuestions: [],
        changesSummary: 'Corrected verb agreement and parallel structure.'
      })
    }
  );
  assert.equal(grammarRes.corrections.length, 1);

  // 4. Skills suggestions automatically deduplicate skills already in the CV
  const skillsRes = await suggestCvSkills(buildSkillsPayload(sampleCV), {
    apiKey: 'test-key',
    fetchImpl: makeMockOpenAiFetch({
      alreadyPresent: ['TypeScript'],
      categories: [
        {
          category: 'Databases & APIs',
          suggestions: [
            {
              skill: 'typescript', // Duplicate of existing skill (different case) — must be filtered out!
              reason: 'Already present',
              sourceEvidence: 'Cedar Labs'
            },
            {
              skill: 'SQLite',
              reason: 'Explicitly used in Study Planner project',
              sourceEvidence: 'Study Planner technologies'
            },
            {
              skill: 'REST APIs',
              reason: 'Migrated REST endpoints during internship',
              sourceEvidence: 'Harborline Studio experience'
            }
          ]
        }
      ],
      note: 'Only add skills you know.'
    })
  });

  const suggestedSkillNames = skillsRes.categories.flatMap((c) =>
    c.suggestions.map((s) => s.skill)
  );
  assert.deepEqual(suggestedSkillNames, ['SQLite', 'REST APIs']);
  assert.ok(skillsRes.alreadyPresent.includes('TypeScript'));

  // 5. Job description tailoring analysis
  const jobRes = await analyzeJobMatch(
    {
      jobDescription:
        'Seeking a Full-Stack TypeScript Engineer experienced with React, Node.js, PostgreSQL, Docker, and automated API testing.',
      cv: buildJobMatchSnapshot(sampleCV)
    },
    {
      apiKey: 'test-key',
      fetchImpl: makeMockOpenAiFetch({
        analyzedRole: {
          jobTitle: 'Full-Stack TypeScript Engineer',
          coreResponsibilities: ['Build React & Node.js features', 'Maintain automated API tests']
        },
        matchingSkills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL'],
        relevantExperience: [
          { entryTitle: 'Software Developer, Cedar Labs', relevance: 'Matches React, TypeScript, and API test automation.' }
        ],
        missingKeywords: [
          { keyword: 'Docker', importance: 'required', note: 'Not mentioned in CV; only add if you use Docker.' }
        ],
        sectionsToImprove: [
          { section: 'Professional Summary', recommendation: 'Highlight automated API testing experience.' }
        ],
        contentSuggestions: [
          {
            id: 'cs1',
            section: 'summary',
            targetId: '',
            targetLabel: 'Professional Summary',
            originalText: sampleCV.summary,
            suggestedText: 'Full-stack software developer experienced in TypeScript, React, Node.js, PostgreSQL, and automated API validation testing.',
            rationale: 'Surfaces existing API testing and PostgreSQL skills earlier.'
          }
        ],
        evidenceNeeded: ['Provide examples of containerisation if you have used Docker.'],
        disclaimer: 'Transparent content comparison only, not a guaranteed ATS score.'
      })
    }
  );

  assert.equal(jobRes.analyzedRole.jobTitle, 'Full-Stack TypeScript Engineer');
  assert.equal(jobRes.missingKeywords[0].keyword, 'Docker');
  assert.equal(jobRes.contentSuggestions.length, 1);
});

test('accepting, editing before acceptance, and rejecting suggestions preserve untouched CV data and update preview/document state', () => {
  const originalSnapshot = structuredClone(sampleCV);

  // Rejecting = CV remains untouched
  assert.deepEqual(sampleCV, originalSnapshot);

  // 1. User edits a suggested summary before accepting
  const editedSummary =
    'Software developer experienced in TypeScript, React, Node.js, and automated API validation.';
  let updated = applySummarySuggestion(sampleCV, editedSummary);
  assert.equal(updated.summary, editedSummary);
  assert.deepEqual(updated.experience, sampleCV.experience, 'Experience untouched');
  assert.deepEqual(updated.personal, sampleCV.personal, 'Personal details untouched');

  // 2. Accept single bullet edit on first experience entry
  updated = applySingleExperienceBullet(
    updated,
    'e1',
    'Engineered and maintained React and TypeScript scheduling workflows.',
    'Built and maintained React and TypeScript features for an internal scheduling application.'
  );
  assert.match(
    updated.experience[0].description,
    /Engineered and maintained React and TypeScript scheduling workflows\./
  );
  assert.equal(
    updated.experience[1].description,
    sampleCV.experience[1].description,
    'Second experience entry untouched'
  );

  // 3. Accept full experience, project, education, and additional grammar updates
  updated = applyExperienceDescription(updated, 'e2', 'Built accessible HTML/CSS UI and migrated REST endpoints.');
  updated = applyProjectImprovement(
    updated,
    'p1',
    'Developed an assignment planning web app with due-date tracking.',
    'React, TypeScript, Node.js, SQLite'
  );
  updated = applyEducationDescription(updated, 'ed1', 'Focused on distributed systems, relational databases, and software engineering.');
  updated = applyGrammarImprovement(
    updated,
    'additional.leadership',
    'Volunteer software developer for the Portland Community Pantry Network.'
  );

  // 4. Approve a suggested skill (adds once, ignores duplicate approval)
  updated = applyApprovedSkill(updated, 'Backend & tools', 'SQLite');
  const afterDuplicate = applyApprovedSkill(updated, 'Languages', 'sqlite');
  assert.deepEqual(afterDuplicate.skills, updated.skills, 'Duplicate skill must not be re-added');
  assert.match(updated.skills[2].skills, /SQLite/);

  // 5. Accept a job-match tailored rewrite with user edit
  updated = applyJobMatchContentSuggestion(
    updated,
    {
      id: 'cs-exp',
      section: 'experience',
      targetId: 'e1',
      targetLabel: 'Software Developer',
      originalText: '',
      suggestedText: 'AI draft',
      rationale: 'Aligns terminology'
    },
    'User-reviewed & edited Cedar Labs bullet 1\nUser-reviewed Cedar Labs bullet 2'
  );
  assert.match(updated.experience[0].description, /User-reviewed & edited Cedar Labs bullet 1/);

  // 6. Store + Document Preview/Export model reflect accepted updates immediately while original sampleCV is unmutated
  useCVStore.getState().setCv(updated);
  const renderedDoc = buildDocumentData(
    useCVStore.getState().cv,
    DEFAULT_CV_CUSTOMIZATION
  );
  const summarySec = renderedDoc.sections.find((s) => s.id === 'summary');
  const expSec = renderedDoc.sections.find((s) => s.id === 'experience');
  const skillsSec = renderedDoc.sections.find((s) => s.id === 'skills');

  assert.equal(summarySec.paragraphs[0], editedSummary);
  assert.equal(expSec.items[0].bullets[0], 'User-reviewed & edited Cedar Labs bullet 1');
  assert.match(skillsSec.items[2].skills, /SQLite/);
  assert.deepEqual(sampleCV, originalSnapshot, 'Original sampleCV constant remains unmutated');
});
