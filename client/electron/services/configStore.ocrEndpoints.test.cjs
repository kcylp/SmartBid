const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createConfigStore } = require('./configStore.cjs');

function createTempStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-ocr-config-'));
  const app = { getPath(name) { assert.equal(name, 'userData'); return root; } };
  return { root, store: createConfigStore(app) };
}

test('fresh installations include normalized OCR endpoints without bundled secrets', (t) => {
  const { root, store } = createTempStore();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const config = store.load();

  assert.equal(config.ocr_parse_mode, 'auto');
  assert.ok(Array.isArray(config.ocr_model_endpoints));
  assert.ok(config.ocr_model_endpoints.length >= 4);
  assert.equal(config.active_ocr_model_endpoint_id, config.ocr_model_endpoints[0].id);
  assert.ok(config.ocr_model_endpoints.every((endpoint) => endpoint.api_key === ''));

  const openai = config.ocr_model_endpoints.find((endpoint) => endpoint.provider === 'openai');
  assert.ok(openai);
  assert.equal(openai.protocol, 'openai-chat');
  assert.equal(openai.base_url, 'https://api.openai.com/v1');
  assert.equal(openai.active_model_id, 'gpt-4o');
  assert.deepEqual(openai.models, [{ id: 'gpt-4o', name: 'gpt-4o', enabled: true }]);
  assert.equal(openai.concurrency_limit, 2);
  assert.equal(openai.default_prompt.includes('Markdown'), true);
  assert.equal(openai.status, 'untested');
});

test('custom OCR endpoint values survive save and reload with active selection', (t) => {
  const { root, store } = createTempStore();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  store.load();

  store.save({
    active_ocr_model_endpoint_id: 'ocr-private-relay',
    ocr_parse_mode: 'force-ocr',
    ocr_model_endpoints: [
      {
        id: 'ocr-private-relay',
        name: '私有 OCR 中转',
        provider: 'private-vision-relay',
        protocol: 'openai-responses',
        base_url: 'https://vision-relay.example/v1',
        api_key: 'user-local-ocr-key',
        enabled: true,
        models: [
          { id: 'vision-a', name: 'Vision A', enabled: false },
          { id: 'vision-b', name: 'Vision B', enabled: true },
        ],
        active_model_id: 'vision-b',
        concurrency_limit: 5,
        default_prompt: 'Return concise markdown.',
        status: 'available',
        tested_at: '2026-07-26T10:00:00.000Z',
        last_error: '',
        note: 'internal relay',
      },
    ],
  });

  const reloaded = store.load();
  assert.equal(reloaded.ocr_parse_mode, 'force-ocr');
  assert.equal(reloaded.active_ocr_model_endpoint_id, 'ocr-private-relay');
  assert.equal(reloaded.ocr_model_endpoints.length, 1);
  assert.deepEqual(reloaded.ocr_model_endpoints[0].models, [
    { id: 'vision-a', name: 'Vision A', enabled: false },
    { id: 'vision-b', name: 'Vision B', enabled: true },
  ]);
  assert.equal(reloaded.ocr_model_endpoints[0].api_key, 'user-local-ocr-key');
  assert.equal(reloaded.ocr_model_endpoints[0].protocol, 'openai-responses');
  assert.equal(reloaded.ocr_model_endpoints[0].active_model_id, 'vision-b');
  assert.equal(reloaded.ocr_model_endpoints[0].concurrency_limit, 5);
  assert.equal(reloaded.ocr_model_endpoints[0].note, 'internal relay');
});

test('invalid OCR endpoint input is normalized to safe defaults', (t) => {
  const { root, store } = createTempStore();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  fs.writeFileSync(store.getConfigFilePath(), JSON.stringify({
    active_ocr_model_endpoint_id: 'duplicate',
    ocr_parse_mode: 'unsupported-mode',
    ocr_model_endpoints: [
      {
        id: 'duplicate',
        name: '',
        provider: '',
        protocol: '',
        base_url: 42,
        api_key: 123,
        enabled: true,
        models: [{ id: '', name: '', enabled: true }, { id: 'model-x' }],
        active_model_id: 'missing-model',
        concurrency_limit: 0,
        default_prompt: '',
        status: 'unknown',
      },
      { id: 'duplicate', provider: 'anthropic', protocol: 'anthropic-messages', models: [] },
    ],
  }), 'utf8');

  const migrated = store.load();
  assert.equal(migrated.ocr_parse_mode, 'auto');
  assert.equal(migrated.ocr_model_endpoints[0].id, 'duplicate');
  assert.equal(migrated.ocr_model_endpoints[1].id, 'duplicate-2');
  assert.equal(migrated.ocr_model_endpoints[0].provider, 'custom');
  assert.equal(migrated.ocr_model_endpoints[0].protocol, 'openai-chat');
  assert.equal(migrated.ocr_model_endpoints[0].base_url, '');
  assert.equal(migrated.ocr_model_endpoints[0].api_key, '');
  assert.deepEqual(migrated.ocr_model_endpoints[0].models, [{ id: 'model-x', name: 'model-x', enabled: true }]);
  assert.equal(migrated.ocr_model_endpoints[0].active_model_id, 'model-x');
  assert.equal(migrated.ocr_model_endpoints[0].concurrency_limit, 2);
  assert.equal(migrated.ocr_model_endpoints[0].status, 'untested');
});