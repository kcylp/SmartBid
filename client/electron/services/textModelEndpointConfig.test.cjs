const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeTextModelEndpointState,
} = require('./textModelEndpointConfig.cjs');

const defaults = {
  deepseek: {
    api_key: '',
    base_url: 'https://api.deepseek.com',
    model_name: 'deepseek-chat',
    context_length_limit: 400000,
    concurrency_limit: 10,
    request_mode: 'stream',
  },
  custom: {
    api_key: '',
    base_url: '',
    model_name: '',
    context_length_limit: 400000,
    concurrency_limit: 10,
    request_mode: 'stream',
  },
};

test('migrates an existing single-model profile into an endpoint profile', () => {
  const result = normalizeTextModelEndpointState({
    source: {
      text_model_provider: 'deepseek',
      api_key: 'secret',
      base_url: 'https://relay.example/v1',
      model_name: 'deepseek-v3',
    },
    textModelProvider: 'deepseek',
    textModelProfiles: {
      deepseek: {
        ...defaults.deepseek,
        api_key: 'secret',
        base_url: 'https://relay.example/v1',
        model_name: 'deepseek-v3',
      },
      custom: defaults.custom,
    },
    defaultProfiles: defaults,
  });

  assert.equal(result.endpoints.length, 1);
  assert.equal(result.activeEndpoint.id, 'legacy-deepseek');
  assert.equal(result.activeEndpoint.base_url, 'https://relay.example/v1');
  assert.equal(result.activeEndpoint.models[0].id, 'deepseek-v3');
  assert.equal(result.activeEndpoint.active_model_id, 'deepseek-v3');
});

test('keeps multiple models under one relay and resolves the selected model', () => {
  const result = normalizeTextModelEndpointState({
    source: {
      active_text_model_endpoint_id: 'relay-a',
      text_model_endpoints: [
        {
          id: 'relay-a',
          name: '生产中转',
          provider: 'custom',
          protocol: 'anthropic-messages',
          base_url: 'https://relay.example/anthropic',
          api_key: 'secret',
          models: [
            { id: 'glm-5', name: 'GLM 5', enabled: true },
            { id: 'kimi-k2', name: 'Kimi K2', enabled: true },
          ],
          active_model_id: 'kimi-k2',
        },
      ],
    },
    textModelProvider: 'custom',
    textModelProfiles: { custom: defaults.custom },
    defaultProfiles: defaults,
  });

  assert.equal(result.endpoints.length, 1);
  assert.equal(result.activeEndpoint.models.length, 2);
  assert.equal(result.activeModel.id, 'kimi-k2');
  assert.equal(result.protocol, 'anthropic-messages');
});

test('falls back to the first enabled model when the selected model is disabled', () => {
  const result = normalizeTextModelEndpointState({
    source: {
      active_text_model_endpoint_id: 'relay-a',
      text_model_endpoints: [
        {
          id: 'relay-a',
          name: '生产中转',
          provider: 'custom',
          protocol: 'openai-chat',
          base_url: 'https://relay.example/v1',
          models: [
            { id: 'model-a', enabled: false },
            { id: 'model-b', enabled: true },
          ],
          active_model_id: 'model-a',
        },
      ],
    },
    textModelProvider: 'custom',
    textModelProfiles: { custom: defaults.custom },
    defaultProfiles: defaults,
  });

  assert.equal(result.activeEndpoint.active_model_id, 'model-b');
  assert.equal(result.activeModel.id, 'model-b');
});

test('uses the first enabled endpoint when the requested current endpoint is unavailable', () => {
  const result = normalizeTextModelEndpointState({
    source: {
      active_text_model_endpoint_id: 'disabled',
      text_model_endpoints: [
        { id: 'disabled', name: '停用', provider: 'custom', enabled: false, models: [{ id: 'a' }] },
        { id: 'ready', name: '可用', provider: 'custom', enabled: true, models: [{ id: 'b' }] },
      ],
    },
    textModelProvider: 'custom',
    textModelProfiles: { custom: defaults.custom },
    defaultProfiles: defaults,
  });

  assert.equal(result.activeEndpoint.id, 'ready');
  assert.equal(result.activeModel.id, 'b');
});