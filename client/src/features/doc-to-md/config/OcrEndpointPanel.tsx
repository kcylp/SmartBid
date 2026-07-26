import { useMemo, useState } from 'react';
import type { OcrModelDefinition, OcrModelEndpoint, OcrModelProtocol, OcrModelStatus } from '../../../shared/types/config';
import { OCR_PROVIDER_TEMPLATES } from './providerTemplates';

type OcrProviderTemplate = (typeof OCR_PROVIDER_TEMPLATES)[number];

const ocrProtocolOptions: Array<{ value: OcrModelProtocol; label: string; detail: string }> = [
  { value: 'openai-chat', label: 'OpenAI Chat Vision', detail: '/chat/completions 图文消息' },
  { value: 'openai-responses', label: 'OpenAI Responses Vision', detail: '/responses 图文输入' },
  { value: 'anthropic-messages', label: 'Anthropic Messages Vision', detail: '/messages 图片块' },
  { value: 'google-gemini', label: 'Google Gemini', detail: 'generateContent inlineData' },
];

const ocrStatusMeta: Record<OcrModelStatus, { label: string; description: string }> = {
  untested: { label: '未测试', description: '保存后可发起连接测试，验证当前视觉模型是否可用。' },
  available: { label: '可用', description: '最近一次测试通过，可用于扫描 PDF 或图片文档 OCR。' },
  unavailable: { label: '异常', description: '最近一次测试失败，请检查 Base URL、API Key、协议或模型 ID。' },
};

function formatOcrTestTime(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('zh-CN', { hour12: false });
}

function sanitizeModelId(value: string) {
  return value.trim();
}

function createManualModel(index: number): OcrModelDefinition {
  const id = `new-ocr-model-${index}`;
  return { id, name: id, enabled: true };
}

interface OcrEndpointPanelProps {
  endpoint: OcrModelEndpoint;
  activeEndpointId: string;
  testing: boolean;
  fetchingModels: boolean;
  onChange: (partial: Partial<OcrModelEndpoint>, options?: { resetStatus?: boolean }) => void;
  onApplyTemplate: (template: OcrProviderTemplate) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggleEnabled: (enabled: boolean) => void;
  onSetActive: () => void;
  onTest: () => void;
  onFetchModels: () => void;
  onSave: () => void;
}

export default function OcrEndpointPanel({
  endpoint,
  activeEndpointId,
  testing,
  fetchingModels,
  onChange,
  onApplyTemplate,
  onDuplicate,
  onDelete,
  onToggleEnabled,
  onSetActive,
  onTest,
  onFetchModels,
  onSave,
}: OcrEndpointPanelProps) {
  const [showApiKey, setShowApiKey] = useState(false);
  const status = endpoint.status || 'untested';
  const statusMeta = ocrStatusMeta[status];
  const testedAt = formatOcrTestTime(endpoint.tested_at);
  const activeModel = useMemo(
    () => endpoint.models.find((model) => model.id === endpoint.active_model_id)
      || endpoint.models.find((model) => model.enabled)
      || endpoint.models[0],
    [endpoint.active_model_id, endpoint.models],
  );

  const updateModel = (index: number, partial: Partial<OcrModelDefinition>) => {
    const current = endpoint.models[index];
    const models = endpoint.models.map((model, modelIndex) => {
      if (modelIndex !== index) return model;
      const next = { ...model, ...partial };
      if (partial.id !== undefined) {
        next.id = sanitizeModelId(partial.id);
        if (!partial.name || partial.name === current.name) {
          next.name = next.id;
        }
      }
      return next;
    });
    const nextActiveModelId = current?.id === endpoint.active_model_id && partial.id !== undefined
      ? sanitizeModelId(partial.id)
      : endpoint.active_model_id;
    onChange({ models, active_model_id: nextActiveModelId });
  };

  const removeModel = (index: number) => {
    const removed = endpoint.models[index];
    const models = endpoint.models.filter((_, modelIndex) => modelIndex !== index);
    onChange({
      models,
      active_model_id: removed?.id === endpoint.active_model_id ? (models.find((model) => model.enabled)?.id || models[0]?.id || '') : endpoint.active_model_id,
    });
  };

  const addManualModel = () => {
    const model = createManualModel(endpoint.models.length + 1);
    onChange({
      models: [...endpoint.models, model],
      active_model_id: endpoint.active_model_id || model.id,
    });
  };

  return (
    <section className="model-switch-editor ocr-config-editor">
      <header className="model-switch-editor-head">
        <div>
          <span className="model-switch-kicker">当前编辑</span>
          <input
            className="model-switch-title-input"
            value={endpoint.name}
            onChange={(event) => onChange({ name: event.target.value }, { resetStatus: false })}
            aria-label="OCR 配置名称"
          />
          <p>
            {ocrProtocolOptions.find((option) => option.value === endpoint.protocol)?.label || endpoint.protocol}
            {' · '}
            {activeModel?.id || '未选择模型'}
          </p>
        </div>
        <div className="model-switch-actions">
          <button type="button" onClick={onDuplicate}>复制</button>
          <button type="button" onClick={onDelete}>删除</button>
          <button type="button" onClick={onTest} disabled={testing}>{testing ? '测试中' : '测试连接'}</button>
          <button
            type="button"
            className="is-primary"
            onClick={onSetActive}
            disabled={endpoint.id === activeEndpointId || !endpoint.enabled}
          >
            设为当前
          </button>
        </div>
      </header>

      <div className="model-switch-statusbar">
        <span><i className={endpoint.enabled ? 'is-on' : ''} />{endpoint.enabled ? '配置已启用' : '配置已停用'}</span>
        <span>{endpoint.base_url || '尚未填写 Base URL'}</span>
        <label>
          <input
            type="checkbox"
            checked={endpoint.enabled}
            onChange={(event) => onToggleEnabled(event.target.checked)}
          />
          启用
        </label>
      </div>

      <div className={`ocr-config-status is-${status}`}>
        <div>
          <strong>接口状态：{statusMeta.label}</strong>
          <span>{statusMeta.description}</span>
          {testedAt && <small>最近测试：{testedAt}</small>}
          {status === 'unavailable' && endpoint.last_error && <small>失败原因：{endpoint.last_error}</small>}
        </div>
        <em>{statusMeta.label}</em>
      </div>

      <div className="model-switch-form-grid ocr-config-form-grid">
        <label>
          <span>厂商模板</span>
          <select
            value=""
            onChange={(event) => {
              const template = OCR_PROVIDER_TEMPLATES.find((item) => item.label === event.target.value);
              if (template) onApplyTemplate(template);
            }}
          >
            <option value="">选择后预填字段</option>
            {OCR_PROVIDER_TEMPLATES.map((template) => <option key={template.label} value={template.label}>{template.label}</option>)}
          </select>
        </label>
        <label>
          <span>请求协议</span>
          <select
            value={endpoint.protocol}
            onChange={(event) => onChange({ protocol: event.target.value as OcrModelProtocol })}
          >
            {ocrProtocolOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <small>{ocrProtocolOptions.find((option) => option.value === endpoint.protocol)?.detail}</small>
        </label>
        <label>
          <span>厂商标识</span>
          <input
            value={endpoint.provider}
            onChange={(event) => onChange({ provider: event.target.value })}
            placeholder="例如 openai / anthropic / custom"
          />
        </label>
        <label>
          <span>并发上限</span>
          <input
            type="number"
            min={1}
            step={1}
            value={endpoint.concurrency_limit}
            onChange={(event) => onChange({ concurrency_limit: Math.max(1, Number.parseInt(event.target.value, 10) || 1) }, { resetStatus: false })}
          />
        </label>
        <label className="is-wide">
          <span>Base URL</span>
          <input
            value={endpoint.base_url}
            onChange={(event) => onChange({ base_url: event.target.value })}
            placeholder="https://api.example.com/v1"
          />
        </label>
        <label className="is-wide">
          <span>API Key</span>
          <div className="model-switch-secret-control">
            <input
              type={showApiKey ? 'text' : 'password'}
              value={endpoint.api_key}
              onChange={(event) => onChange({ api_key: event.target.value })}
              placeholder="由当前使用者自行填写"
              autoComplete="off"
            />
            <button type="button" onClick={() => setShowApiKey((value) => !value)}>{showApiKey ? '隐藏' : '显示'}</button>
          </div>
        </label>
        <label className="is-wide">
          <span>当前模型 ID</span>
          <input
            value={endpoint.active_model_id}
            list={`ocr-models-${endpoint.id}`}
            onChange={(event) => onChange({ active_model_id: event.target.value })}
            placeholder="填写支持视觉 / OCR 的模型 ID"
          />
          <datalist id={`ocr-models-${endpoint.id}`}>
            {endpoint.models.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
          </datalist>
        </label>
        <label className="is-full">
          <span>默认 OCR 提示词</span>
          <textarea
            value={endpoint.default_prompt}
            onChange={(event) => onChange({ default_prompt: event.target.value }, { resetStatus: false })}
            rows={4}
            placeholder="例如：请识别图片中的全部文字，保留表格结构并输出 Markdown。"
          />
        </label>
        <label className="is-full">
          <span>备注</span>
          <textarea
            value={endpoint.note || ''}
            onChange={(event) => onChange({ note: event.target.value }, { resetStatus: false })}
            rows={2}
            placeholder="可记录转发站、额度、适用文档类型等说明。"
          />
        </label>
      </div>

      <div className="model-switch-models ocr-config-models">
        <div className="model-switch-models-head">
          <div>
            <strong>模型候选列表</strong>
            <span>可从接口拉取，也可手动维护候选模型并设为当前。</span>
          </div>
          <div>
            <button type="button" onClick={onFetchModels} disabled={fetchingModels}>
              {fetchingModels ? '获取中' : '从接口获取'}
            </button>
            <button type="button" onClick={addManualModel}>手动添加</button>
          </div>
        </div>
        <div className="model-switch-model-table ocr-config-model-table">
          <div className="model-switch-model-row ocr-config-model-row is-head">
            <span>当前</span><span>模型 ID</span><span>名称</span><span>状态</span><span />
          </div>
          {endpoint.models.length === 0 && <p className="model-switch-empty">尚未添加模型，可手动添加或从接口拉取。</p>}
          {endpoint.models.map((model, index) => (
            <div className="model-switch-model-row ocr-config-model-row" key={`${endpoint.id}-${index}-${model.id}`}>
              <input
                type="radio"
                name={`active-ocr-model-${endpoint.id}`}
                checked={model.id === endpoint.active_model_id}
                onChange={() => onChange({ active_model_id: model.id })}
              />
              <input
                value={model.id}
                onChange={(event) => updateModel(index, { id: event.target.value })}
                placeholder="model-id"
              />
              <input
                value={model.name}
                onChange={(event) => updateModel(index, { name: event.target.value })}
                placeholder="展示名称"
              />
              <button
                type="button"
                className={`ocr-config-model-toggle ${model.enabled ? 'is-on' : ''}`}
                onClick={() => updateModel(index, { enabled: !model.enabled })}
              >
                {model.enabled ? '可用' : '停用'}
              </button>
              <button type="button" title="删除模型" onClick={() => removeModel(index)}>×</button>
            </div>
          ))}
        </div>
      </div>

      <footer className="model-switch-footer">
        <span>保存会写入 OCR 配置中心；测试连接与模型拉取会先保存当前端点再调用后端适配器。</span>
        <button type="button" className="is-primary" onClick={onSave}>保存配置</button>
      </footer>
    </section>
  );
}
