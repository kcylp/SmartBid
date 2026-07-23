const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildTextRequest,
  createTextStreamState,
  appendTextStreamPayload,
  extractTextResponse,
  extractModelIds,
} = require('./textModelProtocol.cjs');

const messages = [
  { role: 'system', content: 'You are concise.' },
  { role: 'user', content: 'Hello' },
];

test('builds an OpenAI chat-completions request', () => {
  const result = buildTextRequest({
    protocol: 'openai-chat',
    base_url: 'https://relay.example/v1/',
    api_key: 'secret',
    model_name: 'model-a',
  }, { messages }, { stream: true });

  assert.equal(result.url, 'https://relay.example/v1/chat/completions');
  assert.equal(result.headers.Authorization, 'Bearer secret');
  assert.equal(result.body.model, 'model-a');
  assert.equal(result.body.stream, true);
});

test('builds an Anthropic Messages request and separates system messages', () => {
  const result = buildTextRequest({
    protocol: 'anthropic-messages',
    base_url: 'https://relay.example/anthropic',
    api_key: 'secret',
    model_name: 'claude-like',
    max_output_tokens: 4096,
  }, { messages }, { stream: false });

  assert.equal(result.url, 'https://relay.example/anthropic/messages');
  assert.equal(result.headers['x-api-key'], 'secret');
  assert.equal(result.headers['anthropic-version'], '2023-06-01');
  assert.equal(result.body.system, 'You are concise.');
  assert.deepEqual(result.body.messages, [{ role: 'user', content: 'Hello' }]);
  assert.equal(result.body.max_tokens, 4096);
});

test('builds an OpenAI Responses request', () => {
  const result = buildTextRequest({
    protocol: 'openai-responses',
    base_url: 'https://relay.example/v1',
    api_key: 'secret',
    model_name: 'gpt-like',
  }, { messages }, { stream: false });

  assert.equal(result.url, 'https://relay.example/v1/responses');
  assert.deepEqual(result.body.input, messages);
  assert.equal(result.body.model, 'gpt-like');
});

test('extracts text and usage from all supported response formats', () => {
  assert.equal(extractTextResponse('openai-chat', {
    choices: [{ message: { content: 'chat text' } }],
    usage: { prompt_tokens: 2, completion_tokens: 3 },
  }).content, 'chat text');

  assert.equal(extractTextResponse('openai-responses', {
    output: [{ content: [{ type: 'output_text', text: 'response text' }] }],
  }).content, 'response text');

  assert.equal(extractTextResponse('anthropic-messages', {
    content: [{ type: 'text', text: 'anthropic text' }],
    usage: { input_tokens: 4, output_tokens: 5 },
  }).content, 'anthropic text');
});

test('collects streaming deltas for Responses and Anthropic formats', () => {
  const responsesState = createTextStreamState();
  appendTextStreamPayload('openai-responses', { type: 'response.output_text.delta', delta: 'hello ' }, responsesState);
  appendTextStreamPayload('openai-responses', { type: 'response.output_text.delta', delta: 'world' }, responsesState);
  assert.equal(responsesState.contentParts.join(''), 'hello world');

  const anthropicState = createTextStreamState();
  appendTextStreamPayload('anthropic-messages', { type: 'content_block_delta', delta: { type: 'text_delta', text: 'claude' } }, anthropicState);
  assert.equal(anthropicState.contentParts.join(''), 'claude');
});

test('normalizes model identifiers returned by compatible gateways', () => {
  assert.deepEqual(extractModelIds({ data: [{ id: 'model-a' }, { id: 'model-b' }] }), ['model-a', 'model-b']);
  assert.deepEqual(extractModelIds({ models: [{ name: 'model-c' }] }), ['model-c']);
});