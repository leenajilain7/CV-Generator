const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { PDFDocument } = require('pdf-lib');
const { emptyCV, sampleCV } = require('../.test-build/store/cv-store.js');
const { DEFAULT_CV_CUSTOMIZATION } = require('../.test-build/lib/cv-customization.js');
const {
  reorderSections,
  toggleSection
} = require('../.test-build/lib/cv-actions.js');
const {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  buildExportFilename,
  generateCvDocx,
  generateCvPdf
} = require('../.test-build/lib/export/index.js');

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

    const hexMatches = content.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g);
    for (const hm of hexMatches) {
      decodedChunks.push(Buffer.from(hm[1], 'hex').toString('latin1'));
    }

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

function unzipEntries(zipBytes) {
  const buf = Buffer.from(zipBytes);
  assert.equal(buf.readUInt32LE(0), 0x04034b50, 'Expected valid PK ZIP signature');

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
  assert.equal(buildExportFilename('Maya Perera', 'pdf'), 'Maya_Perera_CV.pdf');
  assert.equal(buildExportFilename('Maya Perera', 'docx'), 'Maya_Perera_CV.docx');
  assert.equal(buildExportFilename('', 'pdf'), 'ClearCV_Resume.pdf');
  assert.equal(buildExportFilename('   ', 'docx'), 'ClearCV_Resume.docx');
  assert.equal(buildExportFilename('???/***:::', 'pdf'), 'ClearCV_Resume.pdf');
  assert.equal(
    buildExportFilename('  José   O’Connor / Senior:Dev*  ', 'pdf'),
    'Jose_OConnor_Senior_Dev_CV.pdf'
  );
});

test('PDF export renders Sri Lankan sample CV with 1-row project headings, GitHub/View Publication links, and no Additional Information', async () => {
  const result = await generateCvPdf(sampleCV, DEFAULT_CV_CUSTOMIZATION, {
    includePageNumbers: true
  });

  assert.equal(result.filename, 'Maya_Perera_CV.pdf');
  assert.ok(result.bytes instanceof Uint8Array);
  assert.equal(Buffer.from(result.bytes.subarray(0, 5)).toString('ascii'), '%PDF-');

  const loaded = await PDFDocument.load(result.bytes);
  assert.equal(loaded.getPageCount(), result.pageCount);

  for (const page of loaded.getPages()) {
    const { width, height } = page.getSize();
    assert.ok(Math.abs(width - A4_WIDTH_PT) < 0.1);
    assert.ok(Math.abs(height - A4_HEIGHT_PT) < 0.1);
  }

  const extractedText = extractPdfText(result.bytes);
  assert.match(extractedText, /Maya Perera/);
  assert.match(extractedText, /PERSONAL STATEMENT/);
  assert.match(extractedText, /TECHNICAL AND SOFT SKILLS/);
  assert.match(extractedText, /EDUCATION/);
  assert.match(extractedText, /WORK EXPERIENCE/);
  assert.match(extractedText, /PROJECTS/);
  assert.match(extractedText, /CERTIFICATIONS/);
  assert.match(extractedText, /LEADERSHIP & EXTRACURRICULAR ACTIVITIES/);
  assert.match(extractedText, /RESEARCH & PUBLICATIONS/);
  assert.match(extractedText, /REFERENCES/);
  assert.doesNotMatch(extractedText, /ADDITIONAL INFORMATION/);

  // Verify Project 1-row structure, Role, Technologies, nested bullets, and short "GitHub" link label
  assert.match(extractedText, /E-Commerce Mobile Application/);
  assert.match(extractedText, /Industry Project/);
  assert.match(extractedText, /GitHub/);
  assert.doesNotMatch(extractedText, /lanka-commerce-mobile/);
  assert.match(extractedText, /Role:/);
  assert.match(extractedText, /Mobile Developer/);
  assert.match(extractedText, /Technologies:/);
  assert.match(extractedText, /Implemented Goods Receiving and supplier batch logging/);

  // Verify Research & Publications short link label ("View Publication", not raw URL)
  assert.match(extractedText, /View Publication/);
  assert.doesNotMatch(extractedText, /offline-first-mobile-retail/);

  // Verify clickable URI annotations exist for GitHub, View Publication, LinkedIn, Email, Referee Email
  const uris = extractPdfUris(result.bytes);
  assert.ok(uris.includes('mailto:maya.perera@example.com'));
  assert.ok(uris.includes('https://linkedin.com/in/maya-perera-dev'));
  assert.ok(uris.includes('https://github.com/maya-perera-dev'));
  assert.ok(uris.includes('https://mayaperera.example.com'));
  assert.ok(uris.includes('https://github.com/maya-perera-dev/lanka-commerce-mobile'));
  assert.ok(uris.includes('https://publications.example.com/offline-first-mobile-retail'));
  assert.ok(uris.includes('mailto:nimal.jayawardena@example.com'));
});

test('PDF export respects drag-and-drop section order, hides empty optional publications, and toggles page numbers', async () => {
  let modified = { ...sampleCV, publications: [] };
  modified = toggleSection(modified, 'certifications');
  modified = reorderSections(modified, 'projects', 'education'); // move projects above education

  const result = await generateCvPdf(modified, DEFAULT_CV_CUSTOMIZATION, {
    includePageNumbers: false
  });
  const text = extractPdfText(result.bytes);

  assert.doesNotMatch(text, /RESEARCH & PUBLICATIONS/, 'Empty publications section must be omitted');
  assert.doesNotMatch(text, /CERTIFICATIONS/);
  assert.doesNotMatch(text, /Page 1 of/);

  const projectsIdx = text.indexOf('PROJECTS');
  const educationIdx = text.indexOf('EDUCATION');
  assert.ok(projectsIdx > 0 && educationIdx > 0);
  assert.ok(projectsIdx < educationIdx, 'Expected PROJECTS before EDUCATION after drag-and-drop reorder');
});

test('PDF export paginates multi-page CVs cleanly without blank pages or overflow on long titles', async () => {
  const longCv = {
    ...sampleCV,
    experience: Array.from({ length: 6 }, (_, i) => ({
      id: `exp-${i}`,
      title: `Senior Software Engineer ${i + 1}`,
      company: `Lanka Enterprise Cloud ${i + 1} (fictional)`,
      employmentType: 'Full-time',
      location: 'Colombo, Sri Lanka',
      start: '2021-01',
      end: '2025-06',
      current: false,
      description: [
        `Architected distributed microservice #${i + 1} for high-throughput merchant workloads.`,
        'Implemented automated CI/CD pipelines, schema validation, and end-to-end integration test suites.',
        'Collaborated across mobile and web product squads using Figma, GitHub, and Jira.'
      ].join('\n')
    }))
  };

  const classicPdf = await generateCvPdf(longCv, DEFAULT_CV_CUSTOMIZATION, {
    includePageNumbers: true
  });
  const compactPdf = await generateCvPdf(
    longCv,
    { ...DEFAULT_CV_CUSTOMIZATION, template: 'compact', bodySize: 9, pageMargin: 14 },
    { includePageNumbers: true }
  );

  assert.ok(classicPdf.pageCount >= 2);
  assert.ok(compactPdf.pageCount <= classicPdf.pageCount);
  const text = extractPdfText(classicPdf.bytes);
  assert.match(text, /Senior Software Engineer 1/);
  assert.match(text, /Senior Software Engineer 6/);
  assert.match(text, new RegExp(`Page ${classicPdf.pageCount} of ${classicPdf.pageCount}`));
});

test('DOCX and PDF exports enforce strict two-colour hierarchy: Accent for identity/headings/dividers, Primary for all body content across all 3 templates', async () => {
  const custom = {
    ...DEFAULT_CV_CUSTOMIZATION,
    template: 'modern',
    fontFamily: 'Inter',
    nameSize: 26,
    headingSize: 11,
    bodySize: 9.5,
    primaryColor: '#1E293B',
    accentColor: '#6D28D9',
    pageMargin: 18
  };

  for (const template of ['classic', 'modern', 'compact']) {
    const styleForTemplate = { ...custom, template };
    const result = await generateCvDocx(sampleCV, styleForTemplate, {
      includePageNumbers: true
    });
    assert.equal(result.filename, 'Maya_Perera_CV.docx');

    const entries = unzipEntries(result.bytes);
    const docXml = entries.get('word/document.xml');
    const stylesXml = entries.get('word/styles.xml');
    const relsXml = entries.get('word/_rels/document.xml.rels');
    const plainText = extractDocxPlainText(docXml);

    assert.match(docXml, /w:pgSz[^>]*w:w="11906"[^>]*w:h="16838"/);
    assert.doesNotMatch(docXml, /<w:drawing>/);

    // Verify all required sections & absence of Additional Information
    assert.match(plainText, /Maya Perera/);
    assert.match(plainText, /PERSONAL STATEMENT/);
    assert.match(plainText, /TECHNICAL AND SOFT SKILLS/);
    assert.match(plainText, /PROJECTS/);
    assert.match(plainText, /LEADERSHIP & EXTRACURRICULAR ACTIVITIES/);
    assert.match(plainText, /RESEARCH & PUBLICATIONS/);
    assert.match(plainText, /REFERENCES/);
    assert.doesNotMatch(plainText, /ADDITIONAL INFORMATION/);

    // Verify 1-row project heading uses "GitHub" and Research uses "View Publication"
    assert.match(plainText, /E-Commerce Mobile Application \| Industry Project \| 2025/);
    assert.match(plainText, /GitHub/);
    assert.doesNotMatch(plainText, /lanka-commerce-mobile/);
    assert.match(plainText, /View Publication/);
    assert.doesNotMatch(plainText, /offline-first-mobile-retail/);

    // Verify main bullets (ilvl 0) AND nested sub-bullets (ilvl 1) in Word OpenXML
    assert.match(docXml, /<w:ilvl w:val="0"\/>/);
    assert.match(docXml, /<w:ilvl w:val="1"\/>/);

    // Verify STRICTLY TWO COLOURS exist across all rendered DOCX content (document.xml + footers)
    const footerKey = Array.from(entries.keys()).find((k) => /^word\/footer\d+\.xml$/.test(k));
    const footerXml = footerKey ? entries.get(footerKey) : '';
    const renderedXml = `${docXml}\n${footerXml}`;
    const allDocHexes = [
      ...Array.from(renderedXml.matchAll(/<w:color w:val="([0-9A-Fa-f]{6})"\/>/g)).map(
        (m) => m[1].toUpperCase()
      ),
      ...Array.from(renderedXml.matchAll(/w:color="([0-9A-Fa-f]{6})"/g)).map((m) =>
        m[1].toUpperCase()
      )
    ];
    const uniqueDocxColors = Array.from(new Set(allDocHexes)).sort();
    assert.deepEqual(
      uniqueDocxColors,
      ['1E293B', '6D28D9'],
      `Template ${template} DOCX content must contain strictly Primary (#1E293B) and Accent (#6D28D9)`
    );
    // Also verify default Hyperlink style in styles.xml uses Accent (#6D28D9), not Word's default #0563C1
    assert.doesNotMatch(stylesXml, /0563C1/);

    // Verify Accent (#6D28D9) on Candidate Name, Title, Contacts, and ALL 9 Section Headings
    const allParagraphs = Array.from(docXml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)).map(
      (m) => m[0]
    );
    const headerNamePara = allParagraphs.find((p) => p.includes('Maya Perera'));
    const headerTitlePara = allParagraphs.find((p) =>
      p.includes('Software Engineer | Mobile &amp; Web Developer')
    );
    const contactPara = allParagraphs.find((p) =>
      p.includes('maya.perera@example.com')
    );
    assert.ok(headerNamePara && !headerNamePara.includes('<w:pBdr>'));
    assert.ok(headerNamePara.includes('6D28D9') && !headerNamePara.includes('1E293B'));
    assert.ok(headerTitlePara && headerTitlePara.includes('6D28D9') && !headerTitlePara.includes('1E293B'));
    assert.ok(contactPara && !contactPara.includes('<w:pBdr>'));
    assert.ok(contactPara.includes('6D28D9') && !contactPara.includes('1E293B'));

    for (const heading of [
      'PERSONAL STATEMENT',
      'TECHNICAL AND SOFT SKILLS',
      'EDUCATION',
      'WORK EXPERIENCE',
      'PROJECTS',
      'CERTIFICATIONS',
      'LEADERSHIP &amp; EXTRACURRICULAR ACTIVITIES',
      'RESEARCH &amp; PUBLICATIONS',
      'REFERENCES'
    ]) {
      const hPara = allParagraphs.find((p) => p.includes(heading));
      assert.ok(hPara, `Expected section heading ${heading} in ${template}`);
      assert.ok(hPara.includes('<w:pBdr>'), `${heading} must have section divider`);
      assert.ok(
        hPara.includes('6D28D9') && !hPara.includes('1E293B'),
        `${heading} text and divider must use Accent (#6D28D9), never Primary`
      );
    }

    // Verify Primary (#1E293B) on body descriptions, roles, bullets, and references (never Accent text!)
    for (const bodySnippet of [
      'Software Engineer and IT undergraduate at SLIIT',
      'Associate Software Engineer | LankaTech Solutions',
      'Developed inventory and order management functionality',
      'Implemented Goods Receiving and supplier batch logging',
      'Dr. Nimal Jayawardena (fictional)'
    ]) {
      const bPara = allParagraphs.find((p) => p.includes(bodySnippet));
      assert.ok(bPara, `Expected body paragraph "${bodySnippet}" in ${template}`);
      assert.ok(
        bPara.includes('1E293B') && !bPara.includes('<w:color w:val="6D28D9"/>'),
        `Body paragraph "${bodySnippet}" must use Primary (#1E293B), never Accent text`
      );
    }

    // Verify strict DOCX font sizes (19, 22, 52 half-pt)
    const docxSizes = Array.from(
      new Set(
        Array.from(docXml.matchAll(/<w:sz w:val="(\d+)"\/>/g)).map((m) => Number(m[1]))
      )
    ).sort((a, b) => a - b);
    assert.deepEqual(docxSizes, [19, 22, 52]);

    assert.match(relsXml, /mailto:maya\.perera@example\.com/);
    assert.match(relsXml, /https:\/\/github\.com\/maya-perera-dev\/lanka-commerce-mobile/);
    assert.match(
      relsXml,
      /https:\/\/publications\.example\.com\/offline-first-mobile-retail/
    );
    assert.match(relsXml, /mailto:nimal\.jayawardena@example\.com/);

    // Verify PDF export for this template uses strictly [9.5, 11, 26] pt sizes and strictly 2 RGB colours
    const pdfResult = await generateCvPdf(sampleCV, styleForTemplate, {
      includePageNumbers: true
    });
    const rawPdf = inflatePdfContentStreams(pdfResult.bytes);
    const pdfSizes = Array.from(
      new Set(
        Array.from(rawPdf.matchAll(/\/[A-Za-z0-9._+-]+\s+([0-9.]+)\s+Tf/g)).map((m) =>
          Number(m[1])
        )
      )
    ).sort((a, b) => a - b);
    assert.deepEqual(pdfSizes, [9.5, 11, 26]);

    // Extract all RGB fill/stroke triplets ("r g b rg" / "r g b RG") in PDF content streams
    const rgbTriplets = Array.from(
      rawPdf.matchAll(/([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s+(?:rg|RG)\b/g)
    ).map((m) =>
      [Number(m[1]), Number(m[2]), Number(m[3])]
        .map((n) => Math.round(n * 255))
        .join(',')
    );
    const uniquePdfRgb = Array.from(new Set(rgbTriplets)).sort();
    // #1E293B -> (30,41,59), #6D28D9 -> (109,40,217)
    assert.deepEqual(
      uniquePdfRgb,
      ['109,40,217', '30,41,59'],
      `Template ${template} PDF must draw strictly Primary rgb(30,41,59) and Accent rgb(109,40,217), got ${JSON.stringify(uniquePdfRgb)}`
    );
  }
});

test('DOCX export respects drag-and-drop section ordering and omits footer when page numbers are off', async () => {
  let modified = toggleSection(sampleCV, 'education');
  modified = reorderSections(modified, 'references', 'leadership');

  const result = await generateCvDocx(modified, DEFAULT_CV_CUSTOMIZATION, {
    includePageNumbers: false
  });
  const entries = unzipEntries(result.bytes);
  const docXml = entries.get('word/document.xml');
  const plainText = extractDocxPlainText(docXml);

  assert.doesNotMatch(plainText, /EDUCATION/);
  const refPos = plainText.indexOf('REFERENCES');
  const leadPos = plainText.indexOf('LEADERSHIP & EXTRACURRICULAR ACTIVITIES');
  assert.ok(refPos > 0 && leadPos > 0 && refPos < leadPos);

  const footerEntry = Array.from(entries.keys()).find((k) => /^word\/footer\d+\.xml$/.test(k));
  assert.equal(footerEntry, undefined);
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

  assert.deepEqual(sampleCV, cvSnapshot);
  assert.deepEqual(DEFAULT_CV_CUSTOMIZATION, customSnapshot);

  const emptyPdf = await generateCvPdf(emptyCV, DEFAULT_CV_CUSTOMIZATION);
  const emptyDocx = await generateCvDocx(emptyCV, DEFAULT_CV_CUSTOMIZATION);
  assert.equal(emptyPdf.filename, 'ClearCV_Resume.pdf');
  assert.equal(emptyDocx.filename, 'ClearCV_Resume.docx');
  assert.equal(emptyPdf.pageCount, 1);
});

test('Sri Lankan sample CV fits strictly within 2 A4 pages across all 3 templates with 2, 3, and 4 two-column references', async () => {
  const extraRefs = [
    ...sampleCV.references,
    {
      id: 'ref3',
      name: 'Prof. Kamal Fernando (fictional)',
      title: 'Head of Software Engineering',
      organization: 'Faculty of Computing, SLIIT',
      email: 'kamal.f@example.com',
      phone: '+94 11 234 5670'
    },
    {
      id: 'ref4',
      name: 'Ms. Dilani Rodrigo (fictional)',
      title: 'Technical Product Manager',
      organization: 'Ceylon Digital Systems (fictional)',
      email: 'dilani.r@example.com',
      phone: '+94 77 456 7890'
    }
  ];

  for (const template of ['classic', 'modern', 'compact']) {
    const settings = { ...DEFAULT_CV_CUSTOMIZATION, template };

    // 2, 3, and 4 references should fit cleanly within 2 A4 pages
    for (const refCount of [2, 3, 4]) {
      const testCv = { ...sampleCV, references: extraRefs.slice(0, refCount) };
      const pdf = await generateCvPdf(testCv, settings, { includePageNumbers: true });
      assert.equal(
        pdf.pageCount,
        2,
        `Expected ${template} template with ${refCount} references to fit on 2 A4 pages, got ${pdf.pageCount}`
      );
      const pdfText = extractPdfText(pdf.bytes);
      for (let r = 0; r < refCount; r += 1) {
        assert.match(pdfText, new RegExp(extraRefs[r].name.replace(/[()]/g, '\\$&')));
      }
      // All sections and nested bullets preserved
      assert.match(pdfText, /PERSONAL STATEMENT/);
      assert.match(pdfText, /Implemented Goods Receiving and supplier batch logging/);
      assert.match(pdfText, /View Publication/);
      assert.match(pdfText, /Page 2 of 2/);

      // Verify Personal Statement justification in PDF (Tw word-spacing operator) and DOCX (w:jc both)
      const streamRaw = inflatePdfContentStreams(pdf.bytes);
      assert.match(
        streamRaw,
        /[0-9.]+\s+Tw\b/,
        `Expected PDF Personal Statement to emit non-zero Tw justification spacing in ${template}`
      );
      const ref2LastName = extraRefs[1].name.split(' ')[1];
      const refMatches = Array.from(
        streamRaw.matchAll(/1\s+0\s+0\s+1\s+([0-9.]+)\s+([0-9.]+)\s+Tm[\s\S]{0,80}?<([0-9A-Fa-f]+)>\s*Tj/g)
      ).map((m) => ({
        x: Number(m[1]),
        y: Number(m[2]),
        text: Buffer.from(m[3], 'hex').toString('latin1')
      }));
      const leftRefTm = refMatches.find((m) => m.text.includes('Nimal'));
      const rightRefTm = refMatches.find((m) => m.text.includes(ref2LastName));
      assert.ok(leftRefTm && rightRefTm, `Expected positioned Tm entries for both Ref 1 & Ref 2 in ${template}`);
      assert.ok(
        rightRefTm.x - leftRefTm.x > 180,
        `Expected Ref 2 to render in right column (>180pt offset), got left=${leftRefTm.x}, right=${rightRefTm.x}`
      );
      assert.ok(
        Math.abs(leftRefTm.y - rightRefTm.y) < 1,
        `Expected Ref 1 and Ref 2 to align on the same row (leftY=${leftRefTm.y}, rightY=${rightRefTm.y})`
      );

      if (refCount >= 3) {
        const ref3LastName = extraRefs[2].name.split(' ')[1];
        const row2Left = refMatches.find((m) => m.text.includes(ref3LastName));
        assert.ok(row2Left, 'Expected 3rd reference rendered on row 2');
        assert.ok(
          Math.abs(row2Left.x - leftRefTm.x) < 1 && row2Left.y < leftRefTm.y,
          `Expected 3rd reference stacked in left column below Ref 1 (ref1=(${leftRefTm.x},${leftRefTm.y}), ref3=(${row2Left.x},${row2Left.y}))`
        );
      }

      // Check DOCX borderless two-column table structure for References & justified summary
      const docx = await generateCvDocx(testCv, settings, { includePageNumbers: true });
      const docXml = unzipEntries(docx.bytes).get('word/document.xml');
      assert.match(docXml, /<w:jc w:val="both"\/>/, 'Expected justified Personal Statement alignment in DOCX');
      assert.match(docXml, /<w:tbl>/, `Expected Word Table for 2-column references in ${template}`);
      assert.equal((docXml.match(/<w:gridCol /g) || []).length, 2, 'Expected 2 table columns for references');
      assert.match(docXml, /<w:cantSplit\/>/, 'Expected cantSplit on two-column reference rows');
      const tableRowCount = (docXml.match(/<w:tr>/g) || []).length;
      const expectedRows = Math.ceil(refCount / 2);
      assert.equal(
        tableRowCount,
        expectedRows,
        `Expected ${expectedRows} table rows for ${refCount} references in DOCX, got ${tableRowCount}`
      );
    }
  }
});
