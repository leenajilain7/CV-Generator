const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { PDFDocument } = require('pdf-lib');
const { emptyCV, sampleCV } = require('../.test-build/store/cv-store.js');
const { DEFAULT_CV_CUSTOMIZATION } = require('../.test-build/lib/cv-customization.js');
const { moveSection, toggleSection } = require('../.test-build/lib/cv-actions.js');
const {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  buildExportFilename,
  generateCvDocx,
  generateCvPdf
} = require('../.test-build/lib/export/index.js');

/**
 * Extracts selectable text from all Flate-compressed or uncompressed PDF content streams.
 * Decodes both hex strings (<4D617961>) and literal strings ((Maya)) in Tj / TJ operators.
 */
function extractPdfText(pdfBytes) {
  const buf = Buffer.from(pdfBytes);
  const latin1 = buf.toString('latin1');
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const decodedChunks = [];

  let match;
  while ((match = streamRegex.exec(latin1)) !== null) {
    const rawSlice = Buffer.from(match[1], 'latin1');
    let content = '';
    try {
      content = zlib.inflateSync(rawSlice).toString('latin1');
    } catch {
      content = rawSlice.toString('latin1');
    }

    // Decode hex string operators <...>
    const hexMatches = content.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g);
    for (const hm of hexMatches) {
      decodedChunks.push(Buffer.from(hm[1], 'hex').toString('latin1'));
    }

    // Decode TJ arrays [<...> -20 (...) ...]
    const tjArrays = content.matchAll(/\[([\s\S]*?)\]\s*TJ/g);
    for (const arr of tjArrays) {
      const inner = arr[1];
      let piece = '';
      const tokenRe = /<([0-9A-Fa-f]+)>|\((?:\\.|[^\\)])*\)/g;
      let tok;
      while ((tok = tokenRe.exec(inner)) !== null) {
        if (tok[1]) {
          piece += Buffer.from(tok[1], 'hex').toString('latin1');
        } else {
          piece += tok[0].slice(1, -1).replace(/\\([()\\])/g, '$1');
        }
      }
      if (piece) decodedChunks.push(piece);
    }

    // Decode literal string operators (...) Tj
    const litMatches = content.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g);
    for (const lm of litMatches) {
      decodedChunks.push(lm[1].replace(/\\([()\\])/g, '$1'));
    }
  }

  return decodedChunks.join('\n');
}

function extractPdfUris(pdfBytes) {
  const raw = Buffer.from(pdfBytes).toString('latin1');
  const uris = [];
  const regex = /\/URI\s*\(((?:\\.|[^\\)])*)\)/g;
  let match;
  while ((match = regex.exec(raw)) !== null) {
    uris.push(match[1].replace(/\\([()\\])/g, '$1'));
  }
  return uris;
}

/**
 * Minimal pure-Node ZIP reader using built-in zlib.inflateRawSync to inspect .docx OpenXML entries.
 */
function unzipEntries(zipBytes) {
  const buf = Buffer.from(zipBytes);
  assert.equal(buf.readUInt32LE(0), 0x04034b50, 'Expected valid PK ZIP signature');

  // Locate End of Central Directory (EOCD)
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, 'Expected ZIP End of Central Directory');

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const files = new Map();
  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    assert.equal(buf.readUInt32LE(ptr), 0x02014b50, 'Expected Central Directory entry');
    const compression = buf.readUInt16LE(ptr + 10);
    const compressedSize = buf.readUInt32LE(ptr + 20);
    const fileNameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.subarray(ptr + 46, ptr + 46 + fileNameLen).toString('utf8');

    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawData = buf.subarray(dataStart, dataStart + compressedSize);

    let uncompressed;
    if (compression === 0) {
      uncompressed = rawData;
    } else if (compression === 8) {
      uncompressed = zlib.inflateRawSync(rawData);
    } else {
      throw new Error(`Unsupported ZIP compression method: ${compression}`);
    }
    files.set(name, uncompressed.toString('utf8'));
    ptr += 46 + fileNameLen + extraLen + commentLen;
  }

  return files;
}

function extractDocxPlainText(documentXml) {
  const texts = [];
  const matches = documentXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g);
  for (const m of matches) {
    texts.push(
      m[1]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
    );
  }
  return texts.join(' ');
}

test('filename generator sanitises names and falls back to ClearCV_Resume', () => {
  assert.equal(buildExportFilename('Leena Jilain', 'pdf'), 'Leena_Jilain_CV.pdf');
  assert.equal(buildExportFilename('Leena Jilain', 'docx'), 'Leena_Jilain_CV.docx');
  assert.equal(buildExportFilename('', 'pdf'), 'ClearCV_Resume.pdf');
  assert.equal(buildExportFilename('   ', 'docx'), 'ClearCV_Resume.docx');
  assert.equal(buildExportFilename('???/***:::', 'pdf'), 'ClearCV_Resume.pdf');
  assert.equal(
    buildExportFilename('  José   O’Connor / Senior:Dev*  ', 'pdf'),
    'Jose_OConnor_Senior_Dev_CV.pdf'
  );
});

test('PDF export generates valid A4 document with selectable text and clickable hyperlinks', async () => {
  const result = await generateCvPdf(sampleCV, DEFAULT_CV_CUSTOMIZATION, {
    includePageNumbers: true
  });

  assert.equal(result.filename, 'Maya_Chen_CV.pdf');
  assert.ok(result.bytes instanceof Uint8Array);
  assert.ok(result.bytes.byteLength > 1500);
  assert.equal(Buffer.from(result.bytes.subarray(0, 5)).toString('ascii'), '%PDF-');

  const loaded = await PDFDocument.load(result.bytes);
  assert.equal(loaded.getPageCount(), result.pageCount);
  assert.ok(result.pageCount >= 1);

  for (const page of loaded.getPages()) {
    const { width, height } = page.getSize();
    assert.ok(Math.abs(width - A4_WIDTH_PT) < 0.1, `Expected A4 width, got ${width}`);
    assert.ok(Math.abs(height - A4_HEIGHT_PT) < 0.1, `Expected A4 height, got ${height}`);
  }

  const extractedText = extractPdfText(result.bytes);
  assert.match(extractedText, /Maya Chen/);
  assert.match(extractedText, /Software Developer/);
  assert.match(extractedText, /PROFESSIONAL SUMMARY/);
  assert.match(extractedText, /EXPERIENCE/);
  assert.match(extractedText, /Cedar Labs/);
  assert.match(extractedText, /Study Planner/);
  assert.match(extractedText, /JavaScript Foundations Certificate/);
  assert.match(extractedText, /Mandarin/);
  assert.match(extractedText, /Page 1 of/);

  const uris = extractPdfUris(result.bytes);
  assert.ok(uris.includes('mailto:maya.chen@example.com'));
  assert.ok(uris.includes('https://linkedin.com/in/maya-chen-dev'));
  assert.ok(uris.includes('https://github.com/maya-chen-dev'));
  assert.ok(uris.includes('https://maya-chen.example'));
  assert.ok(uris.includes('https://github.com/maya-chen-dev/study-planner'));
  assert.ok(uris.includes('https://certs.example/maya/javascript-foundations'));
});

test('PDF export excludes hidden sections, respects section order, and toggles page numbers', async () => {
  let modified = toggleSection(sampleCV, 'experience');
  modified = toggleSection(modified, 'certifications');
  modified = moveSection(modified, 'projects', -1); // move projects above skills

  const result = await generateCvPdf(modified, DEFAULT_CV_CUSTOMIZATION, {
    includePageNumbers: false
  });
  const text = extractPdfText(result.bytes);

  assert.doesNotMatch(text, /Cedar Labs/);
  assert.doesNotMatch(text, /Harborline Studio/);
  assert.doesNotMatch(text, /CERTIFICATIONS/);
  assert.doesNotMatch(text, /Page 1 of/);

  const projectsIdx = text.indexOf('PROJECTS');
  const skillsIdx = text.indexOf('SKILLS');
  assert.ok(projectsIdx > 0 && skillsIdx > 0, 'Expected both PROJECTS and SKILLS headings');
  assert.ok(projectsIdx < skillsIdx, 'Expected PROJECTS before SKILLS after reordering');
});

test('PDF export paginates multi-page CVs cleanly without blank pages or overflow on long URLs', async () => {
  const longCv = {
    ...sampleCV,
    summary: Array.from(
      { length: 6 },
      (_, i) =>
        ` Accomplished full-stack engineer (${i + 1}) delivering resilient distributed services, accessible React interfaces, and automated CI/CD quality gates.`
    ).join(''),
    experience: Array.from({ length: 7 }, (_, i) => ({
      id: `exp-${i}`,
      title: `Senior Software Engineer ${i + 1}`,
      company: `Enterprise Systems Group ${i + 1}`,
      employmentType: 'Full-time',
      location: 'Remote',
      start: '2020-01',
      end: '2024-06',
      current: false,
      description: [
        `Designed service architecture #${i + 1} reducing p95 latency across multi-region deployments.`,
        'Implemented end-to-end TypeScript validation, structured observability, and zero-downtime schema migrations.',
        'Mentored junior engineers through code reviews, pairing sessions, and clear technical documentation.'
      ].join('\n')
    })),
    projects: [
      ...sampleCV.projects,
      {
        id: 'long-url-proj',
        name: 'Deep Link Stress Test',
        type: 'Open source',
        role: 'Maintainer',
        dates: '2025',
        description: 'Handles extraordinarily long unbroken URLs and tokens safely.',
        technologies: 'TypeScript, PDF-Lib, OpenXML',
        url: `https://example.org/${'very-long-segment-without-spaces-'.repeat(8)}endpoint`
      }
    ]
  };

  const classicPdf = await generateCvPdf(longCv, DEFAULT_CV_CUSTOMIZATION, {
    includePageNumbers: true
  });
  const compactPdf = await generateCvPdf(
    longCv,
    { ...DEFAULT_CV_CUSTOMIZATION, template: 'compact', bodySize: 9, pageMargin: 14 },
    { includePageNumbers: true }
  );

  assert.ok(classicPdf.pageCount >= 2, `Expected multi-page PDF, got ${classicPdf.pageCount}`);
  assert.ok(
    compactPdf.pageCount <= classicPdf.pageCount,
    'Compact template with smaller margins/text should not exceed classic page count'
  );

  const text = extractPdfText(classicPdf.bytes);
  assert.match(text, /Senior Software Engineer 1/);
  assert.match(text, /Senior Software Engineer 7/);
  assert.match(text, /Deep Link Stress Test/);
  assert.match(text, new RegExp(`Page ${classicPdf.pageCount} of ${classicPdf.pageCount}`));
});

test('DOCX export produces valid editable OpenXML structure with headings, bullets, and hyperlinks', async () => {
  const custom = {
    ...DEFAULT_CV_CUSTOMIZATION,
    template: 'modern',
    fontFamily: 'Georgia',
    nameSize: 28,
    headingSize: 13,
    bodySize: 10.5,
    accentColor: '#147d80',
    pageMargin: 20
  };

  const result = await generateCvDocx(sampleCV, custom, { includePageNumbers: true });
  assert.equal(result.filename, 'Maya_Chen_CV.docx');
  assert.ok(result.bytes.byteLength > 4000);

  const entries = unzipEntries(result.bytes);
  assert.ok(entries.has('[Content_Types].xml'));
  assert.ok(entries.has('word/document.xml'));
  assert.ok(entries.has('word/styles.xml'));
  assert.ok(entries.has('word/_rels/document.xml.rels'));

  const docXml = entries.get('word/document.xml');
  const stylesXml = entries.get('word/styles.xml');
  const relsXml = entries.get('word/_rels/document.xml.rels');

  // Verify A4 dimensions (210x297mm = 11906x16838 twips) and 20mm margins (1134 twips)
  assert.match(docXml, /w:pgSz[^>]*w:w="11906"[^>]*w:h="16838"/);
  assert.match(docXml, /w:pgMar[^>]*w:top="1134"/);

  // Verify native editable text & absence of rasterised image embeds
  assert.doesNotMatch(docXml, /<w:drawing>/);
  const plainText = extractDocxPlainText(docXml);
  assert.match(plainText, /Maya Chen/);
  assert.match(plainText, /Software Developer/);
  assert.match(plainText, /PROFESSIONAL SUMMARY/);
  assert.match(plainText, /Cedar Labs/);
  assert.match(plainText, /Study Planner/);
  assert.match(plainText, /JavaScript Foundations Certificate/);

  // Verify proper heading styles, keepNext, bullet lists, font family, and accent colour
  assert.match(docXml, /w:pStyle w:val="Heading1"/);
  assert.match(docXml, /w:pStyle w:val="Heading2"/);
  assert.match(docXml, /<w:keepNext\/>/);
  assert.match(docXml, /<w:numPr>/);
  assert.match(docXml, /Georgia/);
  assert.match(docXml, /147D80/);
  assert.match(stylesXml, /Georgia/);

  // Verify modern template uses left-aligned header
  assert.match(docXml, /w:jc w:val="left"/);

  // Verify hyperlinks in document.xml.rels
  assert.match(relsXml, /mailto:maya\.chen@example\.com/);
  assert.match(relsXml, /https:\/\/linkedin\.com\/in\/maya-chen-dev/);
  assert.match(relsXml, /https:\/\/github\.com\/maya-chen-dev\/study-planner/);
  assert.match(relsXml, /https:\/\/certs\.example\/maya\/javascript-foundations/);

  // Verify page number footer exists when enabled
  const footerEntry = Array.from(entries.keys()).find((k) => /^word\/footer\d+\.xml$/.test(k));
  assert.ok(footerEntry, 'Expected Word footer XML when includePageNumbers is true');
  assert.match(entries.get(footerEntry), /PAGE/);
  assert.match(entries.get(footerEntry), /NUMPAGES/);
});

test('DOCX export respects section ordering, hidden sections, and omits footer when page numbers are off', async () => {
  let modified = toggleSection(sampleCV, 'education');
  modified = moveSection(modified, 'certifications', -1); // move certifications before projects

  const result = await generateCvDocx(modified, DEFAULT_CV_CUSTOMIZATION, {
    includePageNumbers: false
  });
  const entries = unzipEntries(result.bytes);
  const docXml = entries.get('word/document.xml');
  const plainText = extractDocxPlainText(docXml);

  assert.doesNotMatch(plainText, /Oregon State University/);
  assert.doesNotMatch(plainText, /EDUCATION/);

  const certPos = plainText.indexOf('CERTIFICATIONS');
  const projPos = plainText.indexOf('PROJECTS');
  assert.ok(certPos > 0 && projPos > 0);
  assert.ok(certPos < projPos, 'Expected CERTIFICATIONS before PROJECTS');

  const footerEntry = Array.from(entries.keys()).find((k) => /^word\/footer\d+\.xml$/.test(k));
  assert.equal(footerEntry, undefined, 'Expected no footer XML when includePageNumbers is false');
});

test('all templates, empty CVs, and special characters export safely without mutating CV state', async () => {
  const cvSnapshot = structuredClone(sampleCV);
  const customSnapshot = structuredClone(DEFAULT_CV_CUSTOMIZATION);

  for (const template of ['classic', 'modern', 'compact']) {
    const settings = { ...DEFAULT_CV_CUSTOMIZATION, template };
    const pdf = await generateCvPdf(sampleCV, settings);
    const docx = await generateCvDocx(sampleCV, settings);
    assert.ok(pdf.bytes.byteLength > 1000);
    assert.ok(docx.bytes.byteLength > 3000);
  }

  // State immutability check
  assert.deepEqual(sampleCV, cvSnapshot);
  assert.deepEqual(DEFAULT_CV_CUSTOMIZATION, customSnapshot);

  // Empty CV check
  const emptyPdf = await generateCvPdf(emptyCV, DEFAULT_CV_CUSTOMIZATION);
  const emptyDocx = await generateCvDocx(emptyCV, DEFAULT_CV_CUSTOMIZATION);
  assert.equal(emptyPdf.filename, 'ClearCV_Resume.pdf');
  assert.equal(emptyDocx.filename, 'ClearCV_Resume.docx');
  assert.equal(emptyPdf.pageCount, 1);
  assert.match(extractPdfText(emptyPdf.bytes), /Your Name/);
  assert.match(extractDocxPlainText(unzipEntries(emptyDocx.bytes).get('word/document.xml')), /Your Name/);

  // Special characters, Unicode accents, arrows, emojis, and XML entities
  const specialCv = {
    ...emptyCV,
    personal: {
      ...emptyCV.personal,
      name: 'Łukasz Żółć-García',
      title: 'Staff C++ & Rust Engineer → Systems <Core>',
      email: 'lukasz+cv@example.com'
    },
    summary: ' Improved throughput 3× → 99.99% uptime & <5ms latency 🚀\x07 with "clean" architecture.'
  };

  const specialPdf = await generateCvPdf(specialCv, {
    ...DEFAULT_CV_CUSTOMIZATION,
    fontFamily: 'Georgia'
  });
  const specialDocx = await generateCvDocx(specialCv, {
    ...DEFAULT_CV_CUSTOMIZATION,
    fontFamily: 'Calibri'
  });

  assert.equal(specialPdf.filename, 'Lukasz_Zolc-Garcia_CV.pdf');
  const specialPdfText = extractPdfText(specialPdf.bytes);
  assert.match(specialPdfText, /Systems <Core>/);
  assert.match(specialPdfText, /99\.99% uptime/);

  const specialDocXml = unzipEntries(specialDocx.bytes).get('word/document.xml');
  const specialDocText = extractDocxPlainText(specialDocXml);
  assert.match(specialDocText, /Łukasz Żółć-García/);
  assert.match(specialDocText, /Systems <Core>/);
  assert.doesNotMatch(specialDocXml, /\x07/);
});


function inflatePdfContentStreams(pdfBytes) {
  const buf = Buffer.from(pdfBytes);
  const latin1 = buf.toString('latin1');
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const streams = [];
  let match;
  while ((match = streamRegex.exec(latin1)) !== null) {
    const rawSlice = Buffer.from(match[1], 'latin1');
    try {
      streams.push(zlib.inflateSync(rawSlice).toString('latin1'));
    } catch {
      streams.push(rawSlice.toString('latin1'));
    }
  }
  return streams.join('\n');
}

test('PDF and DOCX enforce strict 2-size typography, 2-colour palette, bullet/paragraph modes, and leadership', async () => {
  const richCv = {
    ...sampleCV,
    projects: [
      {
        id: 'proj-bullets',
        name: 'TaskOrbit Mobile',
        type: 'Personal Project',
        organization: 'Independent Mobile Lab (fictional)',
        role: 'Mobile Developer',
        dates: '2025',
        descriptionFormat: 'bullets',
        bullets: [
          'Built a native offline-first task manager using SwiftUI and local persistence.',
          'Verified core scheduling workflows with 48 automated unit and UI tests.'
        ],
        description:
          'Built a native offline-first task manager using SwiftUI and local persistence.\nVerified core scheduling workflows with 48 automated unit and UI tests.',
        technologies: 'Swift, SwiftUI, XCTest',
        url: 'github.com/maya-chen-dev/taskorbit'
      },
      {
        id: 'proj-paragraph',
        name: 'CareBridge Portal',
        type: 'Full-Stack Project',
        organization: 'Cedar Community Care (fictional)',
        role: 'Full-Stack Developer',
        dates: '2024',
        descriptionFormat: 'paragraph',
        bullets: [],
        description:
          'Designed and delivered a full-stack care coordination web application using React, Node.js, Express, and MongoDB with role-based JWT authentication and responsive dashboard workflows.',
        technologies: 'React, Node.js, Express, MongoDB, JWT',
        url: 'github.com/maya-chen-dev/carebridge'
      }
    ],
    leadership: [
      {
        id: 'lead-1',
        role: 'Treasurer',
        organization: 'Campus Open Source Club (fictional)',
        location: 'Corvallis, OR',
        start: '2022-05',
        end: '2023-06',
        current: false,
        description: 'Coordinated annual event budgets, sponsorships, and student workshops.'
      }
    ],
    additional: {
      leadership: '',
      publications: '',
      awards: 'Regional Civic Hackathon Finalist (2023)',
      languages: 'English (Native), Mandarin (Conversational)',
      references: 'Dr. Alex Rivera — Senior Lecturer, Oregon State University (fictional)'
    }
  };

  const customStyle = {
    ...DEFAULT_CV_CUSTOMIZATION,
    template: 'modern',
    fontFamily: 'Inter',
    nameSize: 26,
    headingSize: 11,
    bodySize: 9.5,
    primaryColor: '#1E293B',
    accentColor: '#6D28D9'
  };

  const pdf = await generateCvPdf(richCv, customStyle, { includePageNumbers: true });
  const pdfText = extractPdfText(pdf.bytes);

  assert.match(pdfText, /LEADERSHIP & EXTRACURRICULAR ACTIVITIES/);
  assert.match(pdfText, /Treasurer - Campus Open Source Club|Treasurer/);
  assert.match(pdfText, /Independent Mobile Lab/);
  assert.match(pdfText, /Cedar Community Care/);
  assert.match(pdfText, /48 automated unit and UI tests/);
  assert.match(pdfText, /Designed and delivered a full-stack care coordination/);

  // Verify strict PDF font sizes: ONLY 26pt (name), 11pt (section headings), and 9.5pt (all content)
  const rawContent = inflatePdfContentStreams(pdf.bytes);
  const tfSizes = Array.from(
    rawContent.matchAll(/\/[A-Za-z0-9._+-]+\s+([0-9.]+)\s+Tf/g)
  ).map((m) => Number(m[1]));
  assert.ok(tfSizes.length > 0, 'Expected Tf font-size operators in PDF stream');
  const uniquePdfSizes = Array.from(new Set(tfSizes)).sort((a, b) => a - b);
  assert.deepEqual(
    uniquePdfSizes,
    [9.5, 11, 26],
    `Expected strictly [9.5, 11, 26] pt font sizes in PDF, got ${JSON.stringify(uniquePdfSizes)}`
  );

  // Verify DOCX strict font sizes (19, 22, 52 half-points), 2 colours, and bullet vs paragraph structure
  const docx = await generateCvDocx(richCv, customStyle, { includePageNumbers: true });
  const entries = unzipEntries(docx.bytes);
  const docXml = entries.get('word/document.xml');
  const plainDocx = extractDocxPlainText(docXml);

  assert.match(plainDocx, /LEADERSHIP & EXTRACURRICULAR ACTIVITIES/);
  assert.match(plainDocx, /Independent Mobile Lab/);
  assert.match(plainDocx, /48 automated unit and UI tests/);
  assert.match(plainDocx, /Designed and delivered a full-stack care coordination/);

  const docxSizes = Array.from(docXml.matchAll(/<w:sz w:val="(\d+)"\/>/g)).map((m) =>
    Number(m[1])
  );
  const uniqueDocxSizes = Array.from(new Set(docxSizes)).sort((a, b) => a - b);
  assert.deepEqual(
    uniqueDocxSizes,
    [19, 22, 52],
    `Expected strictly [19, 22, 52] half-pt sizes in DOCX, got ${JSON.stringify(uniqueDocxSizes)}`
  );

  const docxColors = Array.from(
    new Set(Array.from(docXml.matchAll(/w:color="([0-9A-Fa-f]{6})"/g)).map((m) => m[1].toUpperCase()))
  ).sort();
  const docxRunColors = Array.from(
    new Set(
      Array.from(docXml.matchAll(/<w:color w:val="([0-9A-Fa-f]{6})"\/>/g)).map((m) =>
        m[1].toUpperCase()
      )
    )
  ).sort();
  for (const hex of [...docxColors, ...docxRunColors]) {
    assert.ok(
      hex === '1E293B' || hex === '6D28D9',
      `Expected only Primary (1E293B) or Accent (6D28D9) colour in DOCX, found ${hex}`
    );
  }

  // Paragraph-mode project text must NOT sit inside a <w:numPr> bulleted paragraph
  const paragraphMatches = Array.from(docXml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)).map(
    (m) => m[0]
  );
  const bulletProjectPara = paragraphMatches.find((p) =>
    p.includes('48 automated unit and UI tests')
  );
  const proseProjectPara = paragraphMatches.find((p) =>
    p.includes('Designed and delivered a full-stack care coordination')
  );
  assert.ok(bulletProjectPara && bulletProjectPara.includes('<w:numPr>'));
  assert.ok(proseProjectPara && !proseProjectPara.includes('<w:numPr>'));
});
