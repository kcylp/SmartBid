import type { DocToMdRecordWithMarkdown } from '../types';

interface ConversionResultProps {
  record: DocToMdRecordWithMarkdown | null;
  onExport: () => void;
  onEditTags: () => void;
  onDelete: () => void;
}
function formatBytes(bytes: number) {
  if (!bytes) return '-';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', { hour12: false });
}

export default function ConversionResult({ record, onExport, onEditTags, onDelete }: ConversionResultProps) {
  if (!record) {
    return (
      <section className="doc-md-result-panel panel">
        <div className="doc-md-empty-state">
          <strong>还没有选择转换结果</strong>
          <p>选择左侧历史记录，或点击“选择文件并转换”生成新的 Markdown。</p>
        </div>
      </section>
    );
  }

  return (
    <section className="doc-md-result-panel panel">
      <div className="doc-md-result-head">
        <div>
          <span className="section-kicker">转换结果</span>
          <h3>{record.source_name}</h3>
          <small>{record.extension} · {formatBytes(record.size_bytes)} · {formatDate(record.created_at)}</small>
        </div>
        <div className="doc-md-actions-row">
          <button type="button" className="secondary-action" onClick={onEditTags}>编辑标签</button>
          <button type="button" className="secondary-action" onClick={onExport}>导出 MD</button>
          <button type="button" className="secondary-action is-danger" onClick={onDelete}>删除</button>
        </div>
      </div>

      <div className="doc-md-meta-row">
        <span>图片 {record.metadata?.image_count || 0}</span>
        <span>Markdown：{record.markdown_path}</span>
      </div>
      {record.tags.length > 0 && (
        <div className="doc-md-inline-tags">
          {record.tags.map((tag) => <span key={tag}>{tag}</span>)}
        </div>
      )}
      {record.warnings.length > 0 && (
        <div className="doc-md-warning-box">
          {record.warnings.map((warning) => <span key={warning}>{warning}</span>)}
        </div>
      )}
      <textarea className="doc-md-markdown-preview" value={record.markdown} readOnly spellCheck={false} />
    </section>
  );
}
