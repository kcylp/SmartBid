const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const { createDocumentConversionService, detectTextLayer } = require('./documentConversionService.cjs');

function simplePdf(text) {
  const safeText = String(text || '').replace(/[\\()]/g, '\\$&');
  const stream = text ? `BT /F1 24 Tf 72 720 Td (${safeText}) Tj ET` : '';
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];
  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) { offsets.push(Buffer.byteLength(body, 'latin1')); body += object; }
  const xref = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index <= objects.length; index += 1) body += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

test('detectTextLayer inspects PDF pages and reports whether selectable text exists', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ocr-text-layer-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const filePath = path.join(root, 'text.pdf');
  await fs.writeFile(filePath, simplePdf('Selectable requirement text'));
  const result = await detectTextLayer(filePath);
  assert.equal(result.has_text_layer, true);
  assert.equal(result.page_count, 1);
  assert.deepEqual(result.pages.map((page) => page.has_text), [true]);
});

test('document OCR resolves endpoint_id from configStore and uses the protocol adapter without raw credentials', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ocr-config-conversion-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const input = path.join(root, 'input.txt');
  await fs.writeFile(input, 'local source text', 'utf8');
  const adapter = {};
  const requests = [];
  const endpoint = {
    id: 'ocr-secure', protocol: 'openai-responses', base_url: 'https://vision.example/v1', api_key: 'stored-secret',
    active_model_id: 'vision-model', default_prompt: 'Read document', enabled: true,
  };
  const configStore = { load: () => ({ ocr_model_endpoints: [endpoint], active_ocr_model_endpoint_id: endpoint.id }) };
  const service = createDocumentConversionService({
    app: { getPath: () => root }, dialog: null, configStore,
    ocrAdapters: { 'openai-responses': adapter },
    sendForOcrImpl: async (selected, request) => {
      requests.push({ selected, request });
      return { success: true, text: 'secure OCR result', error: '' };
    },
  });
  const result = await service.convert({
    filePath: input,
    ocr: { requested: true, confirmed: true, endpoint_id: 'ocr-secure', apiKey: 'renderer-must-not-be-used' },
  });
  assert.match(result.records[0].markdown, /secure OCR result/);
  assert.equal(requests[0].selected, adapter);
  assert.equal(requests[0].request.apiKey, 'stored-secret');
  assert.equal(requests[0].request.model, 'vision-model');
  assert.equal(requests[0].request.fetchImpl, undefined);
  const index = await fs.readFile(path.join(service.getRootDir(), 'index.json'), 'utf8');
  assert.doesNotMatch(index, /stored-secret|renderer-must-not-be-used/);
});
