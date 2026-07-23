export type BidWritingKind = 'technical' | 'business';

export type BidWritingMaterialRole =
  | 'tender'
  | 'agreement'
  | 'product'
  | 'history'
  | 'template'
  | 'company'
  | 'quotation'
  | 'reference';

export interface BidWritingMaterial {
  id: string;
  name: string;
  role: BidWritingMaterialRole;
  content: string;
  parser_provider: string;
  enabled: boolean;
  added_at: string;
}

export interface BidWritingMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface BidWritingWorkspaceState {
  kind: BidWritingKind;
  instruction: string;
  analysis: string;
  materials: BidWritingMaterial[];
  messages: BidWritingMessage[];
  draft: string;
  draft_updated_at: string;
  updated_at: string;
}

export interface BidWritingActionResult {
  success: boolean;
  message?: string;
  workspace: BidWritingWorkspaceState;
}