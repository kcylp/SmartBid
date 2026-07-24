import type { OutlineItem } from '../../../shared/types/outline';

export type BusinessDraftOutlineStrategy = 'markdown' | 'chinese-numbering' | 'single';

export interface BusinessDraftOutlineResult {
  outline: OutlineItem[];
  strategy: BusinessDraftOutlineStrategy;
  preamble?: string;
  warning?: string;
}

export function buildBusinessDraftOutline(draft: string, fallbackTitle: string): BusinessDraftOutlineResult;
