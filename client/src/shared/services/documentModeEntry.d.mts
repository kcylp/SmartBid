import type { BidWritingWorkspaceState } from '../../features/bid-writing/types';
import type { TechnicalPlanState } from '../../features/technical-plan/types';

export type DocumentMode = 'business' | 'technical';
export type DocumentModeSection = 'business-bid' | 'technical-plan' | 'existing-plan-expansion';

export interface DocumentModeOption {
  label: string;
  badgeLabel: string;
  hint: string;
  decisionHint: string;
}

export const DOCUMENT_MODE_OPTIONS: Readonly<Record<DocumentMode, Readonly<DocumentModeOption>>>;

export function isDocumentModeEntry(section: string): section is DocumentModeSection;
export function hasBidWritingContent(workspace?: Partial<BidWritingWorkspaceState> | null): boolean;
export function hasTechnicalPlanContent(state?: Partial<TechnicalPlanState> | null): boolean;
export function shouldConfirmDocumentModeEntry(
  section: string,
  context?: {
    businessWorkspace?: Partial<BidWritingWorkspaceState> | null;
    technicalState?: Partial<TechnicalPlanState> | null;
  },
): boolean;
export function resolveDocumentModeTarget(
  mode: DocumentMode,
  requestedSection: string,
): DocumentModeSection;
