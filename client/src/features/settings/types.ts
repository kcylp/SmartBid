import type { AgentModeScenariosConfig, ComponentsConfig, ConfiguredTextModelProvider, ImageModelConfig, ImageModelEndpoint, OcrModelEndpoint, OcrParseMode, TextModelConfig, TextModelEndpoint, TextModelProfiles, UpdateChannel } from '../../shared/types';

export interface SettingsPageState {
  textModel: Omit<TextModelConfig, 'context_length_limit' | 'concurrency_limit'> & {
    context_length_limit: number | '';
    concurrency_limit: number | '';
    provider: ConfiguredTextModelProvider;
  };
  textModelProfiles: TextModelProfiles;
  textModelEndpoints: TextModelEndpoint[];
  activeTextModelEndpointId: string;
  imageModel: Omit<ImageModelConfig, 'concurrency_limit'> & {
    concurrency_limit: number | '';
  };
  imageModelEndpoints: ImageModelEndpoint[];
  activeImageModelEndpointId: string;
  ocrModelEndpoints: OcrModelEndpoint[];
  activeOcrModelEndpointId: string;
  ocrParseMode: OcrParseMode;
  components: Omit<ComponentsConfig, 'mermaid_concurrency_limit' | 'html_concurrency_limit'> & {
    mermaid_concurrency_limit: number | '';
    html_concurrency_limit: number | '';
  };
  agentModeScenarios: AgentModeScenariosConfig;
  general: {
    developer_mode: boolean;
    developer_token_stats_auto_open: boolean;
    update_channel: UpdateChannel;
    gpu_hardware_acceleration_enabled: boolean;
    gpu_hardware_acceleration_configured: boolean;
  };
}
