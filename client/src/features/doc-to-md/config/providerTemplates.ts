import type { OcrModelProtocol } from '../../../shared/types/config';

export const OCR_PROVIDER_TEMPLATES: Array<{
  label: string;
  provider: string;
  protocol: OcrModelProtocol;
  baseUrl: string;
  model: string;
}> = [
  { label: '自定义兼容服务', provider: 'custom', protocol: 'openai-chat', baseUrl: '', model: '' },
  { label: 'OpenAI (GPT-4o)', provider: 'openai', protocol: 'openai-chat', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o' },
  { label: 'Anthropic Claude', provider: 'anthropic', protocol: 'anthropic-messages', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-20250514' },
  { label: 'Google Gemini', provider: 'google', protocol: 'google-gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.0-flash' },
  { label: '通义千问 Qwen-VL', provider: 'qwen', protocol: 'openai-chat', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-max' },
  { label: '智谱 GLM-4V', provider: 'zhipu', protocol: 'openai-chat', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-plus' },
  { label: '兼容中转服务', provider: 'jinlong', protocol: 'openai-chat', baseUrl: '', model: '' },
];
