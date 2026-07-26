const providerTemplatesUrl = new URL('./providerTemplates.ts', import.meta.url).href;
const {
  OCR_PROVIDER_TEMPLATES,
  createOcrEndpointDraft,
  maskOcrApiKey,
  ocrProtocolLabel,
} = await import(providerTemplatesUrl);

type OcrProviderTemplateTestShape = {
  label: string;
  provider: string;
  protocol: string;
  model: string;
};

const parseModes = ['auto', 'force-ocr', 'local-only'];
const templates = OCR_PROVIDER_TEMPLATES as OcrProviderTemplateTestShape[];
const protocols = templates.map((template) => template.protocol);

if (!parseModes.includes('auto')) throw new Error('auto parse mode missing');
if (!protocols.includes('openai-chat')) throw new Error('OpenAI chat protocol template missing');
if (new Set(templates.map((template) => template.label)).size !== templates.length) {
  throw new Error('OCR provider template labels must be unique');
}

const openAiTemplate = templates.find((template) => template.provider === 'openai');
if (!openAiTemplate) throw new Error('OpenAI OCR template missing');

const endpoint = {
  ...createOcrEndpointDraft(openAiTemplate, 3),
  api_key: 'sk-test',
  enabled: true,
  status: 'untested',
  tested_at: '',
  last_error: '',
};

if (endpoint.id !== 'ocr-openai-3') throw new Error('endpoint draft id should be stable');
if (endpoint.active_model_id !== openAiTemplate.model) throw new Error('active model should come from template');
if (endpoint.models[0]?.id !== openAiTemplate.model) throw new Error('model list should include template model');
if (ocrProtocolLabel('google-gemini') !== 'Google Gemini') throw new Error('protocol label mismatch');
if (maskOcrApiKey('sk-abcdefghijklmnopqrstuvwxyz123456') !== 'sk-abcde?3456') throw new Error('API key mask should reveal only 8+4 characters');
if (maskOcrApiKey('short-key') !== '????') throw new Error('short API keys should be fully masked');
