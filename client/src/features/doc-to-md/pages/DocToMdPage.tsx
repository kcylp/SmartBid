import { useEffect, useMemo, useState } from 'react';
import { trackPageView } from '../../../shared/analytics/analytics';
import { useConfirm, useToast } from '../../../shared/ui';
import CategoryManager from '../components/CategoryManager';
import ConversionResult from '../components/ConversionResult';
import FileUploader from '../components/FileUploader';
import OcrTrigger from '../components/OcrTrigger';
import { useConversion } from '../hooks/useConversion';
import type { DocToMdOcrRequest, DocToMdRecord } from '../types';

function parseTags(value: string) {
  return [...new Set(String(value || '').split(/[，,;；\s]+/).map((item) => item.trim()).filter(Boolean))];
}
function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', { hour12: false });
}

function formatExt(record: DocToMdRecord) {
  return (record.extension || '').replace(/^\./, '').toUpperCase() || 'DOC';
}

interface DocToMdPageProps {
  onOpenOcrConfig?: () => void;
}

export default function DocToMdPage({ onOpenOcrConfig }: DocToMdPageProps) {
  const [activeTag, setActiveTag] = useState('全部');
  const [tagInput, setTagInput] = useState('');
  const [converting, setConverting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const { showToast } = useToast();
  const { confirm, prompt } = useConfirm();
  const { listResult, selectedRecord, loading, convert, read, save, updateTags, remove } = useConversion(activeTag);

  useEffect(() => {
    trackPageView('doc-to-md/home');
  }, []);

  useEffect(() => {
    setSelectedIds((ids) => ids.filter((id) => listResult.records.some((record) => record.id === id)));
  }, [listResult.records]);

  const records = listResult.records;
  const selectedCount = selectedIds.length;
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  async function runConvert(ocr?: DocToMdOcrRequest) {
    if (converting) return;
    setConverting(true);
    try {
      const result = await convert({ tags: parseTags(tagInput), preserveImages: true, ocr });
      if (result.canceled) {
        showToast('已取消选择文件', 'info');
      } else {
        showToast(`已转换 ${result.records.length} 个文档`, 'success');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : '文档转换失败', 'error');
    } finally {
      setConverting(false);
    }
  }

  async function handleRead(record: DocToMdRecord) {
    try {
      await read(record);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '读取转换结果失败', 'error');
    }
  }

  async function handleExportCurrent() {
    if (!selectedRecord) return;
    try {
      const result = await save({ id: selectedRecord.id, format: 'md' });
      if (!result.canceled) showToast(result.path ? `已导出：${result.path}` : 'Markdown 已导出', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '导出 Markdown 失败', 'error');
    }
  }

  async function handleExportSelected() {
    if (selectedIds.length === 0) return;
    try {
      const result = await save({ ids: selectedIds, format: 'zip' });
      if (!result.canceled) showToast(result.path ? `已导出 ZIP：${result.path}` : 'ZIP 已导出', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '批量导出失败', 'error');
    }
  }

  async function handleEditTags() {
    if (!selectedRecord) return;
    const value = await prompt({
      title: '编辑标签',
      message: '多个标签可用空格、逗号或分号分隔。',
      defaultValue: selectedRecord.tags.join(' '),
      placeholder: '例如：参考方案 产品手册',
      confirmLabel: '保存',
    });
    if (value === null) return;
    try {
      await updateTags(selectedRecord.id, parseTags(value));
      showToast('标签已更新', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '更新标签失败', 'error');
    }
  }

  async function handleDelete() {
    if (!selectedRecord) return;
    const ok = await confirm({
      title: '删除转换记录',
      message: `确定删除“${selectedRecord.source_name}”及其转换后的 Markdown 和图片吗？`,
      confirmLabel: '删除',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await remove(selectedRecord.id);
      showToast('转换记录已删除', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '删除失败', 'error');
    }
  }

  function toggleSelected(recordId: string) {
    setSelectedIds((ids) => (ids.includes(recordId) ? ids.filter((id) => id !== recordId) : [...ids, recordId]));
  }

  return (
    <div className="page-stack doc-md-page">
      <FileUploader
        converting={converting}
        tagInput={tagInput}
        selectedCount={selectedCount}
        onTagInputChange={setTagInput}
        onConvert={() => void runConvert()}
        onExportSelected={() => void handleExportSelected()}
      />

      <OcrTrigger converting={converting} onConvert={(ocr) => void runConvert(ocr)} onOpenOcrConfig={onOpenOcrConfig} />

      <section className="doc-md-layout">
        <CategoryManager tags={listResult.tags} activeTag={activeTag} totalCount={records.length} onChange={setActiveTag} />
        <section className="doc-md-history-panel panel">
          <div className="doc-md-panel-head">
            <strong>转换历史</strong>
            <span>{loading ? '读取中' : `${records.length} 条`}</span>
          </div>
          <div className="doc-md-history-list">
            {loading ? (
              <div className="doc-md-empty-state"><strong>正在读取历史...</strong></div>
            ) : records.length ? records.map((record) => (
              <button
                type="button"
                key={record.id}
                className={`doc-md-history-item ${selectedRecord?.id === record.id ? 'is-active' : ''}`}
                onClick={() => void handleRead(record)}
              >
                <input
                  type="checkbox"
                  checked={selectedIdSet.has(record.id)}
                  onChange={(event) => { event.stopPropagation(); toggleSelected(record.id); }}
                  onClick={(event) => event.stopPropagation()}
                  aria-label={`选择 ${record.source_name}`}
                />
                <span className="doc-md-file-badge">{formatExt(record)}</span>
                <span className="doc-md-history-copy">
                  <strong title={record.source_name}>{record.source_name}</strong>
                  <small>{formatDate(record.created_at)} · 图片 {record.metadata?.image_count || 0}</small>
                  {record.tags.length > 0 && <em>{record.tags.join(' / ')}</em>}
                </span>
              </button>
            )) : (
              <div className="doc-md-empty-state">
                <strong>暂无转换记录</strong>
                <p>选择一个或多个文档后，会在这里形成可筛选、可导出的 Markdown 资产。</p>
              </div>
            )}
          </div>
        </section>

        <ConversionResult
          record={selectedRecord}
          onExport={() => void handleExportCurrent()}
          onEditTags={() => void handleEditTags()}
          onDelete={() => void handleDelete()}
        />
      </section>
    </div>
  );
}
