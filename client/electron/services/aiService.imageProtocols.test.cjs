const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAiService } = require('./aiService.cjs');

function createHarness(imageModel, responsePayload, configOverrides = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-image-protocol-'));
  const calls = [];
  const originalFetch = global.fetch;
  global.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify(responsePayload), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const config = {
    image_model: {
      provider: 'same-custom-provider',
      base_url: 'https://images.example/v1',
      api_key: 'test-image-key',
      model_name: 'image-model-a',
      image_size: '1024x1024',
      request_mode: 'normal',
      concurrency_limit: 2,
      status: 'available',
      ...imageModel,
    },
    ...configOverrides,
    developer_mode: false,
    analytics_client_id: '',
    analytics_created_at: '',
  };
  const app = {
    getPath(name) { assert.equal(name, 'userData'); return root; },
    getVersion() { return '1.0.0'; },
  };
  const configStore = { load() { return config; } };
  return {
    calls,
    service: createAiService({ app, configStore }),
    cleanup() {
      global.fetch = originalFetch;
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}

test('image testing uses OpenAI Images endpoint when protocol is openai-images', async (t) => {
  const harness = createHarness(
    { protocol: 'openai-images' },
    { data: [{ url: 'https://cdn.example/test-image.png' }] },
  );
  t.after(() => harness.cleanup());

  const result = await harness.service.testImageModel(harness.service.getConfig());
  assert.equal(result.success, true);
  assert.equal(harness.calls.length, 1);
  assert.equal(harness.calls[0].url, 'https://images.example/v1/images/generations');
  assert.equal(harness.calls[0].options.headers.Authorization, 'Bearer test-image-key');
  assert.equal(JSON.parse(harness.calls[0].options.body).model, 'image-model-a');
});

test('the same provider uses Google generateContent when protocol changes', async (t) => {
  const harness = createHarness(
    {
      protocol: 'google-generate-content',
      model_name: 'gemini-image-custom',
      image_size: '2K',
    },
    {
      candidates: [{
        content: {
          parts: [{
            inlineData: {
              mimeType: 'image/png',
              data: Buffer.from('test-image').toString('base64'),
            },
          }],
        },
      }],
    },
  );
  t.after(() => harness.cleanup());

  const result = await harness.service.testImageModel(harness.service.getConfig());
  assert.equal(result.success, true);
  assert.equal(harness.calls.length, 1);
  assert.equal(
    harness.calls[0].url,
    'https://images.example/v1/models/gemini-image-custom:generateContent',
  );
  assert.equal(harness.calls[0].options.headers['x-goog-api-key'], 'test-image-key');
  const body = JSON.parse(harness.calls[0].options.body);
  assert.equal(body.generationConfig.imageConfig.imageSize, '2K');
});

test('unknown image protocol reports the actual protocol instead of a provider whitelist error', async (t) => {
  const harness = createHarness({ protocol: 'future-image-protocol' }, {});
  t.after(() => harness.cleanup());

  await assert.rejects(
    () => harness.service.testImageModel(harness.service.getConfig()),
    /future-image-protocol/,
  );
  assert.equal(harness.calls.length, 0);
});

test('image generation is rejected when every configured image endpoint is disabled', async (t) => {
  const harness = createHarness(
    { protocol: 'openai-images', status: 'available' },
    { data: [{ url: 'https://cdn.example/must-not-be-requested.png' }] },
    {
      active_image_model_endpoint_id: 'image-disabled',
      image_model_endpoints: [{
        id: 'image-disabled',
        name: 'Disabled endpoint',
        provider: 'same-custom-provider',
        protocol: 'openai-images',
        base_url: 'https://images.example/v1',
        api_key: 'disabled-image-key',
        enabled: false,
        models: ['image-model-a'],
        model_name: 'image-model-a',
        image_size: '1024x1024',
        request_mode: 'normal',
        concurrency_limit: 2,
        status: 'available',
        tested_at: '2026-07-25T10:00:00.000Z',
        last_error: '',
      }],
    },
  );
  t.after(() => harness.cleanup());

  await assert.rejects(
    () => harness.service.generateImage({ prompt: 'must not be sent' }),
    /启用.*生图|生图.*停用/,
  );
  assert.equal(harness.calls.length, 0);
});

test('image model listing reads the dedicated image_model request instead of text model fields', async (t) => {
  const harness = createHarness(
    { protocol: 'openai-images' },
    { data: [{ id: 'image-model-a' }, { id: 'image-model-b' }] },
  );
  t.after(() => harness.cleanup());

  const result = await harness.service.listModels({
    model_list_scope: 'image',
    api_key: 'text-key-must-not-be-used',
    base_url: 'https://text.example/v1',
    text_model_protocol: 'anthropic-messages',
    image_model: {
      provider: 'private-image-relay',
      protocol: 'openai-images',
      api_key: 'image-list-key',
      base_url: 'https://images.example/v1',
      model_name: '',
    },
  });

  assert.deepEqual(result.models, ['image-model-a', 'image-model-b']);
  assert.equal(harness.calls.length, 1);
  assert.equal(harness.calls[0].url, 'https://images.example/v1/models');
  assert.equal(harness.calls[0].options.headers.Authorization, 'Bearer image-list-key');
  assert.equal(harness.calls[0].options.headers['x-api-key'], undefined);
});

test('Google image model listing uses image credentials and normalizes model resource names', async (t) => {
  const harness = createHarness(
    { protocol: 'google-generate-content' },
    {
      models: [
        { name: 'models/gemini-image-a' },
        { name: 'models/gemini-image-b' },
      ],
    },
  );
  t.after(() => harness.cleanup());

  const result = await harness.service.listModels({
    model_list_scope: 'image',
    image_model: {
      provider: 'google-compatible-relay',
      protocol: 'google-generate-content',
      api_key: 'google-image-key',
      base_url: 'https://generativelanguage.googleapis.com/v1beta',
      model_name: '',
    },
  });

  assert.deepEqual(result.models, ['gemini-image-a', 'gemini-image-b']);
  assert.equal(harness.calls.length, 1);
  assert.equal(
    harness.calls[0].url,
    'https://generativelanguage.googleapis.com/v1beta/models',
  );
  assert.equal(harness.calls[0].options.headers['x-goog-api-key'], 'google-image-key');
  assert.equal(harness.calls[0].options.headers.Authorization, undefined);
});

test('settings image async handlers merge into the latest endpoint snapshot', () => {
  const sourcePath = path.join(
    __dirname,
    '..',
    '..',
    'src',
    'features',
    'settings',
    'pages',
    'SettingsPage.tsx',
  );
  const source = fs.readFileSync(sourcePath, 'utf8');
  const testImageBody = source.slice(
    source.indexOf('const testImageConfig = async'),
    source.indexOf('const saveComponentsConfig = async'),
  );
  const fetchImageBody = source.slice(
    source.indexOf('const fetchImageModels = async'),
    source.indexOf('const isActiveTabDirty ='),
  );

  assert.match(testImageBody, /stateRef\.current/);
  assert.doesNotMatch(testImageBody, /state\.imageModelEndpoints\.map/);
  assert.match(fetchImageBody, /stateRef\.current/);
  assert.doesNotMatch(fetchImageBody, /state\.imageModelEndpoints\.map/);
});
