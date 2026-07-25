interface CategoryManagerProps {
  tags: string[];
  activeTag: string;
  totalCount: number;
  onChange: (tag: string) => void;
}
export default function CategoryManager({ tags, activeTag, totalCount, onChange }: CategoryManagerProps) {
  return (
    <aside className="doc-md-tags-panel">
      <div className="doc-md-panel-head">
        <strong>标签分类</strong>
        <span>{tags.length + 1}</span>
      </div>
      <div className="doc-md-tag-list">
        <button type="button" className={activeTag === '全部' ? 'is-active' : ''} onClick={() => onChange('全部')}>
          <strong>全部</strong>
          <small>{totalCount}</small>
        </button>
        {tags.map((tag) => (
          <button type="button" key={tag} className={activeTag === tag ? 'is-active' : ''} onClick={() => onChange(tag)}>
            <strong>{tag}</strong>
          </button>
        ))}
      </div>
    </aside>
  );
}
