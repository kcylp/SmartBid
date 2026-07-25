interface FileUploaderProps {
  converting: boolean;
  tagInput: string;
  selectedCount: number;
  onTagInputChange: (value: string) => void;
  onConvert: () => void;
  onExportSelected: () => void;
}
export default function FileUploader({ converting, tagInput, selectedCount, onTagInputChange, onConvert, onExportSelected }: FileUploaderProps) {
  return (
    <section className="doc-md-uploader panel">
      <div>
        <span className="section-kicker">资料预处理</span>
        <h2>任意文档转 Markdown</h2>
        <p>支持 Word、PDF、PPT、Excel、HTML、TXT 和 Markdown；图片会提取到同目录 images 文件夹，正文使用相对路径引用。</p>
      </div>
      <div className="doc-md-uploader-controls">
        <label>
          <span>本次标签</span>
          <input
            value={tagInput}
            onChange={(event) => onTagInputChange(event.target.value)}
            placeholder="例如：技术要求 参考方案 产品手册"
          />
        </label>
        <div className="doc-md-actions-row">
          <button type="button" className="primary-action" onClick={onConvert} disabled={converting}>
            {converting ? '转换中...' : '选择文件并转换'}
          </button>
          <button type="button" className="secondary-action" onClick={onExportSelected} disabled={selectedCount === 0}>
            导出选中 ZIP{selectedCount ? ` (${selectedCount})` : ''}
          </button>
        </div>
      </div>
    </section>
  );
}
