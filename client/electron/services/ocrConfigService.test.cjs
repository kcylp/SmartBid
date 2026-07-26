const test = require('node:test');
const assert = require('node:assert/strict');

const { createOcrConfigService } = require('./ocrConfigService.cjs');

function endpoint(overrides = {}) {
  return {
    id: 'ocr-main', name: 'OCR Main', provider: 'openai', protocol: 'openai-chat',
    base_url: 'https://vision.example/v1', api_key: 'sk-private', enabled: true,
    models: [{ id: 'vision-model', name: 'Vision Model', enabled: true }],
    active_model_id: 'vision-model', concurrency_limit: 2, default_prompt: 'Read TEST OCR',
    status: 'untested', tested_at: '', last_error: '', note: '', ...overrides,
  };
}

function harness(options = {}) {
  let config = {
    ocr_model_endpoints: [endpoint()], active_ocr_model_endpoint_id: 'ocr-main', ocr_parse_mode: 'auto',
  };
  const configStore = {
    load: () => structuredClone(config),
    save: (patch) => { config = { ...config, ...structuredClone(patch) }; return { success: true }; },
  };
  const service = createOcrConfigService({
    configStore,
    clock: () => new Date('2026-07-26T12:00:00.000Z'),
    testImageBuffer: Buffer.from('test-image'),
    expectedTestText: 'TEST OCR',
    ...options,
  });
  return { service, getConfig: () => config };
}

test('CRUD operations save normalized endpoint state and active/parse selections', () => {
  const { service } = harness();
  assert.equal(service.getEndpoints().endpoints.length, 1);
  assert.equal(service.saveEndpoint(endpoint({ id: 'ocr-second', name: 'Second' })).endpoint.id, 'ocr-second');
  assert.equal(service.setActiveEndpoint('ocr-second').active_endpoint_id, 'ocr-second');
  assert.equal(service.toggleEndpoint('ocr-second', false).endpoint.enabled, false);
  assert.equal(service.setParseMode('force-ocr').mode, 'force-ocr');
  assert.equal(service.getParseMode().mode, 'force-ocr');
  assert.equal(service.deleteEndpoint('ocr-second').success, true);
  assert.throws(() => service.setActiveEndpoint('missing'), /not found/i);
});

test('saveEndpoint returns the endpoint after configStore normalization', () => {
  let config = {
    ocr_model_endpoints: [endpoint()], active_ocr_model_endpoint_id: 'ocr-main', ocr_parse_mode: 'auto',
  };
  const configStore = {
    load: () => structuredClone(config),
    save: (patch) => {
      const endpoints = patch.ocr_model_endpoints.map((item) => ({
        ...item,
        name: String(item.name || '').trim() || 'Normalized OCR',
        concurrency_limit: Math.max(1, Number(item.concurrency_limit) || 1),
      }));
      config = { ...config, ...structuredClone(patch), ocr_model_endpoints: endpoints };
      return { success: true };
    },
  };
  const service = createOcrConfigService({ configStore });
  const result = service.saveEndpoint(endpoint({ id: 'ocr-normalized', name: '  ', concurrency_limit: 0 }));
  assert.equal(result.endpoint.name, 'Normalized OCR');
  assert.equal(result.endpoint.concurrency_limit, 1);
});

test('active and enabled mutations return the persisted normalized state', () => {
  let config = {
    ocr_model_endpoints: [endpoint(), endpoint({ id: 'ocr-disabled', enabled: false })],
    active_ocr_model_endpoint_id: 'ocr-main',
    ocr_parse_mode: 'auto',
  };
  const configStore = {
    load: () => structuredClone(config),
    save: (patch) => {
      config = { ...config, ...structuredClone(patch) };
      const active = config.ocr_model_endpoints.find((item) => item.id === config.active_ocr_model_endpoint_id);
      if (!active?.enabled) config.active_ocr_model_endpoint_id = config.ocr_model_endpoints.find((item) => item.enabled)?.id || '';
      return { success: true };
    },
  };
  const service = createOcrConfigService({ configStore });
  assert.equal(service.setActiveEndpoint('ocr-disabled').active_endpoint_id, 'ocr-main');
  assert.equal(service.toggleEndpoint('ocr-main', false).endpoint.enabled, false);
  assert.equal(service.toggleEndpoint('ocr-disabled', true).endpoint.enabled, true);
});

test('testConnection records available status only when expected OCR text is returned', async () => {
  const adapters = { 'openai-chat': {} };
  const { service, getConfig } = harness({
    adapters,
    sendForOcrImpl: async (adapter, request) => {
      assert.equal(adapter, adapters['openai-chat']);
      assert.equal(request.apiKey, 'sk-private');
      return { success: true, text: 'sample TEST OCR passed', error: '' };
    },
  });
  const result = await service.testConnection('ocr-main');
  assert.deepEqual(result, {
    success: true, message: 'OCR connection test passed', status: 'available', tested_at: '2026-07-26T12:00:00.000Z',
  });
  assert.equal(getConfig().ocr_model_endpoints[0].status, 'available');
  assert.equal(getConfig().ocr_model_endpoints[0].last_error, '');
});

test('testConnection records a sanitized failure without exposing the API key', async () => {
  const { service, getConfig } = harness({
    adapters: { 'openai-chat': {} },
    sendForOcrImpl: async () => ({ success: false, text: '', error: '401 rejected sk-private' }),
  });
  const result = await service.testConnection('ocr-main');
  assert.equal(result.success, false);
  assert.equal(result.status, 'unavailable');
  assert.doesNotMatch(result.message, /sk-private/);
  assert.doesNotMatch(getConfig().ocr_model_endpoints[0].last_error, /sk-private/);
});

test('fetchModels tries candidate URLs, skips HTML, and normalizes model IDs', async () => {
  const calls = [];
  const { service } = harness({
    fetchImpl: async (url) => {
      calls.push(url);
      if (calls.length === 1) return { ok: true, status: 200, text: async () => '<html>login</html>' };
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: [{ id: 'vision-b' }, { id: 'vision-a' }, { id: 'vision-b' }] }) };
    },
  });
  const result = await service.fetchModels('ocr-main');
  assert.equal(calls.length, 2);
  assert.deepEqual(result.models, ['vision-b', 'vision-a']);
  assert.equal(result.success, true);
});

test('fetchModels returns an explicit empty result for Anthropic Messages', async () => {
  const { service } = harness();
  service.saveEndpoint(endpoint({ protocol: 'anthropic-messages' }));
  const result = await service.fetchModels('ocr-main');
  assert.deepEqual(result.models, []);
  assert.match(result.message, /Anthropic/i);
});
