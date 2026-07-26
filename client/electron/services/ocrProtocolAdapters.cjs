const DEFAULT_TIMEOUT_MS = 60_000;

function trimBaseUrl(baseUrl) {
  return String(baseUrl || '').trim().replace(/\/+$/, '');
}

function resolveUrl(baseUrl, suffix) {
  const base = trimBaseUrl(baseUrl);
  if (!base) throw new Error('OCR Base URL is required');
  const normalizedSuffix = `/${String(suffix || '').replace(/^\/+/, '')}`;
  return base.toLowerCase().endsWith(normalizedSuffix.toLowerCase()) ? base : `${base}${normalizedSuffix}`;
}

function imageDataUrl(imageBuffer, mimeType) {
  return `data:${mimeType || 'application/octet-stream'};base64,${Buffer.from(imageBuffer || []).toString('base64')}`;
}

function openAiHeaders(apiKey) {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` };
}

function anthropicHeaders(apiKey) {
  return { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' };
}

function extractOpenAiChatText(payload) {
  const content = payload?.choices?.[0]?.message?.content ?? payload?.choices?.[0]?.text ?? '';
  return Array.isArray(content)
    ? content.map((part) => typeof part === 'string' ? part : part?.text || '').filter(Boolean).join('\n')
    : String(content || '');
}

function extractResponsesText(payload) {
  if (typeof payload?.output_text === 'string') return payload.output_text;
  return (Array.isArray(payload?.output) ? payload.output : [])
    .flatMap((item) => Array.isArray(item?.content) ? item.content : [])
    .map((part) => part?.text || part?.output_text || '')
    .filter(Boolean)
    .join('');
}

function extractAnthropicText(payload) {
  return (Array.isArray(payload?.content) ? payload.content : [])
    .map((part) => part?.text || '')
    .filter(Boolean)
    .join('\n');
}

function extractGeminiText(payload) {
  return (Array.isArray(payload?.candidates) ? payload.candidates : [])
    .flatMap((candidate) => Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [])
    .map((part) => part?.text || '')
    .filter(Boolean)
    .join('\n');
}

const openaiChatVisionAdapter = {
  buildRequest({ baseUrl, apiKey, model, imageBuffer, mimeType, prompt }) {
    return {
      url: resolveUrl(baseUrl, 'chat/completions'),
      headers: openAiHeaders(apiKey),
      body: {
        model,
        messages: [{ role: 'user', content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: imageDataUrl(imageBuffer, mimeType) } },
        ] }],
      },
    };
  },
  extractText: extractOpenAiChatText,
};

const openaiResponsesVisionAdapter = {
  buildRequest({ baseUrl, apiKey, model, imageBuffer, mimeType, prompt }) {
    return {
      url: resolveUrl(baseUrl, 'responses'),
      headers: openAiHeaders(apiKey),
      body: {
        model,
        input: [{ role: 'user', content: [
          { type: 'input_text', text: prompt },
          { type: 'input_image', image_url: imageDataUrl(imageBuffer, mimeType) },
        ] }],
      },
    };
  },
  extractText: extractResponsesText,
};

const anthropicMessagesVisionAdapter = {
  buildRequest({ baseUrl, apiKey, model, imageBuffer, mimeType, prompt }) {
    return {
      url: resolveUrl(baseUrl, 'messages'),
      headers: anthropicHeaders(apiKey),
      body: {
        model,
        max_tokens: 4096,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: mimeType, data: Buffer.from(imageBuffer || []).toString('base64') } },
          { type: 'text', text: prompt },
        ] }],
      },
    };
  },
  extractText: extractAnthropicText,
};

const googleGeminiAdapter = {
  buildRequest({ baseUrl, apiKey, model, imageBuffer, mimeType, prompt }) {
    const modelPath = String(model || '').replace(/^models\//, '');
    return {
      url: resolveUrl(baseUrl, `models/${encodeURIComponent(modelPath)}:generateContent`),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: {
        contents: [{ role: 'user', parts: [
          { inline_data: { mime_type: mimeType, data: Buffer.from(imageBuffer || []).toString('base64') } },
          { text: prompt },
        ] }],
      },
    };
  },
  extractText: extractGeminiText,
};

function classifyFailure(error, status) {
  if (status === 401 || status === 403) return `OCR authentication failed (HTTP ${status})`;
  if (status === 404) return 'OCR endpoint or model was not found (HTTP 404)';
  if (error?.name === 'AbortError' || error?.name === 'TimeoutError') return 'OCR request timed out';
  if (status) return `OCR service request failed (HTTP ${status})`;
  return 'OCR network request failed';
}

async function sendForOcr(adapter, request = {}) {
  if (!adapter?.buildRequest || !adapter?.extractText) {
    return { success: false, text: '', error: 'Unsupported OCR protocol adapter' };
  }
  try {
    const fetchImpl = request.fetchImpl || global.fetch;
    if (!fetchImpl) throw new Error('fetch unavailable');
    const spec = adapter.buildRequest(request);
    const timeoutMs = Number(request.timeoutMs) > 0 ? Number(request.timeoutMs) : DEFAULT_TIMEOUT_MS;
    const response = await fetchImpl(spec.url, {
      method: 'POST',
      headers: spec.headers,
      body: JSON.stringify(spec.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      return { success: false, text: '', error: classifyFailure(null, response.status) };
    }
    const payload = await response.json();
    const text = String(adapter.extractText(payload) || '').trim();
    if (!text) return { success: false, text: '', error: 'OCR service returned no text' };
    return { success: true, text, error: '' };
  } catch (error) {
    return { success: false, text: '', error: classifyFailure(error) };
  }
}

const OCR_PROTOCOL_ADAPTERS = Object.freeze({
  'openai-chat': openaiChatVisionAdapter,
  'openai-responses': openaiResponsesVisionAdapter,
  'anthropic-messages': anthropicMessagesVisionAdapter,
  'google-gemini': googleGeminiAdapter,
});

module.exports = {
  OCR_PROTOCOL_ADAPTERS,
  anthropicMessagesVisionAdapter,
  googleGeminiAdapter,
  openaiChatVisionAdapter,
  openaiResponsesVisionAdapter,
  resolveUrl,
  sendForOcr,
};
