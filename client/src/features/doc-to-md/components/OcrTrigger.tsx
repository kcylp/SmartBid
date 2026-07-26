import { useState } from 'react';
import type { DocToMdOcrRequest } from '../types';

interface OcrTriggerProps {
  converting: boolean;
  onConvert: (ocr: DocToMdOcrRequest) => void;
  onOpenOcrConfig?: () => void;
}
export default function OcrTrigger({ converting, onConvert, onOpenOcrConfig }: OcrTriggerProps) {
  const [expanded, setExpanded] = useState(false);
  const [endpoint, setEndpoint] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [prompt, setPrompt] = useState('请对该文件进行 OCR，保留全部可见文字、表格信息和列表结构，输出 Markdown。');
  const [confirmed, setConfirmed] = useState(false);

  return (
    <section className="doc-md-ocr panel">
      <div className="doc-md-ocr-head">
        <div>
          <span className="section-kicker">可选增强</span>
          <strong>外部 OCR / 多模态识别</strong>
          <p>仅扫描件或图片型 PDF 需要。触发时会把本次文件内容发送到你填写的外部模型接口，API Key 只在本次调用中使用。</p>
        </div>
        <div className="doc-md-ocr-actions">
          {onOpenOcrConfig && (
            <button type="button" className="secondary-action" onClick={onOpenOcrConfig}>
              → 配置中心
            </button>
          )}
          <button type="button" className="secondary-action" onClick={() => setExpanded((value) => !value)}>
            {expanded ? '收起 OCR' : '配置 OCR'}
          </button>
        </div>
      </div>
      {expanded && (
        <div className="doc-md-ocr-grid">
          <label>
            <span>接口地址</span>
            <input value={endpoint} onChange={(event) => setEndpoint(event.target.value)} placeholder="https://api.example.com 或 /v1/chat/completions" />
          </label>
          <label>
            <span>模型名称</span>
            <input value={model} onChange={(event) => setModel(event.target.value)} placeholder="例如：gpt-4o-mini / qwen-vl / 自定义模型" />
          </label>
          <label>
            <span>API Key</span>
            <input value={apiKey} onChange={(event) => setApiKey(event.target.value)} type="password" autoComplete="off" placeholder="仅本次调用使用，不保存" />
          </label>
          <label className="doc-md-ocr-prompt">
            <span>OCR 提示词</span>
            <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={3} />
          </label>
          <label className="doc-md-ocr-confirm">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            <span>我确认本次文件允许发送到外部 OCR / 多模态服务进行识别。</span>
          </label>
          <button
            type="button"
            className="primary-action"
            disabled={converting || !confirmed || !endpoint.trim() || !apiKey.trim() || !model.trim()}
            onClick={() => onConvert({ requested: true, confirmed, endpoint, apiKey, model, prompt })}
          >
            {converting ? '识别中...' : '选择文件并 OCR 转换'}
          </button>
        </div>
      )}
    </section>
  );
}
