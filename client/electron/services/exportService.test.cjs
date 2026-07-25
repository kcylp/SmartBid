const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const AdmZip = require('adm-zip');

const servicePath = require.resolve('./exportService.cjs');

function minimalPayload(overrides = {}) {
  return {
    project_name: 'Current Project',
    outline: [{ id: 'chapter-1', title: 'Overview', content: 'Main document body.' }],
    ...overrides,
  };
}

function readDocumentXml(buffer) {
  const zip = new AdmZip(buffer);
  return zip.readAsText('word/document.xml');
}

function numberedHeading(size) {
  return {
    font: '黑体',
    size,
    alignment: '两端对齐',
    bold: false,
    text_color: '#243048',
    spacing_before_pt: 10,
    spacing_after_pt: 10,
    first_line_indent_chars: 0,
    line_spacing: 1,
    numbering_format: 'outline-decimal',
    numbering_template: '',
  };
}

function loadServiceWithElectronMock(showSaveDialog, getPath = () => os.tmpdir()) {
  delete require.cache[servicePath];
  const originalLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'electron') {
      return {
        app: { getPath },
        dialog: { showSaveDialog },
        nativeImage: { createFromPath: () => ({ isEmpty: () => true }) },
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    return require(servicePath);
  } finally {
    Module._load = originalLoad;
  }
}

test('buildDocxBuffer omits the mandatory AI-generated notice and works without export_format', async () => {
  const { buildDocxBuffer } = loadServiceWithElectronMock(async () => ({ canceled: true }));
  const buffer = await buildDocxBuffer(minimalPayload());
  const documentXml = readDocumentXml(buffer);

  assert.doesNotMatch(documentXml, /AI\s*生成/);
  assert.match(documentXml, /Main document body/);
});

test('buildDocxBuffer renders supported cover fields and an optional TOC without an implicit company logo', async () => {
  const { buildDocxBuffer } = loadServiceWithElectronMock(async () => ({ canceled: true }));
  const buffer = await buildDocxBuffer(minimalPayload({
    cover: {
      title: 'Technical Proposal',
      project_name: 'Mine Robot Upgrade',
      tender_number: 'KC-2026-017',
      bidder: 'CITIC Heavy Industries Kaicheng Intelligence Equipment Co., Ltd.',
      date: '2026-07-23',
      confidentiality: 'Confidential',
    },
    include_toc: true,
  }));
  const documentXml = readDocumentXml(buffer);
  const zip = new AdmZip(buffer);

  assert.ok(!zip.getEntries().some((entry) => entry.entryName.startsWith('word/media/')), 'cover should not embed a logo unless runtime branding supplies one');
  for (const expected of [
    'Technical Proposal',
    'Mine Robot Upgrade',
    'KC-2026-017',
    'CITIC Heavy Industries Kaicheng Intelligence Equipment Co., Ltd.',
    '2026-07-23',
    'Confidential',
  ]) {
    assert.match(documentXml, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(documentXml, /TOC [^<]*\\o/);
});

test('exportWord applies the selected tenant brand to the cover, footer, and logo', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-brand-export-'));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const outputPath = path.join(tempDir, 'branded.docx');
  const logoPath = path.join(tempDir, 'brand.png');
  fs.writeFileSync(logoPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
  const { createExportService } = loadServiceWithElectronMock(async () => ({ canceled: false, filePath: outputPath }));
  const brandService = {
    getBrand(companyId) {
      assert.equal(companyId, 'tenant-acme');
      return {
        full_name: 'Acme Robotics Ltd.',
        short_name: 'Acme',
        product_name: 'Acme Bid Studio',
        logo_path: logoPath,
        footer_text: 'Acme Confidential',
      };
    },
  };

  const result = await createExportService({ brandService }).exportWord(minimalPayload({
    company_id: 'tenant-acme',
    cover: { title: 'Proposal', bidder: 'stale bidder' },
    export_format: { page: { footer_enabled: true, page_number_enabled: false } },
  }));
  const zip = new AdmZip(outputPath);
  const documentXml = zip.readAsText('word/document.xml');
  const footerXml = zip.readAsText('word/footer1.xml');

  assert.equal(result.success, true);
  assert.match(documentXml, /投标人：Acme Robotics Ltd\./);
  assert.doesNotMatch(documentXml, /stale bidder/);
  assert.match(footerXml, /Acme Confidential/);
  assert.ok(zip.getEntries().some((entry) => entry.entryName.startsWith('word/media/')));
  assert.deepEqual(result.warnings, []);
});

test('exportWord reports a readable warning when the configured brand logo is unavailable', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-brand-warning-'));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const outputPath = path.join(tempDir, 'missing-logo.docx');
  const { createExportService } = loadServiceWithElectronMock(async () => ({ canceled: false, filePath: outputPath }));

  const result = await createExportService({
    brandService: {
      getBrand: () => ({
        full_name: 'Acme Robotics Ltd.',
        product_name: 'Acme Bid Studio',
        logo_path: path.join(tempDir, 'missing.png'),
        footer_text: 'Acme Confidential',
      }),
    },
  }).exportWord(minimalPayload({
    company_id: 'tenant-acme',
    cover: { title: 'Proposal' },
  }));

  assert.equal(result.success, true);
  assert.ok(result.warnings.some((warning) => /品牌 Logo.*不存在/.test(warning)), result.warnings.join('\n'));
});

test('technical outline keeps nested heading levels without adding a body paragraph for an empty parent', async () => {
  const { buildDocxBuffer } = loadServiceWithElectronMock(async () => ({ canceled: true }));
  const buffer = await buildDocxBuffer(minimalPayload({
    document_kind: 'technical',
    export_format: {
      headings: [numberedHeading('小二'), numberedHeading('四号')],
    },
    outline: [{
      id: '1',
      title: '总体技术方案',
      content: '',
      children: [{
        id: '1.1',
        title: '系统架构设计',
        content: '采用分层控制架构。',
      }],
    }],
  }));
  const documentXml = readDocumentXml(buffer);
  const paragraphs = [...documentXml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map((match) => match[0]);
  const parentIndex = paragraphs.findIndex((paragraph) => paragraph.includes('总体技术方案'));
  const childIndex = paragraphs.findIndex((paragraph) => paragraph.includes('系统架构设计'));

  assert.notEqual(parentIndex, -1);
  assert.equal(childIndex, parentIndex + 1, 'empty parent content must not create an empty body paragraph');
  assert.match(paragraphs[parentIndex], /w:pStyle w:val="Heading1"/);
  assert.match(paragraphs[parentIndex], />1 总体技术方案</);
  assert.match(paragraphs[childIndex], /w:pStyle w:val="Heading2"/);
  assert.match(paragraphs[childIndex], />1\.1 系统架构设计</);
  assert.match(documentXml, /采用分层控制架构/);
});

test('Word export identifies an unknown registered-asset source', async () => {
  const { buildDocxResult } = loadServiceWithElectronMock(async () => ({ canceled: true }));
  const result = await buildDocxResult(minimalPayload({
    outline: [{
      id: 'chapter-1',
      title: 'Overview',
      content: '![Unknown diagram](citichic-asset://unknown/diagram.png)',
    }],
  }));

  assert.ok(result.warnings.some((warning) => warning.includes('未知图片来源')), result.warnings.join('\n'));
});

test('Word export tells the user to regenerate a missing generated illustration', async (t) => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-missing-asset-'));
  t.after(() => fs.rmSync(userDataDir, { recursive: true, force: true }));
  const { buildDocxResult } = loadServiceWithElectronMock(
    async () => ({ canceled: true }),
    () => userDataDir,
  );
  const result = await buildDocxResult(minimalPayload({
    outline: [{
      id: 'chapter-1',
      title: 'Overview',
      content: '![Missing diagram](citichic-asset://generated-images/technical-plan/missing.png)',
    }],
  }));

  assert.ok(
    result.warnings.some((warning) => warning.includes('图片文件缺失，请重新生成配图')),
    result.warnings.join('\n'),
  );
});

test('Word export identifies an unsupported local asset image format', async (t) => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-unsupported-asset-'));
  t.after(() => fs.rmSync(userDataDir, { recursive: true, force: true }));
  const assetPath = path.join(userDataDir, 'workspace', 'generated-images', 'diagram.svg');
  fs.mkdirSync(path.dirname(assetPath), { recursive: true });
  fs.writeFileSync(assetPath, '<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8');
  const { buildDocxResult } = loadServiceWithElectronMock(
    async () => ({ canceled: true }),
    () => userDataDir,
  );
  const result = await buildDocxResult(minimalPayload({
    outline: [{
      id: 'chapter-1',
      title: 'Overview',
      content: '![Unsupported diagram](citichic-asset://generated-images/diagram.svg)',
    }],
  }));

  assert.ok(result.warnings.some((warning) => warning.includes('图片格式不受支持')), result.warnings.join('\n'));
});

test('Word export embeds a generated project illustration from its registered asset URL', async (t) => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-generated-asset-'));
  t.after(() => fs.rmSync(userDataDir, { recursive: true, force: true }));
  const relativePath = 'technical-plan/projects/project-hash/illustrations/revision-1/diagram.png';
  const assetPath = path.join(userDataDir, 'workspace', 'generated-images', ...relativePath.split('/'));
  fs.mkdirSync(path.dirname(assetPath), { recursive: true });
  fs.writeFileSync(
    assetPath,
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  );
  const { buildDocxResult } = loadServiceWithElectronMock(
    async () => ({ canceled: true }),
    () => userDataDir,
  );
  const result = await buildDocxResult(minimalPayload({
    outline: [{
      id: 'chapter-1',
      title: 'Overview',
      content: `![Generated diagram](citichic-asset://generated-images/${relativePath})`,
    }],
  }));
  const zip = new AdmZip(result.buffer);
  const mediaEntries = zip.getEntries().filter((entry) => entry.entryName.startsWith('word/media/'));
  const relationships = zip.readAsText('word/_rels/document.xml.rels');

  assert.deepEqual(result.warnings, []);
  assert.ok(mediaEntries.length > 0, 'generated project illustration should be embedded in word/media');
  assert.match(relationships, /Target="media\/[^"]+"/);
});

test('exportWord enforces docx, writes atomically, validates OOXML, and returns integrity metadata', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-export-test-'));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const selectedPath = path.join(tempDir, 'proposal.txt');
  const { createExportService } = loadServiceWithElectronMock(async () => ({
    canceled: false,
    filePath: selectedPath,
  }));

  const before = new Set(fs.readdirSync(tempDir));
  const result = await createExportService().exportWord(minimalPayload());
  const after = fs.readdirSync(tempDir);
  const expectedPath = path.join(tempDir, 'proposal.docx');

  assert.equal(result.success, true);
  assert.equal(result.path, expectedPath);
  assert.equal(path.extname(result.path), '.docx');
  assert.equal(fs.existsSync(selectedPath), false);
  assert.equal(fs.existsSync(expectedPath), true);
  assert.deepEqual(after.filter((name) => !before.has(name)), ['proposal.docx']);

  const bytes = fs.readFileSync(expectedPath);
  const zip = new AdmZip(bytes);
  assert.ok(zip.getEntry('[Content_Types].xml'));
  assert.ok(zip.getEntry('word/document.xml'));
  assert.equal(result.size_bytes, bytes.length);
  assert.equal(result.sha256, crypto.createHash('sha256').update(bytes).digest('hex'));
  assert.equal(Number.isNaN(Date.parse(result.exported_at)), false);
});

test('exportWord atomically replaces an existing docx on Windows', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-export-overwrite-'));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const selectedPath = path.join(tempDir, 'existing.docx');
  fs.writeFileSync(selectedPath, 'previous document');
  const { createExportService } = loadServiceWithElectronMock(async () => ({
    canceled: false,
    filePath: selectedPath,
  }));

  const result = await createExportService().exportWord(minimalPayload());

  assert.equal(result.success, true);
  assert.equal(result.path, selectedPath);
  assert.deepEqual(fs.readdirSync(tempDir), ['existing.docx']);
  const zip = new AdmZip(selectedPath);
  assert.ok(zip.getEntry('[Content_Types].xml'));
  assert.ok(zip.getEntry('word/document.xml'));
});


test('exportWord blocks before the save dialog when historical project facts remain', async () => {
  let dialogCalls = 0;
  const { createExportService } = loadServiceWithElectronMock(async () => {
    dialogCalls += 1;
    return { canceled: true };
  });

  const result = await createExportService().exportWord(minimalPayload({
    project_id: 'project-current',
    document_kind: 'technical',
    outline: [{ id: 'chapter-1', title: 'Overview', content: '历史矿井升级项目，招标编号 OLD-2025-991。' }],
    materials: [
      { id: 'current', name: '当前招标文件', role: 'tender', content: '项目名称：当前矿山机器人项目\n招标编号：NEW-2026-017' },
      { id: 'history', name: '历史技术方案', role: 'history', content: '项目名称：历史矿井升级项目\n招标编号：OLD-2025-991' },
    ],
  }));

  assert.equal(result.success, false);
  assert.equal(result.blocked, true);
  assert.equal(result.preflight.blocking, true);
  assert.ok(result.preflight.findings.some((finding) => finding.value === 'OLD-2025-991'));
  assert.equal(dialogCalls, 0);
});

test('exportWord records project, document, template and overridden preflight metadata', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-export-preflight-'));
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const outputPath = path.join(tempDir, 'technical.docx');
  const { createExportService } = loadServiceWithElectronMock(async () => ({ canceled: false, filePath: outputPath }));

  const result = await createExportService().exportWord(minimalPayload({
    project_id: 'project-current',
    document_kind: 'technical',
    export_format: { template_name: '正式技术模板' },
    preflight_override: true,
    outline: [{ id: 'chapter-1', title: 'Overview', content: '历史矿井升级项目，招标编号 OLD-2025-991。' }],
    materials: [
      { id: 'history', name: '历史技术方案', role: 'history', content: '项目名称：历史矿井升级项目\n招标编号：OLD-2025-991' },
    ],
  }));

  assert.equal(result.success, true);
  assert.equal(result.project_id, 'project-current');
  assert.equal(result.document_kind, 'technical');
  assert.equal(result.template_name, '正式技术模板');
  assert.equal(result.file_name, 'technical.docx');
  assert.equal(result.preflight.blocking, true);
  assert.equal(result.preflight.overridden, true);
});


test('successful export authorizes its chosen local directory for open-file', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-authorized-export-'));
  const standardRoot = path.join(tempDir, 'standard-downloads');
  const chosenRoot = path.join(tempDir, 'chosen-output');
  const outputPath = path.join(chosenRoot, 'authorized.docx');
  fs.mkdirSync(chosenRoot, { recursive: true });
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  const { createExportService } = loadServiceWithElectronMock(
    async () => ({ canceled: false, filePath: outputPath }),
    () => standardRoot,
  );
  const service = createExportService();
  assert.equal(service.getOpenFileAllowedRoots().includes(chosenRoot), false);

  const result = await service.exportWord(minimalPayload());
  assert.equal(result.success, true);
  assert.equal(service.getOpenFileAllowedRoots().includes(path.resolve(chosenRoot)), true);
});
