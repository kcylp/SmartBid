import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useState } from 'react';
import { trackPageView } from '../../../shared/analytics/analytics';
import { useConfirm, useToast } from '../../../shared/ui';
import type { LibraryImage, LibraryImageCategory, ImageLibraryUpdatePatch } from '../types';

function formatFileSize(bytes: number) {
  if (!bytes) return '-';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function formatDate(value: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', { hour12: false });
}

function ImageKnowledgeBasePage() {
  const [images, setImages] = useState<LibraryImage[]>([]);
  const [categories, setCategories] = useState<LibraryImageCategory[]>([]);
  const [activeCategory, setActiveCategory] = useState('全部');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<LibraryImage | null>(null);
  const [previewing, setPreviewing] = useState<LibraryImage | null>(null);
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  async function reload() {
    try {
      setLoading(true);
      const bridge = window.citichic;
      if (!bridge) {
        setLoading(false);
        return;
      }
      const [list, cats] = await Promise.all([
        bridge.imageLibrary.list({ category: activeCategory, keyword }),
        bridge.imageLibrary.categories(),
      ]);
      setImages(list || []);
      setCategories(cats || []);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '读取图片库失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    trackPageView('image-knowledge-base/library');
  }, []);

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory, keyword]);

  async function handleImport() {
    if (importing) return;
    try {
      setImporting(true);
      const bridge = window.citichic;
      if (!bridge) {
        showToast('客户端未就绪，请稍候重试', 'error');
        return;
      }
      const result = await bridge.imageLibrary.importFiles();
      if (result.success) {
        showToast(result.message || '导入成功', 'success');
        await reload();
      } else {
        showToast(result.message || '未导入图片', result.message === '已取消选择' ? 'info' : 'error');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : '导入图片失败', 'error');
    } finally {
      setImporting(false);
    }
  }

  async function handleRemove(image: LibraryImage) {
    if (!(await confirm({ message: `确定删除图片“${image.name}”吗？`, tone: 'danger', confirmLabel: '删除' }))) return;
    const bridge = window.citichic;
    if (!bridge) return;
    try {
      await bridge.imageLibrary.remove(image.id);
      showToast('图片已删除', 'success');
      if (editing?.id === image.id) setEditing(null);
      if (previewing?.id === image.id) setPreviewing(null);
      await reload();
    } catch (error) {
      showToast(error instanceof Error ? error.message : '删除图片失败', 'error');
    }
  }

  const totalCount = categories.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="page-stack image-library-page">
      <section className="image-library-workspace-bar">
        <div className="image-library-breadcrumb">
          <span className="section-kicker">知识库</span>
          <strong>图片知识库</strong>
          <small>{images.length} 张图片 · {categories.length} 个分类</small>
        </div>
        <div className="image-library-toolbar-actions">
          <input
            className="image-library-search"
            placeholder="搜索名称、标签或备注"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          <button type="button" className="primary-action" onClick={() => void handleImport()} disabled={importing}>
            {importing ? '导入中...' : '上传图片'}
          </button>
        </div>
      </section>

      <section className="image-library-layout">
        <aside className="image-library-category-panel">
          <div className="image-library-panel-head">
            <strong>分类</strong>
            <span>{categories.length + 1}</span>
          </div>
          <div className="image-library-category-list">
            <button
              type="button"
              className={`image-library-category-item ${activeCategory === '全部' ? 'is-active' : ''}`}
              onClick={() => setActiveCategory('全部')}
            >
              <strong>全部</strong>
              <small>{totalCount}</small>
            </button>
            {categories.map((item) => (
              <button
                key={item.category}
                type="button"
                className={`image-library-category-item ${activeCategory === item.category ? 'is-active' : ''}`}
                onClick={() => setActiveCategory(item.category)}
              >
                <strong>{item.category}</strong>
                <small>{item.count}</small>
              </button>
            ))}
          </div>
        </aside>

        <main className="image-library-grid-panel">
          {loading ? (
            <div className="image-library-empty large">
              <strong>正在读取图片库...</strong>
              <p>请稍候，正在加载图片素材列表。</p>
            </div>
          ) : images.length ? (
            <div className="image-library-grid">
              {images.map((image) => (
                <article key={image.id} className="image-library-card">
                  <button
                    type="button"
                    className="image-library-thumb"
                    onClick={() => setPreviewing(image)}
                    title="点击查看大图"
                  >
                    {image.asset_url ? (
                      <img src={image.asset_url} alt={image.name} loading="lazy" />
                    ) : (
                      <span className="image-library-thumb-placeholder">无预览</span>
                    )}
                  </button>
                  <div className="image-library-card-body">
                    <strong title={image.name}>{image.name}</strong>
                    <small>
                      {image.category} · {formatFileSize(image.file_size)}
                      {image.width ? ` · ${image.width}×${image.height}` : ''}
                    </small>
                    {image.tags.length > 0 && (
                      <div className="image-library-tags">
                        {image.tags.slice(0, 4).map((tag) => (
                          <span key={tag} className="image-library-tag">{tag}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="image-library-card-actions">
                    <button type="button" onClick={() => setEditing(image)}>编辑</button>
                    <button type="button" onClick={() => setPreviewing(image)}>查看</button>
                    <button type="button" className="is-danger" onClick={() => void handleRemove(image)}>删除</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="image-library-empty large">
              <strong>{keyword || activeCategory !== '全部' ? '没有匹配的图片' : '图片库还是空的'}</strong>
              <p>点击右上角"上传图片"，导入图片素材、图示或视觉参考资料，供编写标书时复用。</p>
            </div>
          )}
        </main>
      </section>

      {editing && (
        <ImageEditDialog
          image={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { void reload(); }}
        />
      )}

      <Dialog.Root open={Boolean(previewing)} onOpenChange={(open) => !open && setPreviewing(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="image-library-preview-overlay" />
          <Dialog.Content className="image-library-preview">
            <Dialog.Close className="image-library-preview-close" aria-label="关闭">×</Dialog.Close>
            {previewing && (
              <>
                <div className="image-library-preview-image">
                  {previewing.asset_url ? (
                    <img src={previewing.asset_url} alt={previewing.name} />
                  ) : (
                    <span>无法预览</span>
                  )}
                </div>
                <div className="image-library-preview-meta">
                  <Dialog.Title>{previewing.name}</Dialog.Title>
                  <Dialog.Description asChild>
                    <div className="image-library-preview-detail">
                      <span>分类：{previewing.category}</span>
                      <span>大小：{formatFileSize(previewing.file_size)}{previewing.width ? ` · ${previewing.width}×${previewing.height}` : ''}</span>
                      <span>导入时间：{formatDate(previewing.created_at)}</span>
                      {previewing.tags.length > 0 && <span>标签：{previewing.tags.join('、')}</span>}
                      {previewing.note && <p>{previewing.note}</p>}
                    </div>
                  </Dialog.Description>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function ImageEditDialog({ image, onClose, onSaved }: { image: LibraryImage; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(image.name);
  const [category, setCategory] = useState(image.category);
  const [tagsText, setTagsText] = useState(image.tags.join('，'));
  const [note, setNote] = useState(image.note);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  async function handleSave() {
    const patch: ImageLibraryUpdatePatch = {
      name: name.trim() || image.name,
      category: category.trim() || '默认',
      tags: tagsText.split(/[，,\s]+/).map((tag) => tag.trim()).filter(Boolean),
      note,
    };
    try {
      setSaving(true);
      const bridge = window.citichic;
      if (!bridge) {
        showToast('客户端未就绪，请稍候重试', 'error');
        return;
      }
      await bridge.imageLibrary.update(image.id, patch);
      showToast('图片信息已更新', 'success');
      onSaved();
      onClose();
    } catch (error) {
      showToast(error instanceof Error ? error.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="content-regenerate-modal" />
        <Dialog.Content className="image-library-edit-card content-generation-config-card">
          <div className="content-regenerate-card-head">
            <span className="section-kicker">图片信息</span>
            <Dialog.Title>编辑图片素材</Dialog.Title>
          </div>
          <div className="image-library-edit-form">
            <label>
              <span>名称</span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="图片名称" />
            </label>
            <label>
              <span>分类</span>
              <input value={category} onChange={(event) => setCategory(event.target.value)} placeholder="如：现场照片、产品图示、资质扫描件" />
            </label>
            <label>
              <span>标签（逗号分隔）</span>
              <input value={tagsText} onChange={(event) => setTagsText(event.target.value)} placeholder="如：防爆, 矿用, 机器人" />
            </label>
            <label>
              <span>备注</span>
              <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="图片用途、来源或说明" />
            </label>
          </div>
          <div className="content-regenerate-actions">
            <Dialog.Close className="secondary-action" type="button">取消</Dialog.Close>
            <button type="button" className="primary-action" onClick={() => void handleSave()} disabled={saving}>
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default ImageKnowledgeBasePage;
