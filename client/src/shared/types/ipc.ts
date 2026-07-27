import backgroundTaskTypeCatalog from '../../../shared/background-task-types.json';
import type { AiHttpErrorPayload, ChatCompletionRequest, JsonCompletionRequest } from './ai';
import type { DuplicateCheckWorkspaceState, FileSelectionResult } from './bid';
import type { BidWritingActionResult, BidWritingExportRecord, BidWritingKind, BidWritingMaterialRole, BidWritingProject, BidWritingProjectList, BidWritingWorkspaceState } from '../../features/bid-writing/types';
import type { ClientConfig, ConfigSaveResult, ImageModelTestResult, ModelListResult, OcrModelEndpoint, OcrModelStatus, OcrParseMode, UpdateChannel } from './config';
import type { KnowledgeAnalysisSnapshot, KnowledgeBaseEvent, KnowledgeBaseIndex, KnowledgeBaseIndexMutationResult, KnowledgeBaseMigrationResult, KnowledgeBaseMigrationStatus, KnowledgeBaseMutationResult, KnowledgeBaseRetryDocumentResult, KnowledgeBaseStartMatchingResult, KnowledgeBaseUploadResult, KnowledgeDocument, KnowledgeFolder, KnowledgeItem } from '../../features/knowledge-base/types';
import type { RejectionCheckWorkspaceState, RejectionDocumentRole } from '../../features/rejection-check/types';
import type { LibraryImage, LibraryImageCategory, ImageLibraryListFilter, ImageLibraryImportResult, ImageLibraryUpdatePatch } from '../../features/image-knowledge-base/types';
import type { AiEvaluationResult, AiEvaluationPickResult, AiEvaluationRequest } from '../../features/ai-evaluation/types';
import type { DocToMdConvertPayload, DocToMdConvertResult, DocToMdDeleteResult, DocToMdListResult, DocToMdRecord, DocToMdRecordWithMarkdown, DocToMdSavePayload, DocToMdSaveResult } from '../../features/doc-to-md/types';
import type { PlatformBrandConfig, PlatformCompany, PlatformCreateCompanyPayload, PlatformCreateUserPayload, PlatformDepartment, PlatformEntitlement, PlatformEntitlementCheck, PlatformEntitlementRecord, PlatformSession, PlatformUser } from '../../features/platform/types';
import type { BidAnalysisMode, BidAnalysisTaskState, BidSectionMode, ContentGenerationOptions, ContentGenerationPlanState, ContentGenerationRuntimeState, ContentGenerationSectionState, DetectedBidSection, GlobalFactGroupState, OriginalPlanUsage, SaveOutlineRequest, TechnicalPlanState, TechnicalPlanStep, TechnicalPlanWorkflowKind } from '../../features/technical-plan/types';
import type { ExportFormatConfig, ExportTemplateRecord } from './exportFormat';
import type { OutlineData, OutlineExpansionMode } from './outline';
import type { TenderAnnouncement, TenderAnnouncementTransferPayload, TenderRadarConnectionResult, TenderRadarFetchLog, TenderRadarFetchResult, TenderRadarKeyword, TenderRadarMutationResult, TenderRadarQueryFilters, TenderRadarQueryResult, TenderRadarSource, TenderRadarStatus, TenderRadarStatusEvent } from '../../features/bid-opportunity/types';

export type BackgroundTaskType = keyof typeof backgroundTaskTypeCatalog;

export type BackgroundTaskStatus = 'running' | 'pausing' | 'paused' | 'success' | 'error';

export interface BackgroundTaskBase<TType extends BackgroundTaskType> {
  task_id: string;
  type: TType;
  group: 'technical-plan' | 'rejection-check' | 'duplicate-check';
  step: number;
  lock_policy: 'none' | 'group-exclusive' | 'scope-exclusive';
  scope_id?: string;
  project_id?: string;
  payload_signature?: string;
  status: BackgroundTaskStatus;
  progress: number;
  logs: string[];
  started_at: string;
  updated_at: string;
  message?: string;
  phase?: string;
  error?: string;
}

export type BackgroundTask = {
  [TType in BackgroundTaskType]: BackgroundTaskBase<TType>;
}[BackgroundTaskType];

export interface TaskEvent<TState = unknown, TRejectionCheckState = unknown, TDuplicateCheckState = unknown> {
  project_id?: string;
  task: BackgroundTask;
  technicalPlan?: TState;
  technicalPlanPatch?: Partial<TechnicalPlanState>;
  bidItem?: BidAnalysisTaskState;
  outlineData?: OutlineData | null;
  contentSection?: ContentGenerationSectionState;
  contentPlan?: { nodeId: string; value: ContentGenerationPlanState | null };
  contentRuntime?: ContentGenerationRuntimeState;
  rejectionCheck?: TRejectionCheckState;
  duplicateCheck?: TDuplicateCheckState;
}

export interface WordExportProgressEvent {
  requestId?: string;
  phase: 'running' | 'success' | 'error' | 'canceled';
  progress: number;
  message: string;
  warnings?: string[];
}

export interface ExportPreflightFinding {
  type: string;
  value: string;
  material_id: string;
  material_name: string;
}

export interface ExportPreflightResult {
  findings: ExportPreflightFinding[];
  blocking: boolean;
  overridden?: boolean;
}

export interface WordExportResult {
  success: boolean;
  canceled?: boolean;
  blocked?: boolean;
  path?: string;
  file_name?: string;
  message?: string;
  warnings?: string[];
  sha256?: string;
  size_bytes?: number;
  exported_at?: string;
  project_id?: string;
  document_kind?: BidWritingKind;
  template_name?: string;
  preflight?: ExportPreflightResult;
}

export interface RequiredOnlineServiceStatus {
  id: string;
  label: string;
  domain: string;
  available: boolean;
  checked: boolean;
}

export interface RequiredOnlineServicesStatus {
  checked: boolean;
  services: RequiredOnlineServiceStatus[];
  unavailableServices: RequiredOnlineServiceStatus[];
}

export interface DeveloperTextTokenStats {
  request_count: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  cached_tokens: number;
  cache_ratio: number;
}

export interface DeveloperExpansionReplaceTestPayload {
  sectionId: string;
  sectionTitle: string;
  sectionDescription?: string;
  content: string;
  selectedText: string;
}

export interface DeveloperExpansionReplacePatch {
  operation: string;
  anchor?: string;
  target_text?: string;
  content: string;
}

export type DeveloperExpansionReplaceTestStatus = 'replace-success' | 'blocked';

export interface DeveloperExpansionReplaceTestDiagnostics {
  status: DeveloperExpansionReplaceTestStatus;
  matchStrategy: string;
  matchStart: number;
  matchEnd: number;
  matchedText: string;
  targetTextMatched: boolean;
  targetTextKey: string;
  candidateCount: number;
  contentOccurrencesBefore: number;
  contentOccurrencesAfter: number;
  charsBefore: number;
  charsAfter: number;
  deltaChars: number;
  error: string;
}

export interface DeveloperExpansionReplaceTestResult {
  success: boolean;
  status: DeveloperExpansionReplaceTestStatus;
  sectionId: string;
  sectionTitle: string;
  rawPatch: DeveloperExpansionReplacePatch;
  appliedPatch: DeveloperExpansionReplacePatch;
  diagnostics: DeveloperExpansionReplaceTestDiagnostics;
  applyError?: string;
  originalContent: string;
  selectedText: string;
  nextContent: string;
}

export interface LatestReleaseInfo {
  version: string;
  name: string;
  body: string;
  published_at: string;
  html_url: string;
  download_url?: string;
  channel?: UpdateChannel;
}

export interface UpdateCheckResult {
  enabled: boolean;
  updateAvailable: boolean;
  version?: string;
  downloaded?: boolean;
  failed?: boolean;
  message?: string;
  channel?: UpdateChannel;
}

export interface UpdateInstallResult {
  success: boolean;
  message?: string;
}

export interface GpuHardwareAccelerationStatus {
  configured: boolean;
  enabled: boolean;
  currentEnabled: boolean;
  trial: boolean;
  forcedDisabled: boolean;
}

export type WorkspaceDatabasePhase = 'checking' | 'repairing' | 'backing-up' | 'upgrading' | 'ready' | 'error';

export interface WorkspaceDatabaseStatus {
  phase: WorkspaceDatabasePhase;
  ready: boolean;
  message: string;
  updatedAt?: string;
  currentVersion?: number;
  targetVersion?: number;
  migrationVersion?: number;
  migrationDescription?: string;
}

export type AgentSelfCheckStepStatus = 'pending' | 'running' | 'success' | 'error';
export type AgentSelfCheckStatus = 'normal' | 'error' | 'busy';

export type AgentRuntimePhase = 'stopped' | 'starting' | 'idle' | 'running' | 'aborting' | 'unhealthy' | 'restarting' | 'closing';

export interface AgentRuntimeActiveTask {
  task_id: string;
  title: string;
  stage: string;
  progress_text: string;
  started_at: string;
  last_activity_at: string;
  last_progress_at?: string;
  elapsed_seconds: number;
  idle_seconds: number;
}

export type LicenseStatusValue = 'missing' | 'active' | 'expired' | 'invalid' | 'invalidated' | 'machine_mismatch' | 'refresh_failed' | 'debug_disabled';

export interface LicenseRuntimeStatus {
  status: LicenseStatusValue | string;
  plan: 'free' | 'personal_premium' | 'enterprise_premium' | string;
  expiresAt: string;
  licenseExpiresAt: string;
  licenseStatus: string;
  activationMode: 'online' | 'offline' | 'debug_disabled' | string;
  sourceTrusted: boolean;
  sourceTrustedText: string;
  untrustedReason: string;
  machineFingerprintHash: string;
  fingerprintVersion: string;
  buildTrusted: boolean;
  buildChanged: boolean;
  buildId: string;
  keyId: string;
  lastCheckedAt: string;
  refreshError?: string;
  config: {
    freeLicenseDays: number;
    expirePopupEnabled: boolean;
    expirePopupDismissible: boolean;
  };
}

export interface LicenseOfflineActivationResult {
  success: boolean;
  canceled?: boolean;
  message: string;
  status: LicenseRuntimeStatus;
}

export interface AgentRuntimeStatus {
  phase: AgentRuntimePhase;
  healthy: boolean;
  message: string;
  updated_at: string;
  last_health_at?: string;
  last_health_error?: string;
  restart_pending?: boolean;
  restart_pending_reason?: string;
  active_task?: AgentRuntimeActiveTask | null;
  queued_count?: number;
  queued_tasks?: Array<{
    task_id: string;
    title: string;
    queued_at: string;
    position: number;
  }>;
  proxy?: {
    active: number;
    queued: number;
    limit: number;
  };
  opencode?: {
    pid: number;
    base_url?: string;
    port?: number;
    last_exit_code?: number | null;
    last_exit_signal?: string;
  };
}

export interface AgentRunFile {
  path: string;
  content: string;
}

export interface AgentRunPayload {
  task_id?: string;
  title?: string;
  task?: string;
  prompt?: string;
  output_file?: string;
  files?: AgentRunFile[];
  timeout_ms?: number;
  max_retries?: number;
  agent?: string;
}

export interface AgentRetryAttempt {
  attempt: number;
  at: string;
  error: string;
  output_chars: number;
}

export interface AgentRunResult {
  success: boolean;
  status?: 'busy' | string;
  skipped?: boolean;
  message?: string;
  task_id?: string;
  title?: string;
  workspace_dir?: string;
  runtime_workspace_dir?: string;
  runtime_root?: string;
  output_file?: string;
  output_content?: string;
  assistant_text?: string;
  diff?: unknown[];
  session_id?: string;
  retry_count?: number;
  retry_attempts?: AgentRetryAttempt[];
  validation_result?: unknown;
  active_task?: AgentRuntimeActiveTask | null;
  opencode_request_log?: unknown[];
  opencode_stderr_tail?: string;
  opencode_stdout_tail?: string;
}

export interface AgentSelfCheckStep {
  id: string;
  label: string;
  status: AgentSelfCheckStepStatus;
  message?: string;
  updated_at?: string;
}

export type AgentToolCheckStatus = 'success' | 'warning' | 'error';

export interface AgentToolCheckResult {
  id: string;
  label: string;
  command: string;
  type: 'bundled' | 'shim' | string;
  critical?: boolean;
  status: AgentToolCheckStatus;
  message: string;
  expected_path?: string;
  resolved_type?: string;
  resolved_source?: string;
  exit_code?: number;
  duration_ms?: number;
  stdout?: string;
  stderr?: string;
}

export interface AgentSelfCheckDiagnostics {
  name?: string;
  message?: string;
  stage?: string;
  stack?: string;
  agent_task_id?: string;
  agent_title?: string;
  agent_workspace_dir?: string;
  agent_runtime_root?: string;
  agent_output_file?: string;
  agent_output_path?: string;
  agent_partial_output_chars?: number;
  agent_partial_output?: string;
  opencode_binary_path?: string;
  opencode_base_url?: string;
  opencode_port?: number;
  opencode_exit_code?: number | null;
  opencode_exit_signal?: string;
  opencode_spawn_error?: string;
  opencode_last_health_error?: string;
  opencode_last_health_cause?: string;
  opencode_stdout_tail?: string;
  opencode_stderr_tail?: string;
  opencode_request_log?: unknown[];
}

export interface AgentSelfCheckEnvironmentSnapshot {
  app?: Record<string, unknown>;
  process?: Record<string, unknown>;
  paths?: Record<string, unknown>;
  opencode?: Record<string, unknown>;
  text_model?: Record<string, unknown>;
}

export interface AgentIsolationCheckResult {
  success: boolean;
  workspace_dir: string;
  home_dir: string;
  config_dir: string;
  temp_dir: string;
  allowed_roots: string[];
  effective_permission: string;
  external_read_denied: boolean;
  loaded_skills: Array<{
    name: string;
    location?: string;
  }>;
  violations: string[];
}

export interface AgentSelfCheckResult {
  success: boolean;
  status: AgentSelfCheckStatus;
  message: string;
  checked_at: string;
  duration_ms: number;
  log_dir: string;
  log_file: string;
  runtime_root: string;
  workspace_dir: string;
  output_file: string;
  output_path: string;
  output_content?: string;
  opencode_binary_path: string;
  conclusion?: string;
  model_config?: Record<string, unknown>;
  environment?: AgentSelfCheckEnvironmentSnapshot | null;
  isolation_check: AgentIsolationCheckResult | null;
  direct_model_test?: Record<string, unknown> | null;
  tool_check_summary?: string;
  tool_check_environment?: Record<string, unknown> | null;
  tool_checks?: AgentToolCheckResult[];
  opencode_request_log?: unknown[];
  proxy_diagnostics?: { events: unknown[] };
  workspace_snapshot?: Record<string, unknown> | null;
  agent_result?: Record<string, unknown>;
  steps: AgentSelfCheckStep[];
  diagnostics?: AgentSelfCheckDiagnostics;
  error?: AgentSelfCheckDiagnostics;
  detail_text: string;
  runtime_status?: AgentRuntimeStatus;
}

export interface AgentSelfCheckReportExportResult {
  success: boolean;
  canceled?: boolean;
  path?: string;
  message: string;
}

export interface CitichicBridge {
  appName: string;
  platform: string;
  getVersion: () => Promise<string>;
  getGpuHardwareAccelerationStatus: () => Promise<GpuHardwareAccelerationStatus>;
  saveGpuHardwareAccelerationPreference: (enabled: boolean) => Promise<ConfigSaveResult & { enabled: boolean; configured: boolean; restartRequired: boolean }>;
  startGpuHardwareAccelerationTrial: () => Promise<{ success: boolean }>;
  relaunchWithGpuHardwareAccelerationDisabled: () => Promise<{ success: boolean }>;
  requiredOnlineServices: {
    getStatus: () => Promise<RequiredOnlineServicesStatus>;
  };
  getLatestVersion: () => Promise<LatestReleaseInfo>;
  getUpdateDownloadUrl: () => Promise<string>;
  openExternal: (url: string) => Promise<{ success: boolean; message?: string }>;
  checkUpdate: () => Promise<UpdateCheckResult>;
  startUpdate: () => Promise<UpdateCheckResult>;
  quitAndInstall: () => Promise<UpdateInstallResult>;
  onUpdateProgress: (callback: (event: { percent: number }) => void) => () => void;
  onUpdateDownloaded: (callback: (event: { version: string }) => void) => () => void;
  onUpdateError: (callback: (event: { message: string }) => void) => () => void;
  database: {
    getStatus: () => Promise<WorkspaceDatabaseStatus>;
    onStatus: (callback: (status: WorkspaceDatabaseStatus) => void) => () => void;
  };
  config: {
    load: () => Promise<ClientConfig>;
    save: (config: ClientConfig) => Promise<ConfigSaveResult>;
    listModels: (config?: ClientConfig) => Promise<ModelListResult>;
    openConfigFolder: () => Promise<{ success: boolean; path: string }>;
  };
  ocrConfig: {
    getEndpoints: () => Promise<{ endpoints: OcrModelEndpoint[]; active_endpoint_id: string }>;
    saveEndpoint: (endpoint: OcrModelEndpoint) => Promise<{ success: boolean; endpoint: OcrModelEndpoint }>;
    deleteEndpoint: (id: string) => Promise<{ success: boolean; id: string; active_endpoint_id: string }>;
    setActiveEndpoint: (id: string) => Promise<{ success: boolean; active_endpoint_id: string }>;
    toggleEndpoint: (id: string, enabled: boolean) => Promise<{ success: boolean; endpoint: OcrModelEndpoint }>;
    testConnection: (id: string) => Promise<{ success: boolean; message: string; status: OcrModelStatus; tested_at: string }>;
    fetchModels: (id: string) => Promise<ModelListResult>;
    getParseMode: () => Promise<{ mode: OcrParseMode }>;
    setParseMode: (mode: OcrParseMode) => Promise<{ success: boolean; mode: OcrParseMode }>;
  };
  docToMd: {
    convert: (payload?: DocToMdConvertPayload) => Promise<DocToMdConvertResult>;
    list: (payload?: { tag?: string }) => Promise<DocToMdListResult>;
    read: (id: string) => Promise<DocToMdRecordWithMarkdown>;
    save: (payload: DocToMdSavePayload) => Promise<DocToMdSaveResult>;
    updateTags: (id: string, tags: string[]) => Promise<DocToMdRecord>;
    delete: (idOrIds: string | string[]) => Promise<DocToMdDeleteResult>;
  };
  license: {
    getStatus: () => Promise<LicenseRuntimeStatus>;
    refresh: () => Promise<LicenseRuntimeStatus>;
    importOfflineFile: () => Promise<LicenseOfflineActivationResult>;
    activateOfflineCode: (code: string) => Promise<LicenseOfflineActivationResult>;
  };
  ai: {
    chat: (request: ChatCompletionRequest) => Promise<string>;
    requestJson: <TResult = unknown>(request: JsonCompletionRequest) => Promise<TResult>;
    testImageModel: (config: ClientConfig) => Promise<ImageModelTestResult>;
    onHttpError: (callback: (event: AiHttpErrorPayload) => void) => () => void;
  };
  agent: {
    run: (payload: AgentRunPayload) => Promise<AgentRunResult>;
    selfCheck: () => Promise<AgentSelfCheckResult>;
    exportSelfCheckReport: (payload: AgentSelfCheckResult) => Promise<AgentSelfCheckReportExportResult>;
    getStatus: () => Promise<AgentRuntimeStatus>;
    restart: (reason?: string) => Promise<AgentRuntimeStatus>;
    onStatus: (callback: (status: AgentRuntimeStatus) => void) => () => void;
  };
  developerTokenStats: {
    openWindow: () => Promise<{ success: boolean }>;
    get: () => Promise<DeveloperTextTokenStats>;
    reset: () => Promise<DeveloperTextTokenStats>;
    onChanged: (callback: (stats: DeveloperTextTokenStats) => void) => () => void;
  };
  developerExpansionReplaceTest: {
    run: (payload: DeveloperExpansionReplaceTestPayload) => Promise<DeveloperExpansionReplaceTestResult>;
  };
  file: {
    selectDuplicateCheckFiles: (options?: { multiple?: boolean }) => Promise<FileSelectionResult>;
  };
  knowledgeBase: {
    getMigrationStatus: () => Promise<KnowledgeBaseMigrationStatus>;
    migrateLegacy: () => Promise<KnowledgeBaseMigrationResult>;
    list: () => Promise<KnowledgeBaseIndex>;
    createFolder: (name: string) => Promise<KnowledgeFolder>;
    renameFolder: (folderId: string, name: string) => Promise<KnowledgeFolder>;
    reorderFolder: (draggedFolderId: string, targetFolderId: string, position: 'before' | 'after') => Promise<KnowledgeBaseIndexMutationResult>;
    deleteFolder: (folderId: string) => Promise<KnowledgeBaseMutationResult>;
    deleteDocument: (documentId: string) => Promise<KnowledgeBaseMutationResult>;
    moveDocument: (documentId: string, targetFolderId: string, targetDocumentId?: string | null, position?: 'before' | 'after') => Promise<KnowledgeBaseIndexMutationResult>;
    uploadDocuments: (folderId: string) => Promise<KnowledgeBaseUploadResult>;
    retryDocument: (documentId: string) => Promise<KnowledgeBaseRetryDocumentResult>;
    startMatching: (documentId: string, batchSize?: number) => Promise<KnowledgeBaseStartMatchingResult>;
    readMarkdown: (documentId: string) => Promise<string>;
    readItems: (documentId: string) => Promise<KnowledgeItem[]>;
    readAnalysis: (documentId: string) => Promise<KnowledgeAnalysisSnapshot>;
    onEvent: (callback: (event: KnowledgeBaseEvent) => void) => () => void;
  };
  technicalPlan: {
    loadState: (projectId?: string) => Promise<TechnicalPlanState>;
    importTenderDocument: () => Promise<{
      success: boolean;
      message?: string;
      state?: TechnicalPlanState;
      markdown?: string;
      fileName?: string;
      parserLabel?: string | null;
    }>;
    importTenderAnnouncement: (announcement: TenderAnnouncementTransferPayload) => Promise<{
      success: boolean;
      message?: string;
      state?: TechnicalPlanState;
      markdown?: string;
    }>;
    importOriginalPlanDocument: (originalPlanUsage: OriginalPlanUsage) => Promise<{
      success: boolean;
      message?: string;
      state?: TechnicalPlanState;
      markdown?: string;
    }>;
    checkBidSections: () => Promise<{ hasMultiple: boolean; totalDeclared?: number | null }>;
    selectBidSection: (selectedSection: DetectedBidSection) => Promise<{ success: boolean; message?: string; state: TechnicalPlanState; markdown: string }>;
    readTenderMarkdown: () => Promise<string>;
    readTenderSourceMarkdown: (sourceId: string) => Promise<string>;
    readOriginalPlanMarkdown: () => Promise<string>;
    updateStep: (step: TechnicalPlanStep) => Promise<TechnicalPlanState>;
    setWorkflowKind: (workflowKind: TechnicalPlanWorkflowKind) => Promise<TechnicalPlanState>;
    setOriginalPlanUsage: (originalPlanUsage: OriginalPlanUsage) => Promise<TechnicalPlanState>;
    switchWorkflowKind: (workflowKind: TechnicalPlanWorkflowKind) => Promise<TechnicalPlanState>;
    saveBidAnalysisConfig: (payload: { mode: BidAnalysisMode; selectedTaskIds: string[]; bidSectionMode?: BidSectionMode; skipped?: boolean }) => Promise<TechnicalPlanState>;
    saveOutlineConfig: (payload: { referenceKnowledgeDocumentIds: string[]; outlineExpansionMode?: OutlineExpansionMode }) => Promise<TechnicalPlanState>;
    saveOutline: (payload: SaveOutlineRequest) => Promise<TechnicalPlanState>;
    saveGlobalFacts: (globalFacts: GlobalFactGroupState[]) => Promise<TechnicalPlanState>;
    saveContentGenerationOptions: (options: ContentGenerationOptions) => Promise<TechnicalPlanState>;
    saveChapterContent: (payload: { nodeId: string; content: string }) => Promise<TechnicalPlanState>;
    clear: () => Promise<{ success: boolean; message?: string; state: TechnicalPlanState }>;
  };
  bidWriting: {
    listProjects: () => Promise<BidWritingProjectList>;
    createProject: (payload: { name: string }) => Promise<BidWritingProject>;
    setActiveProject: (projectId: string) => Promise<BidWritingProjectList>;
    load: (kind: BidWritingKind, projectId?: string) => Promise<BidWritingWorkspaceState>;
    uploadMaterials: (kind: BidWritingKind, role: BidWritingMaterialRole, projectId?: string) => Promise<BidWritingActionResult>;
    removeMaterial: (kind: BidWritingKind, materialId: string, projectId?: string) => Promise<BidWritingWorkspaceState>;
    setMaterialEnabled: (kind: BidWritingKind, materialId: string, enabled: boolean, projectId?: string) => Promise<BidWritingWorkspaceState>;
    saveInstruction: (kind: BidWritingKind, instruction: string, projectId?: string) => Promise<BidWritingWorkspaceState>;
    saveDraft: (kind: BidWritingKind, draft: string, projectId?: string) => Promise<BidWritingWorkspaceState>;
    clearConversation: (kind: BidWritingKind, projectId?: string) => Promise<BidWritingWorkspaceState>;
    analyze: (kind: BidWritingKind, projectId?: string) => Promise<BidWritingActionResult>;
    chat: (kind: BidWritingKind, message: string, projectId?: string) => Promise<BidWritingActionResult>;
    generate: (kind: BidWritingKind, request: string, projectId?: string) => Promise<BidWritingActionResult>;
    listExportHistory: (projectId: string, kind?: BidWritingKind) => Promise<BidWritingExportRecord[]>;
    recordExport: (projectId: string, record: Omit<BidWritingExportRecord, 'id'> & { id?: string }) => Promise<BidWritingExportRecord>;
  };  tenderRadar: {
    fetchAll: () => Promise<TenderRadarFetchResult>;
    testConnection: (sourceId: string) => Promise<TenderRadarConnectionResult>;
    getStatus: () => Promise<TenderRadarStatus>;
    getSources: () => Promise<TenderRadarSource[]>;
    setSourceEnabled: (sourceId: string, enabled: boolean) => Promise<TenderRadarSource[]>;
    query: (filters?: TenderRadarQueryFilters) => Promise<TenderRadarQueryResult>;
    getDetail: (id: number) => Promise<TenderAnnouncement | undefined>;
    markRead: (id: number) => Promise<TenderRadarMutationResult>;
    markAllRead: () => Promise<TenderRadarMutationResult>;
    listKeywords: () => Promise<TenderRadarKeyword[]>;
    addKeyword: (payload: { groupName: string; word: string }) => Promise<TenderRadarMutationResult>;
    removeKeyword: (id: number) => Promise<TenderRadarMutationResult>;
    toggleKeyword: (id: number, enabled: boolean) => Promise<TenderRadarMutationResult>;
    getFetchLogs: (limit?: number) => Promise<TenderRadarFetchLog[]>;
    getSourceConfig: (sourceId: string) => Promise<{ appId?: string; appSecret?: string } | null>;
    setSourceConfig: (sourceId: string, config: { appId?: string; appSecret?: string }) => Promise<{ success: boolean }>;
    onStatus: (callback: (status: TenderRadarStatusEvent) => void) => () => void;
  };
  duplicateCheck: {
    loadState: () => Promise<DuplicateCheckWorkspaceState>;
    saveFiles: (payload: Pick<DuplicateCheckWorkspaceState, 'tenderFile' | 'tenderFiles' | 'bidFiles'> & Partial<Pick<DuplicateCheckWorkspaceState, 'step' | 'activeAnalysisTab'>>) => Promise<DuplicateCheckWorkspaceState>;
    saveUiState: (payload: Partial<Pick<DuplicateCheckWorkspaceState, 'step' | 'activeAnalysisTab'>>) => Promise<DuplicateCheckWorkspaceState>;
    updateState: (partial: Partial<DuplicateCheckWorkspaceState>) => Promise<DuplicateCheckWorkspaceState>;
    clear: () => Promise<{ success: boolean; message?: string; state: DuplicateCheckWorkspaceState }>;
  };
  rejectionCheck: {
    loadState: () => Promise<RejectionCheckWorkspaceState>;
    importDocument: (role: RejectionDocumentRole) => Promise<{ success: boolean; message?: string; state: RejectionCheckWorkspaceState }>;
    importTenderFromTechnicalPlan: () => Promise<{ success: boolean; message?: string; state: RejectionCheckWorkspaceState }>;
    removeDocument: (role: RejectionDocumentRole, documentId?: string) => Promise<RejectionCheckWorkspaceState>;
    saveUiState: (payload: Partial<Pick<RejectionCheckWorkspaceState, 'step' | 'activeDocumentTab' | 'activeResultTab' | 'activeCheckResultTab' | 'customCheckItems' | 'checkOptions'>>) => Promise<RejectionCheckWorkspaceState>;
    updateState: (partial: Partial<RejectionCheckWorkspaceState>) => Promise<RejectionCheckWorkspaceState>;
    clear: () => Promise<{ success: boolean; message?: string; state: RejectionCheckWorkspaceState }>;
  };
  imageLibrary: {
    list: (payload?: ImageLibraryListFilter) => Promise<LibraryImage[]>;
    categories: () => Promise<LibraryImageCategory[]>;
    update: (imageId: string, patch: ImageLibraryUpdatePatch) => Promise<LibraryImage>;
    remove: (imageId: string) => Promise<{ success: boolean }>;
    importFiles: () => Promise<ImageLibraryImportResult>;
  };
  aiEvaluation: {
    pickDocument: () => Promise<AiEvaluationPickResult>;
    evaluate: (payload: AiEvaluationRequest) => Promise<AiEvaluationResult>;
    getDefaultCriteria: () => Promise<string[]>;
  };
  brand: {
    get: (companyId?: string) => Promise<PlatformBrandConfig>;
    update: (companyId: string | undefined, patch: Partial<PlatformBrandConfig>) => Promise<PlatformBrandConfig>;
    reset: (companyId?: string) => Promise<PlatformBrandConfig>;
    pickLogo: (companyId?: string) => Promise<{ canceled: boolean; path: string }>;
  };
  tenant: {
    login: (payload: { username: string; password: string; ttlMs?: number }) => Promise<PlatformSession>;
    logout: (token: string) => Promise<{ success: boolean }>;
    validateSession: (token: string) => Promise<PlatformSession | null>;
    hasAdmin: () => Promise<boolean>;
    ensureDefaultAdmin: (payload: { username?: string; password: string; displayName?: string }) => Promise<{ created: boolean; adminId?: string; username?: string }>;
    resetAdminPassword: (payload: { username: string; password: string; confirmPassword: string; confirmation: string }) => Promise<{ success: boolean; username: string }>;
    checkEntitlement: (payload: { userId?: string; companyId?: string; feature?: string }) => Promise<PlatformEntitlementCheck>;
    getEntitlement: (payload: { userId?: string; companyId?: string }) => Promise<PlatformEntitlement>;
    grantEntitlement: (payload: { targetType: string; targetId: string; features?: string[]; capacity?: Record<string, number>; expiresAt?: string | null }) => Promise<PlatformEntitlementRecord>;
    revokeEntitlement: (id: string) => Promise<{ success: boolean }>;
    listEntitlements: (targetType: string, targetId: string) => Promise<PlatformEntitlementRecord[]>;
    getBrand: (companyId?: string) => Promise<PlatformBrandConfig>;
    upsertBrand: (companyId: string, patch: Partial<PlatformBrandConfig>) => Promise<PlatformBrandConfig>;
    getDefaultBrand: () => Promise<PlatformBrandConfig>;
    listCompanies: () => Promise<PlatformCompany[]>;
    getCompany: (id: string) => Promise<PlatformCompany | null>;
    createCompany: (payload: PlatformCreateCompanyPayload) => Promise<PlatformCompany>;
    updateCompany: (id: string, patch: Partial<PlatformCreateCompanyPayload & { status: string }>) => Promise<PlatformCompany>;
    deleteCompany: (id: string) => Promise<{ success: boolean }>;
    listDepartments: (companyId: string) => Promise<PlatformDepartment[]>;
    createDepartment: (payload: { company_id: string; name: string }) => Promise<PlatformDepartment>;
    deleteDepartment: (id: string) => Promise<{ success: boolean }>;
    listUsers: (companyId?: string) => Promise<PlatformUser[]>;
    createUser: (payload: PlatformCreateUserPayload) => Promise<PlatformUser>;
    updateUser: (id: string, patch: Partial<{ display_name: string; role: string; status: string; department_id: string | null; password: string }>) => Promise<PlatformUser>;
    deleteUser: (id: string) => Promise<{ success: boolean }>;
  };
  templates: {
    list: () => Promise<ExportTemplateRecord[]>;
    get: (templateId: string) => Promise<ExportTemplateRecord | null>;
    create: (config: ExportFormatConfig) => Promise<ExportTemplateRecord>;
    update: (templateId: string, config: ExportFormatConfig) => Promise<ExportTemplateRecord>;
    delete: (templateId: string) => Promise<{ success: boolean; message: string }>;
  };
  tasks: {
    startBidSectionExtraction: (payload?: unknown) => Promise<BackgroundTask>;
    startBidAnalysis: (payload: unknown) => Promise<BackgroundTask>;
    startOutlineGeneration: (payload: unknown) => Promise<BackgroundTask>;
    startGlobalFactsGeneration: (payload: unknown) => Promise<BackgroundTask>;
    startContentGeneration: (payload: unknown) => Promise<BackgroundTask>;
    pauseContentGeneration: () => Promise<BackgroundTask>;
    startRejectionItemsExtraction: (payload: unknown) => Promise<BackgroundTask>;
    startRejectionCheck: (payload: unknown) => Promise<BackgroundTask>;
    startDuplicateAnalysis: (payload: unknown) => Promise<BackgroundTask>;
    getActiveTasks: () => Promise<BackgroundTask[]>;
    onTaskEvent: <TState = unknown, TRejectionCheckState = unknown, TDuplicateCheckState = unknown>(callback: (event: TaskEvent<TState, TRejectionCheckState, TDuplicateCheckState>) => void) => () => void;
  };
  export: {
    exportWord: (payload: unknown) => Promise<WordExportResult>;
    openFile: (filePath: string) => Promise<{ success: boolean }>;
    onWordExportProgress: (callback: (event: WordExportProgressEvent) => void) => () => void;
  };
  systemFonts: {
    list: () => Promise<string[]>;
  };
}
