import { useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownRenderer, useConfirm, useToast } from '../../../shared/ui';
import type { WordExportProgressEvent } from '../../../shared/types/ipc';
import { DEFAULT_EXPORT_FORMAT, type ExportTemplateRecord } from '../../../shared/types/exportFormat';
import type {
  BidWritingActionResult,
  BidWritingKind,
  BidWritingMaterialRole,
  BidWritingWorkspaceState,
} from '../types';
import { canExportFormalWordFromWorkbench } from '../services/formalExportPolicy';
import { buildBusinessDraftOutline } from '../services/businessDraftOutline.mjs';
import { getBrandDisplay, useBrand } from '../../platform/brandContext';
import { useSession } from '../../platform/sessionContext';
import { DOCUMENT_MODE_OPTIONS } from '../../../shared/services/documentModeEntry.mjs';

interface DocumentWritingWorkbenchProps {
  kind: BidWritingKind;
  defaultExpanded?: boolean;
}

interface RoleOption {
  value: BidWritingMaterialRole;
  label: string;
}

type WorkbenchTab = 'conversation' | 'draft';
type BusyAction = 'load' | 'upload' | 'instruction' | 'analyze' | 'chat' | 'generate' | 'draft' | 'clear' | 'material' | 'export' | null;

interface WorkbenchExportState {
  running: boolean;
  progress: number;
  message: string;
  filePath?: string;
  warnings: string[];
  error?: string;
}

interface BidWritingProjectSummary {
  id: string;
  name: string;
  created_at?: string;
  updated_at?: string;
}

interface BidWritingProjectList {
  active_project_id: string;
  projects: BidWritingProjectSummary[];
}

interface BidWritingExportRecord {
  id: string;
  kind: BidWritingKind;
  file_name: string;
  path: string;
  template_name: string;
  sha256?: string;
  size_bytes?: number;
  exported_at: string;
  preflight?: unknown;
}

interface ProjectWorkspaceState extends BidWritingWorkspaceState {
  project_id: string;
}

interface BidWritingBridge {
  listProjects?: () => Promise<BidWritingProjectList>;
  createProject?: (payload: { name: string }) => Promise<BidWritingProjectSummary>;
  setActiveProject?: (projectId: string) => Promise<BidWritingProjectList>;
  load: (kind: BidWritingKind, projectId?: string) => Promise<ProjectWorkspaceState>;
  uploadMaterials: (kind: BidWritingKind, role: BidWritingMaterialRole, projectId?: string) => Promise<BidWritingActionResult>;
  removeMaterial: (kind: BidWritingKind, materialId: string, projectId?: string) => Promise<ProjectWorkspaceState>;
  setMaterialEnabled: (kind: BidWritingKind, materialId: string, enabled: boolean, projectId?: string) => Promise<ProjectWorkspaceState>;
  saveInstruction: (kind: BidWritingKind, instruction: string, projectId?: string) => Promise<ProjectWorkspaceState>;
  saveDraft: (kind: BidWritingKind, draft: string, projectId?: string) => Promise<ProjectWorkspaceState>;
  clearConversation: (kind: BidWritingKind, projectId?: string) => Promise<ProjectWorkspaceState>;
  analyze: (kind: BidWritingKind, projectId?: string) => Promise<BidWritingActionResult>;
  chat: (kind: BidWritingKind, message: string, projectId?: string) => Promise<BidWritingActionResult>;
  generate: (kind: BidWritingKind, request: string, projectId?: string) => Promise<BidWritingActionResult>;
  recordExport?: (projectId: string, record: Omit<BidWritingExportRecord, 'id'> & { id?: string }) => Promise<BidWritingExportRecord>;
  listExportHistory?: (projectId: string, kind?: BidWritingKind) => Promise<BidWritingExportRecord[]>;
}

interface WordExportResultDetails {
  success: boolean;
  canceled?: boolean;
  path?: string;
  message?: string;
  warnings?: string[];
  sha256?: string;
  size_bytes?: number;
  file_name?: string;
  template_name?: string;
  exported_at?: string;
  blocked?: boolean;
  preflight?: {
    findings: Array<{ type: string; value: string; material_name: string }>;
    blocking: boolean;
    overridden?: boolean;
  };
}

interface ExportCoverFields {
  documentTitle: string;
  projectName: string;
  projectNumber: string;
  bidderName: string;
  documentDate: string;
  confidentiality: string;
}

const initialExportState: WorkbenchExportState = {
  running: false,
  progress: 0,
  message: '',
  warnings: [],
};

const referenceOnlyRoles = new Set<BidWritingMaterialRole>(['history', 'template', 'reference']);

function todayInputValue() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const roleOptions: Record<BidWritingKind, RoleOption[]> = {
  technical: [
    { value: 'tender', label: '招标文件' },
    { value: 'agreement', label: '技术协议' },
    { value: 'product', label: '产品资料' },
    { value: 'history', label: '历史方案' },
    { value: 'reference', label: '其他资料' },
  ],
  business: [
    { value: 'tender', label: '招标文件' },
    { value: 'template', label: '商务模板' },
    { value: 'history', label: '历史商务标/案例' },
    { value: 'company', label: '公司资料' },
    { value: 'quotation', label: '报价资料' },
    { value: 'reference', label: '其他资料' },
  ],
};

const workbenchCopy = {
  technical: {
    title: '技术方案资料与 AI 写作',
    instructionLabel: '长期技术写作要求',
    instructionPlaceholder: '例如：只使用已上传资料；重点描述系统架构、设备选型、接口、安全联锁和实施计划；缺失参数标记待补充。',
    composerPlaceholder: '描述本轮任务，例如：依据技术协议编写“系统总体架构”章节，并列出待确认接口。',
    emptyDraft: '生成初稿后可在这里继续编辑，也可以直接粘贴已有章节。',
  },
  business: {
    title: '商务标模板与 AI 写作',
    instructionLabel: '长期商务编制要求',
    instructionPlaceholder: '例如：严格保持公司模板章节、字段和表格口径；缺失金额、日期、证书或人员信息统一标记待补充。',
    composerPlaceholder: '描述本轮任务，例如：按商务模板生成资格审查资料清单，并标出缺失字段。',
    emptyDraft: '上传商务模板和公司资料后生成初稿，正文可在这里继续修改。',
  },
} satisfies Record<BidWritingKind, Record<string, string>>;

const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateTimeFormatter.format(date);
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function getExportProjectName(kind: BidWritingKind, materials: BidWritingWorkspaceState['materials']) {
  const tenderName = materials.find((material) => material.enabled && material.role === 'tender')?.name;
  const withoutExtension = tenderName?.replace(/\.[^./\\]+$/, '').trim();
  return withoutExtension || (kind === 'business' ? '商务标书' : '技术方案');
}

function getFileName(filePath: string) {
  return filePath.split(/[\\/]/).filter(Boolean).pop() || '投标文件.docx';
}

function formatFileSize(size = 0) {
  if (!size) return '';
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentWritingWorkbench({ kind, defaultExpanded = kind === 'business' }: DocumentWritingWorkbenchProps) {
  const copy = workbenchCopy[kind];
  const modeCopy = DOCUMENT_MODE_OPTIONS[kind];
  const roles = roleOptions[kind];
  const allowFormalWordExport = canExportFormalWordFromWorkbench(kind);
  const { session } = useSession();
  const brandDisplay = getBrandDisplay(useBrand());
  const bidderWasEditedRef = useRef(false);
  const automaticBidderRef = useRef(brandDisplay.fullName);
  const [workspace, setWorkspace] = useState<ProjectWorkspaceState | null>(null);
  const [projects, setProjects] = useState<BidWritingProjectSummary[]>([]);
  const [activeProjectId, setActiveProjectId] = useState('');
  const [newProjectName, setNewProjectName] = useState('');
  const [selectedRole, setSelectedRole] = useState<BidWritingMaterialRole>(roles[0].value);
  const [instruction, setInstruction] = useState('');
  const [request, setRequest] = useState('');
  const [draft, setDraft] = useState('');
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('conversation');
  const [busyAction, setBusyAction] = useState<BusyAction>('load');
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [exportState, setExportState] = useState<WorkbenchExportState>(initialExportState);
  const [exportPanelOpen, setExportPanelOpen] = useState(false);
  const [exportTemplates, setExportTemplates] = useState<ExportTemplateRecord[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [includeToc, setIncludeToc] = useState(true);
  const [coverFields, setCoverFields] = useState<ExportCoverFields>({
    documentTitle: kind === 'business' ? '商务投标文件' : '技术投标文件',
    projectName: '',
    projectNumber: '',
    bidderName: brandDisplay.fullName,
    documentDate: todayInputValue(),
    confidentiality: '内部资料',
  });
  const [exportHistory, setExportHistory] = useState<BidWritingExportRecord[]>([]);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  useEffect(() => {
    const previousAutomaticBidder = automaticBidderRef.current;
    const nextAutomaticBidder = brandDisplay.fullName;
    setCoverFields((previous) => {
      if (bidderWasEditedRef.current || (previous.bidderName && previous.bidderName !== previousAutomaticBidder)) {
        return previous;
      }
      return { ...previous, bidderName: nextAutomaticBidder };
    });
    automaticBidderRef.current = nextAutomaticBidder;
  }, [brandDisplay.fullName]);

  const bridge = window.citichic?.bidWriting as unknown as BidWritingBridge | undefined;
  const enabledMaterials = useMemo(
    () => workspace?.materials.filter((material) => material.enabled) || [],
    [workspace?.materials],
  );
  const currentProjectMaterials = useMemo(
    () => workspace?.materials.filter((material) => !referenceOnlyRoles.has(material.role)) || [],
    [workspace?.materials],
  );
  const referenceMaterials = useMemo(
    () => workspace?.materials.filter((material) => referenceOnlyRoles.has(material.role)) || [],
    [workspace?.materials],
  );
  const activeProject = useMemo(
    () => projects.find((project) => project.id === activeProjectId) || null,
    [activeProjectId, projects],
  );
  const selectedTemplate = useMemo(
    () => exportTemplates.find((template) => template.template_id === selectedTemplateId) || null,
    [exportTemplates, selectedTemplateId],
  );
  const roleLabelMap = useMemo(() => new Map(roles.map((item) => [item.value, item.label])), [roles]);
  const instructionDirty = instruction !== (workspace?.instruction || '');
  const draftDirty = draft !== (workspace?.draft || '');
  const busy = busyAction !== null;
  const projectId = workspace?.project_id || activeProjectId;

  const applyWorkspace = (
    next: ProjectWorkspaceState,
    options: { preserveInstruction?: boolean; preserveDraft?: boolean } = {},
  ) => {
    setWorkspace(next);
    if (!options.preserveInstruction) setInstruction(next.instruction || '');
    if (!options.preserveDraft) setDraft(next.draft || '');
  };

  const refreshExportHistory = async (projectId: string) => {
    if (!bridge?.listExportHistory || !projectId) {
      setExportHistory([]);
      return;
    }
    try {
      const records = await bridge.listExportHistory(projectId, kind);
      setExportHistory(records || []);
    } catch {
      setExportHistory([]);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setSelectedRole(roleOptions[kind][0].value);
    setBusyAction('load');
    if (!bridge) {
      setBusyAction(null);
      showToast('资料写作服务尚未加载，请重启软件后再试', 'error');
      return () => { cancelled = true; };
    }
    Promise.resolve()
      .then(async () => {
        const projectList = bridge.listProjects ? await bridge.listProjects() : null;
        const targetProjectId = projectList?.active_project_id || '';
        const next = await bridge.load(kind, targetProjectId || undefined);
        if (cancelled) return;

        const resolvedProjectId = next.project_id || targetProjectId || 'local-workspace';
        const nextProjects = projectList?.projects?.length
          ? projectList.projects
          : [{ id: resolvedProjectId, name: '当前投标项目' }];
        const projectName = nextProjects.find((project) => project.id === resolvedProjectId)?.name || '当前投标项目';

        setProjects(nextProjects);
        setActiveProjectId(resolvedProjectId);
        applyWorkspace({ ...next, project_id: resolvedProjectId });
        setCoverFields((previous) => ({
          ...previous,
          documentTitle: kind === 'business' ? '商务投标文件' : '技术投标文件',
          projectName,
        }));
        await refreshExportHistory(resolvedProjectId);
      })
      .catch((error) => {
        if (!cancelled) showToast(getErrorMessage(error, '加载写作工作区失败'), 'error');
      })
      .finally(() => {
        if (!cancelled) setBusyAction(null);
      });
    return () => { cancelled = true; };
  }, [bridge, kind, showToast]);

  useEffect(() => {
    if (activeTab === 'conversation') {
      messageEndRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeTab, workspace?.messages]);

  useEffect(() => {
    setExportState(initialExportState);
    setExportPanelOpen(false);
  }, [kind]);

  const handleProjectChange = async (nextProjectId: string) => {
    if (!bridge || busy || !nextProjectId || nextProjectId === projectId) return;
    if ((instructionDirty || draftDirty) && !(await confirm({
      message: '当前项目有未保存内容。切换后这些修改不会写入本机，确定继续吗？',
      confirmLabel: '切换项目',
    }))) return;

    setBusyAction('load');
    try {
      const projectList = bridge.setActiveProject ? await bridge.setActiveProject(nextProjectId) : null;
      const next = await bridge.load(kind, nextProjectId);
      if (projectList?.projects?.length) setProjects(projectList.projects);
      setActiveProjectId(nextProjectId);
      applyWorkspace({ ...next, project_id: next.project_id || nextProjectId });
      setRequest('');
      setExportState(initialExportState);
      setExportPanelOpen(false);
      setCoverFields((previous) => ({
        ...previous,
        projectName: projects.find((project) => project.id === nextProjectId)?.name || getExportProjectName(kind, next.materials),
      }));
      await refreshExportHistory(nextProjectId);
    } catch (error) {
      showToast(getErrorMessage(error, '切换投标项目失败'), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateProject = async () => {
    const name = newProjectName.trim();
    if (!bridge?.createProject || busy) {
      if (!bridge?.createProject) showToast('当前版本尚未加载项目管理服务，请更新或重启软件', 'info');
      return;
    }
    if (!name) {
      showToast('请填写新项目名称', 'info');
      return;
    }
    if ((instructionDirty || draftDirty) && !(await confirm({
      message: '当前项目有未保存内容。新建项目会切换工作区，确定继续吗？',
      confirmLabel: '新建并切换',
    }))) return;

    setBusyAction('load');
    try {
      const project = await bridge.createProject({ name });
      const projectList = bridge.listProjects ? await bridge.listProjects() : null;
      const next = await bridge.load(kind, project.id);
      setProjects(projectList?.projects?.length ? projectList.projects : [...projects, project]);
      setActiveProjectId(project.id);
      applyWorkspace({ ...next, project_id: next.project_id || project.id });
      setNewProjectName('');
      setRequest('');
      setExportState(initialExportState);
      setExportPanelOpen(false);
      setCoverFields((previous) => ({ ...previous, projectName: project.name, projectNumber: '' }));
      setExportHistory([]);
      showToast(`已新建项目“${project.name}”`, 'success');
    } catch (error) {
      showToast(getErrorMessage(error, '新建投标项目失败'), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const runResultAction = async (
    action: Exclude<BusyAction, 'load' | 'material' | null>,
    operation: () => Promise<BidWritingActionResult>,
    fallback: string,
    options: { afterSuccess?: () => void; preserveInstruction?: boolean; preserveDraft?: boolean } = {},
  ) => {
    if (!bridge || busy) return;
    setBusyAction(action);
    try {
      const result = await operation();
      applyWorkspace(result.workspace, options);
      showToast(result.message || (result.success ? '操作完成' : fallback), result.success ? 'success' : 'error');
      if (result.success) options.afterSuccess?.();
    } catch (error) {
      showToast(getErrorMessage(error, fallback), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const updateWorkspace = async (
    action: BusyAction,
    operation: () => Promise<BidWritingWorkspaceState>,
    successMessage: string,
    fallback: string,
    options: { preserveInstruction?: boolean; preserveDraft?: boolean } = {},
  ) => {
    if (!bridge || busy) return;
    setBusyAction(action);
    try {
      const next = await operation();
      applyWorkspace(next, options);
      showToast(successMessage, 'success');
    } catch (error) {
      showToast(getErrorMessage(error, fallback), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpload = () => runResultAction(
    'upload',
    () => bridge!.uploadMaterials(kind, selectedRole, projectId),
    '导入资料失败',
    { preserveInstruction: instructionDirty, preserveDraft: draftDirty },
  );

  const handleToggleMaterial = (materialId: string, enabled: boolean) => updateWorkspace(
    'material',
    () => bridge!.setMaterialEnabled(kind, materialId, enabled, projectId),
    enabled ? '资料已启用' : '资料已停用',
    '更新资料状态失败',
    { preserveInstruction: instructionDirty, preserveDraft: draftDirty },
  );

  const handleRemoveMaterial = async (materialId: string, materialName: string) => {
    if (!(await confirm({ message: `确定移除“${materialName}”吗？原始文件不会被删除。`, tone: 'danger', confirmLabel: '移除' }))) return;
    void updateWorkspace('material', () => bridge!.removeMaterial(kind, materialId, projectId), '资料已移除', '移除资料失败', { preserveInstruction: instructionDirty, preserveDraft: draftDirty });
  };

  const handleSaveInstruction = () => updateWorkspace(
    'instruction',
    () => bridge!.saveInstruction(kind, instruction, projectId),
    '长期写作要求已保存',
    '保存写作要求失败',
    { preserveDraft: draftDirty },
  );

  const saveInstructionBeforeAi = async () => {
    if (instructionDirty) await bridge!.saveInstruction(kind, instruction, projectId);
  };

  const handleAnalyze = () => runResultAction(
    'analyze',
    async () => {
      await saveInstructionBeforeAi();
      return bridge!.analyze(kind, projectId);
    },
    '资料分析失败',
    { preserveDraft: draftDirty },
  );

  const handleChat = () => {
    const message = request.trim();
    if (!message) {
      showToast('请先填写本轮需求或提示词', 'info');
      return;
    }
    void runResultAction(
      'chat',
      async () => {
        await saveInstructionBeforeAi();
        return bridge!.chat(kind, message, projectId);
      },
      '写作对话失败',
      { afterSuccess: () => setRequest(''), preserveDraft: draftDirty },
    );
  };

  const handleGenerate = async () => {
    if (draftDirty && !(await confirm({ message: '当前草稿有未保存修改，重新生成会覆盖这些修改。确定继续吗？', confirmLabel: '继续生成' }))) return Promise.resolve();
    setExportState(initialExportState);
    return runResultAction(
      'generate',
      async () => {
        await saveInstructionBeforeAi();
        return bridge!.generate(kind, request.trim(), projectId);
      },
      '生成初稿失败',
      {
        afterSuccess: () => {
          setRequest('');
          setActiveTab('draft');
        },
      },
    );
  };

  const handleSaveDraft = () => updateWorkspace(
    'draft',
    () => bridge!.saveDraft(kind, draft, projectId),
    '草稿已保存到本机工作区',
    '保存草稿失败',
    { preserveInstruction: instructionDirty },
  );

  const handleOpenExportPanel = async () => {
    if (!allowFormalWordExport) {
      showToast('技术工作台草稿请在正式技术方案页面统一导出 Word', 'info');
      return;
    }
    const content = draft.trim();
    if (!content) {
      showToast('请先生成或填写草稿内容', 'info');
      setActiveTab('draft');
      return;
    }
    setExportPanelOpen(true);
    setCoverFields((previous) => ({
      ...previous,
      projectName: previous.projectName || activeProject?.name || getExportProjectName(kind, workspace?.materials || []),
    }));
    if (!window.citichic?.templates?.list) return;

    setTemplatesLoading(true);
    try {
      const templates = await window.citichic.templates.list();
      setExportTemplates(templates || []);
      setSelectedTemplateId((previous) => templates?.some((template) => template.template_id === previous) ? previous : '');
    } catch (error) {
      setExportTemplates([]);
      setSelectedTemplateId('');
      showToast(getErrorMessage(error, '读取 Word 模板失败，将使用内置标准格式'), 'info');
    } finally {
      setTemplatesLoading(false);
    }
  };

  const handleExportWord = async () => {
    if (!allowFormalWordExport) {
      showToast('技术工作台草稿不能作为第二份正式技术文档导出', 'info');
      return;
    }
    const content = draft.trim();
    if (!content) {
      showToast('请先生成或填写草稿内容', 'info');
      return;
    }
    if (!coverFields.documentTitle.trim() || !coverFields.projectName.trim() || !coverFields.bidderName.trim()) {
      showToast('请完整填写文档名称、项目名称和投标人', 'info');
      return;
    }
    if (!window.citichic?.export?.exportWord) {
      showToast('Word 导出服务尚未加载，请重启软件后再试', 'error');
      return;
    }

    const outlineResult = buildBusinessDraftOutline(content, coverFields.documentTitle.trim());
    if (outlineResult.warning) {
      showToast(outlineResult.warning, 'info');
    }

    const requestId = 'bid-writing-export-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    const basePayload = {
      requestId,
      company_id: session.companyId,
      project_id: projectId,
      document_kind: kind,
      project_name: coverFields.projectName.trim(),
      document_title: coverFields.documentTitle.trim(),
      cover: {
        title: coverFields.documentTitle.trim(),
        project_name: coverFields.projectName.trim(),
        tender_number: coverFields.projectNumber.trim(),
        bidder: coverFields.bidderName.trim(),
        date: coverFields.documentDate,
        confidentiality: coverFields.confidentiality.trim(),
      },
      include_toc: includeToc,
      include_ai_disclaimer: false,
      preamble: outlineResult.preamble,
      outline: outlineResult.outline,
      export_format: selectedTemplate?.config || DEFAULT_EXPORT_FORMAT,
      materials: (workspace?.materials || []).filter((material) => material.enabled),
    };
    let unsubscribe: (() => void) | undefined;
    setBusyAction('export');
    setExportState({ running: true, progress: 2, message: '正在准备 Word 文档。', warnings: [] });

    try {
      unsubscribe = window.citichic.export.onWordExportProgress((event: WordExportProgressEvent) => {
        if (event.requestId && event.requestId !== requestId) return;
        setExportState((previous) => ({
          ...previous,
          running: event.phase === 'running',
          progress: event.progress,
          message: event.message,
          warnings: event.warnings || previous.warnings,
          error: event.phase === 'error' ? event.message : undefined,
        }));
      });

      let result = await window.citichic.export.exportWord(basePayload) as WordExportResultDetails;
      if (result.blocked && result.preflight?.findings.length) {
        const findingSummary = result.preflight.findings.slice(0, 5)
          .map((finding) => (finding.material_name || '历史资料') + '：' + finding.value)
          .join('；');
        setExportState((previous) => ({
          ...previous,
          running: false,
          progress: 0,
          message: result.message || '导出前检查发现疑似历史项目事实。',
        }));
        const approved = await confirm({
          message: '发现疑似沿用历史项目事实：' + findingSummary + (result.preflight.findings.length > 5 ? ' 等' : '') + '。请先核对；确认这些内容适用于当前项目后，才能继续导出。',
          tone: 'danger',
          confirmLabel: '已核对，继续导出',
        });
        if (!approved) {
          showToast('已取消导出，未生成 Word 文件；请修正疑似历史项目内容后重试', 'info');
          return;
        }
        setExportState({ running: true, progress: 2, message: '已记录人工确认，正在生成 Word 文档。', warnings: [] });
        result = await window.citichic.export.exportWord({ ...basePayload, preflight_override: true }) as WordExportResultDetails;
      }

      if (result.canceled) {
        setExportState(initialExportState);
        showToast('已取消导出', 'info');
        return;
      }
      if (!result.success || !result.path) {
        throw new Error(result.message || '导出 Word 失败');
      }

      setExportState((previous) => ({
        ...previous,
        running: false,
        progress: 100,
        message: result.message || 'Word 已导出，请打开文档核对版式。',
        filePath: result.path,
        warnings: result.warnings || previous.warnings,
      }));
      showToast(result.message || 'Word 已导出', result.warnings?.length ? 'info' : 'success');

      if (bridge?.recordExport && projectId) {
        try {
          await bridge.recordExport(projectId, {
            kind,
            file_name: result.file_name || getFileName(result.path),
            path: result.path,
            template_name: result.template_name || selectedTemplate?.template_name || DEFAULT_EXPORT_FORMAT.template_name,
            sha256: result.sha256 || '',
            size_bytes: result.size_bytes || 0,
            preflight: result.preflight || null,
            exported_at: result.exported_at || new Date().toISOString(),
          });
          await refreshExportHistory(projectId);
        } catch (historyError) {
          showToast(getErrorMessage(historyError, 'Word 已导出，但写入导出历史失败'), 'info');
        }
      }
    } catch (error) {
      const message = getErrorMessage(error, '导出 Word 失败');
      setExportState((previous) => ({
        ...previous,
        running: false,
        progress: 100,
        message,
        error: message,
      }));
      showToast(message, 'error');
    } finally {
      unsubscribe?.();
      setBusyAction(null);
    }
  };

  const handleOpenExportedFile = async () => {
    if (!exportState.filePath || !window.citichic?.export?.openFile) return;
    try {
      await window.citichic.export.openFile(exportState.filePath);
    } catch (error) {
      showToast(getErrorMessage(error, '打开 Word 文件失败'), 'error');
    }
  };

  const handleOpenHistoryFile = async (record: BidWritingExportRecord) => {
    if (!record.path || !window.citichic?.export?.openFile) return;
    try {
      await window.citichic.export.openFile(record.path);
    } catch (error) {
      showToast(getErrorMessage(error, '打开历史 Word 文件失败，文件可能已移动'), 'error');
    }
  };

  const handleClearConversation = async () => {
    if (!workspace?.messages.length || !(await confirm({ message: '确定清空当前工作台的全部对话记录吗？', tone: 'danger', confirmLabel: '清空' }))) return;
    void updateWorkspace('clear', () => bridge!.clearConversation(kind, projectId), '对话已清空', '清空对话失败', { preserveInstruction: instructionDirty, preserveDraft: draftDirty });
  };

  const renderMaterial = (material: ProjectWorkspaceState['materials'][number], referenceOnly: boolean) => (
    <article key={material.id} className={`bid-writing-material ${material.enabled ? 'is-enabled' : 'is-disabled'} ${referenceOnly ? 'is-reference' : ''}`}>
      <label className="bid-writing-material-toggle">
        <input
          type="checkbox"
          checked={material.enabled}
          disabled={busy}
          onChange={(event) => void handleToggleMaterial(material.id, event.target.checked)}
        />
        <span aria-hidden="true" />
      </label>
      <div className="bid-writing-material-copy">
        <strong title={material.name}>{material.name}</strong>
        <small>
          {roleLabelMap.get(material.role) || '其他资料'} · {material.content.length.toLocaleString('zh-CN')} 字符
          <em>{referenceOnly ? '仅作参考' : '本项目事实'}</em>
        </small>
      </div>
      <button
        type="button"
        className="bid-writing-icon-button"
        title={"\u79fb\u9664\u8d44\u6599"}
        aria-label={`移除资料 ${material.name}`}
        disabled={busy}
        onClick={() => handleRemoveMaterial(material.id, material.name)}
      >
        ×
      </button>
    </article>
  );

  return (
    <section className={`bid-writing-workbench is-${kind} ${expanded ? 'is-expanded' : 'is-collapsed'}`}>
      <header className="bid-writing-header">
        <div className="bid-writing-title-block">
          <div className="bid-writing-mode-badge">
            <strong>{modeCopy.badgeLabel}</strong>
            <span>{modeCopy.hint}</span>
          </div>
          <span className="bid-writing-kicker">资料驱动写作</span>
          <h2>{copy.title}</h2>
          <div className="bid-writing-summary" aria-label="工作台状态">
            <span className="is-project">{activeProject?.name || '当前投标项目'}</span>
            <span>{workspace?.materials.length || 0} 份资料</span>
            <span>{enabledMaterials.length} 份启用</span>
            <span>{workspace?.messages.length || 0} 条对话</span>
            {draftDirty && <span className="is-warning">草稿未保存</span>}
          </div>
        </div>
        <div className="bid-writing-header-actions">
          <div className="bid-writing-project-controls" aria-label="投标项目管理">
            <label>
              <span>当前项目</span>
              <select value={activeProjectId} onChange={(event) => void handleProjectChange(event.target.value)} disabled={busy || projects.length < 2}>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
            </label>
            {bridge?.createProject && (
              <div className="bid-writing-project-create">
                <input
                  value={newProjectName}
                  onChange={(event) => setNewProjectName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void handleCreateProject();
                    }
                  }}
                  placeholder="新项目名称"
                  disabled={busy}
                  aria-label="新项目名称"
                />
                <button type="button" onClick={() => void handleCreateProject()} disabled={busy || !newProjectName.trim()}>新建</button>
              </div>
            )}
          </div>
          <button
            type="button"
            className="bid-writing-collapse-button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
          >
            {expanded ? '收起工作台' : '展开工作台'}
          </button>
        </div>
      </header>

      {expanded && (
        <div className="bid-writing-body">
          <aside className="bid-writing-sidebar" aria-label="原始资料与长期要求">
            <section className="bid-writing-section material-section">
              <div className="bid-writing-section-head">
                <div>
                  <span>原始资料</span>
                  <strong>{enabledMaterials.length}/{workspace?.materials.length || 0}</strong>
                </div>
              </div>
              <div className="bid-writing-upload-row">
                <label>
                  <span className="sr-only">资料类型</span>
                  <select value={selectedRole} onChange={(event) => setSelectedRole(event.target.value as BidWritingMaterialRole)} disabled={busy}>
                    <optgroup label="当前项目资料">
                      {roles.filter((role) => !referenceOnlyRoles.has(role.value)).map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                    </optgroup>
                    <optgroup label="历史/模板参考资料">
                      {roles.filter((role) => referenceOnlyRoles.has(role.value)).map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                    </optgroup>
                  </select>
                </label>
                <button type="button" className="bid-writing-primary-button" onClick={() => void handleUpload()} disabled={busy || !bridge}>
                  {busyAction === 'upload' ? '导入中...' : '上传资料'}
                </button>
              </div>

              <div className="bid-writing-material-list">
                {busyAction === 'load' && <div className="bid-writing-empty">正在读取本机工作区...</div>}
                {busyAction !== 'load' && !workspace?.materials.length && (
                  <div className="bid-writing-empty">尚未上传资料</div>
                )}
                {!!currentProjectMaterials.length && (
                  <div className="bid-writing-material-group">
                    <div className="bid-writing-material-group-head"><span>当前项目资料</span><strong>{currentProjectMaterials.length}</strong></div>
                    {currentProjectMaterials.map((material) => renderMaterial(material, false))}
                  </div>
                )}
                {!!referenceMaterials.length && (
                  <div className="bid-writing-material-group is-reference">
                    <div className="bid-writing-material-group-head"><span>历史/模板参考</span><strong>{referenceMaterials.length}</strong></div>
                    <p>用于借鉴结构和表达，不应沿用旧项目名称、参数、金额或承诺。</p>
                    {referenceMaterials.map((material) => renderMaterial(material, true))}
                  </div>
                )}
              </div>
            </section>

            <section className="bid-writing-section instruction-section">
              <div className="bid-writing-section-head">
                <span>{copy.instructionLabel}</span>
                {instructionDirty && <small>未保存</small>}
              </div>
              <textarea
                rows={6}
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                placeholder={copy.instructionPlaceholder}
                disabled={busyAction === 'load'}
              />
              <button type="button" className="bid-writing-secondary-button" onClick={() => void handleSaveInstruction()} disabled={busy || !instructionDirty}>
                {busyAction === 'instruction' ? '保存中...' : '保存长期要求'}
              </button>
            </section>
          </aside>

          <main className="bid-writing-main">
            <section className="bid-writing-analysis">
              <div className="bid-writing-section-head">
                <div>
                  <span>资料分析</span>
                  <small>强制要求、事实参数、模板结构与缺失信息</small>
                </div>
                <button type="button" className="bid-writing-secondary-button" onClick={() => void handleAnalyze()} disabled={busy || enabledMaterials.length === 0}>
                  {busyAction === 'analyze' ? '分析中...' : workspace?.analysis ? '重新分析' : '分析资料'}
                </button>
              </div>
              <div className="bid-writing-analysis-content">
                {workspace?.analysis ? (
                  <MarkdownRenderer allowRawHtml={false}>{workspace.analysis}</MarkdownRenderer>
                ) : (
                  <div className="bid-writing-empty">启用资料后执行分析，结论会保存在当前工作台。</div>
                )}
              </div>
            </section>

            <section className="bid-writing-editor">
              <div className="bid-writing-tabs" role="tablist" aria-label="写作工作区">
                <button type="button" role="tab" aria-selected={activeTab === 'conversation'} className={activeTab === 'conversation' ? 'is-active' : ''} onClick={() => setActiveTab('conversation')}>
                  写作对话
                </button>
                <button type="button" role="tab" aria-selected={activeTab === 'draft'} className={activeTab === 'draft' ? 'is-active' : ''} onClick={() => setActiveTab('draft')}>
                  可编辑草稿
                </button>
                <div className="bid-writing-tab-actions">
                  {activeTab === 'conversation' ? (
                    <button type="button" onClick={handleClearConversation} disabled={busy || !workspace?.messages.length}>清空对话</button>
                  ) : (
                    <>
                      <button type="button" onClick={() => void handleSaveDraft()} disabled={busy || !draftDirty}>{busyAction === 'draft' ? '保存中...' : '保存草稿'}</button>
                      {allowFormalWordExport && <button type="button" onClick={() => void handleOpenExportPanel()} disabled={busy || !draft.trim()}>{exportPanelOpen ? '导出设置已展开' : '导出 Word'}</button>}
                    </>
                  )}
                </div>
              </div>

              {activeTab === 'conversation' ? (
                <div className="bid-writing-conversation" role="tabpanel">
                  <div className="bid-writing-messages" aria-live="polite">
                    {!workspace?.messages.length && (
                      <div className="bid-writing-empty bid-writing-conversation-empty">输入具体章节、格式、重点或限制条件，AI 只会使用已启用资料。</div>
                    )}
                    {workspace?.messages.map((message) => (
                      <article key={message.id} className={`bid-writing-message is-${message.role}`}>
                        <header>
                          <strong>{message.role === 'assistant' ? '投标写作助手' : '我的要求'}</strong>
                          <time>{formatDateTime(message.created_at)}</time>
                        </header>
                        {message.role === 'assistant' ? (
                          <MarkdownRenderer allowRawHtml={false}>{message.content}</MarkdownRenderer>
                        ) : (
                          <p>{message.content}</p>
                        )}
                      </article>
                    ))}
                    <div ref={messageEndRef} />
                  </div>
                  <div className="bid-writing-composer">
                    <textarea
                      rows={5}
                      value={request}
                      onChange={(event) => setRequest(event.target.value)}
                      placeholder={copy.composerPlaceholder}
                      disabled={busy}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                          event.preventDefault();
                          handleChat();
                        }
                      }}
                    />
                    <div className="bid-writing-composer-actions">
                      <span>{enabledMaterials.length ? `本轮引用 ${enabledMaterials.length} 份资料` : '请先上传并启用资料'}</span>
                      <button type="button" className="bid-writing-secondary-button" onClick={() => void handleGenerate()} disabled={busy || enabledMaterials.length === 0}>
                        {busyAction === 'generate' ? '生成中...' : '生成初稿'}
                      </button>
                      <button type="button" className="bid-writing-primary-button" onClick={handleChat} disabled={busy || enabledMaterials.length === 0 || !request.trim()}>
                        {busyAction === 'chat' ? '发送中...' : '发送需求'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bid-writing-draft" role="tabpanel">
                  <textarea
                    rows={16}
                    value={draft}
                    onChange={(event) => {
                      setDraft(event.target.value);
                      if (exportState.filePath || exportState.message || exportState.error) setExportState(initialExportState);
                    }}
                    placeholder={copy.emptyDraft}
                    disabled={busyAction === 'load'}
                  />
                  <footer>
                    <span>{draft.length.toLocaleString('zh-CN')} 字符</span>
                    <span>{workspace?.draft_updated_at ? `上次保存 ${formatDateTime(workspace.draft_updated_at)}` : '尚未保存草稿'}</span>
                    {draftDirty && <strong>有未保存修改</strong>}
                  </footer>
                  {allowFormalWordExport && exportPanelOpen && (
                    <section className="bid-writing-export-panel" aria-label="Word 导出设置">
                      <header>
                        <div>
                          <strong>Word 导出设置</strong>
                          <span>确认模板和封面信息后生成正式可编辑文档</span>
                        </div>
                        <button type="button" onClick={() => setExportPanelOpen(false)} disabled={busyAction === 'export'}>关闭</button>
                      </header>
                      <div className="bid-writing-export-grid">
                        <label className="is-wide">
                          <span>版式模板</span>
                          <select value={selectedTemplateId} onChange={(event) => setSelectedTemplateId(event.target.value)} disabled={templatesLoading || busyAction === 'export'}>
                            <option value="">内置标准格式</option>
                            {exportTemplates.map((template) => <option key={template.template_id} value={template.template_id}>{template.template_name}</option>)}
                          </select>
                          <small>{templatesLoading ? '正在读取模板...' : selectedTemplate ? '使用已保存的页边距、标题、正文、表格与图片样式' : '无自定义模板时也可直接导出'}</small>
                        </label>
                        <label>
                          <span>文档名称</span>
                          <input value={coverFields.documentTitle} onChange={(event) => setCoverFields((previous) => ({ ...previous, documentTitle: event.target.value }))} disabled={busyAction === 'export'} />
                        </label>
                        <label>
                          <span>项目名称</span>
                          <input value={coverFields.projectName} onChange={(event) => setCoverFields((previous) => ({ ...previous, projectName: event.target.value }))} disabled={busyAction === 'export'} />
                        </label>
                        <label>
                          <span>项目编号</span>
                          <input value={coverFields.projectNumber} onChange={(event) => setCoverFields((previous) => ({ ...previous, projectNumber: event.target.value }))} placeholder="可选" disabled={busyAction === 'export'} />
                        </label>
                        <label>
                          <span>投标人</span>
                          <input value={coverFields.bidderName} onChange={(event) => { bidderWasEditedRef.current = true; setCoverFields((previous) => ({ ...previous, bidderName: event.target.value })); }} disabled={busyAction === 'export'} />
                        </label>
                        <label>
                          <span>编制日期</span>
                          <input type="date" value={coverFields.documentDate} onChange={(event) => setCoverFields((previous) => ({ ...previous, documentDate: event.target.value }))} disabled={busyAction === 'export'} />
                        </label>
                        <label>
                          <span>密级</span>
                          <input value={coverFields.confidentiality} onChange={(event) => setCoverFields((previous) => ({ ...previous, confidentiality: event.target.value }))} placeholder="可选" disabled={busyAction === 'export'} />
                        </label>
                        <label className="bid-writing-toc-option">
                          <input type="checkbox" checked={includeToc} onChange={(event) => setIncludeToc(event.target.checked)} disabled={busyAction === 'export'} />
                          <span>生成目录页</span>
                        </label>
                      </div>
                      <div className="bid-writing-export-actions">
                        <span>正式文档不附加 AI 生成声明</span>
                        <button type="button" className="bid-writing-primary-button" onClick={() => void handleExportWord()} disabled={busyAction === 'export'}>
                          {busyAction === 'export' ? '正在生成 Word...' : '开始导出'}
                        </button>
                      </div>
                    </section>
                  )}
                  {allowFormalWordExport && (exportState.running || exportState.message || exportState.error || exportState.filePath) && (
                    <div className={`bid-writing-export-status ${exportState.error ? 'is-error' : ''}`} role="status" aria-live="polite">
                      <div className="bid-writing-export-status-head">
                        <span>{exportState.error || exportState.message}</span>
                        {exportState.running && <strong>{exportState.progress}%</strong>}
                      </div>
                      {exportState.running && (
                        <progress value={exportState.progress} max="100" aria-label="Word 导出进度" />
                      )}
                      {exportState.filePath && !exportState.running && (
                        <div className="bid-writing-export-status-actions">
                          <small title={exportState.filePath}>{exportState.filePath}</small>
                          <button type="button" onClick={() => void handleOpenExportedFile()}>打开 Word</button>
                        </div>
                      )}
                      {!!exportState.warnings.length && (
                        <ul>
                          {exportState.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                        </ul>
                      )}
                    </div>
                  )}
                  {allowFormalWordExport && !!exportHistory.length && (
                    <section className="bid-writing-export-history" aria-label="最近导出记录">
                      <header><strong>最近导出</strong><span>当前项目 · {kind === 'business' ? '商务标' : '技术方案'}</span></header>
                      <div>
                        {exportHistory.slice(0, 5).map((record) => (
                          <button type="button" key={record.id} onClick={() => void handleOpenHistoryFile(record)} title={record.path}>
                            <span><strong>{record.file_name}</strong><small>{record.template_name || '标准格式'} · {formatDateTime(record.exported_at)} · {record.preflight ? '已安全检查' : '无预检记录'}{record.sha256 ? ' · SHA-256 ' + record.sha256.slice(0, 12) : ''}</small></span>
                            <em>{formatFileSize(record.size_bytes) || '打开'}</em>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </section>
          </main>
        </div>
      )}
    </section>
  );
}

export default DocumentWritingWorkbench;
