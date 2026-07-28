const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const XLSX = require('xlsx');
const { Document, Packer, Paragraph } = require('docx');
const { createDocumentConversionService, normalizeOcrEndpoint } = require('./documentConversionService.cjs');

const png1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l1ABJwAAAABJRU5ErkJggg==',
  'base64'
);

function createSimplePdf(text) {
  const safeText = String(text || '').replace(/[\\()]/g, '\\$&');
  const stream = `BT /F1 24 Tf 72 720 Td (${safeText}) Tj ET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];
  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(body, 'latin1'));
    body += object;
  }
  const xrefOffset = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index <= objects.length; index += 1) {
    body += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

async function createHarness(fetchImpl = null, configStore = null) {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'smartbid-doc-to-md-'));
  const inputDir = path.join(root, 'input');
  await fsp.mkdir(inputDir, { recursive: true });
  const app = { getPath: () => root };
  const service = createDocumentConversionService({ app, dialog: null, fetchImpl, configStore });
  return { root, inputDir, service };
}

test('converts docx, pdf, txt, markdown, html, xlsx and pptx files to markdown records', async (t) => {
  const { root, inputDir, service } = await createHarness();
  t.after(() => fsp.rm(root, { recursive: true, force: true }));

  const docxPath = path.join(inputDir, 'reference.docx');
  const pdfPath = path.join(inputDir, 'requirements.pdf');
  const txtPath = path.join(inputDir, '技术要求.txt');
  const mdPath = path.join(inputDir, '参考方案.md');
  const htmlPath = path.join(inputDir, '产品手册.html');
  const xlsxPath = path.join(inputDir, '配置清单.xlsx');
  const pptxPath = path.join(inputDir, '类似项目方案.pptx');
  const htmlImagePath = path.join(inputDir, 'manual.png');

  const docxBuffer = await Packer.toBuffer(new Document({
    sections: [{
      children: [
        new Paragraph('DOCX technical clause'),
        new Paragraph('Delivery 90 days'),
      ],
    }],
  }));
  await fsp.writeFile(docxPath, docxBuffer);
  await fsp.writeFile(pdfPath, createSimplePdf('PDF requirement 90 days'));
  await fsp.writeFile(txtPath, '第一章 技术要求\n工期 90 天', 'utf8');
  await fsp.writeFile(mdPath, '# 参考方案\n\n已有内容', 'utf8');
  await fsp.writeFile(htmlImagePath, png1x1);
  await fsp.writeFile(htmlPath, '<h1>产品手册</h1><table><tr><th>型号</th></tr><tr><td>KJ-01</td></tr></table><img src="manual.png">', 'utf8');

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['设备', '数量'], ['机器人', 2]]), '配置');
  XLSX.writeFile(workbook, xlsxPath);

  const pptx = new AdmZip();
  pptx.addFile('ppt/slides/slide1.xml', Buffer.from([
    '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>施工组织方案</a:t></a:r></a:p><a:p><a:r><a:t>机器人巡检系统</a:t></a:r></a:p></p:txBody></p:sp>',
    '<p:pic><p:blipFill><a:blip r:embed="rId1"/></p:blipFill></p:pic></p:spTree></p:cSld></p:sld>',
  ].join(''), 'utf8'));
  pptx.addFile('ppt/slides/_rels/slide1.xml.rels', Buffer.from('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/></Relationships>', 'utf8'));
  pptx.addFile('ppt/media/image1.png', png1x1);
  pptx.writeZip(pptxPath);

  const result = await service.convert({ filePaths: [docxPath, pdfPath, txtPath, mdPath, htmlPath, xlsxPath, pptxPath], tags: ['技术要求', '参考资料'] });
  assert.equal(result.canceled, false);
  assert.equal(result.records.length, 7);
  assert.match(result.records.find((item) => item.source_name === 'reference.docx').markdown, /DOCX technical clause/);
  assert.match(result.records.find((item) => item.source_name === 'requirements.pdf').markdown, /PDF requirement 90 days/);
  assert.match(result.records.find((item) => item.source_name === '技术要求.txt').markdown, /工期 90 天/);
  assert.match(result.records.find((item) => item.source_name === '参考方案.md').markdown, /已有内容/);
  assert.match(result.records.find((item) => item.source_name === '产品手册.html').markdown, /型号/);
  assert.match(result.records.find((item) => item.source_name === '产品手册.html').markdown, /images\/image-0001\.png/);
  assert.match(result.records.find((item) => item.source_name === '配置清单.xlsx').markdown, /机器人/);
  assert.match(result.records.find((item) => item.source_name === '类似项目方案.pptx').markdown, /机器人巡检系统/);
  assert.match(result.records.find((item) => item.source_name === '类似项目方案.pptx').markdown, /images\/image-0001\.png/);

  const htmlRecord = result.records.find((item) => item.source_name === '产品手册.html');
  const mdTarget = path.join(root, 'export', '产品手册.md');
  const zipTarget = path.join(root, 'export', '产品手册.zip');
  const mdExport = await service.save({ id: htmlRecord.id, targetPath: mdTarget });
  const zipExport = await service.save({ ids: [htmlRecord.id], format: 'zip', targetPath: zipTarget });
  assert.equal(mdExport.success, true);
  assert.equal(zipExport.success, true);
  assert.ok(await fsp.stat(path.join(root, 'export', 'images', 'image-0001.png')));
  assert.ok(new AdmZip(zipTarget).getEntries().some((entry) => entry.entryName.endsWith('/images/image-0001.png')));
});

test('filters by tags, updates tags, reads history, and exports md and zip', async (t) => {
  const { root, inputDir, service } = await createHarness();
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const firstPath = path.join(inputDir, '项目A.txt');
  const secondPath = path.join(inputDir, '项目B.txt');
  await fsp.writeFile(firstPath, '项目 A 内容', 'utf8');
  await fsp.writeFile(secondPath, '项目 B 内容', 'utf8');

  const converted = await service.convert({ filePaths: [firstPath, secondPath], tags: ['案例'] });
  const [first, second] = converted.records;
  const filtered = await service.list({ tag: '案例' });
  assert.equal(filtered.records.length, 2);
  await service.updateTags(first.id, ['产品手册']);
  assert.equal((await service.list({ tag: '案例' })).records.length, 1);
  assert.match((await service.read(first.id)).markdown, /项目 A 内容/);

  const mdTarget = path.join(root, 'export', '项目A.md');
  const zipTarget = path.join(root, 'export', '批量.zip');
  const mdResult = await service.save({ id: first.id, targetPath: mdTarget });
  const zipResult = await service.save({ ids: [first.id, second.id], format: 'zip', targetPath: zipTarget });
  assert.equal(mdResult.success, true);
  assert.equal(zipResult.success, true);
  assert.match(await fsp.readFile(mdTarget, 'utf8'), /项目 A 内容/);
  const zip = new AdmZip(zipTarget);
  assert.ok(zip.getEntries().some((entry) => entry.entryName.endsWith('.md')));
});

test('deleteConversion removes single and selected conversion outputs from history and disk', async (t) => {
  const { root, inputDir, service } = await createHarness();
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const paths = ['项目A.txt', '项目B.txt', '项目C.txt'].map((name) => path.join(inputDir, name));
  await Promise.all(paths.map((filePath, index) => fsp.writeFile(filePath, `项目 ${index + 1} 内容`, 'utf8')));

  const converted = await service.convert({ filePaths: paths });
  const [first, second, third] = converted.records;
  const firstOutputDir = path.dirname(first.markdown_path);
  const secondOutputDir = path.dirname(second.markdown_path);
  const thirdOutputDir = path.dirname(third.markdown_path);

  const singleResult = await service.deleteConversion(first.id);
  assert.deepEqual(singleResult, { success: true, id: first.id, ids: [first.id], count: 1 });
  assert.equal(fs.existsSync(firstOutputDir), false);

  const batchResult = await service.deleteConversion([second.id, third.id]);
  assert.deepEqual(batchResult, { success: true, ids: [second.id, third.id], count: 2 });
  assert.equal(fs.existsSync(secondOutputDir), false);
  assert.equal(fs.existsSync(thirdOutputDir), false);
  assert.equal((await service.list()).records.length, 0);
  const index = JSON.parse(await fsp.readFile(path.join(service.getRootDir(), 'index.json'), 'utf8'));
  assert.deepEqual(index.records, []);
});

test('deleteConversion skips empty and non-string markdown paths without blocking history deletion', async (t) => {
  const { root, inputDir, service } = await createHarness();
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const warnings = [];
  t.mock.method(console, 'warn', (...args) => warnings.push(args));
  const paths = ['empty-path.txt', 'invalid-path.txt'].map((name) => path.join(inputDir, name));
  await Promise.all(paths.map((filePath) => fsp.writeFile(filePath, 'content', 'utf8')));

  const { records } = await service.convert({ filePaths: paths });
  const indexPath = path.join(service.getRootDir(), 'index.json');
  const index = JSON.parse(await fsp.readFile(indexPath, 'utf8'));
  index.records.find((record) => record.id === records[0].id).markdown_path = '';
  index.records.find((record) => record.id === records[1].id).markdown_path = { unexpected: true };
  await fsp.writeFile(indexPath, JSON.stringify(index, null, 2), 'utf8');

  const result = await service.deleteConversion(records.map((record) => record.id));

  assert.equal(result.success, true);
  assert.equal(result.count, 2);
  assert.equal((await service.list()).records.length, 0);
  assert.equal(warnings.length, 2);
});

test('deleteConversion never removes a directory outside the conversion root', async (t) => {
  const { root, inputDir, service } = await createHarness();
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const warnings = [];
  t.mock.method(console, 'warn', (...args) => warnings.push(args));
  const inputPath = path.join(inputDir, 'traversal.txt');
  await fsp.writeFile(inputPath, 'content', 'utf8');
  const { record } = await service.convert({ filePaths: [inputPath] });
  const externalDir = path.join(root, 'outside-delete-target');
  const sentinelPath = path.join(externalDir, 'sentinel.md');
  await fsp.mkdir(externalDir, { recursive: true });
  await fsp.writeFile(sentinelPath, 'must survive', 'utf8');

  const indexPath = path.join(service.getRootDir(), 'index.json');
  const index = JSON.parse(await fsp.readFile(indexPath, 'utf8'));
  index.records.find((item) => item.id === record.id).markdown_path = path.join(
    service.getRootDir(),
    '..',
    '..',
    path.basename(externalDir),
    'sentinel.md'
  );
  await fsp.writeFile(indexPath, JSON.stringify(index, null, 2), 'utf8');

  const result = await service.deleteConversion(record.id);

  assert.deepEqual(result, { success: true, id: record.id, ids: [record.id], count: 1 });
  assert.equal(await fsp.readFile(sentinelPath, 'utf8'), 'must survive');
  assert.equal((await service.list()).records.length, 0);
  assert.equal(warnings.length, 1);
});

test('ocr requires explicit compliance confirmation and normalizes endpoints', async (t) => {
  const { root, inputDir, service } = await createHarness();
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const txtPath = path.join(inputDir, '扫描件.txt');
  await fsp.writeFile(txtPath, '扫描件基础内容', 'utf8');

  await assert.rejects(
    () => service.convert({ filePath: txtPath, ocr: { requested: true, endpoint: 'https://api.example.com', apiKey: 'sk-test', model: 'vision-model' } }),
    /合规告知/
  );
  assert.equal(normalizeOcrEndpoint('https://api.example.com'), 'https://api.example.com/v1/chat/completions');
  assert.equal(normalizeOcrEndpoint('https://api.example.com/v1'), 'https://api.example.com/v1/chat/completions');
  assert.equal(normalizeOcrEndpoint('https://api.example.com/v1/chat/completions'), 'https://api.example.com/v1/chat/completions');
});

test('confirmed ocr resolves the configured endpoint, merges markdown, and does not persist api keys', async (t) => {
  const requests = [];
  const fetchImpl = async (endpoint, options) => {
    requests.push({ endpoint, options });
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: '# OCR 识别结果\n\n设备型号 KJ-01' } }] }),
    };
  };
  const configStore = {
    load: () => ({
      ocr_model_endpoints: [{
        id: 'ocr-main',
        protocol: 'openai-chat',
        base_url: 'https://api.example.com/v1',
        api_key: 'stored-only-secret',
        active_model_id: 'vision-model',
        default_prompt: 'Read the document',
        enabled: true,
      }],
    }),
  };
  const { root, inputDir, service } = await createHarness(fetchImpl, configStore);
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const pdfPath = path.join(inputDir, '扫描技术要求.pdf');
  await fsp.writeFile(pdfPath, createSimplePdf('scanned requirement'));

  const result = await service.convert({
    filePath: pdfPath,
    ocr: {
      requested: true,
      confirmed: true,
      endpoint_id: 'ocr-main',
      apiKey: 'renderer-must-not-be-used',
    },
  });

  assert.match(result.records[0].markdown, /OCR 增强结果/);
  assert.match(result.records[0].markdown, /设备型号 KJ-01/);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].endpoint, 'https://api.example.com/v1/chat/completions');
  assert.equal(requests[0].options.headers.Authorization, 'Bearer stored-only-secret');
  const indexText = await fsp.readFile(path.join(service.getRootDir(), 'index.json'), 'utf8');
  assert.doesNotMatch(indexText, /stored-only-secret|renderer-must-not-be-used/);
});

test('doc-to-md ipc catalog, preload bridge, and main registration stay aligned', () => {
  const channels = JSON.parse(fs.readFileSync(path.join(__dirname, '../../shared/ipc-channels.json'), 'utf8'));
  const preload = fs.readFileSync(path.join(__dirname, '../preload.cjs'), 'utf8');
  const mainIpc = fs.readFileSync(path.join(__dirname, '../ipc/index.cjs'), 'utf8');
  const documentIpc = fs.readFileSync(path.join(__dirname, '../ipc/documentConversionIpc.cjs'), 'utf8');
  const expected = ['CONVERT', 'LIST', 'READ', 'SAVE', 'UPDATE_TAGS', 'DELETE'];

  for (const suffix of expected) {
    const key = `DOC_TO_MD_${suffix}`;
    assert.equal(typeof channels[key], 'string', `${key} missing from ipc catalog`);
    assert.match(channels[key], /^citichic-doc-to-md:/, `${key} must use the approved channel prefix`);
    assert.match(preload, new RegExp(key), `${key} missing from preload bridge`);
    assert.match(documentIpc, new RegExp(key), `${key} missing from documentConversionIpc`);
  }
  assert.match(preload, /docToMd:\s*\{/);
  assert.match(mainIpc, /registerDocumentConversionIpc/);
  assert.match(mainIpc, /createDocumentConversionService/);
});
