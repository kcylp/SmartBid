import { useEffect, useMemo, useState } from 'react';
import type { ConfiguredTextModelProvider, TextModelDefinition, TextModelEndpoint, TextModelProtocol } from '../../../shared/types';

interface ProviderOption {
  value: ConfiguredTextModelProvider;
  label: string;
  baseUrl: string;
  model: string;
  protocol?: TextModelProtocol;
}

const providerOptions: ProviderOption[] = [
  { value: 'custom', label: '自定义兼容接口', baseUrl: '', model: '' },
  { value: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
  { value: 'qwen', label: '通义千问 Qwen', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-max' },
  { value: 'kimi', label: 'Kimi / Moonshot', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-128k' },
  { value: 'minimax', label: 'MiniMax', baseUrl: 'https://api.minimax.chat/v1', model: 'MiniMax-Text-01' },
  { value: 'mimo', label: '小米 MiMo', baseUrl: 'https://api.mimo.xiaomi.com/v1', model: 'MiMo-7B-RL' },
  { value: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o' },
  { value: 'anthropic', label: 'Anthropic Claude', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-20250514', protocol: 'anthropic-messages' },
  { value: 'zhipu', label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-plus' },
  { value: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-sonnet-4' },
  { value: 'siliconflow', label: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'deepseek-ai/DeepSeek-V3' },
  { value: 'volcengine', label: '火山方舟', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: '' },
  { value: 'jinlong', label: '兼容中转服务', baseUrl: 'https://api.example.com/v1', model: 'gpt-4o' },
  { value: 'agnes', label: 'Agnes AI', baseUrl: 'https://apihub.agnes-ai.com/v1', model: '' },
];

const protocolOptions: Array<{ value: TextModelProtocol; label: string; detail: string }> = [
  { value: 'openai-chat', label: 'OpenAI Chat Completions', detail: '/chat/completions' },
  { value: 'openai-responses', label: 'OpenAI Responses', detail: '/responses' },
  { value: 'anthropic-messages', label: 'Anthropic Messages', detail: '/messages' },
];

interface TextModelSwitchPanelProps {
  endpoints: TextModelEndpoint[];
  activeEndpointId: string;
  loadingModels: boolean;
  testing: boolean;
  onChange: (endpoints: TextModelEndpoint[]) => void;
  onActivate: (endpointId: string) => void;
  onFetchModels: (endpointId: string) => void;
  onTest: (endpointId: string) => void;
  onSave: () => void;
}

function createId(prefix: string) {
  const suffix = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${suffix}`;
}

function createEmptyEndpoint(index: number): TextModelEndpoint {
  return {
    id: createId('endpoint'),
    name: `新配置 ${index}`,
    provider: 'custom',
    protocol: 'openai-chat',
    base_url: '',
    api_key: '',
    enabled: true,
    models: [],
    active_model_id: '',
    context_length_limit: 400000,
    concurrency_limit: 10,
    request_mode: 'stream',
  };
}

function endpointModelLabel(endpoint: TextModelEndpoint) {
  const model = endpoint.models.find((item) => item.id === endpoint.active_model_id);
  return model?.name || model?.id || '未选择模型';
}

export default function TextModelSwitchPanel({
  endpoints,
  activeEndpointId,
  loadingModels,
  testing,
  onChange,
  onActivate,
  onFetchModels,
  onTest,
  onSave,
}: TextModelSwitchPanelProps) {
  const [showApiKey, setShowApiKey] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedEndpointId, setSelectedEndpointId] = useState(activeEndpointId);
  const activeEndpoint = endpoints.find((endpoint) => endpoint.id === selectedEndpointId)
    || endpoints.find((endpoint) => endpoint.id === activeEndpointId)
    || endpoints[0];
  const filteredEndpoints = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return endpoints;
    return endpoints.filter((endpoint) => `${endpoint.name} ${endpoint.base_url} ${endpoint.provider}`.toLowerCase().includes(normalized));
  }, [endpoints, query]);

  useEffect(() => {
    if (!endpoints.some((endpoint) => endpoint.id === selectedEndpointId)) {
      setSelectedEndpointId(endpoints.find((endpoint) => endpoint.id === activeEndpointId)?.id || endpoints[0]?.id || '');
    }
  }, [activeEndpointId, endpoints, selectedEndpointId]);

  if (!activeEndpoint) return null;

  const updateEndpoint = (partial: Partial<TextModelEndpoint>) => {
    onChange(endpoints.map((endpoint) => endpoint.id === activeEndpoint.id ? { ...endpoint, ...partial } : endpoint));
  };

  const updateModels = (models: TextModelDefinition[], requestedActiveId = activeEndpoint.active_model_id) => {
    const activeModel = models.find((model) => model.id === requestedActiveId && model.enabled)
      || models.find((model) => model.enabled)
      || models[0];
    updateEndpoint({ models, active_model_id: activeModel?.id || '' });
  };

  const addEndpoint = () => {
    const endpoint = createEmptyEndpoint(endpoints.length + 1);
    onChange([...endpoints, endpoint]);
    setSelectedEndpointId(endpoint.id);
    setShowApiKey(false);
  };

  const duplicateEndpoint = () => {
    const endpoint: TextModelEndpoint = {
      ...activeEndpoint,
      id: createId('endpoint'),
      name: `${activeEndpoint.name} 副本`,
      api_key: '',
      models: activeEndpoint.models.map((model) => ({ ...model })),
    };
    onChange([...endpoints, endpoint]);
    setSelectedEndpointId(endpoint.id);
    setShowApiKey(false);
  };

  const deleteEndpoint = () => {
    if (endpoints.length <= 1) return;
    const next = endpoints.filter((endpoint) => endpoint.id !== activeEndpoint.id);
    const nextActive = next.find((endpoint) => endpoint.enabled) || next[0];
    onChange(next);
    setSelectedEndpointId(nextActive.id);
    setShowApiKey(false);
  };

  const applyProvider = (provider: ConfiguredTextModelProvider) => {
    const template = providerOptions.find((item) => item.value === provider) || providerOptions[0];
    const models = template.model ? [{ id: template.model, name: template.model, enabled: true }] : [];
    updateEndpoint({
      provider,
      protocol: template.protocol || 'openai-chat',
      base_url: template.baseUrl,
      models,
      active_model_id: template.model,
    });
  };

  return (
    <div className="model-switch-shell">
      <aside className="model-switch-sidebar">
        <div className="model-switch-sidebar-head">
          <div>
            <strong>API 配置档</strong>
            <span>{endpoints.length} 个本地配置</span>
          </div>
          <button type="button" className="model-icon-button" title="新增配置档" onClick={addEndpoint}>+</button>
        </div>
        <input
          className="model-switch-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索名称或地址"
        />
        <div className="model-switch-list">
          {filteredEndpoints.map((endpoint) => (
            <button
              type="button"
              key={endpoint.id}
              className={`model-switch-item ${endpoint.id === activeEndpoint.id ? 'is-selected' : ''}`}
              onClick={() => {
                setSelectedEndpointId(endpoint.id);
                setShowApiKey(false);
              }}
            >
              <span className={`model-switch-health ${endpoint.enabled && endpoint.api_key && endpoint.base_url ? 'is-ready' : ''}`} />
              <span className="model-switch-item-copy">
                <strong>{endpoint.name}</strong>
                <small>{endpointModelLabel(endpoint)}</small>
              </span>
              {endpoint.id === activeEndpointId && <em>当前</em>}
            </button>
          ))}
        </div>
        <p className="model-switch-local-note">密钥仅保存在当前电脑，不从 CC Switch 导入，也不会写入发布包。</p>
      </aside>

      <section className="model-switch-editor">
        <header className="model-switch-editor-head">
          <div>
            <span className="model-switch-kicker">当前编辑</span>
            <input
              className="model-switch-title-input"
              value={activeEndpoint.name}
              onChange={(event) => updateEndpoint({ name: event.target.value })}
              aria-label="配置档名称"
            />
            <p>{protocolOptions.find((item) => item.value === activeEndpoint.protocol)?.label} · {activeEndpoint.models.length} 个模型</p>
          </div>
          <div className="model-switch-actions">
            <button type="button" onClick={duplicateEndpoint}>复制</button>
            <button type="button" onClick={deleteEndpoint} disabled={endpoints.length <= 1}>删除</button>
            <button type="button" onClick={() => onTest(activeEndpoint.id)} disabled={testing}>{testing ? '测试中' : '测试连接'}</button>
            <button type="button" className="is-primary" onClick={() => onActivate(activeEndpoint.id)} disabled={activeEndpoint.id === activeEndpointId}>设为当前</button>
          </div>
        </header>

        <div className="model-switch-statusbar">
          <span><i className={activeEndpoint.enabled ? 'is-on' : ''} />{activeEndpoint.enabled ? '配置已启用' : '配置已停用'}</span>
          <span>{activeEndpoint.base_url || '尚未填写 Base URL'}</span>
          <label><input type="checkbox" checked={activeEndpoint.enabled} onChange={(event) => updateEndpoint({ enabled: event.target.checked })} />启用</label>
        </div>

        <div className="model-switch-form-grid">
          <label>
            <span>厂商模板</span>
            <select value={activeEndpoint.provider} onChange={(event) => applyProvider(event.target.value as ConfiguredTextModelProvider)}>
              {providerOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label>
            <span>API 协议</span>
            <select value={activeEndpoint.protocol} onChange={(event) => updateEndpoint({ protocol: event.target.value as TextModelProtocol })}>
              {protocolOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="is-wide">
            <span>Base URL</span>
            <input value={activeEndpoint.base_url} onChange={(event) => updateEndpoint({ base_url: event.target.value })} placeholder="https://api.example.com/v1" />
          </label>
          <label className="is-wide">
            <span>API Key</span>
            <div className="model-switch-secret-control">
              <input type={showApiKey ? 'text' : 'password'} value={activeEndpoint.api_key} onChange={(event) => updateEndpoint({ api_key: event.target.value })} placeholder="由当前使用者自行填写" autoComplete="off" />
              <button type="button" onClick={() => setShowApiKey((value) => !value)}>{showApiKey ? '隐藏' : '显示'}</button>
            </div>
          </label>
          <label>
            <span>请求方式</span>
            <select value={activeEndpoint.request_mode} onChange={(event) => updateEndpoint({ request_mode: event.target.value === 'normal' ? 'normal' : 'stream' })}>
              <option value="stream">流式</option>
              <option value="normal">普通</option>
            </select>
          </label>
          <label>
            <span>并发上限</span>
            <input type="number" min={1} value={activeEndpoint.concurrency_limit} onChange={(event) => updateEndpoint({ concurrency_limit: Math.max(1, Number(event.target.value) || 1) })} />
          </label>
          <label>
            <span>默认上下文长度</span>
            <input type="number" min={1} value={activeEndpoint.context_length_limit} onChange={(event) => updateEndpoint({ context_length_limit: Math.max(1, Number(event.target.value) || 1) })} />
          </label>
        </div>

        <div className="model-switch-models">
          <div className="model-switch-models-head">
            <div><strong>模型映射</strong><span>同一地址可配置多个模型，单独启停并选择当前模型。</span></div>
            <div>
              <button type="button" onClick={() => onFetchModels(activeEndpoint.id)} disabled={loadingModels}>{loadingModels ? '拉取中' : '从接口拉取'}</button>
              <button type="button" onClick={() => updateModels([...activeEndpoint.models, { id: createId('model'), name: '', enabled: true }])}>添加模型</button>
            </div>
          </div>
          <div className="model-switch-model-table">
            <div className="model-switch-model-row is-head"><span>当前</span><span>模型 ID</span><span>显示名称</span><span>启用</span><span /></div>
            {activeEndpoint.models.length === 0 && <p className="model-switch-empty">尚未添加模型，可手动添加或从接口拉取。</p>}
            {activeEndpoint.models.map((model, index) => (
              <div className="model-switch-model-row" key={`${model.id}-${index}`}>
                <input type="radio" name="active-text-model" checked={model.id === activeEndpoint.active_model_id} disabled={!model.enabled} onChange={() => updateEndpoint({ active_model_id: model.id })} />
                <input value={model.id} onChange={(event) => updateModels(activeEndpoint.models.map((item, itemIndex) => itemIndex === index ? { ...item, id: event.target.value } : item), model.id === activeEndpoint.active_model_id ? event.target.value : activeEndpoint.active_model_id)} placeholder="model-id" />
                <input value={model.name} onChange={(event) => updateModels(activeEndpoint.models.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} placeholder="可选显示名称" />
                <input type="checkbox" checked={model.enabled} onChange={(event) => updateModels(activeEndpoint.models.map((item, itemIndex) => itemIndex === index ? { ...item, enabled: event.target.checked } : item))} />
                <button type="button" title="删除模型" onClick={() => updateModels(activeEndpoint.models.filter((_, itemIndex) => itemIndex !== index))}>×</button>
              </div>
            ))}
          </div>
        </div>

        <footer className="model-switch-footer">
          <span>配置保存在本机用户数据目录。换一台电脑或给其他同事使用时，需要由该用户重新填写自己的密钥。</span>
          <button type="button" className="is-primary" onClick={onSave}>保存配置</button>
        </footer>
      </section>
    </div>
  );
}