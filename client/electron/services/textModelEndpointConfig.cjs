const TEXT_MODEL_PROTOCOLS = ['openai-chat', 'openai-responses', 'anthropic-messages'];
const DEFAULT_CONTEXT_LENGTH_LIMIT = 400000;
const DEFAULT_CONCURRENCY_LIMIT = 10;

function normalizePositiveInteger(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

function normalizeProtocol(value, provider = '') {
  if (TEXT_MODEL_PROTOCOLS.includes(value)) {
    return value;
  }
  return provider === 'anthropic' ? 'anthropic-messages' : 'openai-chat';
}

function normalizeRequestMode(value) {
  return value === 'normal' ? 'normal' : 'stream';
}

function normalizeModel(rawModel, index) {
  const source = typeof rawModel === 'string' ? { id: rawModel } : (rawModel || {});
  const id = String(source.id || source.name || `model-${index + 1}`).trim();
  return {
    id,
    name: String(source.name || id).trim() || id,
    enabled: source.enabled !== false,
    context_length_limit: source.context_length_limit == null
      ? undefined
      : normalizePositiveInteger(source.context_length_limit, DEFAULT_CONTEXT_LENGTH_LIMIT),
    max_output_tokens: source.max_output_tokens == null
      ? undefined
      : normalizePositiveInteger(source.max_output_tokens, 8192),
  };
}

function normalizeModels(sourceModels, fallbackModelName = '') {
  const rawModels = Array.isArray(sourceModels) ? sourceModels : [];
  const models = [];
  const seenIds = new Set();

  rawModels.forEach((rawModel, index) => {
    const model = normalizeModel(rawModel, index);
    if (!model.id || seenIds.has(model.id)) {
      return;
    }
    seenIds.add(model.id);
    models.push(model);
  });

  const fallbackId = String(fallbackModelName || '').trim();
  if (fallbackId && !seenIds.has(fallbackId)) {
    models.push(normalizeModel({ id: fallbackId, name: fallbackId, enabled: true }, models.length));
  }

  return models;
}

function normalizeEndpoint(rawEndpoint, index) {
  const source = rawEndpoint || {};
  const provider = String(source.provider || 'custom').trim() || 'custom';
  const id = String(source.id || `endpoint-${index + 1}`).trim() || `endpoint-${index + 1}`;
  const models = normalizeModels(source.models, source.model_name || source.active_model_id);
  const requestedModelId = String(source.active_model_id || source.model_name || '').trim();
  const activeModel = models.find((model) => model.id === requestedModelId && model.enabled)
    || models.find((model) => model.enabled)
    || models[0]
    || null;

  return {
    id,
    name: String(source.name || source.label || `模型配置 ${index + 1}`).trim() || `模型配置 ${index + 1}`,
    provider,
    protocol: normalizeProtocol(source.protocol || source.api_protocol, provider),
    base_url: String(source.base_url || '').trim(),
    api_key: String(source.api_key || ''),
    enabled: source.enabled !== false,
    models,
    active_model_id: activeModel?.id || '',
    context_length_limit: normalizePositiveInteger(source.context_length_limit, DEFAULT_CONTEXT_LENGTH_LIMIT),
    concurrency_limit: normalizePositiveInteger(source.concurrency_limit, DEFAULT_CONCURRENCY_LIMIT),
    request_mode: normalizeRequestMode(source.request_mode),
  };
}

function isLegacyProfileCustomized(provider, profile, defaultProfiles) {
  if (!profile) {
    return false;
  }
  if (String(profile.api_key || '').trim()) {
    return true;
  }
  const defaults = defaultProfiles?.[provider];
  if (!defaults) {
    return Boolean(String(profile.base_url || '').trim() || String(profile.model_name || '').trim());
  }
  return String(profile.base_url || '') !== String(defaults.base_url || '')
    || String(profile.model_name || '') !== String(defaults.model_name || '')
    || Number(profile.context_length_limit) !== Number(defaults.context_length_limit)
    || Number(profile.concurrency_limit) !== Number(defaults.concurrency_limit)
    || normalizeRequestMode(profile.request_mode) !== normalizeRequestMode(defaults.request_mode);
}

function createLegacyEndpoint(provider, profile, index) {
  return normalizeEndpoint({
    id: `legacy-${provider}`,
    name: provider === 'custom' ? '自定义接入' : provider,
    provider,
    protocol: provider === 'anthropic' ? 'anthropic-messages' : 'openai-chat',
    base_url: profile?.base_url || '',
    api_key: profile?.api_key || '',
    models: profile?.model_name ? [{ id: profile.model_name, name: profile.model_name, enabled: true }] : [],
    active_model_id: profile?.model_name || '',
    context_length_limit: profile?.context_length_limit,
    concurrency_limit: profile?.concurrency_limit,
    request_mode: profile?.request_mode,
  }, index);
}

function migrateLegacyEndpoints(textModelProvider, textModelProfiles, defaultProfiles) {
  const profiles = textModelProfiles || {};
  const providerOrder = [textModelProvider, ...Object.keys(profiles).filter((provider) => provider !== textModelProvider)];
  const endpoints = [];

  providerOrder.forEach((provider) => {
    const profile = profiles[provider];
    if (!profile) {
      return;
    }
    if (provider !== textModelProvider && !isLegacyProfileCustomized(provider, profile, defaultProfiles)) {
      return;
    }
    endpoints.push(createLegacyEndpoint(provider, profile, endpoints.length));
  });

  if (endpoints.length === 0) {
    endpoints.push(createLegacyEndpoint(textModelProvider || 'custom', profiles[textModelProvider] || defaultProfiles?.[textModelProvider] || {}, 0));
  }

  return endpoints;
}

function ensureUniqueEndpointIds(endpoints) {
  const seen = new Set();
  return endpoints.map((endpoint, index) => {
    let id = endpoint.id || `endpoint-${index + 1}`;
    if (seen.has(id)) {
      let suffix = 2;
      while (seen.has(`${id}-${suffix}`)) suffix += 1;
      id = `${id}-${suffix}`;
    }
    seen.add(id);
    return id === endpoint.id ? endpoint : { ...endpoint, id };
  });
}

function normalizeTextModelEndpointState({ source, textModelProvider, textModelProfiles, defaultProfiles }) {
  const sourceEndpoints = Array.isArray(source?.text_model_endpoints) ? source.text_model_endpoints : [];
  const normalizedSourceEndpoints = sourceEndpoints.map(normalizeEndpoint).filter((endpoint) => endpoint.id);
  const endpoints = ensureUniqueEndpointIds(
    normalizedSourceEndpoints.length > 0
      ? normalizedSourceEndpoints
      : migrateLegacyEndpoints(textModelProvider || 'custom', textModelProfiles, defaultProfiles),
  );

  const requestedActiveId = String(source?.active_text_model_endpoint_id || '').trim();
  const activeEndpoint = endpoints.find((endpoint) => endpoint.id === requestedActiveId && endpoint.enabled)
    || endpoints.find((endpoint) => endpoint.provider === textModelProvider && endpoint.enabled)
    || endpoints.find((endpoint) => endpoint.enabled)
    || endpoints[0];
  const activeModel = activeEndpoint.models.find((model) => model.id === activeEndpoint.active_model_id && model.enabled)
    || activeEndpoint.models.find((model) => model.enabled)
    || activeEndpoint.models[0]
    || null;

  if (activeModel && activeEndpoint.active_model_id !== activeModel.id) {
    activeEndpoint.active_model_id = activeModel.id;
  }

  return {
    endpoints,
    activeEndpoint,
    activeModel,
    activeEndpointId: activeEndpoint.id,
    protocol: activeEndpoint.protocol,
  };
}

module.exports = {
  TEXT_MODEL_PROTOCOLS,
  normalizeProtocol,
  normalizeTextModelEndpointState,
};