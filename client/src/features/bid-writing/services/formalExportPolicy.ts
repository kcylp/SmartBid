import type { BidWritingKind } from '../types';

export function canExportFormalWordFromWorkbench(kind: BidWritingKind): boolean {
  return kind === 'business';
}
