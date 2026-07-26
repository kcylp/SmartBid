const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('OCR config IPC catalog, registration, preload, renderer types, and main service wiring stay aligned', () => {
  const channels = JSON.parse(fs.readFileSync(path.join(__dirname, '../../shared/ipc-channels.json'), 'utf8'));
  const ipc = fs.readFileSync(path.join(__dirname, 'ocrConfigIpc.cjs'), 'utf8');
  const preload = fs.readFileSync(path.join(__dirname, '../preload.cjs'), 'utf8');
  const rendererTypes = fs.readFileSync(path.join(__dirname, '../../src/shared/types/ipc.ts'), 'utf8');
  const main = fs.readFileSync(path.join(__dirname, 'index.cjs'), 'utf8');
  const expected = {
    CONFIG_GET_OCR_ENDPOINTS: 'config:get-ocr-endpoints',
    CONFIG_SAVE_OCR_ENDPOINT: 'config:save-ocr-endpoint',
    CONFIG_DELETE_OCR_ENDPOINT: 'config:delete-ocr-endpoint',
    CONFIG_SET_ACTIVE_OCR_ENDPOINT: 'config:set-active-ocr-endpoint',
    CONFIG_TOGGLE_OCR_ENDPOINT: 'config:toggle-ocr-endpoint',
    CONFIG_TEST_OCR: 'config:test-ocr',
    CONFIG_FETCH_OCR_MODELS: 'config:fetch-ocr-models',
    CONFIG_GET_OCR_PARSE_MODE: 'config:get-ocr-parse-mode',
    CONFIG_SET_OCR_PARSE_MODE: 'config:set-ocr-parse-mode',
  };

  for (const [key, value] of Object.entries(expected)) {
    assert.equal(channels[key], value, `${key} is missing or has the wrong channel value`);
    assert.match(ipc, new RegExp(key), `${key} missing from OCR IPC registration`);
    assert.match(preload, new RegExp(key), `${key} missing from preload bridge`);
  }
  assert.match(preload, /ocrConfig:\s*\{/);
  assert.match(rendererTypes, /ocrConfig:\s*\{/);
  assert.match(main, /createOcrConfigService/);
  assert.match(main, /registerOcrConfigIpc/);
  assert.match(main, /createDocumentConversionService\(\{\s*app,\s*dialog,\s*configStore/);
});
