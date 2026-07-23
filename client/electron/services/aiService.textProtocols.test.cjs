const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAiService } = require('./aiService.cjs');

function createHarness(config, responsePayload) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-ai-protocol-'));
  const calls = [];
  const originalFetch = global.fetch;
  global.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify(responsePayload), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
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

function baseConfig(overrides = {}) {
  return {
    text_model_provider: 'custom',
    text_model_protocol: 'openai-chat',
    api_key: 'test-key',
    base_url: 'https://relay.example/v1',
    model_name: 'model-a',
    context_length_limit: 128000,
    concurrency_limit: 2,
    request_mode: 'normal',
    developer_mode: false,
    analytics_client_id: '',
    analytics_created_at: '',
    ...overrides,
  };
}

test('chat uses Anthropic Messages endpoint, headers, and system separation', async (t) => {
  const harness = createHarness(baseConfig({ text_model_protocol: 'anthropic-messages' }), {
    content: [{ type: 'text', text: 'anthropic-ok' }],
    usage: { input_tokens: 12, output_tokens: 4 },
  });
  t.after(() => harness.cleanup());

  const content = await harness.service.chat({
    messages: [
      { role: 'system', content: 'system instruction' },
      { role: 'user', content: 'hello' },
    ],
  });

  assert.equal(content, 'anthropic-ok');
  const call = harness.calls[0];
  assert.equal(call.url, 'https://relay.example/v1/messages');
  assert.equal(call.options.headers['x-api-key'], 'test-key');
  assert.equal(call.options.headers['anthropic-version'], '2023-06-01');
  assert.equal(call.options.headers.Authorization, undefined);
  const body = JSON.parse(call.options.body);
  assert.equal(body.system, 'system instruction');
  assert.deepEqual(body.messages, [{ role: 'user', content: 'hello' }]);
});

test('chat uses OpenAI Responses endpoint and extracts output text', async (t) => {
  const harness = createHarness(baseConfig({ text_model_protocol: 'openai-responses' }), {
    output_text: 'responses-ok',
    usage: { input_tokens: 7, output_tokens: 3 },
  });
  t.after(() => harness.cleanup());

  const content = await harness.service.chat({ messages: [{ role: 'user', content: 'hello' }] });
  assert.equal(content, 'responses-ok');
  const call = harness.calls[0];
  assert.equal(call.url, 'https://relay.example/v1/responses');
  assert.equal(call.options.headers.Authorization, 'Bearer test-key');
  assert.deepEqual(JSON.parse(call.options.body).input, [{ role: 'user', content: 'hello' }]);
});

test('model listing uses protocol-specific headers and normalizes IDs', async (t) => {
  const harness = createHarness(baseConfig({ text_model_protocol: 'anthropic-messages' }), {
    data: [{ id: 'claude-a' }, { id: 'claude-a' }, { id: 'claude-b' }],
  });
  t.after(() => harness.cleanup());

  const result = await harness.service.listModels();
  assert.deepEqual(result.models, ['claude-a', 'claude-b']);
  assert.equal(harness.calls[0].url, 'https://relay.example/v1/models');
  assert.equal(harness.calls[0].options.headers['x-api-key'], 'test-key');
});