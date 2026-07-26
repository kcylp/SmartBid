import type { OcrModelEndpoint, OcrModelStatus } from '../../../shared/types/config';

const statusLabel: Record<OcrModelStatus, string> = {
  untested: '未测试',
  available: '可用',
  unavailable: '异常',
};

function getActiveModelId(endpoint: OcrModelEndpoint) {
  return endpoint.active_model_id || endpoint.models.find((model) => model.enabled)?.id || endpoint.models[0]?.id || '';
}

function getHealthClass(endpoint: OcrModelEndpoint) {
  if (!endpoint.enabled) return 'is-disabled';
  if (endpoint.status === 'available') return 'is-ready';
  if (endpoint.status === 'unavailable') return 'is-error';
  return '';
}

interface OcrEndpointListProps {
  endpoints: OcrModelEndpoint[];
  activeEndpointId: string;
  selectedEndpointId: string;
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (endpointId: string) => void;
  onAdd: () => void;
  onDuplicate: (endpointId: string) => void;
  onDelete: (endpointId: string) => void;
}

export default function OcrEndpointList({
  endpoints,
  activeEndpointId,
  selectedEndpointId,
  query,
  onQueryChange,
  onSelect,
  onAdd,
  onDuplicate,
  onDelete,
}: OcrEndpointListProps) {
  const normalizedQuery = query.trim().toLowerCase();
  const filteredEndpoints = normalizedQuery
    ? endpoints.filter((endpoint) => (
      `${endpoint.name} ${endpoint.provider} ${endpoint.base_url} ${getActiveModelId(endpoint)}`
        .toLowerCase()
        .includes(normalizedQuery)
    ))
    : endpoints;

  return (
    <aside className="model-switch-sidebar ocr-config-sidebar">
      <div className="model-switch-sidebar-head">
        <div>
          <strong>OCR API 配置</strong>
          <span>{endpoints.length} 个端点</span>
        </div>
        <button type="button" className="model-icon-button" title="新增 OCR 配置" onClick={onAdd}>+</button>
      </div>

      <input
        className="model-switch-search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="搜索名称、厂商或地址"
      />

      <div className="model-switch-list ocr-config-list">
        {filteredEndpoints.length === 0 && (
          <p className="model-switch-empty">没有匹配的 OCR 配置。</p>
        )}
        {filteredEndpoints.map((endpoint) => {
          const activeModelId = getActiveModelId(endpoint);
          return (
            <div
              key={endpoint.id}
              role="button"
              tabIndex={0}
              className={`model-switch-item ocr-config-list-item ${endpoint.id === selectedEndpointId ? 'is-selected' : ''}`}
              onClick={() => onSelect(endpoint.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelect(endpoint.id);
                }
              }}
            >
              <span className={`model-switch-health ${getHealthClass(endpoint)}`} />
              <span className="model-switch-item-copy">
                <strong>{endpoint.name || '未命名 OCR 配置'}</strong>
                <small>{activeModelId || '未选择模型'}</small>
                <span className="ocr-config-list-meta">
                  {endpoint.provider || 'custom'} · {endpoint.base_url || '未填写 Base URL'}
                </span>
              </span>
              <span className="ocr-config-list-badges">
                {endpoint.id === activeEndpointId && <em>当前</em>}
                <small className={`is-${endpoint.status || 'untested'}`}>{statusLabel[endpoint.status || 'untested']}</small>
              </span>
              <span className="ocr-config-list-actions" aria-label="OCR 配置操作">
                <button
                  type="button"
                  title="复制配置"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDuplicate(endpoint.id);
                  }}
                >
                  复制
                </button>
                <button
                  type="button"
                  title="删除配置"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete(endpoint.id);
                  }}
                >
                  删除
                </button>
              </span>
            </div>
          );
        })}
      </div>

      <p className="model-switch-local-note">
        API Key 仅保存在本机配置文件中。测试连接与模型列表拉取会通过 Electron 安全桥调用后端。
      </p>
    </aside>
  );
}
