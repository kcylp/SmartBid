const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createConfigStore } = require('./configStore.cjs');

function createTempStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-config-'));
  const app = { getPath(name) { assert.equal(name, 'userData'); return root; } };
  return { root, store: createConfigStore(app) };
}

test('fresh installations never contain a bundled text-model secret', (t) => {
  const { root, store } = createTempStore();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const config = store.load();
  assert.equal(config.api_key, '');
  assert.ok(Array.isArray(config.text_model_endpoints));
  assert.ok(config.text_model_endpoints.length >= 1);
  assert.ok(config.text_model_endpoints.every((endpoint) => endpoint.api_key === ''));
  assert.equal(String(config.active_text_model_endpoint_id || ''), config.text_model_endpoints[0].id);

  const serialized = fs.readFileSync(store.getConfigFilePath(), 'utf8');
  assert.doesNotMatch(serialized, /\.cc-switch/i);
  assert.doesNotMatch(serialized, /C:\\Users\\lenovo/i);
});

test('a user supplied key remains local and is not copied into other endpoints', (t) => {
  const { root, store } = createTempStore();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  store.load();

  const localOnlyKey = 'test-user-secret-not-for-release';
  store.save({
    active_text_model_endpoint_id: 'private-relay',
    text_model_endpoints: [
      {
        id: 'private-relay',
        name: 'My relay',
        provider: 'custom',
        protocol: 'openai-chat',
        base_url: 'https://relay.example/v1',
        api_key: localOnlyKey,
        enabled: true,
        models: [{ id: 'model-a', enabled: true }],
        active_model_id: 'model-a',
      },
      {
        id: 'empty-profile',
        name: 'Empty profile',
        provider: 'custom',
        protocol: 'anthropic-messages',
        base_url: '',
        api_key: '',
        enabled: true,
        models: [],
      },
    ],
  });

  const reloaded = store.load();
  assert.equal(reloaded.api_key, localOnlyKey);
  assert.equal(reloaded.text_model_endpoints[0].api_key, localOnlyKey);
  assert.equal(reloaded.text_model_endpoints[1].api_key, '');
  assert.equal(reloaded.model_name, 'model-a');
  assert.equal(reloaded.text_model_protocol, 'openai-chat');
});