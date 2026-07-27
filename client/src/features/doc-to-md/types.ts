export interface DocToMdRecord {
  id: string;
  source_name: string;
  source_path: string;
  extension: string;
  size_bytes: number;
  modified_at: string;
  markdown_path: string;
  images_dir: string;
  tags: string[];
  metadata: {
    format?: string;
    image_count?: number;
    [key: string]: unknown;
  };
  warnings: string[];
  created_at: string;
  updated_at: string;
}

export interface DocToMdRecordWithMarkdown extends DocToMdRecord {
  markdown: string;
}

export interface DocToMdListResult {
  records: DocToMdRecord[];
  tags: string[];
  root_dir: string;
}

export interface DocToMdOcrRequest {
  requested?: boolean;
  confirmed?: boolean;
  endpoint_id?: string;
  prompt?: string;
  /** @deprecated TASK-004 replaces the legacy renderer form with endpoint selection. */
  endpoint?: string;
  /** @deprecated Ignored by the Electron OCR service. */
  apiKey?: string;
  /** @deprecated Ignored by the Electron OCR service. */
  model?: string;
}

export interface DocToMdConvertPayload {
  filePath?: string;
  filePaths?: string[];
  tags?: string[];
  preserveImages?: boolean;
  ocr?: DocToMdOcrRequest;
}

export interface DocToMdConvertResult {
  canceled: boolean;
  record?: DocToMdRecordWithMarkdown | null;
  records: DocToMdRecordWithMarkdown[];
}

export interface DocToMdSavePayload {
  id?: string;
  ids?: string[];
  recordIds?: string[];
  format?: 'md' | 'zip';
  targetPath?: string;
  action?: 'update-tags';
  tags?: string[];
}

export interface DocToMdSaveResult {
  canceled?: boolean;
  success?: boolean;
  path?: string;
  images_dir?: string;
  count?: number;
}

export interface DocToMdDeleteResult {
  success: boolean;
  id?: string;
  ids: string[];
  count: number;
}
