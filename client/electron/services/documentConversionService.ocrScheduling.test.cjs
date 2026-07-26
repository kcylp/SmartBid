const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const { createDocumentConversionService, detectTextLayer } = require('./documentConversionService.cjs');

function createPdf(pageTexts) {
  const texts = Array.isArray(pageTexts) && pageTexts.length ? pageTexts : [''];
  const objects = new Map();
  const pageObjectIds = texts.map((_, index) => 4 + index * 2);
  objects.set(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objects.set(2, `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${texts.length} >>`);
  objects.set(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  texts.forEach((text, index) => {
    const pageObjectId = pageObjectIds[index];
    const contentObjectId = pageObjectId + 1;
    const safeText = String(text || '').replace(/[\\()]/g, '\\$&');
    const stream = safeText ? `BT /F1 18 Tf 72 720 Td (${safeText}) Tj ET` : '';
    objects.set(
      pageObjectId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjectId} 0 R >>`,
    );
    objects.set(
      contentObjectId,
      `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    );
  });

  const maxObjectId = Math.max(...objects.keys());
  let body = '%PDF-1.4\n';
  const offsets = Array(maxObjectId + 1).fill(0);
  for (let objectId = 1; objectId <= maxObjectId; objectId += 1) {
    offsets[objectId] = Buffer.byteLength(body, 'latin1');
    body += `${objectId} 0 obj\n${objects.get(objectId)}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${maxObjectId + 1}\n0000000000 65535 f \n`;
  for (let objectId = 1; objectId <= maxObjectId; objectId += 1) {
    body += `${String(offsets[objectId]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${maxObjectId + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

function createEndpoint() {
  return {
    id: 'ocr-main',
    name: '主 OCR',
    protocol: 'openai-chat',
    base_url: 'https://vision.example/v1',
    api_key: 'stored-secret',
    active_model_id: 'vision-model',
    default_prompt: '识别当前页面并输出 Markdown',
    enabled: true,
    status: 'available',
  };
}

function createConfigStore({ mode = 'auto', endpoint = createEndpoint() } = {}) {
  return {
    load: () => ({
      ocr_parse_mode: mode,
      active_ocr_model_endpoint_id: endpoint?.id || '',
      ocr_model_endpoints: endpoint ? [endpoint] : [],
    }),
  };
}

async function createHarness(t, configStore, sendForOcrImpl = async () => ({ success: true, text: 'OCR page', error: '' })) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ocr-scheduling-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const inputDir = path.join(root, 'input');
  await fs.mkdir(inputDir, { recursive: true });
  const service = createDocumentConversionService({
    app: { getPath: () => root },
    dialog: null,
    configStore,
    ocrAdapters: { 'openai-chat': {} },
    sendForOcrImpl,
  });
  return { root, inputDir, service };
}

test('detectTextLayer uses the >10 character threshold and returns the documented camelCase shape', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ocr-detect-threshold-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const filePath = path.join(root, 'threshold.pdf');
  await fs.writeFile(filePath, createPdf(['1234567890', '12345678901']));

  const result = await detectTextLayer(filePath);

  assert.equal(result.hasTextLayer, true);
  assert.deepEqual(result.pages, [
    { page: 1, hasText: false, textLength: 10 },
    { page: 2, hasText: true, textLength: 11 },
  ]);
});

test('auto mode keeps text pages local and OCRs only scanned pages in page order', async (t) => {
  const requests = [];
  const { inputDir, service } = await createHarness(
    t,
    createConfigStore({ mode: 'auto' }),
    async (_adapter, request) => {
      requests.push(request);
      return { success: true, text: '第二页 OCR 结果', error: '' };
    },
  );
  const filePath = path.join(inputDir, 'mixed.pdf');
  await fs.writeFile(filePath, createPdf(['First page selectable requirement text', '']));

  const result = await service.convert({ filePath });
  const markdown = result.records[0].markdown;

  assert.equal(requests.length, 1);
  assert.equal(requests[0].mimeType, 'image/png');
  assert.equal(Buffer.from(requests[0].imageBuffer).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.match(requests[0].prompt, /第 2 页/);
  assert.match(markdown, /First page selectable requirement text/);
  assert.match(markdown, /第二页 OCR 结果/);
  assert.ok(markdown.indexOf('First page selectable requirement text') < markdown.indexOf('第二页 OCR 结果'));
  assert.deepEqual(result.records[0].warnings, []);
});

test('auto mode sends every page of a scanned PDF to the active OCR endpoint', async (t) => {
  const requests = [];
  const { inputDir, service } = await createHarness(
    t,
    createConfigStore({ mode: 'auto' }),
    async (_adapter, request) => {
      requests.push(request);
      return { success: true, text: `扫描识别结果 ${requests.length}`, error: '' };
    },
  );
  const filePath = path.join(inputDir, 'scanned.pdf');
  await fs.writeFile(filePath, createPdf(['', '']));

  const result = await service.convert({ filePath });

  assert.equal(requests.length, 2);
  assert.match(result.records[0].markdown, /扫描识别结果 1/);
  assert.match(result.records[0].markdown, /扫描识别结果 2/);
});

test('auto mode preserves all-text PDF local parsing without calling OCR', async (t) => {
  const { inputDir, service } = await createHarness(
    t,
    createConfigStore({ mode: 'auto' }),
    async () => {
      throw new Error('OCR must not be called for an all-text PDF');
    },
  );
  const filePath = path.join(inputDir, 'local.pdf');
  await fs.writeFile(filePath, createPdf(['Local selectable requirement text']));

  const result = await service.convert({ filePath });

  assert.match(result.records[0].markdown, /Local selectable requirement text/);
});

test('scanned PDFs return mode-specific Chinese guidance when OCR cannot be used', async (t) => {
  const autoHarness = await createHarness(t, createConfigStore({ mode: 'auto', endpoint: null }));
  const forceHarness = await createHarness(t, createConfigStore({ mode: 'force-ocr', endpoint: null }));
  const localHarness = await createHarness(t, createConfigStore({ mode: 'local-only', endpoint: null }));
  const autoPdf = path.join(autoHarness.inputDir, 'auto.pdf');
  const forcePdf = path.join(forceHarness.inputDir, 'force.pdf');
  const localPdf = path.join(localHarness.inputDir, 'local.pdf');
  await Promise.all([
    fs.writeFile(autoPdf, createPdf([''])),
    fs.writeFile(forcePdf, createPdf([''])),
    fs.writeFile(localPdf, createPdf([''])),
  ]);

  await assert.rejects(
    () => autoHarness.service.convert({ filePath: autoPdf }),
    /尚未配置 OCR 服务。扫描 PDF 需要 OCR 才能识别文字。\[添加配置\]/,
  );
  await assert.rejects(
    () => forceHarness.service.convert({ filePath: forcePdf }),
    /强制 OCR 模式需要配置 OCR 服务。请前往"文档解析配置"添加。/,
  );
  await assert.rejects(
    () => localHarness.service.convert({ filePath: localPdf }),
    /该 PDF 未检测到文字层。请在"文档解析配置"中配置 OCR 服务后重试。/,
  );
});

test('OCR failures are surfaced as friendly Chinese connection errors', async (t) => {
  const { inputDir, service } = await createHarness(
    t,
    createConfigStore({ mode: 'force-ocr' }),
    async () => ({ success: false, text: '', error: 'OCR request timed out' }),
  );
  const filePath = path.join(inputDir, 'timeout.pdf');
  await fs.writeFile(filePath, createPdf(['Force OCR content']));

  await assert.rejects(
    () => service.convert({ filePath }),
    /OCR 服务连接失败：请求超时。请检查配置。/,
  );
});
