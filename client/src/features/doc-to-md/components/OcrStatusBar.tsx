import type { OcrModelEndpoint, OcrParseMode } from '../../../shared/types/config';

const parseModeOptions: Array<{ value: OcrParseMode; title: string; description: string }> = [
  { value: 'auto', title: '自动', description: '优先读取文字层，扫描页自动调用 OCR。' },
  { value: 'force-ocr', title: '强制 OCR', description: '所有 PDF 页面都交给 OCR 重新识别。' },
  { value: 'local-only', title: '仅本地', description: '只使用本地文字层，不调用 OCR 服务。' },
];

const statusText: Record<string, string> = {
  available: '可用',
  unavailable: '不可用',
  untested: '未测试',
  disabled: '已停用',
  missing: '未配置',
};

interface OcrStatusBarProps {
  endpoint: OcrModelEndpoint | null;
  parseMode: OcrParseMode;
  loading?: boolean;
  disabled?: boolean;
  onNavigateToConfig?: () => void;
  onChangeParseMode: (mode: OcrParseMode) => void;
}

function getActiveModelName(endpoint: OcrModelEndpoint | null) {
  if (!endpoint) return '未选择模型';
  const activeModel = endpoint.models?.find((model) => model.id === endpoint.active_model_id);
  return activeModel?.name || activeModel?.id || endpoint.active_model_id || '未选择模型';
}

function getEndpointStatus(endpoint: OcrModelEndpoint | null) {
  if (!endpoint) return 'missing';
  if (endpoint.enabled === false) return 'disabled';
  return endpoint.status || 'untested';
}

export default function OcrStatusBar({
  endpoint,
  parseMode,
  loading = false,
  disabled = false,
  onNavigateToConfig,
  onChangeParseMode,
}: OcrStatusBarProps) {
  const status = getEndpointStatus(endpoint);
  const hasUsableEndpoint = Boolean(endpoint && endpoint.enabled !== false);

  return (
    <section className={`doc-md-ocr panel ${hasUsableEndpoint ? '' : 'is-missing'}`}>
      <div className="doc-md-ocr-head">
        <div>
          <span className="section-kicker">文档解析</span>
          <strong>OCR / PDF 智能解析</strong>
          <p>本地文字层优先，扫描页面按解析模式自动交给已配置的 OCR 服务。</p>
        </div>
        <div className="doc-md-ocr-actions">
          {onNavigateToConfig && (
            <button type="button" className="secondary-action" onClick={onNavigateToConfig}>
              去 OCR 配置
            </button>
          )}
        </div>
      </div>

      <div className="doc-md-ocr-status">
        <div className="doc-md-ocr-summary">
          <span className={`doc-md-ocr-badge is-${status}`}>{loading ? '读取中' : statusText[status] || status}</span>
          <div>
            <strong>{endpoint?.name || '尚未配置 OCR 服务'}</strong>
            <small>{endpoint ? `${getActiveModelName(endpoint)} · ${endpoint.protocol}` : '扫描 PDF 需要先配置 OCR / 视觉模型。'}</small>
          </div>
        </div>
        {!hasUsableEndpoint && (
          <p className="doc-md-ocr-empty">请先添加并启用 OCR 端点，扫描 PDF 或强制 OCR 模式才能正常识别。</p>
        )}
      </div>

      <div className="doc-md-parse-modes" role="radiogroup" aria-label="OCR 解析模式">
        {parseModeOptions.map((option) => (
          <label className={`doc-md-parse-option ${parseMode === option.value ? 'is-active' : ''}`} key={option.value}>
            <input
              type="radio"
              name="doc-md-parse-mode"
              value={option.value}
              checked={parseMode === option.value}
              disabled={disabled || loading}
              onChange={() => onChangeParseMode(option.value)}
            />
            <span>
              <strong>{option.title}</strong>
              <small>{option.description}</small>
            </span>
          </label>
        ))}
      </div>
    </section>
  );
}
