import { useCallback, useEffect, useState } from 'react';
import type { DocToMdConvertPayload, DocToMdListResult, DocToMdRecord, DocToMdRecordWithMarkdown, DocToMdSavePayload } from '../types';

const emptyList: DocToMdListResult = { records: [], tags: [], root_dir: '' };

export function useConversion(activeTag: string) {
  const [listResult, setListResult] = useState<DocToMdListResult>(emptyList);
  const [selectedRecord, setSelectedRecord] = useState<DocToMdRecordWithMarkdown | null>(null);
  const [loading, setLoading] = useState(true);

  const getBridge = useCallback(() => {
    const bridge = window.citichic?.docToMd;
    if (!bridge) throw new Error('文档转换服务未就绪，请稍后重试');
    return bridge;
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getBridge().list(activeTag && activeTag !== '全部' ? { tag: activeTag } : {});
      setListResult(result || emptyList);
      return result || emptyList;
    } finally {
      setLoading(false);
    }
  }, [activeTag, getBridge]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const convert = useCallback(async (payload: DocToMdConvertPayload = {}) => {
    const result = await getBridge().convert(payload);
    await reload();
    const first = result.records?.[0] || result.record || null;
    if (first) setSelectedRecord(first);
    return result;
  }, [getBridge, reload]);

  const read = useCallback(async (record: DocToMdRecord) => {
    const nextRecord = await getBridge().read(record.id);
    setSelectedRecord(nextRecord);
    return nextRecord;
  }, [getBridge]);

  const save = useCallback(async (payload: DocToMdSavePayload) => getBridge().save(payload), [getBridge]);

  const updateTags = useCallback(async (id: string, tags: string[]) => {
    const updated = await getBridge().updateTags(id, tags);
    await reload();
    if (selectedRecord?.id === id) {
      setSelectedRecord({ ...selectedRecord, tags: updated.tags, updated_at: updated.updated_at });
    }
    return updated;
  }, [getBridge, reload, selectedRecord]);

  const remove = useCallback(async (id: string) => {
    await getBridge().delete(id);
    if (selectedRecord?.id === id) setSelectedRecord(null);
    await reload();
  }, [getBridge, reload, selectedRecord]);

  const removeMany = useCallback(async (ids: string[]) => {
    await getBridge().delete(ids);
    if (selectedRecord && ids.includes(selectedRecord.id)) setSelectedRecord(null);
    await reload();
  }, [getBridge, reload, selectedRecord]);

  return {
    listResult,
    selectedRecord,
    loading,
    reload,
    convert,
    read,
    save,
    updateTags,
    remove,
    removeMany,
    setSelectedRecord,
  };
}
