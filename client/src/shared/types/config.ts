export type TextModelProvider =
  | 'jinlong'
  | 'volcengine'
  | 'deepseek'
  | 'qwen'
  | 'kimi'
  | 'minimax'
  | 'mimo'
  | 'openai'
  | 'anthropic'
  | 'zhipu'
  | 'openrouter'
  | 'siliconflow'
  | 'agnes'
  | 'custom';
export type LegacyTextModelProvider = 'longcat';
export type ConfiguredTextModelProvider = TextModelProvider | LegacyTextModelProvider;
export type AiRequestMode = 'normal' | 'stream';
export type TextModelProtocol = 'openai-chat' | 'openai-responses' | 'anthropic-messages';

export interface TextModelDefinition {
  id: string;
  name: string;
  enabled: boolean;
  context_length_limit?: number;
  max_output_tokens?: number;
}

export interface TextModelEndpoint {
  id: string;
  name: string;
  provider: ConfiguredTextModelProvider;
  protocol: TextModelProtocol;
  base_url: string;
  api_key: string;
  enabled: boolean;
  models: TextModelDefinition[];
  active_model_id: string;
  context_length_limit: number;
  concurrency_limit: number;
  request_mode: AiRequestMode;
}
export type UpdateChannel = 'github';

export interface TextModelConfig {
  api_key: string;
  base_url: string;
  model_name: string;
  context_length_limit: number;
  concurrency_limit: number;
  request_mode: AiRequestMode;
}

export type TextModelProfiles = Record<TextModelProvider, TextModelConfig> & Partial<Record<LegacyTextModelProvider, TextModelConfig>>;

export interface AiConfig extends TextModelConfig {
  text_model_provider: ConfiguredTextModelProvider;
  text_model_protocol: TextModelProtocol;
  text_model_endpoints: TextModelEndpoint[];
  active_text_model_endpoint_id: string;
  text_model_profiles: TextModelProfiles;
}

export interface ConfigSaveResult {
  success: boolean;
  message: string;
  config_path?: string;
}

export interface ModelListResult {
  success: boolean;
  message: string;
  models: string[];
}

export interface ImageModelTestResult {
  success: boolean;
  message: string;
  image_url?: string;
  image_data?: string;
  mime_type?: string;
}

export type ImageModelProvider = string;
export type ImageModelProtocol = 'openai-images' | 'google-generate-content' | (string & {});
export type ImageModelStatus = 'untested' | 'available' | 'unavailable';
export type ImageModelSize = string;

export interface ImageModelConfig {
  provider: ImageModelProvider;
  protocol: ImageModelProtocol;
  base_url?: string;
  api_key: string;
  model_name: string;
  image_size: ImageModelSize;
  request_mode: AiRequestMode;
  concurrency_limit: number;
  status?: ImageModelStatus;
  tested_at?: string;
  last_error?: string;
}

export interface ImageModelEndpoint extends ImageModelConfig {
  id: string;
  name: string;
  enabled: boolean;
  models: string[];
}


// === 文档解析（OCR/多模态）配置 ===
export type OcrModelProvider = string;
export type OcrModelProtocol =
  | 'openai-chat'
  | 'openai-responses'
  | 'anthropic-messages'
  | 'google-gemini'
  | (string & {});

export type OcrModelStatus = 'untested' | 'available' | 'unavailable';
export type OcrParseMode = 'auto' | 'force-ocr' | 'local-only';

export interface OcrModelDefinition {
  id: string;
  name: string;
  enabled: boolean;
}

export interface OcrModelEndpoint {
  id: string;
  name: string;
  provider: OcrModelProvider;
  protocol: OcrModelProtocol;
  base_url: string;
  api_key: string;
  enabled: boolean;
  models: OcrModelDefinition[];
  active_model_id: string;
  concurrency_limit: number;
  default_prompt: string;
  status: OcrModelStatus;
  tested_at?: string;
  last_error?: string;
  note?: string;
}

export type FileParserProvider = 'local' | 'mineru-accurate-api' | 'mineru-agent-api';

export interface FileParserConfig {
  provider: FileParserProvider;
  mineru_token?: string;
}

export interface ComponentsConfig {
  file_parser: FileParserConfig;
  mermaid_concurrency_limit: number;
  html_concurrency_limit: number;
}

export interface AgentModeScenariosConfig {
  existing_plan_expansion_original_outline_extraction: boolean;
}

export interface ClientConfig extends AiConfig {
  model_list_scope?: 'text' | 'image';
  image_model: ImageModelConfig;
  image_model_endpoints: ImageModelEndpoint[];
  active_image_model_endpoint_id: string;
  ocr_model_endpoints: OcrModelEndpoint[];
  active_ocr_model_endpoint_id: string;
  ocr_parse_mode: OcrParseMode;
  components: ComponentsConfig;
  agent_mode_scenarios: AgentModeScenariosConfig;
  update_channel?: UpdateChannel;
  gpu_hardware_acceleration_enabled?: boolean;
  gpu_hardware_acceleration_configured?: boolean;
  export_format?: import('./exportFormat').ExportFormatConfig;
  developer_mode?: boolean;
  developer_token_stats_auto_open?: boolean;
  analytics_client_id?: string;
  analytics_created_at?: string;
}
