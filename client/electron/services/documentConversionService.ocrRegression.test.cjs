const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const { createDocumentConversionService } = require('./documentConversionService.cjs');

function createMixedPdf(pageTexts) {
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
    objects.set(contentObjectId, `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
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

function endpoint() {
  return {
    id: 'ocr-regression',
    name: 'OCR Regression Endpoint',
    protocol: 'openai-chat',
    base_url: 'https://vision.example/v1',
    api_key: 'stored-regression-secret',
    active_model_id: 'vision-model',
    default_prompt: '识别扫描页并输出 Markdown',
    enabled: true,
    status: 'available',
  };
}

function configStore({ mode = 'auto', withEndpoint = true } = {}) {
  const activeEndpoint = withEndpoint ? endpoint() : null;
  return {
    load: () => ({
      ocr_parse_mode: mode,
      active_ocr_model_endpoint_id: activeEndpoint?.id || '',
      ocr_model_endpoints: activeEndpoint ? [activeEndpoint] : [],
    }),
  };
}

async function harness(t, options = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ocr-regression-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const inputDir = path.join(root, 'input');
  await fs.mkdir(inputDir, { recursive: true });
  const calls = [];
  const service = createDocumentConversionService({
    app: { getPath: () => root },
    dialog: null,
    configStore: configStore(options),
    ocrAdapters: { 'openai-chat': { name: 'openai-chat' } },
    sendForOcrImpl: async (_adapter, request) => {
      calls.push(request);
      return { success: true, text: `扫描页 OCR 文本 ${calls.length}`, error: '' };
    },
  });
  return { inputDir, service, calls };
}

async function writePdf(inputDir, name, pageTexts) {
  const filePath = path.join(inputDir, name);
  await fs.writeFile(filePath, createMixedPdf(pageTexts));
  return filePath;
}

test('OCR regression: auto mode with OCR keeps text pages local and OCRs scanned pages', async (t) => {
  const { inputDir, service, calls } = await harness(t, { mode: 'auto', withEndpoint: true });
  const filePath = await writePdf(inputDir, 'mixed-auto.pdf', [
    'Page one selectable text requirement',
    'Page two selectable text requirement',
    '',
    '',
  ]);

  const result = await service.convert({ filePath });
  const markdown = result.records[0].markdown;

  assert.equal(calls.length, 2);
  assert.match(calls[0].prompt, /第 3 页/);
  assert.match(calls[1].prompt, /第 4 页/);
  assert.match(markdown, /Page one selectable text requirement/);
  assert.match(markdown, /Page two selectable text requirement/);
  assert.match(markdown, /扫描页 OCR 文本 1/);
  assert.match(markdown, /扫描页 OCR 文本 2/);
  assert.ok(markdown.indexOf('Page two selectable text requirement') < markdown.indexOf('扫描页 OCR 文本 1'));
});

test('OCR regression: auto mode without OCR returns text pages and records a skipped-page warning', async (t) => {
  const { inputDir, service, calls } = await harness(t, { mode: 'auto', withEndpoint: false });
  const filePath = await writePdf(inputDir, 'mixed-auto-no-ocr.pdf', [
    'Page one selectable text requirement',
    'Page two selectable text requirement',
    '',
    '',
  ]);

  const result = await service.convert({ filePath });

  assert.equal(calls.length, 0);
  assert.match(result.records[0].markdown, /Page one selectable text requirement/);
  assert.match(result.records[0].markdown, /Page two selectable text requirement/);
  assert.doesNotMatch(result.records[0].markdown, /扫描页 OCR 文本/);
  assert.deepEqual(result.records[0].warnings, ['部分页面未检测到文字层，但尚未配置 OCR 服务，已跳过这些页面。']);
});

test('OCR regression: force-ocr mode with OCR sends all pages to OCR', async (t) => {
  const { inputDir, service, calls } = await harness(t, { mode: 'force-ocr', withEndpoint: true });
  const filePath = await writePdf(inputDir, 'mixed-force.pdf', [
    'Page one selectable text requirement',
    'Page two selectable text requirement',
    '',
    '',
  ]);

  const result = await service.convert({ filePath });

  assert.equal(calls.length, 4);
  assert.deepEqual(calls.map((call) => /第 (\d+) 页/.exec(call.prompt)?.[1]), ['1', '2', '3', '4']);
  assert.doesNotMatch(result.records[0].markdown, /Page one selectable text requirement/);
  assert.match(result.records[0].markdown, /扫描页 OCR 文本 4/);
});

test('OCR regression: force-ocr mode without OCR reports a configuration error', async (t) => {
  const { inputDir, service } = await harness(t, { mode: 'force-ocr', withEndpoint: false });
  const filePath = await writePdf(inputDir, 'force-no-ocr.pdf', ['Page one selectable text requirement', '']);

  await assert.rejects(
    () => service.convert({ filePath }),
    /强制 OCR 模式需要配置 OCR 服务。请前往"文档解析配置"添加。/,
  );
});

test('OCR regression: local-only mode with a text layer parses locally without OCR', async (t) => {
  const { inputDir, service, calls } = await harness(t, { mode: 'local-only', withEndpoint: true });
  const filePath = await writePdf(inputDir, 'local-only-text.pdf', [
    'Page one selectable text requirement',
    'Page two selectable text requirement',
  ]);

  const result = await service.convert({ filePath });

  assert.equal(calls.length, 0);
  assert.match(result.records[0].markdown, /Page one selectable text requirement/);
  assert.match(result.records[0].markdown, /Page two selectable text requirement/);
});

test('OCR regression: local-only mode without a text layer reports a configuration hint', async (t) => {
  const { inputDir, service, calls } = await harness(t, { mode: 'local-only', withEndpoint: true });
  const filePath = await writePdf(inputDir, 'local-only-scanned.pdf', ['', '']);

  await assert.rejects(
    () => service.convert({ filePath }),
    /该 PDF 未检测到文字层。请在"文档解析配置"中配置 OCR 服务后重试。/,
  );
  assert.equal(calls.length, 0);
});
