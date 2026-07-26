import { useEffect, useMemo, useRef, useState } from 'react';
import { trackConfigUsage } from '../../../shared/analytics/analytics';
import { DetailHelpLink, FloatingToolbar, OfflineLicenseActivationDialog, useToast } from '../../../shared/ui';
import { showUpdateReadyToast } from '../../../shared/updateToast';
import type { FloatingToolbarGroup } from '../../../shared/ui';
import type { AgentModeScenariosConfig, AgentSelfCheckResult, AgentToolCheckResult, AiRequestMode, ClientConfig, ComponentsConfig, ConfiguredTextModelProvider, FileParserProvider, ImageModelConfig, ImageModelEndpoint, ImageModelProtocol, ImageModelProvider, ImageModelStatus, LicenseRuntimeStatus, TextModelConfig, TextModelEndpoint, TextModelProfiles, TextModelProvider, TextModelProtocol } from '../../../shared/types';
import type { SettingsPageState } from '../types';
import TextModelSwitchPanel from '../components/TextModelSwitchPanel';
import AboutSettingsSection from '../components/AboutSettingsSection';
import BrandSettingsPanel from '../../platform/components/BrandSettingsPanel';
import OcrConfigPage from '../../doc-to-md/config/OcrConfigPage';

type SettingsTab = 'general' | 'text-model' | 'image-model' | 'ocr-model' | 'components' | 'agent' | 'brand' | 'about';
type UpdateStatus = 'idle' | 'checking' | 'downloading' | 'downloaded' | 'error' | 'disabled';
type AgentSelfCheckUiStatus = 'untested' | 'checking' | 'normal' | 'busy' | 'error';

const settingsTabs: Array<{ id: SettingsTab; label: string }> = [
  { id: 'general', label: '通用' },
  { id: 'text-model', label: '文本模型' },
  { id: 'image-model', label: '生图模型' },
  { id: 'ocr-model', label: '文档解析' },
  { id: 'components', label: '组件设置' },
  { id: 'agent', label: '智能体配置' },
  { id: 'brand', label: '品牌' },
  { id: 'about', label: '关于' },
];

function isSettingsTab(value: unknown): value is SettingsTab {
  return typeof value === 'string' && settingsTabs.some((tab) => tab.id === value);
}

function readRequestedSettingsTab(): SettingsTab {
  if (typeof window === 'undefined') return 'general';
  try {
    const requested = window.localStorage.getItem('citichic:settings-tab');
    if (isSettingsTab(requested)) {
      window.localStorage.removeItem('citichic:settings-tab');
      return requested;
    }
  } catch {
    // Ignore storage failures and keep the default tab.
  }
  return 'general';
}

const agentSelfCheckStatusMeta: Record<AgentSelfCheckUiStatus, { label: string; description: string }> = {
  untested: { label: '未检测', description: '点击自检后，会验证 OpenCode 逻辑隔离、Server、AI proxy、已集成命令工具、当前文本模型和智能体输出链路。' },
  checking: { label: '检测中', description: '正在清理上一轮自检日志，并校验逻辑隔离、工具环境与极简智能体任务。' },
  normal: { label: '正常', description: 'OpenCode 逻辑隔离、智能体链路和关键集成工具已通过自检。' },
  busy: { label: '忙碌', description: 'Agent 正在处理其他任务，本次自检已跳过；这不是 OpenCode 故障。' },
  error: { label: '异常', description: '智能体链路自检失败，请查看下方错误详情。' },
};

const agentToolCheckStatusMeta: Record<AgentToolCheckResult['status'], { label: string; description: string }> = {
  success: { label: '可用', description: '命令可以在智能体运行环境中执行。' },
  warning: { label: '警告', description: '命令可执行，但解析来源或兼容性需要留意。' },
  error: { label: '失败', description: '命令不可用，可能影响智能体任务。' },
};

const defaultAgentModeScenarios: AgentModeScenariosConfig = {
  existing_plan_expansion_original_outline_extraction: true,
};

function normalizeAgentModeScenarios(value?: Partial<AgentModeScenariosConfig>): AgentModeScenariosConfig {
  return {
    existing_plan_expansion_original_outline_extraction: value?.existing_plan_expansion_original_outline_extraction === undefined
      ? defaultAgentModeScenarios.existing_plan_expansion_original_outline_extraction
      : Boolean(value.existing_plan_expansion_original_outline_extraction),
  };
}

function getLicenseSourceLabel(status: LicenseRuntimeStatus | null) {
  if (!status) return '读取中';
  return status.sourceTrusted ? '官方发行版' : '不可信的客户端来源';
}

const textModelProviders: Array<{ value: TextModelProvider; label: string }> = [
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'qwen', label: '通义千问 Qwen' },
  { value: 'kimi', label: 'Kimi (Moonshot)' },
  { value: 'minimax', label: 'MiniMax' },
  { value: 'mimo', label: '小米 MiMo' },
  { value: 'openai', label: 'OpenAI 官方' },
  { value: 'anthropic', label: 'Anthropic Claude' },
  { value: 'zhipu', label: '智谱 GLM' },
  { value: 'openrouter', label: 'OpenRouter' },
  { value: 'siliconflow', label: '硅基流动 SiliconFlow' },
  { value: 'volcengine', label: '火山方舟 (豆包)' },
  { value: 'jinlong', label: '兼容中转服务' },
  { value: 'agnes', label: 'Agnes AI' },
  { value: 'custom', label: '自定义接入' },
];

const aiRequestModeOptions: Array<{ value: AiRequestMode; label: string }> = [
  { value: 'normal', label: '普通请求' },
  { value: 'stream', label: '流式请求' },
];

const DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT = 400000;
const DEFAULT_TEXT_CONCURRENCY_LIMIT = 10;

const textProviderDefaults: Record<ConfiguredTextModelProvider, TextModelConfig> = {
  deepseek: { api_key: '', base_url: 'https://api.deepseek.com', model_name: 'deepseek-chat', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  qwen: { api_key: '', base_url: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model_name: 'qwen-max', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  kimi: { api_key: '', base_url: 'https://api.moonshot.cn/v1', model_name: 'moonshot-v1-128k', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  minimax: { api_key: '', base_url: 'https://api.minimax.chat/v1', model_name: 'MiniMax-Text-01', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  mimo: { api_key: '', base_url: 'https://api.mimo.xiaomi.com/v1', model_name: 'MiMo-7B-RL', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  openai: { api_key: '', base_url: 'https://api.openai.com/v1', model_name: 'gpt-4o', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  anthropic: { api_key: '', base_url: 'https://api.anthropic.com/v1', model_name: 'claude-sonnet-4-20250514', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  zhipu: { api_key: '', base_url: 'https://open.bigmodel.cn/api/paas/v4', model_name: 'glm-4-plus', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  openrouter: { api_key: '', base_url: 'https://openrouter.ai/api/v1', model_name: 'anthropic/claude-sonnet-4', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  siliconflow: { api_key: '', base_url: 'https://api.siliconflow.cn/v1', model_name: 'deepseek-ai/DeepSeek-V3', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  jinlong: { api_key: '', base_url: 'https://api.example.com/v1', model_name: 'gpt-4o', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  volcengine: { api_key: '', base_url: 'https://ark.cn-beijing.volces.com/api/v3', model_name: '', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  longcat: { api_key: '', base_url: 'https://api.longcat.chat/openai/v1', model_name: '', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  agnes: { api_key: '', base_url: 'https://apihub.agnes-ai.com/v1', model_name: '', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
  custom: { api_key: '', base_url: '', model_name: '', context_length_limit: DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT, concurrency_limit: DEFAULT_TEXT_CONCURRENCY_LIMIT, request_mode: 'stream' },
};

const textProviderApiKeyUrls: Partial<Record<ConfiguredTextModelProvider, string>> = {
  deepseek: 'https://platform.deepseek.com/api_keys',
  qwen: 'https://bailian.console.aliyun.com/?apiKey=1',
  kimi: 'https://platform.moonshot.cn/console/api-keys',
  minimax: 'https://platform.minimaxi.com/user-center/basic-information/interface-key',
  mimo: 'https://admin.mimo.xiaomi.com/',
  openai: 'https://platform.openai.com/api-keys',
  anthropic: 'https://console.anthropic.com/settings/keys',
  zhipu: 'https://open.bigmodel.cn/usercenter/apikeys',
  openrouter: 'https://openrouter.ai/keys',
  siliconflow: 'https://cloud.siliconflow.cn/account/ak',
  jinlong: 'https://s.markup.com.cn/jl',
  volcengine: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
  agnes: 'https://platform.agnes-ai.com/settings/apiKeys',
};

function createDefaultTextModelProfiles(): TextModelProfiles {
  return textModelProviders.reduce((profiles, provider) => ({
    ...profiles,
    [provider.value]: { ...textProviderDefaults[provider.value] },
  }), {} as TextModelProfiles);
}

function normalizeAiRequestMode(value?: AiRequestMode): AiRequestMode {
  return value === 'normal' ? 'normal' : 'stream';
}

function normalizeTextContextLengthLimit(value?: number | string): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : DEFAULT_TEXT_CONTEXT_LENGTH_LIMIT;
}

function normalizeTextConcurrencyLimit(value?: number | string): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : DEFAULT_TEXT_CONCURRENCY_LIMIT;
}

function parseTextContextLengthInput(value: string): number | '' {
  if (value === '') return '';
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(1, Math.floor(number)) : '';
}

function parseTextConcurrencyLimitInput(value: string): number | '' {
  if (value === '') return '';
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(1, Math.round(number)) : '';
}

function normalizeTextModelProfile(provider: ConfiguredTextModelProvider, profile?: Partial<TextModelConfig>): TextModelConfig {
  const defaults = textProviderDefaults[provider];
  const baseUrl = profile?.base_url ?? defaults.base_url;
  return {
    api_key: profile?.api_key ?? defaults.api_key,
    base_url: baseUrl,
    model_name: profile?.model_name ?? defaults.model_name,
    context_length_limit: normalizeTextContextLengthLimit(profile?.context_length_limit ?? defaults.context_length_limit),
    concurrency_limit: normalizeTextConcurrencyLimit(profile?.concurrency_limit ?? defaults.concurrency_limit),
    request_mode: normalizeAiRequestMode(profile?.request_mode ?? defaults.request_mode),
  };
}

function normalizeTextModelProfiles(
  profiles?: Partial<Record<ConfiguredTextModelProvider, TextModelConfig>>,
  activeProvider?: ConfiguredTextModelProvider,
): TextModelProfiles {
  const nextProfiles = textModelProviders.reduce((normalizedProfiles, provider) => ({
    ...normalizedProfiles,
    [provider.value]: normalizeTextModelProfile(provider.value, profiles?.[provider.value]),
  }), {} as TextModelProfiles);

  if (activeProvider === 'longcat' || profiles?.longcat) {
    nextProfiles.longcat = normalizeTextModelProfile('longcat', profiles?.longcat);
  }

  return nextProfiles;
}

function textProfileFromState(textModel: SettingsPageState['textModel']): TextModelConfig {
  return {
    api_key: textModel.api_key,
    base_url: textModel.base_url,
    model_name: textModel.model_name,
    context_length_limit: normalizeTextContextLengthLimit(textModel.context_length_limit),
    concurrency_limit: normalizeTextConcurrencyLimit(textModel.concurrency_limit),
    request_mode: textModel.request_mode,
  };
}

const DEFAULT_IMAGE_CONCURRENCY_LIMIT = 2;

interface ImageProviderTemplate {
  value: string;
  label: string;
  provider: ImageModelProvider;
  protocol: ImageModelProtocol;
  baseUrl: string;
  model: string;
  size: string;
  requestMode: AiRequestMode;
  apiKeyUrl?: string;
}

const imageProviderTemplates: ImageProviderTemplate[] = [
  {
    value: 'jinlong',
    label: '兼容中转服务',
    provider: 'jinlong',
    protocol: 'openai-images',
    baseUrl: 'https://api.example.com/v1',
    model: 'gpt-image-1',
    size: '1024x1024',
    requestMode: 'normal',
    apiKeyUrl: 'https://s.markup.com.cn/jl',
  },
  {
    value: 'volcengine',
    label: '火山方舟',
    provider: 'volcengine',
    protocol: 'openai-images',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: '',
    size: '1024x1024',
    requestMode: 'stream',
    apiKeyUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
  },
  {
    value: 'google-ai-studio',
    label: 'Google AI Studio',
    provider: 'google-ai-studio',
    protocol: 'google-generate-content',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-3.1-flash-image-preview',
    size: '1K',
    requestMode: 'stream',
    apiKeyUrl: 'https://aistudio.google.com/api-keys',
  },
  {
    value: 'agnes',
    label: 'Agnes AI',
    provider: 'agnes',
    protocol: 'openai-images',
    baseUrl: 'https://apihub.agnes-ai.com/v1',
    model: '',
    size: '1024x1024',
    requestMode: 'stream',
    apiKeyUrl: 'https://platform.agnes-ai.com/settings/apiKeys',
  },
  {
    value: 'custom',
    label: '自定义兼容接口',
    provider: 'custom',
    protocol: 'openai-images',
    baseUrl: '',
    model: '',
    size: '1024x1024',
    requestMode: 'stream',
  },
];

const imageProtocolOptions: Array<{ value: ImageModelProtocol; label: string; detail: string }> = [
  { value: 'openai-images', label: 'OpenAI Images', detail: '/images/generations' },
  { value: 'google-generate-content', label: 'Google generateContent', detail: '/models/{model}:generateContent' },
];

const recommendedImageSizes = [
  'auto',
  '512',
  '1K',
  '2K',
  '4K',
  '1024x1024',
  '1536x1024',
  '1024x1536',
  '2048x2048',
  '2048x1152',
  '3840x2160',
  '2160x3840',
];

function createImageEndpointId() {
  const suffix = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `image-endpoint-${suffix}`;
}

function createImageEndpointFromTemplate(template: ImageProviderTemplate, index: number, id = createImageEndpointId()): ImageModelEndpoint {
  return {
    id,
    name: template.label || `生图配置 ${index}`,
    provider: template.provider,
    protocol: template.protocol,
    base_url: template.baseUrl,
    api_key: '',
    enabled: true,
    models: template.model ? [template.model] : [],
    model_name: template.model,
    image_size: template.size,
    request_mode: template.requestMode,
    concurrency_limit: DEFAULT_IMAGE_CONCURRENCY_LIMIT,
    status: 'untested',
    tested_at: '',
    last_error: '',
  };
}

function createDefaultImageModelEndpoints(): ImageModelEndpoint[] {
  return imageProviderTemplates.map((template, index) => createImageEndpointFromTemplate(template, index + 1, `image-${template.value}`));
}

function normalizeImageModelEndpoint(endpoint: Partial<ImageModelEndpoint> | undefined, index: number): ImageModelEndpoint {
  const provider = String(endpoint?.provider || 'custom').trim() || 'custom';
  const template = imageProviderTemplates.find((item) => item.provider === provider)
    || imageProviderTemplates[imageProviderTemplates.length - 1];
  const modelName = String(endpoint?.model_name ?? template.model).trim();
  const models = [...new Set([
    ...(Array.isArray(endpoint?.models) ? endpoint.models : []),
    modelName,
  ].map((model) => String(model || '').trim()).filter(Boolean))];
  return {
    id: String(endpoint?.id || `image-endpoint-${index + 1}`).trim() || `image-endpoint-${index + 1}`,
    name: String(endpoint?.name || template.label || `生图配置 ${index + 1}`).trim() || `生图配置 ${index + 1}`,
    provider,
    protocol: String(endpoint?.protocol || template.protocol).trim() as ImageModelProtocol,
    base_url: endpoint?.base_url ?? template.baseUrl,
    api_key: endpoint?.api_key ?? '',
    enabled: endpoint?.enabled === undefined ? true : Boolean(endpoint.enabled),
    models,
    model_name: modelName,
    image_size: String(endpoint?.image_size || template.size).trim() || template.size,
    request_mode: normalizeAiRequestMode(endpoint?.request_mode || template.requestMode),
    concurrency_limit: normalizeImageConcurrencyLimit(endpoint?.concurrency_limit),
    status: endpoint?.status || 'untested',
    tested_at: endpoint?.tested_at || '',
    last_error: endpoint?.last_error || '',
  };
}

function normalizeImageModelEndpoints(endpoints?: ImageModelEndpoint[], fallback?: ImageModelConfig): ImageModelEndpoint[] {
  const source = endpoints?.length
    ? endpoints
    : fallback
      ? [{ ...fallback, id: 'migrated-image-endpoint', name: '已迁移生图配置', enabled: true, models: fallback.model_name ? [fallback.model_name] : [] }]
      : createDefaultImageModelEndpoints();
  const usedIds = new Set<string>();
  return source.map((endpoint, index) => {
    const normalized = normalizeImageModelEndpoint(endpoint, index);
    let id = normalized.id;
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${normalized.id}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);
    return { ...normalized, id };
  });
}

function normalizeImageConcurrencyLimit(value?: number | string): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : DEFAULT_IMAGE_CONCURRENCY_LIMIT;
}

const DEFAULT_COMPONENT_CONCURRENCY_LIMIT = 5;
const MIN_COMPONENT_CONCURRENCY_LIMIT = 1;
const MAX_COMPONENT_CONCURRENCY_LIMIT = 20;

// 归一化组件转换并发量。
function normalizeComponentConcurrencyLimit(value?: number | string): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_COMPONENT_CONCURRENCY_LIMIT;
  return Math.min(MAX_COMPONENT_CONCURRENCY_LIMIT, Math.max(MIN_COMPONENT_CONCURRENCY_LIMIT, Math.round(number)));
}

// 解析组件并发输入。
function parseComponentConcurrencyLimitInput(value: string): number | '' {
  if (value === '') return '';
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return Math.min(MAX_COMPONENT_CONCURRENCY_LIMIT, Math.max(MIN_COMPONENT_CONCURRENCY_LIMIT, Math.round(number)));
}

// 归一化组件设置状态。
function normalizeComponentsState(components?: Partial<ComponentsConfig>): SettingsPageState['components'] {
  return {
    file_parser: {
      provider: components?.file_parser?.provider || 'local',
      mineru_token: components?.file_parser?.mineru_token || '',
    },
    mermaid_concurrency_limit: normalizeComponentConcurrencyLimit(components?.mermaid_concurrency_limit),
    html_concurrency_limit: normalizeComponentConcurrencyLimit(components?.html_concurrency_limit),
  };
}

// 从设置状态生成可保存的组件配置。
function componentsFromState(components: SettingsPageState['components']): ComponentsConfig {
  return {
    file_parser: {
      provider: components.file_parser.provider,
      mineru_token: components.file_parser.mineru_token || '',
    },
    mermaid_concurrency_limit: normalizeComponentConcurrencyLimit(components.mermaid_concurrency_limit),
    html_concurrency_limit: normalizeComponentConcurrencyLimit(components.html_concurrency_limit),
  };
}

function imageProfileFromEndpoint(imageModel: SettingsPageState['imageModel'] | ImageModelEndpoint): ImageModelConfig {
  return {
    provider: imageModel.provider,
    protocol: imageModel.protocol,
    base_url: imageModel.base_url || '',
    api_key: imageModel.api_key,
    model_name: imageModel.model_name,
    image_size: String(imageModel.image_size || '').trim(),
    request_mode: imageModel.request_mode,
    concurrency_limit: normalizeImageConcurrencyLimit(imageModel.concurrency_limit),
    status: 'enabled' in imageModel && imageModel.enabled === false
      ? 'unavailable'
      : imageModel.status || 'untested',
    tested_at: imageModel.tested_at || '',
    last_error: imageModel.last_error || '',
  };
}

function imageEndpointToModel(endpoint: ImageModelEndpoint): SettingsPageState['imageModel'] {
  return imageProfileFromEndpoint(endpoint);
}

const imageStatusMeta: Record<ImageModelStatus, { label: string; description: string }> = {
  untested: {
    label: '未测试',
    description: '请点击测试确认当前生图模型可用，正文生成时只有可用状态才会自动配图。',
  },
  available: {
    label: '可用',
    description: '当前生图模型已通过测试，正文生成时会按内容需要自动配图。',
  },
  unavailable: {
    label: '不可用',
    description: '当前生图模型测试失败，正文生成会跳过配图。',
  },
};

function resetImageModelStatus<T extends SettingsPageState['imageModel'] | ImageModelEndpoint>(imageModel: T): T {
  return {
    ...imageModel,
    status: 'untested',
    tested_at: '',
    last_error: '',
  } as T;
}

function getImageEndpointRequestSignature(endpoint: ImageModelEndpoint, includeGenerationFields = false) {
  const fields = [
    endpoint.provider,
    endpoint.protocol,
    endpoint.base_url || '',
    endpoint.api_key,
  ];
  if (includeGenerationFields) {
    fields.push(
      endpoint.model_name,
      endpoint.image_size,
      endpoint.request_mode,
      String(endpoint.concurrency_limit),
    );
  }
  return JSON.stringify(fields);
}

function formatImageTestTime(value?: string) {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleString('zh-CN', { hour12: false });
}

const fileParserProviders: Array<{ value: FileParserProvider; label: string }> = [
  { value: 'local', label: '本地解析' },
  { value: 'mineru-accurate-api', label: 'MinerU-精准解析 API' },
  { value: 'mineru-agent-api', label: 'MinerU-Agent 轻量解析 API' },
];

const parserOptions = [
  {
    title: '本地解析',
    badge: '推荐默认',
    tone: 'primary',
    summary: '覆盖大多数 Word、Excel 和带文字层 PDF，速度快、无调用限制。',
    items: [
      ['Token', '无需'],
      ['解析速度', '快'],
      ['支持格式', 'pdf、docx、doc、wps、md、xls、xlsx'],
      ['大小/页数', '无限制'],
      ['解析质量', '高'],
      ['扫描件', '不支持'],
    ],
  },
  {
    title: 'MinerU 精准解析 API',
    badge: '扫描件兜底',
    tone: 'accent',
    summary: '解析质量高，适合本地解析失败或扫描件质量要求高的文档。',
    items: [
      ['Token', '需要'],
      ['解析速度', '慢'],
      ['支持格式', 'pdf、doc、docx、ppt、pptx、图片、html；xls/xlsx 自动本地解析'],
      ['大小/页数', '≤ 200MB / ≤ 200 页'],
      ['解析质量', '高'],
      ['扫描件', '支持'],
    ],
  },
  {
    title: 'MinerU-Agent 轻量解析 API',
    badge: '轻量备用',
    tone: 'muted',
    summary: '无需 Token 但存在 IP 限频，适合轻量文档的备用解析。',
    items: [
      ['Token', '无需（IP 限频）'],
      ['解析速度', '中等'],
      ['支持格式', 'pdf、doc、docx、ppt、pptx、图片；xls/xlsx 自动本地解析'],
      ['大小/页数', '≤ 10MB / ≤ 20 页'],
      ['解析质量', '中'],
      ['扫描件', '质量差'],
    ],
  },
];

function createInitialTextModelEndpoint(): TextModelEndpoint {
  const profile = textProviderDefaults.jinlong;
  return {
    id: 'default-text-endpoint',
    name: '默认配置',
    provider: 'jinlong',
    protocol: 'openai-chat',
    base_url: profile.base_url,
    api_key: '',
    enabled: true,
    models: profile.model_name ? [{ id: profile.model_name, name: profile.model_name, enabled: true }] : [],
    active_model_id: profile.model_name,
    context_length_limit: profile.context_length_limit,
    concurrency_limit: profile.concurrency_limit,
    request_mode: profile.request_mode,
  };
}

function endpointToTextModel(endpoint: TextModelEndpoint): SettingsPageState['textModel'] {
  const activeModel = endpoint.models.find((model) => model.id === endpoint.active_model_id && model.enabled)
    || endpoint.models.find((model) => model.enabled)
    || endpoint.models[0];
  return {
    provider: endpoint.provider,
    api_key: endpoint.api_key,
    base_url: endpoint.base_url,
    model_name: activeModel?.id || '',
    context_length_limit: activeModel?.context_length_limit || endpoint.context_length_limit,
    concurrency_limit: endpoint.concurrency_limit,
    request_mode: endpoint.request_mode,
  };
}

const initialImageModelEndpoints = createDefaultImageModelEndpoints();
const initialActiveImageEndpoint = initialImageModelEndpoints[0];

const initialState: SettingsPageState = {
  textModel: {
    provider: 'jinlong',
    ...textProviderDefaults.jinlong,
  },
  textModelProfiles: createDefaultTextModelProfiles(),
  textModelEndpoints: [createInitialTextModelEndpoint()],
  activeTextModelEndpointId: 'default-text-endpoint',
  imageModel: imageEndpointToModel(initialActiveImageEndpoint),
  imageModelEndpoints: initialImageModelEndpoints,
  activeImageModelEndpointId: initialActiveImageEndpoint.id,
  ocrModelEndpoints: [],
  activeOcrModelEndpointId: '',
  ocrParseMode: 'auto',
  components: {
    file_parser: {
      provider: 'local',
      mineru_token: '',
    },
    mermaid_concurrency_limit: DEFAULT_COMPONENT_CONCURRENCY_LIMIT,
    html_concurrency_limit: DEFAULT_COMPONENT_CONCURRENCY_LIMIT,
  },
  agentModeScenarios: { ...defaultAgentModeScenarios },
  general: {
    developer_mode: false,
    developer_token_stats_auto_open: false,
    update_channel: 'github',
    gpu_hardware_acceleration_enabled: true,
    gpu_hardware_acceleration_configured: true,
  },
};

interface SettingsPageProps {
  onDeveloperModeChange?: (developerMode: boolean) => void;
}

function SettingsPage({ onDeveloperModeChange }: SettingsPageProps) {
  const [state, setState] = useState<SettingsPageState>(initialState);
  const stateRef = useRef<SettingsPageState>(initialState);
  const [activeTab, setActiveTab] = useState<SettingsTab>(() => readRequestedSettingsTab());
  const [savedConfig, setSavedConfig] = useState<ClientConfig | null>(null);
  const [textModels, setTextModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState<'text' | 'image' | null>(null);
  const [testingTextModel, setTestingTextModel] = useState(false);
  const [testingImageEndpointId, setTestingImageEndpointId] = useState('');
  const [selectedImageEndpointId, setSelectedImageEndpointId] = useState(initialActiveImageEndpoint.id);
  const [imageEndpointQuery, setImageEndpointQuery] = useState('');
  const [showImageApiKey, setShowImageApiKey] = useState(false);
  const [imageTestPreview, setImageTestPreview] = useState<{ endpointId: string; src: string; title: string } | null>(null);
  const [appVersion, setAppVersion] = useState('');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>('idle');
  const [updatePercent, setUpdatePercent] = useState(0);
  const [updateVersion, setUpdateVersion] = useState('');
  const [updateError, setUpdateError] = useState('');
  const [licenseStatus, setLicenseStatus] = useState<LicenseRuntimeStatus | null>(null);
  const [offlineLicenseDialogOpen, setOfflineLicenseDialogOpen] = useState(false);
  const [agentSelfCheckStatus, setAgentSelfCheckStatus] = useState<AgentSelfCheckUiStatus>('untested');
  const [agentSelfCheckResult, setAgentSelfCheckResult] = useState<AgentSelfCheckResult | null>(null);
  const [exportingAgentSelfCheckReport, setExportingAgentSelfCheckReport] = useState(false);
  const { showToast } = useToast();
  const selectedImageEndpoint = useMemo(
    () => state.imageModelEndpoints.find((endpoint) => endpoint.id === selectedImageEndpointId)
      || state.imageModelEndpoints.find((endpoint) => endpoint.id === state.activeImageModelEndpointId)
      || state.imageModelEndpoints[0],
    [selectedImageEndpointId, state.activeImageModelEndpointId, state.imageModelEndpoints],
  );
  const filteredImageEndpoints = useMemo(() => {
    const query = imageEndpointQuery.trim().toLowerCase();
    if (!query) return state.imageModelEndpoints;
    return state.imageModelEndpoints.filter((endpoint) => (
      `${endpoint.name} ${endpoint.provider} ${endpoint.base_url} ${endpoint.model_name}`.toLowerCase().includes(query)
    ));
  }, [imageEndpointQuery, state.imageModelEndpoints]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const commitSettingsState = (updater: (current: SettingsPageState) => SettingsPageState) => {
    const nextState = updater(stateRef.current);
    stateRef.current = nextState;
    setState(nextState);
    return nextState;
  };

  useEffect(() => {
    void loadTextConfig();
    void window.citichic?.getVersion().then(setAppVersion);
    void window.citichic?.license?.getStatus().then(setLicenseStatus).catch(() => setLicenseStatus(null));

    const unsubs: Array<() => void> = [];
    unsubs.push(
      window.citichic?.onUpdateProgress(({ percent }) => {
        setUpdateStatus('downloading');
        setUpdatePercent(Math.round(percent));
      }) ?? (() => {})
    );
    unsubs.push(
      window.citichic?.onUpdateDownloaded(({ version }) => {
        if (version) {
          setUpdateVersion(version);
        }
        setUpdateStatus('downloaded');
      }) ?? (() => {})
    );
    unsubs.push(
      window.citichic?.onUpdateError(({ message }) => {
        setUpdateStatus('error');
        setUpdateError(message);
      }) ?? (() => {})
    );

    return () => { unsubs.forEach((unsub) => unsub()); };
  }, []);

  useEffect(() => {
    if (!state.imageModelEndpoints.some((endpoint) => endpoint.id === selectedImageEndpointId)) {
      setSelectedImageEndpointId(
        state.imageModelEndpoints.find((endpoint) => endpoint.id === state.activeImageModelEndpointId)?.id
        || state.imageModelEndpoints[0]?.id
        || '',
      );
      setShowImageApiKey(false);
    }
  }, [selectedImageEndpointId, state.activeImageModelEndpointId, state.imageModelEndpoints]);

  const loadTextConfig = async () => {
    try {
      const config = await window.citichic?.config.load();
      if (!config) {
        return;
      }

      const textModelProfiles = normalizeTextModelProfiles(config.text_model_profiles, config.text_model_provider);
      const fallbackEndpoint: TextModelEndpoint = {
        id: 'migrated-text-endpoint',
        name: '已迁移配置',
        provider: config.text_model_provider,
        protocol: config.text_model_protocol || (config.text_model_provider === 'anthropic' ? 'anthropic-messages' : 'openai-chat'),
        base_url: config.base_url,
        api_key: config.api_key,
        enabled: true,
        models: config.model_name ? [{ id: config.model_name, name: config.model_name, enabled: true }] : [],
        active_model_id: config.model_name,
        context_length_limit: config.context_length_limit,
        concurrency_limit: config.concurrency_limit,
        request_mode: config.request_mode,
      };
      const textModelEndpoints = config.text_model_endpoints?.length ? config.text_model_endpoints : [fallbackEndpoint];
      const activeTextModelEndpointId = textModelEndpoints.some((endpoint) => endpoint.id === config.active_text_model_endpoint_id)
        ? config.active_text_model_endpoint_id
        : textModelEndpoints[0].id;
      const activeTextEndpoint = textModelEndpoints.find((endpoint) => endpoint.id === activeTextModelEndpointId) || textModelEndpoints[0];
      const activeTextProfile = endpointToTextModel(activeTextEndpoint);
      const imageModelEndpoints = normalizeImageModelEndpoints(config.image_model_endpoints, config.image_model);
      const activeImageModelEndpointId = imageModelEndpoints.some((endpoint) => endpoint.id === config.active_image_model_endpoint_id)
        ? config.active_image_model_endpoint_id
        : (imageModelEndpoints.find((endpoint) => endpoint.enabled) || imageModelEndpoints[0]).id;
      const activeImageEndpoint = imageModelEndpoints.find((endpoint) => endpoint.id === activeImageModelEndpointId)
        || imageModelEndpoints[0];
      const ocrModelEndpoints = Array.isArray(config.ocr_model_endpoints) ? config.ocr_model_endpoints : [];
      const activeOcrModelEndpointId = ocrModelEndpoints.some((endpoint) => endpoint.id === config.active_ocr_model_endpoint_id)
        ? config.active_ocr_model_endpoint_id
        : (ocrModelEndpoints.find((endpoint) => endpoint.enabled)?.id || ocrModelEndpoints[0]?.id || '');

      setState((prev) => ({
        ...prev,
        textModel: activeTextProfile,
        textModelProfiles,
        textModelEndpoints,
        activeTextModelEndpointId,
        imageModel: imageEndpointToModel(activeImageEndpoint),
        imageModelEndpoints,
        activeImageModelEndpointId,
        ocrModelEndpoints,
        activeOcrModelEndpointId,
        ocrParseMode: config.ocr_parse_mode || 'auto',
        components: normalizeComponentsState(config.components),
        agentModeScenarios: normalizeAgentModeScenarios(config.agent_mode_scenarios),
        general: {
          developer_mode: Boolean(config.developer_mode),
          developer_token_stats_auto_open: Boolean(config.developer_token_stats_auto_open),
          update_channel: 'github',
          gpu_hardware_acceleration_enabled: Boolean(config.gpu_hardware_acceleration_enabled),
          gpu_hardware_acceleration_configured: Boolean(config.gpu_hardware_acceleration_configured),
        },
      }));
      setSelectedImageEndpointId(activeImageModelEndpointId);
      setSavedConfig(config);
      onDeveloperModeChange?.(Boolean(config.developer_mode));
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '加载客户端配置失败';
      showToast(errorMessage, 'error');
    }
  };

  const getCurrentTextModelProfiles = (sourceState: SettingsPageState = state): TextModelProfiles => ({
    ...sourceState.textModelProfiles,
    [sourceState.textModel.provider]: textProfileFromState(sourceState.textModel),
  });

  const createClientConfig = (
    textOverrides?: { endpoints?: TextModelEndpoint[]; activeEndpointId?: string },
    imageOverrides?: { endpoints?: ImageModelEndpoint[]; activeEndpointId?: string },
    stateOverride?: SettingsPageState,
  ): ClientConfig => {
    const sourceState = stateOverride || state;
    const textModelEndpoints = textOverrides?.endpoints || sourceState.textModelEndpoints;
    const activeTextModelEndpointId = textOverrides?.activeEndpointId || sourceState.activeTextModelEndpointId;
    const activeEndpoint = textModelEndpoints.find((endpoint) => endpoint.id === activeTextModelEndpointId)
      || textModelEndpoints.find((endpoint) => endpoint.enabled)
      || textModelEndpoints[0]
      || createInitialTextModelEndpoint();
    const activeModel = activeEndpoint.models.find((model) => model.id === activeEndpoint.active_model_id && model.enabled)
      || activeEndpoint.models.find((model) => model.enabled)
      || activeEndpoint.models[0];
    const activeTextProfile: TextModelConfig = {
      api_key: activeEndpoint.api_key,
      base_url: activeEndpoint.base_url,
      model_name: activeModel?.id || '',
      context_length_limit: activeModel?.context_length_limit || activeEndpoint.context_length_limit,
      concurrency_limit: activeEndpoint.concurrency_limit,
      request_mode: activeEndpoint.request_mode,
    };
    const textModelProfiles = {
      ...getCurrentTextModelProfiles(sourceState),
      [activeEndpoint.provider]: activeTextProfile,
    };
    const imageModelEndpoints = imageOverrides?.endpoints || sourceState.imageModelEndpoints;
    const requestedImageEndpointId = imageOverrides?.activeEndpointId || sourceState.activeImageModelEndpointId;
    const activeImageEndpoint = imageModelEndpoints.find((endpoint) => endpoint.id === requestedImageEndpointId)
      || imageModelEndpoints.find((endpoint) => endpoint.enabled)
      || imageModelEndpoints[0]
      || createImageEndpointFromTemplate(imageProviderTemplates[imageProviderTemplates.length - 1], 1);
    const activeImageProfile = imageProfileFromEndpoint(activeImageEndpoint);

    return {
      text_model_provider: activeEndpoint.provider,
      text_model_protocol: activeEndpoint.protocol,
      text_model_endpoints: textModelEndpoints,
      active_text_model_endpoint_id: activeEndpoint.id,
      text_model_profiles: textModelProfiles,
      api_key: activeTextProfile.api_key,
      base_url: activeTextProfile.base_url,
      model_name: activeTextProfile.model_name,
      context_length_limit: activeTextProfile.context_length_limit,
      concurrency_limit: activeTextProfile.concurrency_limit,
      request_mode: activeTextProfile.request_mode,
      image_model: activeImageProfile,
      image_model_endpoints: imageModelEndpoints,
      active_image_model_endpoint_id: activeImageEndpoint.id,
      ocr_model_endpoints: sourceState.ocrModelEndpoints,
      active_ocr_model_endpoint_id: sourceState.activeOcrModelEndpointId,
      ocr_parse_mode: sourceState.ocrParseMode,
      components: componentsFromState(sourceState.components),
      agent_mode_scenarios: sourceState.agentModeScenarios,
      update_channel: 'github',
      gpu_hardware_acceleration_enabled: sourceState.general.gpu_hardware_acceleration_enabled,
      gpu_hardware_acceleration_configured: sourceState.general.gpu_hardware_acceleration_configured,
      developer_mode: sourceState.general.developer_mode,
      developer_token_stats_auto_open: sourceState.general.developer_token_stats_auto_open,
    };
  };

  const checkForUpdates = async () => {
    if (updateStatus === 'checking' || updateStatus === 'downloading') {
      return;
    }

    try {
      setUpdateStatus('checking');
      setUpdatePercent(0);
      setUpdateError('');
      const result = await window.citichic?.checkUpdate();
      if (!result?.enabled) {
        setUpdateStatus('disabled');
        showToast('开发调试模式不执行自动更新', 'info');
        return;
      }
      if (result.failed) {
        const message = result.message || '检查更新失败';
        setUpdateStatus('error');
        setUpdateError(message);
        showToast(message, 'error');
        return;
      }
      if (!result.updateAvailable) {
        setUpdateStatus('idle');
        showToast('已是最新版本', 'success');
        return;
      }

      const version = result.version || updateVersion;
      setUpdateVersion(version);
      if (result.downloaded) {
        setUpdateStatus('downloaded');
        showUpdateReadyToast(showToast, version);
        return;
      }

      setUpdateStatus('idle');
      showToast('发现新版本，但更新包尚未下载完成，请稍后重试', 'info');
    } catch (error) {
      const message = error instanceof Error ? error.message : '检查更新失败';
      setUpdateStatus('error');
      setUpdateError(message);
      showToast(message, 'error');
    }
  };

  const installDownloadedUpdate = async () => {
    try {
      const result = await window.citichic?.quitAndInstall();
      if (result && !result.success) {
        showToast(result.message || '安装更新失败', 'error');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '安装更新失败';
      showToast(message, 'error');
    }
  };

  const updateImageEndpoint = (
    endpointId: string,
    partial: Partial<ImageModelEndpoint>,
    options: { resetStatus?: boolean; clearModels?: boolean } = {},
  ) => {
    commitSettingsState((prev) => {
      const imageModelEndpoints = prev.imageModelEndpoints.map((endpoint) => {
        if (endpoint.id !== endpointId) return endpoint;
        const nextEndpoint = { ...endpoint, ...partial };
        if (options.clearModels) {
          nextEndpoint.models = nextEndpoint.model_name ? [nextEndpoint.model_name] : [];
        }
        return options.resetStatus === false ? nextEndpoint : resetImageModelStatus(nextEndpoint);
      });
      const activeEndpoint = imageModelEndpoints.find((endpoint) => endpoint.id === prev.activeImageModelEndpointId && endpoint.enabled)
        || imageModelEndpoints.find((endpoint) => endpoint.enabled)
        || imageModelEndpoints.find((endpoint) => endpoint.id === prev.activeImageModelEndpointId)
        || imageModelEndpoints[0];
      return {
        ...prev,
        imageModelEndpoints,
        activeImageModelEndpointId: activeEndpoint.id,
        imageModel: imageEndpointToModel(activeEndpoint),
      };
    });
    if (options.resetStatus !== false) {
      setImageTestPreview((preview) => preview?.endpointId === endpointId ? null : preview);
    }
  };

  const addImageEndpoint = () => {
    const endpoint = createImageEndpointFromTemplate(
      imageProviderTemplates[imageProviderTemplates.length - 1],
      stateRef.current.imageModelEndpoints.length + 1,
    );
    commitSettingsState((prev) => ({
      ...prev,
      imageModelEndpoints: [...prev.imageModelEndpoints, endpoint],
    }));
    setSelectedImageEndpointId(endpoint.id);
    setShowImageApiKey(false);
    setImageTestPreview(null);
  };

  const duplicateImageEndpoint = () => {
    if (!selectedImageEndpoint) return;
    const endpoint: ImageModelEndpoint = {
      ...selectedImageEndpoint,
      id: createImageEndpointId(),
      name: `${selectedImageEndpoint.name} 副本`,
      api_key: '',
      models: [...selectedImageEndpoint.models],
      status: 'untested',
      tested_at: '',
      last_error: '',
    };
    commitSettingsState((prev) => ({
      ...prev,
      imageModelEndpoints: [...prev.imageModelEndpoints, endpoint],
    }));
    setSelectedImageEndpointId(endpoint.id);
    setShowImageApiKey(false);
    setImageTestPreview(null);
  };

  const deleteImageEndpoint = () => {
    if (!selectedImageEndpoint || stateRef.current.imageModelEndpoints.length <= 1) return;
    commitSettingsState((prev) => {
      const imageModelEndpoints = prev.imageModelEndpoints.filter((endpoint) => endpoint.id !== selectedImageEndpoint.id);
      const activeEndpoint = imageModelEndpoints.find((endpoint) => endpoint.id === prev.activeImageModelEndpointId)
        || imageModelEndpoints.find((endpoint) => endpoint.enabled)
        || imageModelEndpoints[0];
      setSelectedImageEndpointId(activeEndpoint.id);
      return {
        ...prev,
        imageModelEndpoints,
        activeImageModelEndpointId: activeEndpoint.id,
        imageModel: imageEndpointToModel(activeEndpoint),
      };
    });
    setShowImageApiKey(false);
    setImageTestPreview(null);
  };

  const applyImageProviderTemplate = (templateValue: string) => {
    if (!selectedImageEndpoint) return;
    const template = imageProviderTemplates.find((item) => item.value === templateValue);
    if (!template) return;
    updateImageEndpoint(selectedImageEndpoint.id, {
      provider: template.provider,
      protocol: template.protocol,
      base_url: template.baseUrl,
      model_name: template.model,
      models: template.model ? [template.model] : [],
      image_size: template.size,
      request_mode: template.requestMode,
    });
  };

  const saveClientConfig = async (config: ClientConfig) => {
    try {
      const result = await window.citichic?.config.save(config);
      showToast(result?.success ? '配置已保存' : result?.message || '配置保存失败', result?.success ? 'success' : 'error');
      if (result?.success) {
        setSavedConfig(config);
        onDeveloperModeChange?.(Boolean(config.developer_mode));
        trackConfigUsage({}, config);
      }
      return Boolean(result?.success);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '配置保存失败';
      showToast(errorMessage, 'error');
      return false;
    }
  };



  const handleTextEndpointChange = (endpoints: TextModelEndpoint[]) => {
    setState((prev) => {
      const nextEndpoints = endpoints.length ? endpoints : [createInitialTextModelEndpoint()];
      const activeEndpointId = nextEndpoints.some((endpoint) => endpoint.id === prev.activeTextModelEndpointId)
        ? prev.activeTextModelEndpointId
        : (nextEndpoints.find((endpoint) => endpoint.enabled) || nextEndpoints[0]).id;
      const activeEndpoint = nextEndpoints.find((endpoint) => endpoint.id === activeEndpointId) || nextEndpoints[0];
      const textModel = endpointToTextModel(activeEndpoint);
      return {
        ...prev,
        textModelEndpoints: nextEndpoints,
        activeTextModelEndpointId: activeEndpointId,
        textModel,
        textModelProfiles: {
          ...prev.textModelProfiles,
          [activeEndpoint.provider]: textProfileFromState(textModel),
        },
      };
    });
  };

  const activateTextEndpoint = async (endpointId: string) => {
    const endpoint = state.textModelEndpoints.find((item) => item.id === endpointId);
    if (!endpoint) return;
    if (!endpoint.enabled) {
      showToast('请先启用该配置档', 'info');
      return;
    }
    const activeModel = endpoint.models.find((model) => model.id === endpoint.active_model_id && model.enabled)
      || endpoint.models.find((model) => model.enabled);
    if (!endpoint.base_url.trim() || !endpoint.api_key.trim() || !activeModel?.id.trim()) {
      showToast('请先完整填写 Base URL、API Key，并选择一个已启用模型', 'info');
      return;
    }

    const config = createClientConfig({ activeEndpointId: endpointId });
    const saved = await saveClientConfig(config);
    if (!saved) return;

    const textModel = endpointToTextModel(endpoint);
    setState((prev) => ({
      ...prev,
      activeTextModelEndpointId: endpointId,
      textModel,
      textModelProfiles: {
        ...prev.textModelProfiles,
        [endpoint.provider]: textProfileFromState(textModel),
      },
    }));
    showToast(`已切换到“${endpoint.name}”`, 'success');
  };

  const saveTextConfig = async () => {
    await saveClientConfig(createClientConfig());
  };
  const updateDeveloperMode = (developerMode: boolean) => {
    setState((prev) => ({
      ...prev,
      general: { ...prev.general, developer_mode: developerMode },
    }));
    onDeveloperModeChange?.(developerMode);
  };

  const updateDeveloperTokenStatsAutoOpen = (autoOpen: boolean) => {
    setState((prev) => ({
      ...prev,
      general: { ...prev.general, developer_token_stats_auto_open: autoOpen },
    }));
  };

  const updateGpuHardwareAcceleration = (enabled: boolean) => {
    setState((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        gpu_hardware_acceleration_enabled: enabled,
        gpu_hardware_acceleration_configured: true,
      },
    }));
  };

  const updateAgentModeScenario = (key: keyof AgentModeScenariosConfig, enabled: boolean) => {
    setState((prev) => ({
      ...prev,
      agentModeScenarios: {
        ...prev.agentModeScenarios,
        [key]: enabled,
      },
    }));
  };

  const updateTextModelProvider = (provider: TextModelProvider) => {
    setTextModels([]);
    setState((prev) => ({
      ...prev,
      textModelProfiles: {
        ...prev.textModelProfiles,
        [prev.textModel.provider]: textProfileFromState(prev.textModel),
      },
      textModel: {
        provider,
        ...normalizeTextModelProfile(provider, prev.textModelProfiles[provider]),
      },
    }));
  };

  const updateTextModelConfig = (partial: Partial<Omit<SettingsPageState['textModel'], 'provider'>>, options: { clearModels?: boolean } = {}) => {
    if (options.clearModels) {
      setTextModels([]);
    }

    setState((prev) => ({
      ...prev,
      ...(() => {
        const textModel = { ...prev.textModel, ...partial };
        return {
          textModel,
          textModelProfiles: {
            ...prev.textModelProfiles,
            [prev.textModel.provider]: textProfileFromState(textModel),
          },
        };
      })(),
    }));
  };

  const openTextProviderApiKeyPage = async () => {
    const url = textProviderApiKeyUrls[state.textModel.provider];
    if (!url) {
      showToast('自定义服务商没有预置 API Key 获取页面', 'info');
      return;
    }

    try {
      const result = await window.citichic?.openExternal(url);
      if (result && !result.success) {
        showToast(result.message || '打开 API Key 获取页面失败', 'error');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : '打开 API Key 获取页面失败', 'error');
    }
  };

  const openImageProviderApiKeyPage = async (endpointId: string) => {
    const endpoint = state.imageModelEndpoints.find((item) => item.id === endpointId);
    const url = imageProviderTemplates.find((template) => template.provider === endpoint?.provider)?.apiKeyUrl;
    if (!url) {
      showToast('当前生图服务没有预置 API Key 获取页面', 'info');
      return;
    }

    try {
      const result = await window.citichic?.openExternal(url);
      if (result && !result.success) {
        showToast(result.message || '打开生图服务 API Key 获取页面失败', 'error');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : '打开生图服务 API Key 获取页面失败', 'error');
    }
  };

  const testTextConfig = async (endpointId = state.activeTextModelEndpointId) => {
    let restoreConfig: ClientConfig | null = null;
    try {
      setTestingTextModel(true);
      const currentConfig = createClientConfig();
      const config = createClientConfig({ activeEndpointId: endpointId });
      const result = await window.citichic?.config.save(config);
      if (!result?.success) {
        throw new Error(result?.message || '测试配置保存失败');
      }
      if (endpointId === state.activeTextModelEndpointId) {
        setSavedConfig(config);
      } else {
        restoreConfig = currentConfig;
      }
      const content = await window.citichic?.ai.chat({
        messages: [{ role: 'user', content: 'hi' }],
        temperature: 0,
        timeout_ms: 30000,
        timeout_message: '文本模型测试超时，请检查 Base URL、API Key 或模型名称',
        logTitle: '文本模型测试',
      });
      const reply = (content || '').trim();
      showToast(reply ? `测试成功：${reply.slice(0, 160)}` : '测试成功', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '测试失败', 'error');
    } finally {
      if (restoreConfig) {
        const restored = await window.citichic?.config.save(restoreConfig).catch(() => null);
        if (restored?.success) setSavedConfig(restoreConfig);
      }
      setTestingTextModel(false);
    }
  };

  const runAgentSelfCheck = async () => {
    if (agentSelfCheckStatus === 'checking') return;

    try {
      setAgentSelfCheckStatus('checking');
      setAgentSelfCheckResult(null);

      const config = createClientConfig();
      const saveResult = await window.citichic?.config.save(config);
      if (!saveResult?.success) {
        throw new Error(saveResult?.message || '保存当前文本模型配置失败，无法执行智能体自检');
      }
      setSavedConfig(config);
      onDeveloperModeChange?.(Boolean(config.developer_mode));

      const result = await window.citichic?.agent.selfCheck();
      if (!result) {
        throw new Error('智能体自检未返回结果');
      }

      setAgentSelfCheckResult(result);
      const nextStatus = result.success ? 'normal' : result.status === 'busy' ? 'busy' : 'error';
      setAgentSelfCheckStatus(nextStatus);
      showToast(
        result.success ? '智能体自检正常' : result.message || '智能体自检失败',
        result.success ? 'success' : result.status === 'busy' ? 'info' : 'error'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : '智能体自检失败';
      const failedResult: AgentSelfCheckResult = {
        success: false,
        status: 'error',
        message,
        checked_at: new Date().toISOString(),
        duration_ms: 0,
        log_dir: '',
        log_file: '',
        runtime_root: '',
        workspace_dir: '',
        output_file: '',
        output_path: '',
        opencode_binary_path: '',
        isolation_check: null,
        steps: [],
        error: { message },
        diagnostics: { message },
        detail_text: message,
      };
      setAgentSelfCheckResult(failedResult);
      setAgentSelfCheckStatus('error');
      showToast(message, 'error');
    }
  };

  const exportAgentSelfCheckReport = async () => {
    if (!agentSelfCheckResult || exportingAgentSelfCheckReport) return;

    try {
      setExportingAgentSelfCheckReport(true);
      const result = await window.citichic?.agent.exportSelfCheckReport(agentSelfCheckResult);
      if (!result) {
        throw new Error('导出智能体自检报告失败');
      }
      if (result.canceled) {
        showToast(result.message || '已取消导出', 'info');
        return;
      }
      if (!result.success) {
        throw new Error(result.message || '导出智能体自检报告失败');
      }
      showToast(result.message || '智能体自检报告已导出', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '导出智能体自检报告失败', 'error');
    } finally {
      setExportingAgentSelfCheckReport(false);
    }
  };

  const saveImageConfig = async () => {
    await saveClientConfig(createClientConfig());
  };

  const saveOcrConfig = async () => saveClientConfig(createClientConfig());

  const activateImageEndpoint = async (endpointId: string) => {
    const endpoint = state.imageModelEndpoints.find((item) => item.id === endpointId);
    if (!endpoint) return;
    if (!endpoint.enabled) {
      showToast('请先启用该生图配置', 'info');
      return;
    }
    if (!(endpoint.base_url || '').trim() || !endpoint.api_key.trim() || !endpoint.model_name.trim()) {
      showToast('请先完整填写 Base URL、API Key 和模型 ID', 'info');
      return;
    }

    const config = createClientConfig(undefined, { activeEndpointId: endpointId });
    const saved = await saveClientConfig(config);
    if (!saved) return;

    setState((prev) => ({
      ...prev,
      activeImageModelEndpointId: endpointId,
      imageModel: imageEndpointToModel(endpoint),
    }));
    showToast(`已切换到“${endpoint.name}”`, 'success');
  };

  const testImageConfig = async (endpointId: string) => {
    const requestState = stateRef.current;
    const endpoint = requestState.imageModelEndpoints.find((item) => item.id === endpointId);
    if (!endpoint) return;
    const requestSignature = getImageEndpointRequestSignature(endpoint, true);

    try {
      setTestingImageEndpointId(endpointId);
      const config = createClientConfig(undefined, { activeEndpointId: endpointId }, requestState);
      const result = await window.citichic?.ai.testImageModel(config);
      if (!result?.success) {
        throw new Error(result?.message || '生图模型测试失败');
      }
      const latestState = stateRef.current;
      const latestEndpoint = latestState.imageModelEndpoints.find((item) => item.id === endpointId);
      if (!latestEndpoint || getImageEndpointRequestSignature(latestEndpoint, true) !== requestSignature) {
        showToast('配置已在测试期间发生变化，本次结果未写入，请重新测试', 'info');
        return;
      }
      const testedEndpoint: ImageModelEndpoint = {
        ...latestEndpoint,
        status: 'available',
        tested_at: new Date().toISOString(),
        last_error: '',
      };
      const testedEndpoints = latestState.imageModelEndpoints.map((item) => item.id === endpointId ? testedEndpoint : item);
      const testedState: SettingsPageState = {
        ...latestState,
        imageModelEndpoints: testedEndpoints,
        imageModel: endpointId === latestState.activeImageModelEndpointId
          ? imageEndpointToModel(testedEndpoint)
          : latestState.imageModel,
      };
      stateRef.current = testedState;
      setState(testedState);
      const testedConfig = createClientConfig(undefined, {
        endpoints: testedEndpoints,
        activeEndpointId: testedState.activeImageModelEndpointId,
      }, testedState);
      const saveResult = await window.citichic?.config.save(testedConfig);
      if (!saveResult?.success) {
        throw new Error(saveResult?.message || '生图测试结果保存失败');
      }
      setSavedConfig(testedConfig);
      trackConfigUsage({}, testedConfig);
      const previewSrc = result?.image_url || (result?.image_data ? `data:${result.mime_type || 'image/png'};base64,${result.image_data}` : '');

      if (previewSrc) {
        setImageTestPreview({ endpointId, src: previewSrc, title: `${testedEndpoint.name || testedEndpoint.provider} 测试图片` });
      }

      showToast(result?.message || '生图模型测试成功', result?.success ? 'success' : 'error');
    } catch (error) {
      const message = error instanceof Error ? error.message : '生图模型测试失败';
      const latestState = stateRef.current;
      const latestEndpoint = latestState.imageModelEndpoints.find((item) => item.id === endpointId);
      if (!latestEndpoint || getImageEndpointRequestSignature(latestEndpoint, true) !== requestSignature) {
        showToast('配置已在测试期间发生变化，本次失败结果未写入，请重新测试', 'info');
        return;
      }
      const failedEndpoint: ImageModelEndpoint = {
        ...latestEndpoint,
        status: 'unavailable',
        tested_at: new Date().toISOString(),
        last_error: message,
      };
      const failedEndpoints = latestState.imageModelEndpoints.map((item) => item.id === endpointId ? failedEndpoint : item);
      const failedState: SettingsPageState = {
        ...latestState,
        imageModelEndpoints: failedEndpoints,
        imageModel: endpointId === latestState.activeImageModelEndpointId
          ? imageEndpointToModel(failedEndpoint)
          : latestState.imageModel,
      };
      stateRef.current = failedState;
      setState(failedState);
      const failedConfig = createClientConfig(undefined, {
        endpoints: failedEndpoints,
        activeEndpointId: failedState.activeImageModelEndpointId,
      }, failedState);
      const saveResult = await window.citichic?.config.save(failedConfig).catch(() => null);
      if (saveResult?.success) {
        setSavedConfig(failedConfig);
        trackConfigUsage({}, failedConfig);
      }
      showToast(message, 'error');
    } finally {
      setTestingImageEndpointId('');
    }
  };

  const saveComponentsConfig = async () => {
    await saveClientConfig(createClientConfig());
  };

  const openConfigFolder = async () => {
    try {
      await window.citichic?.config.openConfigFolder();
      showToast('已打开配置文件夹', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '打开配置文件夹失败', 'error');
    }
  };

  const fetchTextModels = async (endpointId: string) => {
    const endpoint = state.textModelEndpoints.find((item) => item.id === endpointId);
    if (!endpoint) return;

    try {
      setLoadingModels('text');
      const result = await window.citichic?.config.listModels(createClientConfig({ activeEndpointId: endpointId }));
      const fetchedIds = result?.models || [];
      if (result?.success && fetchedIds.length > 0) {
        setState((prev) => {
          const target = prev.textModelEndpoints.find((item) => item.id === endpointId);
          if (!target) return prev;
          const existingIds = new Set(target.models.map((model) => model.id));
          const models = [
            ...target.models,
            ...fetchedIds
              .filter((modelId) => !existingIds.has(modelId))
              .map((modelId) => ({ id: modelId, name: modelId, enabled: true })),
          ];
          const activeModel = models.find((model) => model.id === target.active_model_id && model.enabled)
            || models.find((model) => model.enabled)
            || models[0];
          const updatedEndpoint = { ...target, models, active_model_id: activeModel?.id || '' };
          const textModelEndpoints = prev.textModelEndpoints.map((item) => item.id === endpointId ? updatedEndpoint : item);
          if (endpointId !== prev.activeTextModelEndpointId) {
            return { ...prev, textModelEndpoints };
          }
          const textModel = endpointToTextModel(updatedEndpoint);
          return {
            ...prev,
            textModelEndpoints,
            textModel,
            textModelProfiles: {
              ...prev.textModelProfiles,
              [updatedEndpoint.provider]: textProfileFromState(textModel),
            },
          };
        });
      }
      if (result?.success) {
        showToast(result?.message || `获取到 ${fetchedIds.length} 个文本模型`, 'success');
      } else {
        showToast(result?.message || '获取模型列表失败', 'error');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : '获取文本模型失败', 'error');
    } finally {
      setLoadingModels(null);
    }
  };

  const fetchImageModels = async (endpointId: string) => {
    const requestState = stateRef.current;
    const endpoint = requestState.imageModelEndpoints.find((item) => item.id === endpointId);
    if (!endpoint) return;
    const requestSignature = getImageEndpointRequestSignature(endpoint);

    try {
      setLoadingModels('image');
      if (!endpoint.api_key.trim()) {
        showToast(`请先填写“${endpoint.name}”的 API Key`, 'info');
        return;
      }
      if (!(endpoint.base_url || '').trim()) {
        showToast(`请先填写“${endpoint.name}”的 Base URL`, 'info');
        return;
      }

      const config = createClientConfig(undefined, { activeEndpointId: endpointId }, requestState);
      const result = await window.citichic?.config.listModels({
        ...config,
        model_list_scope: 'image',
        image_model: imageProfileFromEndpoint(endpoint),
      });
      const fetchedModels = result?.models || [];
      if (!result?.success) {
        showToast(result?.message || `获取“${endpoint.name}”模型失败`, 'error');
        return;
      }

      const latestState = stateRef.current;
      const latestEndpoint = latestState.imageModelEndpoints.find((item) => item.id === endpointId);
      if (!latestEndpoint || getImageEndpointRequestSignature(latestEndpoint) !== requestSignature) {
        showToast('配置已在拉取期间发生变化，本次模型列表未写入，请重新拉取', 'info');
        return;
      }
      const models = [...new Set([...latestEndpoint.models, ...fetchedModels].map((model) => model.trim()).filter(Boolean))];
      const updatedEndpoint = resetImageModelStatus({
        ...latestEndpoint,
        models,
        model_name: models.includes(latestEndpoint.model_name) ? latestEndpoint.model_name : (models[0] || latestEndpoint.model_name),
      });
      const updatedEndpoints = latestState.imageModelEndpoints.map((item) => item.id === endpointId ? updatedEndpoint : item);
      const updatedState: SettingsPageState = {
        ...latestState,
        imageModelEndpoints: updatedEndpoints,
        imageModel: endpointId === latestState.activeImageModelEndpointId
          ? imageEndpointToModel(updatedEndpoint)
          : latestState.imageModel,
      };
      stateRef.current = updatedState;
      setState(updatedState);
      const updatedConfig = createClientConfig(undefined, {
        endpoints: updatedEndpoints,
        activeEndpointId: updatedState.activeImageModelEndpointId,
      }, updatedState);
      const saveResult = await window.citichic?.config.save(updatedConfig);
      if (!saveResult?.success) {
        throw new Error(saveResult?.message || '生图模型列表保存失败');
      }
      setSavedConfig(updatedConfig);
      trackConfigUsage({}, updatedConfig);
      showToast(result.message || `获取到 ${fetchedModels.length} 个模型`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '获取生图模型失败', 'error');
    } finally {
      setLoadingModels(null);
    }
  };

  const isActiveTabDirty = () => {
    if (!savedConfig) {
      return false;
    }

    if (activeTab === 'text-model') {
      return JSON.stringify({
        activeEndpointId: state.activeTextModelEndpointId,
        endpoints: state.textModelEndpoints,
      }) !== JSON.stringify({
        activeEndpointId: savedConfig.active_text_model_endpoint_id,
        endpoints: savedConfig.text_model_endpoints,
      });
    }

    if (activeTab === 'general') {
      return JSON.stringify({
        developer_mode: Boolean(state.general.developer_mode),
        developer_token_stats_auto_open: Boolean(state.general.developer_token_stats_auto_open),
        gpu_hardware_acceleration_enabled: Boolean(state.general.gpu_hardware_acceleration_enabled),
        gpu_hardware_acceleration_configured: Boolean(state.general.gpu_hardware_acceleration_configured),
      }) !== JSON.stringify({
        developer_mode: Boolean(savedConfig.developer_mode),
        developer_token_stats_auto_open: Boolean(savedConfig.developer_token_stats_auto_open),
        gpu_hardware_acceleration_enabled: Boolean(savedConfig.gpu_hardware_acceleration_enabled),
        gpu_hardware_acceleration_configured: Boolean(savedConfig.gpu_hardware_acceleration_configured),
      });
    }

    if (activeTab === 'image-model') {
      return JSON.stringify({
        activeEndpointId: state.activeImageModelEndpointId,
        endpoints: state.imageModelEndpoints,
      }) !== JSON.stringify({
        activeEndpointId: savedConfig.active_image_model_endpoint_id,
        endpoints: savedConfig.image_model_endpoints,
      });
    }

    if (activeTab === 'ocr-model') {
      return JSON.stringify({
        activeEndpointId: state.activeOcrModelEndpointId,
        endpoints: state.ocrModelEndpoints,
        parseMode: state.ocrParseMode,
      }) !== JSON.stringify({
        activeEndpointId: savedConfig.active_ocr_model_endpoint_id,
        endpoints: savedConfig.ocr_model_endpoints || [],
        parseMode: savedConfig.ocr_parse_mode || 'auto',
      });
    }

    if (activeTab === 'components') {
      return JSON.stringify(componentsFromState(state.components)) !== JSON.stringify(normalizeComponentsState(savedConfig.components));
    }

    if (activeTab === 'agent') {
      return JSON.stringify(state.agentModeScenarios) !== JSON.stringify(normalizeAgentModeScenarios(savedConfig.agent_mode_scenarios));
    }

    return false;
  };

  const openDeveloperTokenStatsWindow = async () => {
    const nextConfig = createClientConfig();
    if (!nextConfig.developer_mode) {
      showToast('请先开启开发者模式', 'info');
      return;
    }

    if (!savedConfig?.developer_mode || isActiveTabDirty()) {
      const saved = await saveClientConfig(nextConfig);
      if (!saved) {
        return;
      }
    }

    try {
      const result = await window.citichic?.developerTokenStats.openWindow();
      showToast(result?.success ? '已打开 Token 统计小窗' : '打开 Token 统计小窗失败', result?.success ? 'success' : 'error');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '打开 Token 统计小窗失败', 'error');
    }
  };

  const saveActiveTabConfig = async () => {
    if (activeTab === 'general') {
      const nextConfig = createClientConfig();
      const previousGpuEnabled = Boolean(savedConfig?.gpu_hardware_acceleration_enabled);
      const nextGpuEnabled = Boolean(state.general.gpu_hardware_acceleration_enabled);

      if (!previousGpuEnabled && nextGpuEnabled) {
        const saved = await saveClientConfig({
          ...nextConfig,
          gpu_hardware_acceleration_enabled: false,
          gpu_hardware_acceleration_configured: true,
        });
        if (saved) {
          try {
            const result = await window.citichic?.startGpuHardwareAccelerationTrial();
            if (!result?.success) {
              throw new Error('GPU 硬件加速试启用失败');
            }
            showToast('即将重启试用 GPU 硬件加速', 'info');
          } catch (error) {
            setState((prev) => ({
              ...prev,
              general: {
                ...prev.general,
                gpu_hardware_acceleration_enabled: false,
                gpu_hardware_acceleration_configured: true,
              },
            }));
            const message = error instanceof Error ? error.message : 'GPU 硬件加速试启用失败';
            showToast(`${message}，已保持关闭，请稍后重试。`, 'error');
          }
        }
        return;
      }

      const saved = await saveClientConfig(nextConfig);
      if (saved && previousGpuEnabled !== nextGpuEnabled) {
        showToast(nextGpuEnabled ? 'GPU 硬件加速将在重启后启用' : 'GPU 硬件加速将在重启后关闭', 'info');
      }
      return;
    }
    if (activeTab === 'text-model') {
      await saveTextConfig();
      return;
    }
    if (activeTab === 'image-model') {
      await saveImageConfig();
      return;
    }
    if (activeTab === 'ocr-model') {
      await saveOcrConfig();
      return;
    }
    if (activeTab === 'components') {
      await saveComponentsConfig();
      return;
    }
    if (activeTab === 'agent') {
      await saveClientConfig(createClientConfig());
    }
  };

  const canSaveActiveTab = activeTab === 'general' || activeTab === 'text-model' || activeTab === 'image-model' || activeTab === 'ocr-model' || activeTab === 'components' || activeTab === 'agent';
  const activeTabDirty = isActiveTabDirty();
  const currentTextProviderDefault = textProviderDefaults[state.textModel.provider];
  const imageModelStatus: ImageModelStatus = selectedImageEndpoint?.status || 'untested';
  const currentImageStatus = imageStatusMeta[imageModelStatus];
  const currentAgentSelfCheckStatus = agentSelfCheckStatusMeta[agentSelfCheckStatus];
  const imageTestTime = formatImageTestTime(selectedImageEndpoint?.tested_at);
  const settingsToolbarGroups: FloatingToolbarGroup[] = canSaveActiveTab
    ? [
        {
          id: 'settings-save-state',
          actions: [
            {
              id: 'save-state',
              label: activeTabDirty ? '未保存' : '已保存',
              variant: 'ghost',
              disabled: true,
              onClick: () => undefined,
            },
          ],
        },
        {
          id: 'settings-save-action',
          actions: [
            {
              id: 'save',
              label: '保存',
              variant: 'primary',
              disabled: !activeTabDirty,
              tooltip: activeTabDirty ? '保存当前设置' : '当前设置已保存',
              onClick: saveActiveTabConfig,
            },
          ],
        },
      ]
    : [];

  const updateBusy = updateStatus === 'checking' || updateStatus === 'downloading';
  const updateStatusText = (() => {
    if (updateStatus === 'checking') return '正在检查更新...';
    if (updateStatus === 'downloading') return `正在下载 ${updatePercent}%`;
    if (updateStatus === 'downloaded') return updateVersion ? `新版本 ${updateVersion} 已准备好` : '更新已准备好';
    if (updateStatus === 'error') return `更新失败：${updateError || '未知错误'}`;
    if (updateStatus === 'disabled') return '开发调试模式不执行自动更新';
    return '启动后自动检查，每 30 分钟轮询';
  })();
  const licenseSourceLabel = getLicenseSourceLabel(licenseStatus);

  return (
    <div className="settings-page">
      <div className="settings-page-scroll">
        <div className="settings-tab-shell" role="tablist" aria-label="设置分类">
          {settingsTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`settings-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              role="tab"
              aria-selected={activeTab === tab.id}
            >
              {tab.label}
            </button>
          ))}
        </div>

      {activeTab === 'general' && (
        <section className="settings-page-section">
          <div className="settings-section-title">
            <span />
            <strong>通用</strong>
          </div>
          <div className="settings-list">
            <div className="settings-row">
              <div className="settings-row-copy">
                <strong>显示语言</strong>
                <span>简体中文（当前版本暂不支持多语言切换）</span>
              </div>
              <span className="yb-badge">即将推出</span>
            </div>
            <div className="settings-row">
              <div className="settings-row-copy">
                <strong>应用主题</strong>
                <span>跟随系统（深色/浅色主题切换即将推出）</span>
              </div>
              <span className="yb-badge">即将推出</span>
            </div>
            <div className="settings-row">
              <div className="settings-row-copy">
                <strong>侧边栏布局</strong>
                <span>经典布局（紧凑布局即将推出）</span>
              </div>
              <span className="yb-badge">即将推出</span>
            </div>
            <div className="settings-row">
              <div className="settings-row-copy">
                <strong>自动更新渠道</strong>
                <span>GitHub Release（固定渠道）</span>
              </div>
              <span className="yb-badge">GitHub</span>
            </div>
            <label className="settings-row">
              <div className="settings-row-copy">
                <strong>GPU 硬件加速</strong>
                <span>启用后界面可能更流畅；极少数电脑启用后会闪退，关闭后兼容性更好。修改后需重启生效。</span>
              </div>
              <span className="yb-switch-control">
                <input
                  type="checkbox"
                  checked={state.general.gpu_hardware_acceleration_enabled}
                  onChange={(event) => updateGpuHardwareAcceleration(event.target.checked)}
                />
                <span className="yb-switch-track" aria-hidden="true">
                  <span className="yb-switch-thumb" />
                </span>
              </span>
            </label>
            <label className="settings-row">
              <div className="settings-row-copy">
                <strong>开发者模式</strong>
                <span>会打乱既有工作流，生成大量日志占用磁盘空间，<strong>非专业人士请勿开启</strong></span>
              </div>
              <span className="yb-switch-control">
                <input
                  type="checkbox"
                  checked={state.general.developer_mode}
                  onChange={(event) => updateDeveloperMode(event.target.checked)}
                />
                <span className="yb-switch-track" aria-hidden="true">
                  <span className="yb-switch-thumb" />
                </span>
              </span>
            </label>
            {state.general.developer_mode && (
              <>
                <label className="settings-row">
                  <div className="settings-row-copy">
                    <strong>默认打开 Token 统计小窗</strong>
                    <span>开启后，应用下次启动时自动打开开发者 Token 统计悬浮窗</span>
                  </div>
                  <span className="yb-switch-control">
                    <input
                      type="checkbox"
                      checked={state.general.developer_token_stats_auto_open}
                      onChange={(event) => updateDeveloperTokenStatsAutoOpen(event.target.checked)}
                    />
                    <span className="yb-switch-track" aria-hidden="true">
                      <span className="yb-switch-thumb" />
                    </span>
                  </span>
                </label>
                <div className="settings-row">
                  <div className="settings-row-copy">
                    <strong>Token 统计小窗</strong>
                    <span>半透明悬浮展示文本模型输入、输出、总量、缓存命中和请求次数</span>
                  </div>
                  <div className="settings-action-cell">
                    <button type="button" className="inline-action" onClick={openDeveloperTokenStatsWindow}>
                      打开 Token 统计小窗
                    </button>
                  </div>
                </div>
                <div className="settings-row">
                  <div className="settings-row-copy">
                    <strong>配置文件夹</strong>
                    <span>打开本机配置、工作区缓存和开发者日志所在目录</span>
                  </div>
                  <div className="settings-action-cell">
                    <button type="button" className="inline-action" onClick={openConfigFolder}>
                      打开配置文件夹
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {activeTab === 'text-model' && (
        <TextModelSwitchPanel
          endpoints={state.textModelEndpoints}
          activeEndpointId={state.activeTextModelEndpointId}
          loadingModels={loadingModels === 'text'}
          testing={testingTextModel}
          onChange={handleTextEndpointChange}
          onActivate={activateTextEndpoint}
          onFetchModels={fetchTextModels}
          onTest={testTextConfig}
          onSave={saveTextConfig}
        />
      )}

      {activeTab === 'image-model' && (
        selectedImageEndpoint && (
          <div className="model-switch-shell">
            <aside className="model-switch-sidebar">
              <div className="model-switch-sidebar-head">
                <div>
                  <strong>生图 API 配置</strong>
                  <span>{state.imageModelEndpoints.length} 个本地配置</span>
                </div>
                <button type="button" className="model-icon-button" title="新增生图配置" onClick={addImageEndpoint}>+</button>
              </div>
              <input
                className="model-switch-search"
                value={imageEndpointQuery}
                onChange={(event) => setImageEndpointQuery(event.target.value)}
                placeholder="搜索名称、厂商或地址"
              />
              <div className="model-switch-list">
                {filteredImageEndpoints.map((endpoint) => (
                  <button
                    type="button"
                    key={endpoint.id}
                    className={`model-switch-item ${endpoint.id === selectedImageEndpoint.id ? 'is-selected' : ''}`}
                    onClick={() => {
                      setSelectedImageEndpointId(endpoint.id);
                      setShowImageApiKey(false);
                    }}
                  >
                    <span className={`model-switch-health ${endpoint.enabled && endpoint.status === 'available' ? 'is-ready' : ''}`} />
                    <span className="model-switch-item-copy">
                      <strong>{endpoint.name}</strong>
                      <small>{endpoint.model_name || '未选择模型'}</small>
                    </span>
                    {endpoint.id === state.activeImageModelEndpointId && <em>当前</em>}
                  </button>
                ))}
              </div>
              <p className="model-switch-local-note">每位使用者自行填写服务地址和密钥。配置仅保存在本机，不会写入安装包或共享给其他用户。</p>
            </aside>

            <section className="model-switch-editor">
              <header className="model-switch-editor-head">
                <div>
                  <span className="model-switch-kicker">当前编辑</span>
                  <input
                    className="model-switch-title-input"
                    value={selectedImageEndpoint.name}
                    onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { name: event.target.value }, { resetStatus: false })}
                    aria-label="生图配置名称"
                  />
                  <p>
                    {imageProtocolOptions.find((option) => option.value === selectedImageEndpoint.protocol)?.label || selectedImageEndpoint.protocol}
                    {' · '}
                    {selectedImageEndpoint.models.length} 个候选模型
                  </p>
                </div>
                <div className="model-switch-actions">
                  <button type="button" onClick={duplicateImageEndpoint}>复制</button>
                  <button type="button" onClick={deleteImageEndpoint} disabled={state.imageModelEndpoints.length <= 1}>删除</button>
                  <button
                    type="button"
                    onClick={() => { void testImageConfig(selectedImageEndpoint.id); }}
                    disabled={Boolean(testingImageEndpointId)}
                  >
                    {testingImageEndpointId === selectedImageEndpoint.id ? '测试中' : '测试连接'}
                  </button>
                  <button
                    type="button"
                    className="is-primary"
                    onClick={() => { void activateImageEndpoint(selectedImageEndpoint.id); }}
                    disabled={selectedImageEndpoint.id === state.activeImageModelEndpointId || !selectedImageEndpoint.enabled}
                  >
                    设为当前
                  </button>
                </div>
              </header>

              <div className="model-switch-statusbar">
                <span><i className={selectedImageEndpoint.enabled ? 'is-on' : ''} />{selectedImageEndpoint.enabled ? '配置已启用' : '配置已停用'}</span>
                <span>{selectedImageEndpoint.base_url || '尚未填写 Base URL'}</span>
                <label>
                  <input
                    type="checkbox"
                    checked={selectedImageEndpoint.enabled}
                    onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { enabled: event.target.checked }, { resetStatus: false })}
                  />
                  启用
                </label>
              </div>

              <div className={`image-model-status is-${imageModelStatus}`}>
                <div>
                  <strong>接口状态：{currentImageStatus.label}</strong>
                  <span>{currentImageStatus.description}</span>
                  {imageTestTime && <small>最近测试：{imageTestTime}</small>}
                  {imageModelStatus === 'unavailable' && selectedImageEndpoint.last_error && <small>失败原因：{selectedImageEndpoint.last_error}</small>}
                </div>
                <em>{currentImageStatus.label}</em>
              </div>

              <div className="model-switch-form-grid">
                <label>
                  <span>厂商模板</span>
                  <select
                    value=""
                    onChange={(event) => {
                      if (event.target.value) applyImageProviderTemplate(event.target.value);
                    }}
                  >
                    <option value="">选择后仅预填字段</option>
                    {imageProviderTemplates.map((template) => <option key={template.value} value={template.value}>{template.label}</option>)}
                  </select>
                </label>
                <label>
                  <span>请求协议</span>
                  <select
                    value={selectedImageEndpoint.protocol}
                    onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { protocol: event.target.value as ImageModelProtocol })}
                  >
                    {imageProtocolOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
                <label>
                  <span>服务商标识</span>
                  <input
                    value={selectedImageEndpoint.provider}
                    onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { provider: event.target.value as ImageModelProvider })}
                    placeholder="任意自定义名称"
                  />
                </label>
                <label>
                  <span>图片尺寸</span>
                  <input
                    value={selectedImageEndpoint.image_size}
                    list="recommended-image-sizes"
                    onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { image_size: event.target.value })}
                    placeholder="例如 1024x1024 或 2K"
                  />
                  <datalist id="recommended-image-sizes">
                    {recommendedImageSizes.map((size) => <option key={size} value={size} />)}
                  </datalist>
                </label>
                <label className="is-wide">
                  <span>Base URL</span>
                  <input
                    value={selectedImageEndpoint.base_url || ''}
                    onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { base_url: event.target.value })}
                    placeholder="https://api.example.com/v1"
                  />
                </label>
                <label className="is-wide">
                  <span>API Key</span>
                  <div className="model-switch-secret-control">
                    <input
                      type={showImageApiKey ? 'text' : 'password'}
                      value={selectedImageEndpoint.api_key}
                      onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { api_key: event.target.value })}
                      placeholder="由当前使用者自行填写"
                      autoComplete="off"
                    />
                    <button type="button" onClick={() => setShowImageApiKey((value) => !value)}>{showImageApiKey ? '隐藏' : '显示'}</button>
                    <button type="button" onClick={() => { void openImageProviderApiKeyPage(selectedImageEndpoint.id); }}>获取</button>
                  </div>
                </label>
                <label className="is-wide">
                  <span>当前模型 ID</span>
                  <input
                    value={selectedImageEndpoint.model_name}
                    list={`image-models-${selectedImageEndpoint.id}`}
                    onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { model_name: event.target.value })}
                    placeholder="自由填写支持生图的模型 ID"
                  />
                  <datalist id={`image-models-${selectedImageEndpoint.id}`}>
                    {selectedImageEndpoint.models.map((model) => <option key={model} value={model} />)}
                  </datalist>
                </label>
                <label>
                  <span>请求方式</span>
                  <select
                    value={selectedImageEndpoint.request_mode}
                    onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { request_mode: event.target.value as AiRequestMode })}
                  >
                    {aiRequestModeOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
                  </select>
                </label>
                <label>
                  <span>并发上限</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={selectedImageEndpoint.concurrency_limit}
                    onChange={(event) => updateImageEndpoint(selectedImageEndpoint.id, { concurrency_limit: normalizeImageConcurrencyLimit(event.target.value) })}
                  />
                </label>
              </div>

              <div className="model-switch-models">
                <div className="model-switch-models-head">
                  <div>
                    <strong>模型候选列表</strong>
                    <span>可从兼容接口拉取，也可手动维护；选择后会写入当前模型 ID。</span>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => { void fetchImageModels(selectedImageEndpoint.id); }}
                      disabled={loadingModels === 'image'}
                    >
                      {loadingModels === 'image' ? '拉取中' : '从接口拉取'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateImageEndpoint(
                        selectedImageEndpoint.id,
                        { models: [...selectedImageEndpoint.models, `new-image-model-${selectedImageEndpoint.models.length + 1}`] },
                      )}
                    >
                      添加模型
                    </button>
                  </div>
                </div>
                <div className="model-switch-model-table">
                  <div className="model-switch-model-row is-head"><span>当前</span><span>模型 ID</span><span>类型</span><span>状态</span><span /></div>
                  {selectedImageEndpoint.models.length === 0 && <p className="model-switch-empty">尚未添加模型，可手动添加或从接口拉取。</p>}
                  {selectedImageEndpoint.models.map((model, index) => (
                    <div className="model-switch-model-row" key={`${selectedImageEndpoint.id}-${index}`}>
                      <input
                        type="radio"
                        name={`active-image-model-${selectedImageEndpoint.id}`}
                        checked={model === selectedImageEndpoint.model_name}
                        onChange={() => updateImageEndpoint(selectedImageEndpoint.id, { model_name: model })}
                      />
                      <input
                        value={model}
                        onChange={(event) => {
                          const models = selectedImageEndpoint.models.map((item, itemIndex) => itemIndex === index ? event.target.value : item);
                          updateImageEndpoint(selectedImageEndpoint.id, {
                            models,
                            model_name: model === selectedImageEndpoint.model_name ? event.target.value : selectedImageEndpoint.model_name,
                          });
                        }}
                        placeholder="model-id"
                      />
                      <span>候选模型</span>
                      <span>{model === selectedImageEndpoint.model_name ? '使用中' : '可选'}</span>
                      <button
                        type="button"
                        title="删除模型"
                        onClick={() => {
                          const models = selectedImageEndpoint.models.filter((_, itemIndex) => itemIndex !== index);
                          updateImageEndpoint(selectedImageEndpoint.id, {
                            models,
                            model_name: model === selectedImageEndpoint.model_name ? (models[0] || '') : selectedImageEndpoint.model_name,
                          });
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {imageTestPreview?.endpointId === selectedImageEndpoint.id && (
                <div className="image-test-preview">
                  <div>
                    <strong>{imageTestPreview.title}</strong>
                    <span>用于确认当前生图配置可用</span>
                  </div>
                  <img src={imageTestPreview.src} alt="生图模型测试结果" />
                </div>
              )}

              <footer className="model-switch-footer">
                <span>供应商模板只负责预填，不限制服务商、地址、模型 ID 或图片尺寸；请求体由所选协议决定。</span>
                <button type="button" className="is-primary" onClick={() => { void saveImageConfig(); }}>保存配置</button>
              </footer>
            </section>
          </div>
        )
      )}



      {activeTab === 'ocr-model' && (
        <OcrConfigPage
          endpoints={state.ocrModelEndpoints}
          activeEndpointId={state.activeOcrModelEndpointId}
          parseMode={state.ocrParseMode}
          dirty={activeTabDirty}
          onChange={(next) => setState((prev) => ({
            ...prev,
            ocrModelEndpoints: next.endpoints,
            activeOcrModelEndpointId: next.activeEndpointId,
            ocrParseMode: next.parseMode,
          }))}
          onSaveAll={saveOcrConfig}
          onReload={loadTextConfig}
        />
      )}

      {activeTab === 'components' && (
        <section className="settings-page-section">
          <div className="settings-section-title">
            <span />
            <strong>组件设置</strong>
          </div>

          <div className="settings-section-title">
            <span />
            <strong>文件解析</strong>
          </div>
          <div className="settings-list">
            <label className="settings-row">
              <div className="settings-row-copy">
                <strong>文件解析方式</strong>
                <span>
                  优先使用本地解析，复杂扫描件可尝试 MinerU 精准解析 API
                  <DetailHelpLink title="文件解析方式说明" label="查看介绍">
                    <div className="parser-help-dialog">
                      <p className="parser-help-note">
                        招标文件大多数是 Word 或 Word 导出的带文字层 PDF，本地解析可以适应 95% 以上的情况；如果解析失败，再尝试 MinerU 精准解析 API。
                      </p>
                      <div className="parser-help-table-wrap">
                        <table className="parser-help-table">
                          <thead>
                            <tr>
                              <th scope="col">对比项</th>
                              {parserOptions.map((option) => (
                                <th scope="col" className={`parser-help-col-${option.tone}`} key={option.title}>
                                  <strong>{option.title}</strong>
                                  <span>{option.badge}</span>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <th scope="row">说明</th>
                              {parserOptions.map((option) => (
                                <td key={`${option.title}-summary`}>{option.summary}</td>
                              ))}
                            </tr>
                            {parserOptions[0].items.map(([label], rowIndex) => (
                              <tr key={label}>
                                <th scope="row">{label}</th>
                                {parserOptions.map((option) => (
                                  <td key={`${option.title}-${label}`}>{option.items[rowIndex][1]}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </DetailHelpLink>
                </span>
              </div>
              <select
                value={state.components.file_parser.provider}
                onChange={(event) => setState((prev) => ({
                  ...prev,
                  components: {
                    ...prev.components,
                    file_parser: {
                      ...prev.components.file_parser,
                      provider: event.target.value as FileParserProvider,
                    },
                  },
                }))}
              >
                {fileParserProviders.map((provider) => (
                  <option value={provider.value} key={provider.value}>{provider.label}</option>
                ))}
              </select>
            </label>
            {state.components.file_parser.provider === 'mineru-accurate-api' && (
              <label className="settings-row">
                <div className="settings-row-copy">
                  <strong>MinerU Token</strong>
                  <span>仅精准解析 API 需要 Token；轻量解析和本地解析无需填写</span>
                </div>
                <input
                  type="password"
                  value={state.components.file_parser.mineru_token || ''}
                  placeholder="请输入 MinerU Token"
                  onChange={(event) => setState((prev) => ({
                    ...prev,
                    components: {
                      ...prev.components,
                      file_parser: {
                        ...prev.components.file_parser,
                        mineru_token: event.target.value,
                      },
                    },
                  }))}
                />
              </label>
            )}
          </div>

          <div className="settings-section-title" style={{ marginTop: 28 }}>
            <span />
            <strong>本地转图组件</strong>
          </div>
          <div className="settings-list">
            <label className="settings-row">
              <div className="settings-row-copy">
                <strong>Mermaid 转换并发量</strong>
                <span>同时本地渲染 Mermaid 图的最大任务数，默认 5</span>
              </div>
              <input
                type="number"
                min={MIN_COMPONENT_CONCURRENCY_LIMIT}
                max={MAX_COMPONENT_CONCURRENCY_LIMIT}
                value={state.components.mermaid_concurrency_limit}
                onChange={(event) => setState((prev) => ({
                  ...prev,
                  components: {
                    ...prev.components,
                    mermaid_concurrency_limit: parseComponentConcurrencyLimitInput(event.target.value),
                  },
                }))}
              />
            </label>
            <label className="settings-row">
              <div className="settings-row-copy">
                <strong>HTML 转换并发量</strong>
                <span>同时本地截取 HTML 配图的最大任务数，默认 5</span>
              </div>
              <input
                type="number"
                min={MIN_COMPONENT_CONCURRENCY_LIMIT}
                max={MAX_COMPONENT_CONCURRENCY_LIMIT}
                value={state.components.html_concurrency_limit}
                onChange={(event) => setState((prev) => ({
                  ...prev,
                  components: {
                    ...prev.components,
                    html_concurrency_limit: parseComponentConcurrencyLimitInput(event.target.value),
                  },
                }))}
              />
            </label>
          </div>
        </section>
      )}

      {activeTab === 'agent' && (
        <section className="settings-page-section">
          <div className="settings-section-title">
            <span />
            <strong>智能体配置</strong>
          </div>
          <div className={`agent-self-check-status is-${agentSelfCheckStatus}`}>
            <div>
              <strong>智能体自检</strong>
              <span>{currentAgentSelfCheckStatus.description}</span>
            </div>
            <em>{currentAgentSelfCheckStatus.label}</em>
          </div>
          <div className="settings-list">
            <div className="settings-row">
              <div className="settings-row-copy">
                <strong>自检</strong>
                <span>先检查 OpenCode 逻辑隔离，再执行极简智能体任务，检测 Server、AI proxy、已集成命令工具、当前文本模型和输出文件校验链路。每次自检前会清空上一轮自检日志。</span>
              </div>
              <div className="settings-action-cell">
                <button type="button" className="inline-action" onClick={runAgentSelfCheck} disabled={agentSelfCheckStatus === 'checking'}>
                  {agentSelfCheckStatus === 'checking' && <span className="inline-spinner" aria-hidden="true" />}
                  {agentSelfCheckStatus === 'checking' ? '自检中' : '自检'}
                </button>
              </div>
            </div>
          </div>
          <div className="settings-section-title">
            <span />
            <strong>在以下场景启用智能体模式</strong>
          </div>
          <div className="settings-list">
            <label className="settings-row">
              <div className="settings-row-copy">
                <strong>已有方案扩写-旧目录提取</strong>
                <span>开启后，已有方案扩写会把原方案交给智能体完成旧目录提取和补漏；关闭后使用原有分段提取流程。</span>
              </div>
              <span className="yb-switch-control">
                <input
                  type="checkbox"
                  checked={state.agentModeScenarios.existing_plan_expansion_original_outline_extraction}
                  onChange={(event) => updateAgentModeScenario('existing_plan_expansion_original_outline_extraction', event.target.checked)}
                />
                <span className="yb-switch-track" aria-hidden="true">
                  <span className="yb-switch-thumb" />
                </span>
              </span>
            </label>
          </div>
          {agentSelfCheckResult && (
            <div className={`agent-self-check-result is-${agentSelfCheckResult.success ? 'normal' : agentSelfCheckResult.status === 'busy' ? 'busy' : 'error'}`}>
              <div className="agent-self-check-result-head">
                <div>
                  <strong>{agentSelfCheckResult.success ? '自检通过' : agentSelfCheckResult.status === 'busy' ? '自检跳过' : '自检失败'}</strong>
                  <span>{agentSelfCheckResult.message}</span>
                </div>
                <div className="agent-self-check-result-actions">
                  <small>{agentSelfCheckResult.duration_ms ? `${Math.round(agentSelfCheckResult.duration_ms / 1000)} 秒` : agentSelfCheckResult.checked_at}</small>
                  <button type="button" className="inline-action" onClick={exportAgentSelfCheckReport} disabled={exportingAgentSelfCheckReport}>
                    {exportingAgentSelfCheckReport && <span className="inline-spinner" aria-hidden="true" />}
                    {exportingAgentSelfCheckReport ? '导出中' : '导出报告'}
                  </button>
                </div>
              </div>
              {agentSelfCheckResult.steps.length > 0 && (
                <div className="agent-self-check-steps">
                  {agentSelfCheckResult.steps.map((step) => (
                    <div className={`agent-self-check-step is-${step.status}`} key={step.id}>
                      <strong>{step.label}</strong>
                      <span>{step.message || step.status}</span>
                    </div>
                  ))}
                </div>
              )}
              {agentSelfCheckResult.isolation_check && (
                <div className={`agent-isolation-check is-${agentSelfCheckResult.isolation_check.success ? 'success' : 'error'}`}>
                  <div className="agent-isolation-check-head">
                    <div>
                      <strong>OpenCode 逻辑隔离</strong>
                      <span>{agentSelfCheckResult.isolation_check.success ? '运行路径、权限和 Skill 来源均符合预期' : '发现隔离配置或路径越界'}</span>
                    </div>
                    <em>{agentSelfCheckResult.isolation_check.success ? '通过' : '异常'}</em>
                  </div>
                  <div className="agent-isolation-check-grid">
                    <div>
                      <span>Agent 工作区</span>
                      <strong title={agentSelfCheckResult.isolation_check.workspace_dir}>{agentSelfCheckResult.isolation_check.workspace_dir || '-'}</strong>
                    </div>
                    <div>
                      <span>隔离 HOME</span>
                      <strong title={agentSelfCheckResult.isolation_check.home_dir}>{agentSelfCheckResult.isolation_check.home_dir || '-'}</strong>
                    </div>
                    <div>
                      <span>外部目录规则</span>
                      <strong>{agentSelfCheckResult.isolation_check.external_read_denied && agentSelfCheckResult.isolation_check.effective_permission === 'deny' ? '已拒绝' : '未通过'}</strong>
                    </div>
                    <div>
                      <span>已加载 Skill</span>
                      <strong>{agentSelfCheckResult.isolation_check.loaded_skills.length} 个</strong>
                    </div>
                  </div>
                  <div className="agent-isolation-skill-sources">
                    <span>Skill 来源</span>
                    {agentSelfCheckResult.isolation_check.loaded_skills.length > 0 ? (
                      <div>
                        {agentSelfCheckResult.isolation_check.loaded_skills.map((skill, index) => (
                          <code
                            key={`${skill.name}-${skill.location || 'builtin'}-${index}`}
                            title={skill.location && skill.location !== '<built-in>' ? skill.location : 'OpenCode 内建'}
                          >
                            {skill.name} · {skill.location && skill.location !== '<built-in>' ? skill.location : 'OpenCode 内建'}
                          </code>
                        ))}
                      </div>
                    ) : (
                      <small>未加载 Skill</small>
                    )}
                  </div>
                  {agentSelfCheckResult.isolation_check.violations.length > 0 && (
                    <div className="agent-isolation-violations">
                      <span>越界项</span>
                      <ul>
                        {agentSelfCheckResult.isolation_check.violations.map((violation, index) => (
                          <li key={`${violation}-${index}`}>{violation}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
              {Boolean(agentSelfCheckResult.tool_checks?.length) && (
                <div className="agent-tool-checks">
                  <div className="agent-tool-checks-head">
                    <strong>已集成工具校验</strong>
                    <span>{agentSelfCheckResult.tool_check_summary || '已完成工具校验'}</span>
                  </div>
                  <div className="agent-tool-check-grid">
                    {(agentSelfCheckResult.tool_checks || []).map((item) => {
                      const meta = agentToolCheckStatusMeta[item.status];
                      return (
                        <div className={`agent-tool-check-item is-${item.status}`} key={item.id} title={[item.message, item.resolved_source, item.expected_path].filter(Boolean).join('\n')}>
                          <div>
                            <strong>{item.label || item.command}</strong>
                            <em>{meta.label}</em>
                          </div>
                          <span>{item.message || meta.description}</span>
                          <small>{item.resolved_type ? `${item.resolved_type}：${item.resolved_source || '-'}` : item.expected_path || '-'}</small>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <pre>{agentSelfCheckResult.detail_text}</pre>
            </div>
          )}
        </section>
      )}

      {activeTab === 'brand' && (
        <section className="settings-page-section">
          <div className="settings-section-title">
            <span />
            <strong>企业品牌</strong>
          </div>
          <BrandSettingsPanel showModules />
        </section>
      )}

      {activeTab === 'about' && (
        <AboutSettingsSection
          appVersion={appVersion}
          updateStatusText={updateStatusText}
          updateStatus={updateStatus}
          updateBusy={updateBusy}
          onCheckUpdate={() => { void checkForUpdates(); }}
          onInstallUpdate={() => { void installDownloadedUpdate(); }}
          onOpenLicenseActivation={() => setOfflineLicenseDialogOpen(true)}
        />
      )}
      </div>
      <OfflineLicenseActivationDialog
        open={offlineLicenseDialogOpen}
        onOpenChange={setOfflineLicenseDialogOpen}
        onActivated={setLicenseStatus}
      />
      <FloatingToolbar groups={settingsToolbarGroups} label="设置保存工具条" />
    </div>
  );
}

export default SettingsPage;
