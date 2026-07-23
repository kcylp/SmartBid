export type BidWritingKind = 'technical' | 'business';

export interface BidWritingProject {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface BidWritingProjectList {
  active_project_id: string;
  projects: BidWritingProject[];
}

export interface BidWritingExportRecord {
  id: string;
  kind: BidWritingKind;
  file_name: string;
  path: string;
  template_name: string;
  sha256: string;
  size_bytes: number;
  preflight: unknown;
  exported_at: string;
}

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
  project_id: string;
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