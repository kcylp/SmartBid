import type { OcrModelEndpoint, OcrModelProtocol } from '../../../shared/types/config';

export interface OcrProviderTemplate {
  label: string;
  provider: string;
  protocol: OcrModelProtocol;
  baseUrl: string;
  model: string;
}

export const OCR_PROVIDER_TEMPLATES: OcrProviderTemplate[] = [
  { label: '自定义兼容服务', provider: 'custom', protocol: 'openai-chat', baseUrl: '', model: '' },
  { label: 'OpenAI (GPT-4o)', provider: 'openai', protocol: 'openai-chat', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o' },
  { label: 'Anthropic Claude', provider: 'anthropic', protocol: 'anthropic-messages', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-20250514' },
  { label: 'Google Gemini', provider: 'google', protocol: 'google-gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.0-flash' },
  { label: '通义千问 Qwen-VL', provider: 'qwen', protocol: 'openai-chat', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-max' },
  { label: '智谱 GLM-4V', provider: 'zhipu', protocol: 'openai-chat', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-plus' },
  { label: '兼容中转服务', provider: 'jinlong', protocol: 'openai-chat', baseUrl: '', model: '' },
];

export function ocrProtocolLabel(protocol: OcrModelProtocol) {
  const labels: Record<string, string> = {
    'openai-chat': 'OpenAI Chat Vision',
    'openai-responses': 'OpenAI Responses Vision',
    'anthropic-messages': 'Anthropic Messages',
    'google-gemini': 'Google Gemini',
  };
  return labels[protocol] || protocol;
}

export function maskOcrApiKey(value: string) {
  const key = String(value || '').trim();
  if (key.length <= 12) return key ? '????' : '';
  return `${key.slice(0, 8)}?${key.slice(-4)}`;
}

export function createOcrEndpointDraft(template: OcrProviderTemplate, index = 1): OcrModelEndpoint {
  const suffix = Math.max(1, Number(index) || 1);
  const model = String(template.model || '').trim();
  return {
    id: `ocr-${template.provider || 'custom'}-${suffix}`,
    name: `${template.label} ${suffix}`,
    provider: template.provider || 'custom',
    protocol: template.protocol,
    base_url: template.baseUrl || '',
    api_key: '',
    enabled: true,
    models: model ? [{ id: model, name: model, enabled: true }] : [],
    active_model_id: model,
    concurrency_limit: 2,
    default_prompt: '请识别文档图片中的文字，并按原有结构输出 Markdown。',
    status: 'untested',
    tested_at: '',
    last_error: '',
    note: '',
  };
}
