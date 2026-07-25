const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createConfigStore } = require('./configStore.cjs');

function loadConfigStoreWithSafeStorage(safeStorage) {
  const Module = require('node:module');
  const modulePath = require.resolve('./configStore.cjs');
  const originalLoad = Module._load;
  delete require.cache[modulePath];
  Module._load = function loadWithSafeStorage(request, parent, isMain) {
    if (request === 'electron') {
      return { safeStorage };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return require(modulePath).createConfigStore;
  } finally {
    Module._load = originalLoad;
    delete require.cache[modulePath];
  }
}

function createTempStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-image-config-'));
  const app = { getPath(name) { assert.equal(name, 'userData'); return root; } };
  return { root, store: createConfigStore(app) };
}

test('legacy image profiles migrate without flat config overwriting any profile', (t) => {
  const { root, store } = createTempStore();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  store.load();

  const providers = ['jinlong', 'volcengine', 'google-ai-studio', 'agnes', 'custom'];
  const profiles = Object.fromEntries(providers.map((provider, index) => [provider, {
    provider,
    protocol: provider === 'google-ai-studio' ? 'google-generate-content' : 'openai-images',
    base_url: `https://${provider}.profile.example/v${index + 1}`,
    api_key: `${provider}-profile-key`,
    model_name: `${provider}-profile-model`,
    image_size: `${1024 + index}x${768 + index}`,
    request_mode: index % 2 === 0 ? 'normal' : 'stream',
    concurrency_limit: index + 1,
    status: index % 2 === 0 ? 'available' : 'unavailable',
    tested_at: `2026-07-${20 + index}T10:00:00.000Z`,
    last_error: index % 2 === 0 ? '' : `${provider} profile error`,
  }]));
  const legacy = {
    image_model: {
      provider: 'volcengine',
      base_url: 'https://flat-config-must-not-overwrite.example/v1',
      api_key: 'flat-config-must-not-overwrite-key',
      model_name: 'flat-config-must-not-overwrite-model',
      image_size: '3072x1728',
      request_mode: 'normal',
      concurrency_limit: 3,
      status: 'available',
      tested_at: '2026-07-24T10:00:00.000Z',
      last_error: '',
    },
    image_model_profiles: profiles,
  };
  fs.writeFileSync(store.getConfigFilePath(), JSON.stringify(legacy), 'utf8');

  const migrated = store.load();
  assert.ok(Array.isArray(migrated.image_model_endpoints));
  assert.equal(migrated.image_model_endpoints.length, 5);
  assert.equal(migrated.active_image_model_endpoint_id, 'image-volcengine');

  for (const provider of providers) {
    const endpoint = migrated.image_model_endpoints.find((item) => item.id === `image-${provider}`);
    assert.ok(endpoint, `missing migrated endpoint for ${provider}`);
    for (const field of ['provider', 'protocol', 'base_url', 'api_key', 'model_name', 'image_size', 'request_mode', 'concurrency_limit', 'status', 'tested_at', 'last_error']) {
      assert.equal(endpoint[field], profiles[provider][field], `${provider}.${field} changed during migration`);
    }
  }

  const active = migrated.image_model_endpoints.find((endpoint) => endpoint.id === migrated.active_image_model_endpoint_id);
  assert.equal(active.base_url, profiles.volcengine.base_url);
  assert.equal(active.api_key, profiles.volcengine.api_key);
  assert.equal(active.model_name, profiles.volcengine.model_name);
  assert.deepEqual(migrated.image_model, {
    provider: active.provider,
    protocol: active.protocol,
    base_url: active.base_url,
    api_key: active.api_key,
    model_name: active.model_name,
    image_size: active.image_size,
    request_mode: active.request_mode,
    concurrency_limit: active.concurrency_limit,
    status: active.status,
    tested_at: active.tested_at,
    last_error: active.last_error,
  });
});

test('legacy flat config with an unknown provider becomes an additional endpoint', (t) => {
  const { root, store } = createTempStore();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  store.load();

  const legacy = {
    image_model: {
      provider: 'private-multimodal-relay',
      protocol: 'openai-images',
      base_url: 'https://private-relay.example/v1',
      api_key: 'private-relay-key',
      model_name: 'private-image-model',
      image_size: '3000x2000',
      request_mode: 'normal',
      concurrency_limit: 6,
      status: 'available',
      tested_at: '2026-07-25T10:00:00.000Z',
      last_error: '',
    },
    image_model_profiles: {},
  };
  fs.writeFileSync(store.getConfigFilePath(), JSON.stringify(legacy), 'utf8');

  const migrated = store.load();
  assert.equal(migrated.image_model_endpoints.length, 6);
  const active = migrated.image_model_endpoints.find((endpoint) => endpoint.id === migrated.active_image_model_endpoint_id);
  assert.equal(active.provider, 'private-multimodal-relay');
  assert.equal(active.base_url, 'https://private-relay.example/v1');
  assert.equal(active.api_key, 'private-relay-key');
  assert.equal(active.model_name, 'private-image-model');
  assert.equal(active.image_size, '3000x2000');
});

test('custom image endpoint values and fetched models survive save and reload', (t) => {
  const { root, store } = createTempStore();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  store.load();

  store.save({
    active_image_model_endpoint_id: 'image-private-relay',
    image_model_endpoints: [
      {
        id: 'image-private-relay',
        name: '生产生图中转',
        provider: 'private-multimodal-provider',
        protocol: 'openai-images',
        base_url: 'https://relay.example/custom/images/v1',
        api_key: 'user-local-image-key',
        enabled: true,
        models: ['vision-image-a', 'vision-image-b'],
        model_name: 'vision-image-b',
        image_size: '3000x2000',
        request_mode: 'normal',
        concurrency_limit: 5,
        status: 'available',
        tested_at: '2026-07-25T10:00:00.000Z',
        last_error: '',
      },
    ],
  });

  const reloaded = store.load();
  assert.equal(reloaded.active_image_model_endpoint_id, 'image-private-relay');
  assert.equal(reloaded.image_model_endpoints.length, 1);
  assert.deepEqual(reloaded.image_model_endpoints[0].models, ['vision-image-a', 'vision-image-b']);
  assert.equal(reloaded.image_model_endpoints[0].provider, 'private-multimodal-provider');
  assert.equal(reloaded.image_model_endpoints[0].base_url, 'https://relay.example/custom/images/v1');
  assert.equal(reloaded.image_model_endpoints[0].image_size, '3000x2000');
  assert.equal(reloaded.image_model.provider, 'private-multimodal-provider');
  assert.equal(reloaded.image_model.protocol, 'openai-images');
});

test('all disabled image endpoints keep the selected endpoint but flatten as unavailable', (t) => {
  const { root, store } = createTempStore();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  store.load();

  store.save({
    active_image_model_endpoint_id: 'image-disabled-b',
    image_model_endpoints: [
      {
        id: 'image-disabled-a',
        name: 'Disabled A',
        provider: 'provider-a',
        protocol: 'openai-images',
        base_url: 'https://images-a.example/v1',
        api_key: 'disabled-a-key',
        enabled: false,
        models: ['image-a'],
        model_name: 'image-a',
        image_size: '1024x1024',
        request_mode: 'normal',
        concurrency_limit: 2,
        status: 'available',
        tested_at: '2026-07-25T10:00:00.000Z',
        last_error: '',
      },
      {
        id: 'image-disabled-b',
        name: 'Disabled B',
        provider: 'provider-b',
        protocol: 'google-generate-content',
        base_url: 'https://images-b.example/v1beta',
        api_key: 'disabled-b-key',
        enabled: false,
        models: ['image-b'],
        model_name: 'image-b',
        image_size: '2K',
        request_mode: 'normal',
        concurrency_limit: 2,
        status: 'available',
        tested_at: '2026-07-25T10:00:00.000Z',
        last_error: '',
      },
    ],
  });

  const reloaded = store.load();
  assert.equal(reloaded.active_image_model_endpoint_id, 'image-disabled-b');
  assert.equal(reloaded.image_model_endpoints.every((endpoint) => endpoint.enabled === false), true);
  assert.equal(reloaded.image_model_endpoints[1].status, 'available');
  assert.equal(reloaded.image_model.status, 'unavailable');
});

test('config persistence refuses plaintext fallback when safeStorage is unavailable', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-image-config-secure-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const createSecureConfigStore = loadConfigStoreWithSafeStorage({
    isEncryptionAvailable() { return false; },
  });
  const store = createSecureConfigStore({
    getPath(name) {
      assert.equal(name, 'userData');
      return root;
    },
  });

  assert.throws(() => store.load(), /加密.*不可用|系统密钥.*不可用/);
  assert.equal(fs.existsSync(store.getConfigFilePath()), false);
});

test('config persistence refuses plaintext fallback when safeStorage encryption throws', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-image-config-secure-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const createSecureConfigStore = loadConfigStoreWithSafeStorage({
    isEncryptionAvailable() { return true; },
    encryptString() { throw new Error('simulated DPAPI failure'); },
  });
  const store = createSecureConfigStore({
    getPath(name) {
      assert.equal(name, 'userData');
      return root;
    },
  });

  assert.throws(() => store.load(), /配置加密失败/);
  assert.equal(fs.existsSync(store.getConfigFilePath()), false);
});
