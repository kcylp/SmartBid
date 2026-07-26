const test = require('node:test');
const assert = require('node:assert/strict');

const {
  anthropicMessagesVisionAdapter,
  googleGeminiAdapter,
  openaiChatVisionAdapter,
  openaiResponsesVisionAdapter,
  sendForOcr,
} = require('./ocrProtocolAdapters.cjs');

const imageBuffer = Buffer.from('scan-image');

function okJson(payload) {
  return { ok: true, status: 200, json: async () => payload, text: async () => JSON.stringify(payload) };
}

async function capture(adapter, payload) {
  const calls = [];
  const result = await sendForOcr(adapter, {
    baseUrl: 'https://vision.example/v1',
    apiKey: 'sk-secret-value',
    model: 'vision-model',
    imageBuffer,
    mimeType: 'image/png',
    prompt: 'Read the words',
    fetchImpl: async (url, options) => {
      calls.push({ url, options, body: JSON.parse(options.body) });
      return okJson(payload);
    },
  });
  return { result, call: calls[0] };
}

test('OpenAI Chat Vision sends a data image_url and extracts message text', async () => {
  const { result, call } = await capture(openaiChatVisionAdapter, {
    choices: [{ message: { content: 'chat OCR text' } }],
  });
  assert.equal(call.url, 'https://vision.example/v1/chat/completions');
  assert.equal(call.options.headers.Authorization, 'Bearer sk-secret-value');
  assert.equal(call.body.model, 'vision-model');
  assert.equal(call.body.messages[0].content[0].type, 'text');
  assert.match(call.body.messages[0].content[1].image_url.url, /^data:image\/png;base64,/);
  assert.deepEqual(result, { success: true, text: 'chat OCR text', error: '' });
});

test('OpenAI Responses Vision sends input_image and extracts output_text', async () => {
  const { result, call } = await capture(openaiResponsesVisionAdapter, { output_text: 'responses OCR text' });
  assert.equal(call.url, 'https://vision.example/v1/responses');
  assert.equal(call.body.input[0].content[0].type, 'input_text');
  assert.equal(call.body.input[0].content[1].type, 'input_image');
  assert.match(call.body.input[0].content[1].image_url, /^data:image\/png;base64,/);
  assert.equal(result.text, 'responses OCR text');
});

test('Anthropic Messages Vision sends a base64 image block and extracts content text', async () => {
  const { result, call } = await capture(anthropicMessagesVisionAdapter, {
    content: [{ type: 'text', text: 'anthropic OCR text' }],
  });
  assert.equal(call.url, 'https://vision.example/v1/messages');
  assert.equal(call.options.headers['x-api-key'], 'sk-secret-value');
  assert.equal(call.body.messages[0].content[0].type, 'image');
  assert.deepEqual(call.body.messages[0].content[0].source, {
    type: 'base64', media_type: 'image/png', data: imageBuffer.toString('base64'),
  });
  assert.equal(result.text, 'anthropic OCR text');
});

test('Google Gemini sends inline_data and extracts candidate text', async () => {
  const { result, call } = await capture(googleGeminiAdapter, {
    candidates: [{ content: { parts: [{ text: 'gemini OCR text' }] } }],
  });
  assert.equal(call.url, 'https://vision.example/v1/models/vision-model:generateContent');
  assert.equal(call.options.headers['x-goog-api-key'], 'sk-secret-value');
  assert.deepEqual(call.body.contents[0].parts[0].inline_data, {
    mime_type: 'image/png', data: imageBuffer.toString('base64'),
  });
  assert.equal(result.text, 'gemini OCR text');
});

test('adapter errors are classified without leaking API keys or full response bodies', async () => {
  const result = await sendForOcr(openaiChatVisionAdapter, {
    baseUrl: 'https://vision.example/v1', apiKey: 'sk-super-secret', model: 'vision-model',
    imageBuffer, mimeType: 'image/png', prompt: 'read',
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      text: async () => '<html>sk-super-secret full private response body</html>',
    }),
  });
  assert.equal(result.success, false);
  assert.match(result.error, /authentication|401/i);
  assert.doesNotMatch(result.error, /sk-super-secret|full private response body/i);
});
