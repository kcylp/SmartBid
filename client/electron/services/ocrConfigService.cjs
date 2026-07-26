const crypto = require('node:crypto');
const { getModelListCandidates } = require('./textModelProtocol.cjs');
const { OCR_PROTOCOL_ADAPTERS, sendForOcr } = require('./ocrProtocolAdapters.cjs');

const TEST_IMAGE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAALQAAAA8CAYAAADPLpCHAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAPnSURBVHhe7ZjZceNADEQVHgNSOMrFqSgTumiv5PGgcZKulcB+VfhZc3D2gFxdVkIacZn/gZB3hoImraCgSSsoaNIKCpq0goImraCgSSsoaNIKCpq0goImraCgSSsoaNIKCpq0goImraCgSSsoaNIKCpq0goImragL+uO6Xi6X/Xb9GFyCvydtcIdx8t57PmxuoBj32yJ9P21Zb/f5RB4rxhIMUJ9trobTCNoaCjJ1UH9Qd4Vsr9R6DFIxnHpSvqBdVzvCN6cQdFbMD4Mi+IO6c3ys19lX1JbbCioCFGMY/o+YreX/QX9B78oTvO52+RtMJBqhKLTRXFHsjKHUdcRsN4NLZqAuaAOxEd0mfiOKDp6zED43g02/r7cl+iymWncMJT81jiFMtSY9BhIS7C1aKuhZmPOIkotzrrmg5VDRYH4ATUzkUK07BHwzgDfITOYcfNb5dkVnQN212YJ5OPlQ0AdSrdsHDRZvQoTIazNxGMVQhD8h5gbOiWeCvRHnzi3o+pAqVOt2ud/W5VcNWd/yYgthoBhC9ArPLa33tjZbNL9TCxr4HCw6ryjVul3Aaz37ppF9mMQHYhzZHxHf7Q0Ss3/JXlvQSYNDRpsHmdOoCNW6PYTfgtg8H/Lv+ratsHe20Zz6C3oDbB/LVD8O1bo9ZF/8wQpAD8Y6D4lhIP3nLXKJzyHojeimHizSwJFq3R6yLwWxvbWg7e/mkfMI+kFS2CGf/6jW7SH7UhDb2wm6Fv+1BR08VwYMWVq8sdW6PYTfI94e7jd0PoaFN1sUf7PMQtk4t6BHjM0dbWq1bhdw8aI5PRC9nS/qrhg/Pwtql0DER70BOeTyoKAB4DdbbUoT1bpd0GVL+QY1zd+lKEawbiTE+Wh0tuI5xZ9GY0GD3zGDXRF5BM9V6/YBtSQ2l8gL1oRiRD630Dn5nzjRU7U36PJhn4jGggZ5hG46aKh/6AsRb2f+vwBbMFKPyMk6B2PYQhIz2ww4F89ZvYF5YL8zrQUNX6NWY5RGao/PVOuOgTahFQdczIepBekx5BHNP97q2dmK5w3fI68t6IpNsXb7DOa+Ua07jiaijNkbV10CQdM+g8Qc3N4otTrn2gva2jq++RthpFp3DmXQEYvmUxW1XONPxGwjuShvTO3SbJxA0FXfziYDVOuukK3HEgEmtwgMLX8h8g32Rpz7Mn02pxH0A5HbbN5kDIRvJ5dDULbYt+XeMBqirsGi7RKzDfdGeSMpgf9E0IT8Lyho0goKmrSCgiatoKBJKyho0goKmrSCgiatoKBJKyho0goKmrSCgiatoKBJKyho0goKmrSCgiatoKBJKyho0opP/cZljK+CFTAAAAAASUVORK5CYII=',
  'base64',
);
const TEST_TEXT = 'TEST OCR';
const VALID_PARSE_MODES = new Set(['auto', 'force-ocr', 'local-only']);

function sanitizeMessage(value, secrets = []) {
  let message = String(value || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 240);
  for (const secret of secrets) {
    if (secret) message = message.replaceAll(String(secret), '[redacted]');
  }
  return message || 'OCR operation failed';
}

function parseJsonText(text) {
  const raw = String(text || '').trim();
  if (!raw || /^<!doctype\s+html|^<html/i.test(raw)) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function extractModelIds(payload) {
  const source = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
  return [...new Set(source.map((item) => {
    const value = typeof item === 'string' ? item : item?.id || item?.name || item?.model || '';
    return String(value || '').replace(/^models\//, '').trim();
  }).filter(Boolean))];
}

function googleModelCandidates(endpoint) {
  const base = String(endpoint.base_url || '').trim().replace(/\/+$/, '');
  if (!base) return [];
  const headers = { 'x-goog-api-key': endpoint.api_key };
  const candidates = [];
  const add = (url) => { if (!candidates.some((item) => item.url === url)) candidates.push({ url, headers }); };
  if (/\/v1(?:beta)?$/i.test(base)) add(`${base}/models`);
  else {
    add(`${base}/v1beta/models`);
    add(`${base}/v1/models`);
  }
  return candidates;
}

function modelListCandidates(endpoint) {
  if (endpoint.protocol === 'google-gemini') return googleModelCandidates(endpoint);
  const candidates = getModelListCandidates({
    base_url: endpoint.base_url,
    api_key: endpoint.api_key,
    protocol: endpoint.protocol,
    text_model_protocol: endpoint.protocol,
    text_model_provider: endpoint.provider,
  });
  const base = String(endpoint.base_url || '').trim().replace(/\/+$/, '');
  const versionless = base.replace(/\/v\d+$/i, '');
  if (versionless && versionless !== base) {
    const url = `${versionless}/models`;
    if (!candidates.some((candidate) => candidate.url === url)) {
      candidates.push({ url, headers: candidates[0]?.headers || {}, protocol: endpoint.protocol });
    }
  }
  return candidates;
}

function createOcrConfigService({
  configStore,
  fetchImpl = global.fetch,
  adapters = OCR_PROTOCOL_ADAPTERS,
  sendForOcrImpl = sendForOcr,
  clock = () => new Date(),
  testImageBuffer = TEST_IMAGE,
  expectedTestText = TEST_TEXT,
} = {}) {
  if (!configStore?.load || !configStore?.save) throw new Error('ocrConfigService requires configStore');

  function loadState() {
    const config = configStore.load();
    return {
      config,
      endpoints: Array.isArray(config.ocr_model_endpoints) ? config.ocr_model_endpoints : [],
      activeId: String(config.active_ocr_model_endpoint_id || ''),
      mode: String(config.ocr_parse_mode || 'auto'),
    };
  }

  function findEndpoint(id, state = loadState()) {
    const endpoint = state.endpoints.find((item) => item.id === String(id || '').trim());
    if (!endpoint) throw new Error('OCR endpoint not found');
    return endpoint;
  }

  function saveEndpoints(state, endpoints, extra = {}) {
    configStore.save({ ocr_model_endpoints: endpoints, ...extra });
    return endpoints;
  }

  function getEndpoints() {
    const state = loadState();
    return { endpoints: state.endpoints, active_endpoint_id: state.activeId };
  }

  function saveEndpoint(input) {
    if (!input || typeof input !== 'object') throw new Error('OCR endpoint is required');
    const state = loadState();
    const id = String(input.id || '').trim() || `ocr-${crypto.randomUUID()}`;
    const next = { ...input, id };
    const index = state.endpoints.findIndex((item) => item.id === id);
    const endpoints = [...state.endpoints];
    if (index >= 0) endpoints[index] = { ...endpoints[index], ...next };
    else endpoints.push(next);
    saveEndpoints(state, endpoints);
    return { success: true, endpoint: findEndpoint(id) };
  }

  function deleteEndpoint(id) {
    const state = loadState();
    findEndpoint(id, state);
    const endpoints = state.endpoints.filter((item) => item.id !== id);
    const activeId = state.activeId === id ? endpoints.find((item) => item.enabled)?.id || endpoints[0]?.id || '' : state.activeId;
    saveEndpoints(state, endpoints, { active_ocr_model_endpoint_id: activeId });
    return { success: true, id, active_endpoint_id: loadState().activeId };
  }

  function setActiveEndpoint(id) {
    const state = loadState();
    findEndpoint(id, state);
    configStore.save({ active_ocr_model_endpoint_id: id });
    return { success: true, active_endpoint_id: loadState().activeId };
  }

  function toggleEndpoint(id, enabled) {
    const state = loadState();
    const current = findEndpoint(id, state);
    const endpoint = { ...current, enabled: Boolean(enabled) };
    saveEndpoints(state, state.endpoints.map((item) => item.id === id ? endpoint : item));
    return { success: true, endpoint: findEndpoint(id) };
  }

  function updateTestStatus(id, status, testedAt, lastError) {
    const state = loadState();
    const endpoint = { ...findEndpoint(id, state), status, tested_at: testedAt, last_error: lastError };
    saveEndpoints(state, state.endpoints.map((item) => item.id === id ? endpoint : item));
  }

  async function testConnection(id) {
    const state = loadState();
    const endpoint = findEndpoint(id, state);
    const testedAt = clock().toISOString();
    const adapter = adapters[endpoint.protocol];
    let result;
    if (!adapter) result = { success: false, text: '', error: `Unsupported OCR protocol: ${endpoint.protocol}` };
    else {
      result = await sendForOcrImpl(adapter, {
        baseUrl: endpoint.base_url,
        apiKey: endpoint.api_key,
        model: endpoint.active_model_id,
        imageBuffer: testImageBuffer,
        mimeType: 'image/png',
        prompt: `${endpoint.default_prompt || ''}\nReturn the visible verification text: ${expectedTestText}`.trim(),
        fetchImpl,
      });
    }
    const matches = result.success && String(result.text || '').toLocaleLowerCase().includes(String(expectedTestText).toLocaleLowerCase());
    if (matches) {
      updateTestStatus(id, 'available', testedAt, '');
      return { success: true, message: 'OCR connection test passed', status: 'available', tested_at: testedAt };
    }
    const rawError = result.success ? 'OCR response did not contain the expected test text' : result.error;
    const message = sanitizeMessage(rawError, [endpoint.api_key]);
    updateTestStatus(id, 'unavailable', testedAt, message);
    return { success: false, message, status: 'unavailable', tested_at: testedAt };
  }

  async function fetchModels(id) {
    const endpoint = findEndpoint(id);
    if (endpoint.protocol === 'anthropic-messages') {
      return { success: true, models: [], message: 'Anthropic Messages does not provide a model-list endpoint' };
    }
    const candidates = modelListCandidates(endpoint);
    let lastMessage = 'No model-list endpoint candidate was available';
    for (const candidate of candidates) {
      try {
        const response = await fetchImpl(candidate.url, { method: 'GET', headers: candidate.headers, signal: AbortSignal.timeout(30_000) });
        const text = await response.text();
        const payload = parseJsonText(text);
        if (!response.ok || !payload) {
          lastMessage = !payload ? 'Model-list endpoint returned HTML or invalid JSON' : `Model-list request failed (HTTP ${response.status})`;
          continue;
        }
        const models = extractModelIds(payload);
        return { success: true, models, message: models.length ? 'Models loaded' : 'No models returned' };
      } catch (error) {
        lastMessage = sanitizeMessage(error?.name === 'TimeoutError' ? 'Model-list request timed out' : 'Model-list network request failed', [endpoint.api_key]);
      }
    }
    return { success: false, models: [], message: lastMessage };
  }

  function getParseMode() {
    return { mode: loadState().mode };
  }

  function setParseMode(mode) {
    if (!VALID_PARSE_MODES.has(mode)) throw new Error('Invalid OCR parse mode');
    configStore.save({ ocr_parse_mode: mode });
    return { success: true, mode };
  }

  return { getEndpoints, saveEndpoint, deleteEndpoint, setActiveEndpoint, toggleEndpoint, testConnection, fetchModels, getParseMode, setParseMode };
}

module.exports = { createOcrConfigService, extractModelIds, modelListCandidates, sanitizeMessage };
