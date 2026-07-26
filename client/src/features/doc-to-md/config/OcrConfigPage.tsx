import { useEffect, useMemo, useState } from 'react';
import { useToast } from '../../../shared/ui';
import type { OcrModelDefinition, OcrModelEndpoint, OcrModelProtocol, OcrParseMode } from '../../../shared/types/config';
import OcrEndpointList from './OcrEndpointList';
import OcrEndpointPanel from './OcrEndpointPanel';
import { OCR_PROVIDER_TEMPLATES } from './providerTemplates';

type OcrProviderTemplate = (typeof OCR_PROVIDER_TEMPLATES)[number];

const DEFAULT_OCR_PROMPT = '请识别图片或扫描页中的全部可见文字，保留标题、段落、表格结构和关键版式信息，并输出为结构清晰的 Markdown。';

const parseModeOptions: Array<{ value: OcrParseMode; title: string; description: string }> = [
  { value: 'auto', title: '自动识别', description: '优先检测文字层，本地可解析则直接处理；扫描页或图片页自动调用 OCR。' },
  { value: 'force-ocr', title: '强制 OCR', description: '所有页面都走 OCR / 多模态模型，适合扫描件或文字层质量很差的 PDF。' },
  { value: 'local-only', title: '仅本地', description: '禁用云端 OCR；没有可用文字层时返回提示，适合敏感文档。' },
];

function createEndpointId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `ocr-${crypto.randomUUID()}`;
  }
  return `ocr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createModelDefinition(modelId: string): OcrModelDefinition {
  const id = modelId.trim();
  return { id, name: id, enabled: true };
}

function createEndpointFromTemplate(template: OcrProviderTemplate, index: number): OcrModelEndpoint {
  const models = template.model ? [createModelDefinition(template.model)] : [];
  return {
    id: createEndpointId(),
    name: template.provider === 'custom' ? `OCR 配置 ${index}` : `${template.label} OCR`,
    provider: template.provider,
    protocol: template.protocol,
    base_url: template.baseUrl,
    api_key: '',
    enabled: true,
    models,
    active_model_id: template.model || '',
    concurrency_limit: 3,
    default_prompt: DEFAULT_OCR_PROMPT,
    status: 'untested',
    tested_at: '',
    last_error: '',
    note: '',
  };
}

function resetEndpointStatus(endpoint: OcrModelEndpoint): OcrModelEndpoint {
  return {
    ...endpoint,
    status: 'untested',
    tested_at: '',
    last_error: '',
  };
}

function mergeModelIds(existing: OcrModelDefinition[], ids: string[]) {
  const byId = new Map<string, OcrModelDefinition>();
  for (const model of existing) {
    const id = model.id.trim();
    if (id) byId.set(id, { ...model, id, name: model.name || id });
  }
  for (const rawId of ids) {
    const id = rawId.trim();
    if (!id || byId.has(id)) continue;
    byId.set(id, createModelDefinition(id));
  }
  return [...byId.values()];
}

function getEndpointSearchText(endpoint: OcrModelEndpoint) {
  return `${endpoint.name} ${endpoint.provider} ${endpoint.base_url} ${endpoint.active_model_id}`.toLowerCase();
}

interface OcrConfigPageProps {
  endpoints: OcrModelEndpoint[];
  activeEndpointId: string;
  parseMode: OcrParseMode;
  dirty: boolean;
  onChange: (next: {
    endpoints: OcrModelEndpoint[];
    activeEndpointId: string;
    parseMode: OcrParseMode;
  }) => void;
  onSaveAll: () => Promise<boolean>;
  onReload: () => Promise<void>;
}

export default function OcrConfigPage({
  endpoints,
  activeEndpointId,
  parseMode,
  dirty,
  onChange,
  onSaveAll,
  onReload,
}: OcrConfigPageProps) {
  const [selectedEndpointId, setSelectedEndpointId] = useState(activeEndpointId || endpoints[0]?.id || '');
  const [query, setQuery] = useState('');
  const [testingEndpointId, setTestingEndpointId] = useState('');
  const [fetchingEndpointId, setFetchingEndpointId] = useState('');
  const { showToast } = useToast();

  const selectedEndpoint = useMemo(
    () => endpoints.find((endpoint) => endpoint.id === selectedEndpointId)
      || endpoints.find((endpoint) => endpoint.id === activeEndpointId)
      || endpoints[0],
    [activeEndpointId, endpoints, selectedEndpointId],
  );

  useEffect(() => {
    if (selectedEndpointId && endpoints.some((endpoint) => endpoint.id === selectedEndpointId)) return;
    setSelectedEndpointId(activeEndpointId || endpoints[0]?.id || '');
  }, [activeEndpointId, endpoints, selectedEndpointId]);

  const commit = (nextEndpoints: OcrModelEndpoint[], nextActiveEndpointId = activeEndpointId, nextParseMode = parseMode) => {
    const safeActiveEndpointId = nextEndpoints.some((endpoint) => endpoint.id === nextActiveEndpointId)
      ? nextActiveEndpointId
      : (nextEndpoints.find((endpoint) => endpoint.enabled)?.id || nextEndpoints[0]?.id || '');
    onChange({
      endpoints: nextEndpoints,
      activeEndpointId: safeActiveEndpointId,
      parseMode: nextParseMode,
    });
  };

  const replaceEndpoint = (
    endpointId: string,
    partial: Partial<OcrModelEndpoint>,
    options: { resetStatus?: boolean } = {},
  ) => {
    const nextEndpoints = endpoints.map((endpoint) => {
      if (endpoint.id !== endpointId) return endpoint;
      const nextEndpoint = { ...endpoint, ...partial };
      return options.resetStatus === false ? nextEndpoint : resetEndpointStatus(nextEndpoint);
    });
    commit(nextEndpoints);
  };

  const addEndpoint = () => {
    const endpoint = createEndpointFromTemplate(OCR_PROVIDER_TEMPLATES[0], endpoints.length + 1);
    commit([...endpoints, endpoint], activeEndpointId || endpoint.id);
    setSelectedEndpointId(endpoint.id);
    setQuery('');
  };

  const duplicateEndpoint = (endpointId = selectedEndpoint?.id || '') => {
    const source = endpoints.find((endpoint) => endpoint.id === endpointId);
    if (!source) return;
    const endpoint: OcrModelEndpoint = {
      ...source,
      id: createEndpointId(),
      name: `${source.name || 'OCR 配置'} 副本`,
      api_key: '',
      models: source.models.map((model) => ({ ...model })),
      status: 'untested',
      tested_at: '',
      last_error: '',
    };
    commit([...endpoints, endpoint]);
    setSelectedEndpointId(endpoint.id);
  };

  const deleteEndpoint = (endpointId = selectedEndpoint?.id || '') => {
    const endpoint = endpoints.find((item) => item.id === endpointId);
    if (!endpoint) return;
    if (typeof window !== 'undefined' && !window.confirm(`确认删除「${endpoint.name || '未命名 OCR 配置'}」？`)) return;
    const nextEndpoints = endpoints.filter((item) => item.id !== endpointId);
    const nextActiveEndpointId = activeEndpointId === endpointId
      ? (nextEndpoints.find((item) => item.enabled)?.id || nextEndpoints[0]?.id || '')
      : activeEndpointId;
    commit(nextEndpoints, nextActiveEndpointId);
    setSelectedEndpointId(nextActiveEndpointId || nextEndpoints[0]?.id || '');
  };

  const applyTemplate = (template: OcrProviderTemplate) => {
    if (!selectedEndpoint) return;
    const models = template.model ? mergeModelIds(selectedEndpoint.models, [template.model]) : selectedEndpoint.models;
    replaceEndpoint(selectedEndpoint.id, {
      provider: template.provider,
      protocol: template.protocol,
      base_url: template.baseUrl,
      models,
      active_model_id: template.model || selectedEndpoint.active_model_id,
    });
  };

  const validateEndpointForRemoteCall = (endpoint: OcrModelEndpoint) => {
    if (!endpoint.base_url.trim()) {
      showToast('请先填写 Base URL', 'info');
      return false;
    }
    if (!endpoint.api_key.trim()) {
      showToast('请先填写 API Key', 'info');
      return false;
    }
    if (!endpoint.active_model_id.trim()) {
      showToast('请先填写或选择当前模型 ID', 'info');
      return false;
    }
    return true;
  };

  const persistEndpointForRemoteCall = async (endpoint: OcrModelEndpoint) => {
    const saved = await onSaveAll();
    if (!saved) return false;

    const bridge = window.citichic?.ocrConfig;
    if (!bridge) return true;

    const result = await bridge.saveEndpoint(endpoint);
    if (!result?.success) {
      throw new Error('OCR 配置保存失败');
    }
    await bridge.setParseMode(parseMode);
    if (activeEndpointId === endpoint.id) {
      await bridge.setActiveEndpoint(endpoint.id);
    }
    return true;
  };

  const saveOcrConfig = async () => {
    const saved = await onSaveAll();
    if (!saved) return;

    const bridge = window.citichic?.ocrConfig;
    if (bridge) {
      try {
        if (selectedEndpoint) await bridge.saveEndpoint(selectedEndpoint);
        await bridge.setParseMode(parseMode);
        if (activeEndpointId) await bridge.setActiveEndpoint(activeEndpointId);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'OCR 配置中心同步失败', 'error');
        return;
      }
    }
    await onReload();
  };

  const setParseMode = (mode: OcrParseMode) => {
    commit(endpoints, activeEndpointId, mode);
  };

  const toggleEnabled = async (enabled: boolean) => {
    if (!selectedEndpoint) return;
    const endpoint = { ...selectedEndpoint, enabled };
    replaceEndpoint(selectedEndpoint.id, { enabled }, { resetStatus: false });
    try {
      const bridge = window.citichic?.ocrConfig;
      if (bridge) {
        await bridge.saveEndpoint(endpoint);
        await bridge.toggleEndpoint(endpoint.id, enabled);
        await onReload();
      }
    } catch {
      // Newly-created local drafts are saved by the page-level save action.
    }
  };

  const setActiveEndpoint = async () => {
    if (!selectedEndpoint) return;
    if (!selectedEndpoint.enabled) {
      showToast('请先启用该 OCR 配置', 'info');
      return;
    }
    const nextActiveEndpointId = selectedEndpoint.id;
    commit(endpoints, nextActiveEndpointId);
    try {
      await persistEndpointForRemoteCall(selectedEndpoint);
      await window.citichic?.ocrConfig?.setActiveEndpoint(nextActiveEndpointId);
      await onReload();
      showToast(`已切换到「${selectedEndpoint.name}」`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '设置当前 OCR 配置失败', 'error');
    }
  };

  const testConnection = async () => {
    if (!selectedEndpoint || !validateEndpointForRemoteCall(selectedEndpoint)) return;
    try {
      setTestingEndpointId(selectedEndpoint.id);
      const saved = await persistEndpointForRemoteCall(selectedEndpoint);
      if (!saved) return;
      const result = await window.citichic?.ocrConfig?.testConnection(selectedEndpoint.id);
      const testedEndpoint: OcrModelEndpoint = {
        ...selectedEndpoint,
        status: result?.status || (result?.success ? 'available' : 'unavailable'),
        tested_at: result?.tested_at || new Date().toISOString(),
        last_error: result?.success ? '' : (result?.message || 'OCR 连接测试失败'),
      };
      commit(endpoints.map((endpoint) => endpoint.id === selectedEndpoint.id ? testedEndpoint : endpoint));
      await onReload();
      showToast(result?.message || (result?.success ? 'OCR 连接测试通过' : 'OCR 连接测试失败'), result?.success ? 'success' : 'error');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'OCR 连接测试失败', 'error');
    } finally {
      setTestingEndpointId('');
    }
  };

  const fetchModels = async () => {
    if (!selectedEndpoint || !validateEndpointForRemoteCall(selectedEndpoint)) return;
    try {
      setFetchingEndpointId(selectedEndpoint.id);
      const saved = await persistEndpointForRemoteCall(selectedEndpoint);
      if (!saved) return;
      const result = await window.citichic?.ocrConfig?.fetchModels(selectedEndpoint.id);
      if (!result?.success) {
        showToast(result?.message || '获取 OCR 模型列表失败', 'error');
        return;
      }
      const models = mergeModelIds(selectedEndpoint.models, result.models || []);
      const updatedEndpoint = resetEndpointStatus({
        ...selectedEndpoint,
        models,
        active_model_id: models.some((model) => model.id === selectedEndpoint.active_model_id)
          ? selectedEndpoint.active_model_id
          : (models.find((model) => model.enabled)?.id || models[0]?.id || selectedEndpoint.active_model_id),
      });
      commit(endpoints.map((endpoint) => endpoint.id === selectedEndpoint.id ? updatedEndpoint : endpoint));
      await window.citichic?.ocrConfig?.saveEndpoint(updatedEndpoint);
      await onReload();
      showToast(result.message || `已获取 ${result.models.length} 个 OCR 模型`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '获取 OCR 模型列表失败', 'error');
    } finally {
      setFetchingEndpointId('');
    }
  };

  const filteredCount = query.trim()
    ? endpoints.filter((endpoint) => getEndpointSearchText(endpoint).includes(query.trim().toLowerCase())).length
    : endpoints.length;

  return (
    <div className="ocr-config-page">
      <section className="ocr-config-parse-section">
        <div>
          <span className="section-kicker">PDF 智能解析</span>
          <strong>OCR 解析模式</strong>
          <p>配置文档转换时如何处理扫描页、图片页和已有文字层的 PDF。</p>
        </div>
        <div className="ocr-config-parse-modes" role="radiogroup" aria-label="OCR 解析模式">
          {parseModeOptions.map((option) => (
            <label className={`ocr-config-parse-option ${parseMode === option.value ? 'is-active' : ''}`} key={option.value}>
              <input
                type="radio"
                name="ocr-parse-mode"
                value={option.value}
                checked={parseMode === option.value}
                onChange={() => setParseMode(option.value)}
              />
              <span>
                <strong>{option.title}</strong>
                <small>{option.description}</small>
              </span>
            </label>
          ))}
        </div>
        <em className={dirty ? 'is-dirty' : ''}>{dirty ? '有未保存修改' : '已同步'}</em>
      </section>

      {endpoints.length === 0 ? (
        <section className="ocr-config-empty-state">
          <span>OCR</span>
          <strong>尚未配置 OCR / 多模态解析服务</strong>
          <p>扫描 PDF、图片型文档需要 OCR 服务来识别文字。配置后可使用模型转发站、官方视觉模型或兼容接口。</p>
          <button type="button" className="is-primary" onClick={addEndpoint}>+ 新建 OCR 配置</button>
        </section>
      ) : (
        <div className="model-switch-shell ocr-config-shell">
          <OcrEndpointList
            endpoints={endpoints}
            activeEndpointId={activeEndpointId}
            selectedEndpointId={selectedEndpoint?.id || ''}
            query={query}
            onQueryChange={setQuery}
            onSelect={setSelectedEndpointId}
            onAdd={addEndpoint}
            onDuplicate={duplicateEndpoint}
            onDelete={deleteEndpoint}
          />

          {selectedEndpoint ? (
            <OcrEndpointPanel
              endpoint={selectedEndpoint}
              activeEndpointId={activeEndpointId}
              testing={testingEndpointId === selectedEndpoint.id}
              fetchingModels={fetchingEndpointId === selectedEndpoint.id}
              onChange={(partial, options) => replaceEndpoint(selectedEndpoint.id, partial, options)}
              onApplyTemplate={applyTemplate}
              onDuplicate={() => duplicateEndpoint(selectedEndpoint.id)}
              onDelete={() => deleteEndpoint(selectedEndpoint.id)}
              onToggleEnabled={toggleEnabled}
              onSetActive={setActiveEndpoint}
              onTest={() => { void testConnection(); }}
              onFetchModels={() => { void fetchModels(); }}
              onSave={() => { void saveOcrConfig(); }}
            />
          ) : (
            <section className="model-switch-editor ocr-config-empty-state">
              <strong>{filteredCount === 0 ? '没有匹配的 OCR 配置' : '请选择一个 OCR 配置'}</strong>
              <p>从左侧选择配置进行编辑，或新建一个 OCR / 多模态解析服务。</p>
              <button type="button" className="is-primary" onClick={addEndpoint}>+ 新建 OCR 配置</button>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
