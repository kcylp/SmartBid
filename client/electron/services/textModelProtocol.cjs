const { normalizeProtocol } = require('./textModelEndpointConfig.cjs');

function trimBaseUrl(baseUrl) {
  return String(baseUrl || '').trim().replace(/\/+$/, '');
}

function resolveEndpointUrl(baseUrl, suffix) {
  const trimmed = trimBaseUrl(baseUrl);
  if (!trimmed) {
    throw new Error('请先在设置中配置文本模型 Base URL');
  }
  const normalizedSuffix = `/${String(suffix || '').replace(/^\/+/, '')}`;
  return trimmed.toLowerCase().endsWith(normalizedSuffix.toLowerCase())
    ? trimmed
    : `${trimmed}${normalizedSuffix}`;
}

function createOpenAIHeaders(apiKey) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
}

function createAnthropicHeaders(apiKey) {
  return {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  };
}

function stringifyMessageContent(content) {
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content.map((part) => {
      if (typeof part === 'string') return part;
      return part?.text || part?.content || '';
    }).filter(Boolean).join('\n');
  }
  return String(content || '');
}

function buildAnthropicMessages(messages) {
  const systemParts = [];
  const requestMessages = [];
  (Array.isArray(messages) ? messages : []).forEach((message) => {
    if (message?.role === 'system') {
      const content = stringifyMessageContent(message.content);
      if (content) systemParts.push(content);
      return;
    }
    const role = message?.role === 'assistant' ? 'assistant' : 'user';
    requestMessages.push({ role, content: message?.content ?? '' });
  });
  return {
    system: systemParts.join('\n\n'),
    messages: requestMessages,
  };
}

function buildTextRequest(config, request, options = {}) {
  const protocol = normalizeProtocol(config.protocol || config.text_model_protocol, config.text_model_provider);
  const stream = Boolean(options.stream);

  if (protocol === 'anthropic-messages') {
    const anthropicMessages = buildAnthropicMessages(request.messages);
    const body = {
      model: config.model_name,
      max_tokens: Number(config.max_output_tokens) > 0 ? Math.floor(Number(config.max_output_tokens)) : 8192,
      messages: anthropicMessages.messages,
    };
    if (anthropicMessages.system) body.system = anthropicMessages.system;
    if (stream) body.stream = true;
    if (Number.isFinite(Number(request.temperature))) body.temperature = Number(request.temperature);
    return {
      protocol,
      url: resolveEndpointUrl(config.base_url, 'messages'),
      headers: createAnthropicHeaders(config.api_key),
      body,
    };
  }

  if (protocol === 'openai-responses') {
    const body = {
      model: config.model_name,
      input: request.messages,
    };
    if (stream) body.stream = true;
    if (Number.isFinite(Number(request.temperature))) body.temperature = Number(request.temperature);
    if (request.response_format && !options.omitResponseFormat) {
      body.text = { format: request.response_format };
    }
    return {
      protocol,
      url: resolveEndpointUrl(config.base_url, 'responses'),
      headers: createOpenAIHeaders(config.api_key),
      body,
    };
  }

  const body = {
    model: config.model_name,
    messages: request.messages,
  };
  if (stream) body.stream = true;
  if (Number.isFinite(Number(request.temperature))) body.temperature = Number(request.temperature);
  if (request.response_format && !options.omitResponseFormat) body.response_format = request.response_format;
  return {
    protocol: 'openai-chat',
    url: resolveEndpointUrl(config.base_url, 'chat/completions'),
    headers: createOpenAIHeaders(config.api_key),
    body,
  };
}

function extractResponsesText(payload) {
  if (typeof payload?.output_text === 'string') {
    return payload.output_text;
  }
  const output = Array.isArray(payload?.output) ? payload.output : [];
  return output.flatMap((item) => Array.isArray(item?.content) ? item.content : [])
    .map((part) => part?.text || part?.output_text || '')
    .filter(Boolean)
    .join('');
}

function extractTextResponse(protocolValue, payload) {
  const protocol = normalizeProtocol(protocolValue);
  if (protocol === 'anthropic-messages') {
    const content = (Array.isArray(payload?.content) ? payload.content : [])
      .map((part) => part?.text || '')
      .filter(Boolean)
      .join('');
    return { content, usage: payload?.usage || null, responseData: payload };
  }
  if (protocol === 'openai-responses') {
    return { content: extractResponsesText(payload), usage: payload?.usage || null, responseData: payload };
  }
  return {
    content: payload?.choices?.[0]?.message?.content || payload?.choices?.[0]?.text || '',
    usage: payload?.usage || null,
    responseData: payload,
  };
}

function createTextStreamState() {
  return { contentParts: [], usage: null, completedPayload: null };
}

function appendTextStreamPayload(protocolValue, payload, state) {
  const protocol = normalizeProtocol(protocolValue);
  if (payload?.usage) state.usage = payload.usage;

  if (protocol === 'anthropic-messages') {
    if (payload?.message?.usage) state.usage = payload.message.usage;
    if (payload?.usage) state.usage = { ...(state.usage || {}), ...payload.usage };
    const text = payload?.delta?.text || payload?.content_block?.text || '';
    if (text) state.contentParts.push(text);
    if (payload?.type === 'message_stop') state.completedPayload = payload;
    return;
  }

  if (protocol === 'openai-responses') {
    const text = payload?.type === 'response.output_text.delta'
      ? payload.delta
      : payload?.delta?.text || '';
    if (text) state.contentParts.push(text);
    if (payload?.response?.usage) state.usage = payload.response.usage;
    if (payload?.type === 'response.completed') state.completedPayload = payload.response || payload;
    return;
  }

  const choices = Array.isArray(payload?.choices) ? payload.choices : [];
  choices.forEach((choice) => {
    const text = choice?.delta?.content || choice?.message?.content || choice?.text || '';
    if (text) state.contentParts.push(text);
  });
}

function extractModelIds(payload) {
  const candidates = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.models) ? payload.models : [];
  return [...new Set(candidates.map((item) => {
    if (typeof item === 'string') return item;
    return item?.id || item?.name || item?.model || '';
  }).map((item) => String(item || '').trim()).filter(Boolean))];
}

function getModelListRequest(config) {
  const protocol = normalizeProtocol(config.protocol || config.text_model_protocol, config.text_model_provider);
  return {
    protocol,
    url: resolveEndpointUrl(config.base_url, 'models'),
    headers: protocol === 'anthropic-messages'
      ? createAnthropicHeaders(config.api_key)
      : createOpenAIHeaders(config.api_key),
  };
}

// 已知的「Anthropic 协议兼容子路径」后缀；按长度降序，确保最长前缀优先匹配
// （否则 /anthropic 会提前吞掉 /api/anthropic）。命中时追加「剥离后缀再拼 /v1/models / /models」候选。
const KNOWN_COMPAT_SUFFIXES = [
  '/api/claudecode',
  '/api/anthropic',
  '/apps/anthropic',
  '/api/coding',
  '/claudecode',
  '/anthropic',
  '/step_plan',
  '/coding',
  '/claude',
].sort((a, b) => b.length - a.length);

function endsWithVersionSegment(url) {
  const parts = String(url || '').split('/');
  const last = parts[parts.length - 1] || '';
  return /^v\d+$/.test(last);
}

function stripCompatSuffix(baseUrl) {
  for (const suffix of KNOWN_COMPAT_SUFFIXES) {
    if (baseUrl.endsWith(suffix)) {
      return baseUrl.slice(0, baseUrl.length - suffix.length);
    }
  }
  return null;
}

/**
 * 构造「模型列表端点」的候选 URL 列表（兼容 OpenAI 与 Anthropic 协议、各类中转站）。
 *
 * 候选顺序：
 * 1. baseURL 以 /v{N} 结尾 → {base}/models（智谱 /api/coding/paas/v4 等）；非 /v1 再补 /v1/models
 * 2. 否则 → {base}/v1/models
 * 3. 命中兼容子路径 → 剥离后拼 根/v1/models、根/models
 *
 * 每个候选携带与协议匹配的请求头。返回数组，由调用方按序尝试，
 * 遇到 HTML/非JSON/404 等情况跳到下一个候选，避免单一端点失败就整体报错。
 */
function getModelListCandidates(config) {
  const baseUrl = trimBaseUrl(config.base_url);
  if (!baseUrl) return [];

  const protocol = normalizeProtocol(config.protocol || config.text_model_protocol, config.text_model_provider);
  const headers = protocol === 'anthropic-messages'
    ? createAnthropicHeaders(config.api_key)
    : createOpenAIHeaders(config.api_key);

  const candidates = [];
  const pushUnique = (url) => {
    if (url && !candidates.some((c) => c.url === url)) {
      candidates.push({ url, headers, protocol });
    }
  };

  if (endsWithVersionSegment(baseUrl)) {
    pushUnique(`${baseUrl}/models`);
    if (!baseUrl.endsWith('/v1')) pushUnique(`${baseUrl}/v1/models`);
  } else {
    pushUnique(`${baseUrl}/v1/models`);
  }

  const stripped = stripCompatSuffix(baseUrl);
  if (stripped) {
    const root = stripped.replace(/\/+$/, '');
    if (root && root.includes('://')) {
      pushUnique(`${root}/v1/models`);
      pushUnique(`${root}/models`);
    }
  }

  return candidates;
}

module.exports = {
  appendTextStreamPayload,
  buildTextRequest,
  createTextStreamState,
  extractModelIds,
  extractTextResponse,
  getModelListRequest,
  getModelListCandidates,
  resolveEndpointUrl,
};