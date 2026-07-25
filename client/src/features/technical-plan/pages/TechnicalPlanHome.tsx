import * as Dialog from '@radix-ui/react-dialog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DocumentWritingWorkbench from '../../bid-writing/components/DocumentWritingWorkbench';
import DocumentAnalysisPage from './DocumentAnalysisPage';
import BidAnalysisPage from './BidAnalysisPage';
import OutlineEditPage from './OutlineEditPage';
import GlobalFactsPage from './GlobalFactsPage';
import ContentEditPage from './ContentEditPage';
import { TemplatePreview } from '../../export-format/pages/ExportFormatPage';
import { useTechnicalPlanWorkflow } from '../hooks/useTechnicalPlanWorkflow';
import { getBidAnalysisTasks } from '../services/bidAnalysisWorkflow';
import { trackPageView } from '../../../shared/analytics/analytics';
import { aiClient } from '../../../shared/ai';
import { FloatingToolbar, MarkdownFullscreenViewer, MarkdownRenderer, ToolbarArrowLeftIcon, ToolbarArrowRightIcon, ToolbarDocumentIcon, useConfirm, useToast } from '../../../shared/ui';
import type { BackgroundTaskState, BidAnalysisTasks, ContentGenerationOptions, GlobalFactGroupState, SaveOutlineRequest, TechnicalPlanState, TechnicalPlanStep, TechnicalPlanWorkflowKind } from '../types';
import type { OutlineData, OutlineItem, WordExportProgressEvent, WordExportResult } from '../../../shared/types';
import type { ExportFormatConfig, ExportTemplateRecord } from '../../../shared/types/exportFormat';
import { DEFAULT_EXPORT_FORMAT } from '../../../shared/types/exportFormat';
import type { SectionId } from '../../../shared/types/navigation';
import { buildExportFormatCssVars } from '../../../shared/utils/exportFormatCss';
import { BUILT_IN_EXPORT_TEMPLATE_ID, resolveTechnicalExportFormat } from '../services/exportFormatSelection';
import { buildTechnicalWordExportPayload, type TechnicalExportMaterial } from '../services/technicalWordExportPayload';
import { isTechnicalPlanTaskEventForProject } from '../services/taskEventProject';
import type { BidWritingExportRecord, BidWritingProjectList } from '../../bid-writing/types';
import { getBrandDisplay, useBrand } from '../../platform/brandContext';
import { useSession } from '../../platform/sessionContext';

interface TechnicalPlanHomeProps {
  workflowKind: TechnicalPlanWorkflowKind;
  registerLeaveGuard?: (guard: ((nextSection?: string) => Promise<boolean>) | null) => void;
  onSectionChange?: (section: SectionId) => void;
}

interface OutlineSortGuard {
  hasUnsavedSort: () => boolean;
  saveSort: () => Promise<void>;
  discardSort: () => void;
}

interface WorkflowSwitchRequest {
  from: TechnicalPlanWorkflowKind;
  to: TechnicalPlanWorkflowKind;
  navigateBackOnCancel: boolean;
}

const steps: TechnicalPlanStep[] = [
  'document-analysis',
  'bid-analysis',
  'outline-generation',
  'global-facts',
  'content-edit',
  'expand',
];

const stepLabels: Record<TechnicalPlanStep, string> = {
  'document-analysis': '选择标书',
  'bid-analysis': '招标文件解析',
  'outline-generation': '目录生成',
  'global-facts': '全局事实设定',
  'content-edit': '生成正文',
  expand: '扩写改写',
};

const resetState = {
  workflowKind: 'technical-plan' as TechnicalPlanWorkflowKind,
  step: 'document-analysis' as TechnicalPlanStep,
  tenderFile: null,
  tenderFiles: [],
  originalPlanFile: null,
  originalPlanUsage: 'unknown' as const,
  projectOverview: '',
  techRequirements: '',
  bidAnalysisMode: 'key' as const,
  bidAnalysisSelectedTaskIds: [] as string[],
  bidAnalysisSkipped: false,
  bidAnalysisSkippedAt: null,
  bidAnalysisTasks: {},
  bidAnalysisProgress: 0,
  bidSectionMode: 'single' as const,
  bidSections: [],
  bidSectionExtractionStatus: 'idle' as const,
  bidSectionExtractionError: undefined,
  outlineMode: 'aligned' as const,
  outlineExpansionMode: 'ai-complement' as const,
  referenceKnowledgeDocumentIds: [] as string[],
  bidSectionExtractionTask: undefined,
  bidAnalysisTask: undefined,
  outlineGenerationTask: undefined,
  globalFactsTask: undefined,
  globalFacts: [] as GlobalFactGroupState[],
  contentGenerationTask: undefined,
  contentGenerationOptions: undefined,
  contentGenerationSections: {},
  contentGenerationPlans: {},
  contentIllustrationPlan: undefined,
  contentGenerationRuntime: undefined,
  outlineData: null,
};

function collectLeafItems(items: OutlineItem[]): OutlineItem[] {
  return items.flatMap((item) => item.children?.length ? collectLeafItems(item.children) : [item]);
}

function countMermaidDiagrams(content: string) {
  const mermaidBlocks = (String(content || '').match(/```mermaid[\s\S]*?```/gi) || []).length;
  const mermaidInkImages = (String(content || '').match(/https:\/\/mermaid\.ink\/img\//gi) || []).length;
  return mermaidBlocks + mermaidInkImages;
}

function countOutlineMermaidDiagrams(items: OutlineItem[]) {
  return collectLeafItems(items).reduce((sum, item) => sum + countMermaidDiagrams(item.content || ''), 0);
}

interface ExportProgressState {
  open: boolean;
  running: boolean;
  progress: number;
  message: string;
  warnings: string[];
  mermaidCount: number;
  filePath?: string;
  error?: string;
}

const initialExportProgress: ExportProgressState = {
  open: false,
  running: false,
  progress: 0,
  message: '',
  warnings: [],
  mermaidCount: 0,
};

interface TechnicalExportCoverFields {
  documentTitle: string;
  projectName: string;
  tenderNumber: string;
  bidder: string;
  documentDate: string;
  confidentiality: string;
}

function todayInputValue() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return date.getFullYear() + '-' + month + '-' + day;
}

function formatExportHistoryTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false });
}

function formatExportHistorySize(value: number) {
  if (!value) return '0 KB';
  if (value < 1024 * 1024) return Math.max(1, Math.round(value / 1024)) + ' KB';
  return (value / (1024 * 1024)).toFixed(1) + ' MB';
}

const MAX_UI_TASK_LOGS = 80;
const requiredBidAnalysisTasks = getBidAnalysisTasks('key');

function hasOwnField<T extends object>(value: T, field: PropertyKey) {
  return Object.prototype.hasOwnProperty.call(value, field);
}

function trimTaskLogs(task?: BackgroundTaskState): BackgroundTaskState | undefined {
  if (!task?.logs || task.logs.length <= MAX_UI_TASK_LOGS) {
    return task;
  }

  return { ...task, logs: task.logs.slice(-MAX_UI_TASK_LOGS) };
}

function areRequiredBidAnalysisTasksReady(tasks: BidAnalysisTasks) {
  return requiredBidAnalysisTasks.every((task) => {
    const state = tasks[task.id];
    return state?.status === 'success' && state.content.trim();
  });
}

function workflowKindFromSection(section?: string): TechnicalPlanWorkflowKind | null {
  if (section === 'technical-plan') return 'technical-plan';
  if (section === 'existing-plan-expansion') return 'existing-plan-expansion';
  return null;
}

function workflowLabel(kind: TechnicalPlanWorkflowKind) {
  return kind === 'existing-plan-expansion' ? '已有方案扩写' : '生成技术方案';
}

function hasRunningTechnicalPlanTask(state: TechnicalPlanState) {
  return [state.bidSectionExtractionTask, state.bidAnalysisTask, state.outlineGenerationTask, state.globalFactsTask, state.contentGenerationTask]
    .some((task) => task?.status === 'running' || task?.status === 'pausing');
}

function hasWorkflowSpecificProgress(state: TechnicalPlanState) {
  return Boolean(
    state.originalPlanFile
    || state.bidSectionMode === 'multiple'
    || state.bidSections.length > 0
    || state.bidSectionExtractionTask
    || state.outlineData
    || state.globalFacts.length > 0
    || Object.keys(state.contentGenerationSections || {}).length > 0
    || Object.keys(state.contentGenerationPlans || {}).length > 0
    || state.contentIllustrationPlan
    || state.contentGenerationRuntime
    || state.contentGenerationOptions
    || state.outlineGenerationTask
    || state.globalFactsTask
    || state.contentGenerationTask
    || ['outline-generation', 'global-facts', 'content-edit', 'expand'].includes(state.step),
  );
}

function updateOutlineItemContent(items: OutlineItem[], itemId: string, content: string): OutlineItem[] {
  return items.map((item) => {
    if (item.id === itemId) {
      return { ...item, content };
    }

    return item.children?.length
      ? { ...item, children: updateOutlineItemContent(item.children, itemId, content) }
      : item;
  });
}

interface ExpansionWorkbenchProps {
  workflowKind: TechnicalPlanWorkflowKind;
  tenderMarkdown: string;
  originalPlanMarkdown: string;
  userRequirements: string;
}

function ExpansionWorkbench({ workflowKind, tenderMarkdown, originalPlanMarkdown, userRequirements }: ExpansionWorkbenchProps) {
  const [mode, setMode] = useState<'full' | 'selective'>('full');
  const [expanding, setExpanding] = useState(false);
  const [result, setResult] = useState('');
  const { showToast } = useToast();

  const sourceMarkdown = originalPlanMarkdown.trim();
  const currentTenderMarkdown = tenderMarkdown.trim();

  async function handleExpand() {
    if (workflowKind !== 'existing-plan-expansion' || !sourceMarkdown) {
      showToast('请先在 STEP 01 确认并上传本项目已有草稿', 'info');
      return;
    }
    try {
      setExpanding(true);
      setResult('');
      const modeInstruction = mode === 'selective'
        ? '请先识别原文中较为薄弱、单薄或论述不充分的部分，仅对这些部分进行扩充优化，其余部分保持原样。'
        : '请对全文所有章节进行扩充优化，整体提升方案的专业度和信息量。';
      const requirementHint = userRequirements.trim()
        ? `\n\n编写要求（务必遵循）：\n${userRequirements.trim()}`
        : '';
      const text = await aiClient.chat({
        messages: [
          {
            role: 'system',
            content: '你是资深的技术方案编写专家。输入原方案已由用户明确确认为本次同一项目的已有草稿；当前招标文件和当前项目已确认事实的优先级高于原方案。必须保留原方案中与当前项目一致的结构、技术路线和实质内容，发现冲突时按当前招标文件修正。当前资料未给出具体值时写“待补充”或“待确认”，不得猜测、模拟或从其他项目资料补齐。只输出扩写后的完整 Markdown，不要输出解释、前言或总结。',
          },
          {
            role: 'user',
            content: `${modeInstruction}${requirementHint}\n\n当前招标文件（优先级最高）：\n${currentTenderMarkdown.slice(0, 16000) || "未读取到正文，请严格避免补造事实"}\n\n本项目已确认的原方案草稿：\n${sourceMarkdown.slice(0, 24000)}`,
          },
        ],
        temperature: 0.5,
        logTitle: '技术方案扩写',
      });
      setResult(text || '');
      showToast('扩写完成，可在下方查看结果并复制', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '扩写失败，请检查模型配置后重试', 'error');
    } finally {
      setExpanding(false);
    }
  }

  async function copyResult() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      showToast('扩写结果已复制', 'success');
    } catch {
      showToast('复制失败', 'error');
    }
  }

  return (
    <section className="empty-panel expansion-workbench">
      <div className="expansion-workbench-head">
        <span className="section-kicker">STEP 06</span>
        <h3>扩写改写</h3>
        <p>上传或粘贴已有的技术方案，AI 将基于原文进行扩写和优化，保持原有结构和逻辑不变，同时丰富技术细节和表达深度。</p>
      </div>

      <div className="expansion-workbench-source">
        <div className="ai-evaluation-panel-head">
          <strong>原方案内容</strong>
          <span>{originalPlanMarkdown ? `已从 STEP 01 读取本项目草稿（${originalPlanMarkdown.length} 字）` : '尚未确认并上传本项目草稿'}</span>
        </div>
        <textarea
          className="ai-evaluation-textarea"
          value=""
          readOnly
          placeholder={originalPlanMarkdown ? '已读取 STEP 01 上传并确认的本项目草稿，可直接开始扩写' : '请返回 STEP 01 确认并上传本项目已有草稿；跨项目资料请使用历史参考工作台'}
          rows={8}
          disabled
        />
      </div>

      <div className="expansion-workbench-options">
        <label className="expansion-workbench-option">
          <input type="radio" name="expansion-mode" value="full" checked={mode === 'full'} onChange={() => setMode('full')} />
          <span><strong>整体扩写</strong><small>对所有章节进行扩充优化</small></span>
        </label>
        <label className="expansion-workbench-option">
          <input type="radio" name="expansion-mode" value="selective" checked={mode === 'selective'} onChange={() => setMode('selective')} />
          <span><strong>选择性扩写</strong><small>仅扩充薄弱章节，其余保持原样</small></span>
        </label>
      </div>

      <div className="expansion-workbench-run">
        <button type="button" className="primary-action" onClick={() => void handleExpand()} disabled={expanding || !sourceMarkdown}>
          {expanding ? '扩写中...' : '开始扩写'}
        </button>
        {result ? (
          <button type="button" className="secondary-action" onClick={() => void copyResult()}>复制结果</button>
        ) : null}
      </div>

      {result ? (
        <div className="expansion-workbench-result">
          <div className="ai-evaluation-panel-head">
            <strong>扩写结果</strong>
            <span>{result.length} 字</span>
          </div>
          <MarkdownFullscreenViewer className="markdown-viewer" title="扩写结果全屏查看">
            <MarkdownRenderer>{result}</MarkdownRenderer>
          </MarkdownFullscreenViewer>
        </div>
      ) : null}
    </section>
  );
}

function TechnicalPlanHome({ workflowKind, registerLeaveGuard, onSectionChange }: TechnicalPlanHomeProps) {
  const { hydrated, projectId: activeTechnicalProjectId, state, setState } = useTechnicalPlanWorkflow();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const { session } = useSession();
  const brandDisplay = getBrandDisplay(useBrand());
  const bidderWasEditedRef = useRef(false);
  const automaticBidderRef = useRef(brandDisplay.fullName);
  const [tenderMarkdown, setTenderMarkdown] = useState('');
  const [originalPlanMarkdown, setOriginalPlanMarkdown] = useState('');
  const [userRequirements, setUserRequirements] = useState('');
  const requirementsProjectRef = useRef('');
  useEffect(() => {
    if (!activeTechnicalProjectId) {
      requirementsProjectRef.current = '';
      setUserRequirements('');
      return;
    }
    try {
      const storageKey = 'citichic-technical-plan-requirements:' + activeTechnicalProjectId;
      requirementsProjectRef.current = activeTechnicalProjectId;
      setUserRequirements(localStorage.getItem(storageKey) || '');
    } catch {
      requirementsProjectRef.current = activeTechnicalProjectId;
      setUserRequirements('');
    }
  }, [activeTechnicalProjectId]);
  useEffect(() => {
    if (!activeTechnicalProjectId || requirementsProjectRef.current !== activeTechnicalProjectId) return;
    try {
      localStorage.setItem('citichic-technical-plan-requirements:' + activeTechnicalProjectId, userRequirements);
    } catch {
      // localStorage 不可用时忽略
    }
  }, [activeTechnicalProjectId, userRequirements]);
  const [exportProgress, setExportProgress] = useState<ExportProgressState>(initialExportProgress);
  const [exportFormat, setExportFormat] = useState<ExportFormatConfig>(DEFAULT_EXPORT_FORMAT);
  const [includeToc, setIncludeToc] = useState(true);
  const [exportCoverFields, setExportCoverFields] = useState<TechnicalExportCoverFields>({
    documentTitle: '技术投标文件',
    projectName: '',
    tenderNumber: '',
    bidder: brandDisplay.fullName,
    documentDate: todayInputValue(),
    confidentiality: '',
  });
  useEffect(() => {
    const previousAutomaticBidder = automaticBidderRef.current;
    const nextAutomaticBidder = brandDisplay.fullName;
    setExportCoverFields((previous) => {
      if (bidderWasEditedRef.current || (previous.bidder && previous.bidder !== previousAutomaticBidder)) {
        return previous;
      }
      return { ...previous, bidder: nextAutomaticBidder };
    });
    automaticBidderRef.current = nextAutomaticBidder;
  }, [brandDisplay.fullName]);
  const [activeExportProjectId, setActiveExportProjectId] = useState('');
  const [activeExportProjectName, setActiveExportProjectName] = useState('');
  const [technicalExportHistory, setTechnicalExportHistory] = useState<BidWritingExportRecord[]>([]);
  const [exportTemplateDialogOpen, setExportTemplateDialogOpen] = useState(false);
  const [exportTemplates, setExportTemplates] = useState<ExportTemplateRecord[]>([]);
  const [exportTemplatesLoading, setExportTemplatesLoading] = useState(false);
  const [exportTemplateSearch, setExportTemplateSearch] = useState('');
  const [selectedExportTemplateId, setSelectedExportTemplateId] = useState(BUILT_IN_EXPORT_TEMPLATE_ID);
  const [sortLeaveDialogOpen, setSortLeaveDialogOpen] = useState(false);
  const [savingSortBeforeLeave, setSavingSortBeforeLeave] = useState(false);
  const [workflowSwitchRequest, setWorkflowSwitchRequest] = useState<WorkflowSwitchRequest | null>(null);
  const [switchingWorkflow, setSwitchingWorkflow] = useState(false);
  const sortGuardRef = useRef<OutlineSortGuard | null>(null);
  const sortLeaveResolverRef = useRef<((allowed: boolean) => void) | null>(null);
  const workflowSwitchResolverRef = useRef<((allowed: boolean) => void) | null>(null);
  const skippedWorkflowSwitchPromptRef = useRef<TechnicalPlanWorkflowKind | null>(null);
  const lastExecutedWorkflowSwitchRef = useRef<TechnicalPlanWorkflowKind | null>(null);
  const activeIndex = steps.indexOf(state.step);
  const requiredBidAnalysisReady = areRequiredBidAnalysisTasksReady(state.bidAnalysisTasks);
  const isBidSectionExtractionRunning = state.bidSectionExtractionTask?.status === 'running' || state.bidSectionExtractionTask?.status === 'pausing';
  const isBidAnalysisTaskRunning = state.bidAnalysisTask?.status === 'running' || state.bidAnalysisTask?.status === 'pausing';
  const selectedBidSectionValid = state.bidSectionMode !== 'multiple'
    || Boolean(state.tenderFile?.selectedSectionId && state.bidSections.some((section) => section.id === state.tenderFile?.selectedSectionId));
  const bidSectionReady = state.bidSectionMode !== 'multiple'
    || (state.bidSectionExtractionStatus === 'success' && !isBidSectionExtractionRunning && selectedBidSectionValid);
  const bidAnalysisReady = requiredBidAnalysisReady && !isBidAnalysisTaskRunning && bidSectionReady;
  const globalFactsReady = state.globalFacts.length > 0 && state.globalFactsTask?.status === 'success';
  const contentTaskStatus = state.contentGenerationTask?.status;
  const isContentGenerating = contentTaskStatus === 'running' || contentTaskStatus === 'pausing';
  const isContentPaused = contentTaskStatus === 'paused';
  const isExporting = exportProgress.running;
  const filteredExportTemplates = useMemo(() => {
    const keyword = exportTemplateSearch.trim().toLowerCase();
    if (!keyword) return exportTemplates;
    return exportTemplates.filter((template) => template.template_name.toLowerCase().includes(keyword));
  }, [exportTemplateSearch, exportTemplates]);
  const selectedExportTemplate = exportTemplates.find((template) => template.template_id === selectedExportTemplateId) || null;
  const selectedExportFormat = resolveTechnicalExportFormat(selectedExportTemplate?.config, exportFormat, DEFAULT_EXPORT_FORMAT);
  const exportTemplatePreviewStyle = useMemo(() => buildExportFormatCssVars(selectedExportFormat), [selectedExportFormat]);
  const requiresOriginalPlan = workflowKind === 'existing-plan-expansion';
  const hasConfirmedSameProjectPlan = Boolean(state.originalPlanFile && state.originalPlanUsage === 'same-project-draft');
  const isNextDisabled = activeIndex >= steps.length - 1
    || (state.step === 'document-analysis' && (!state.tenderFile || (requiresOriginalPlan && !hasConfirmedSameProjectPlan)))
    || (state.step === 'bid-analysis' && !bidAnalysisReady)
    || (state.step === 'outline-generation' && !state.outlineData)
    || (state.step === 'global-facts' && !globalFactsReady);
  const nextTooltip = state.step === 'document-analysis' && !state.tenderFile
      ? '上传完招标文件后才能进入下一步'
      : state.step === 'document-analysis' && requiresOriginalPlan && state.originalPlanUsage !== 'same-project-draft'
        ? '请先确认原方案是本项目已有草稿；其他项目资料只能作为历史参考'
        : state.step === 'document-analysis' && requiresOriginalPlan && !state.originalPlanFile
          ? '上传完本项目已有草稿后才能进入下一步'
          : state.step === 'bid-analysis' && isBidSectionExtractionRunning
          ? '多标段识别任务仍在运行，请等待当前任务结束'
          : state.step === 'bid-analysis' && state.bidSectionMode === 'multiple' && state.bidSectionExtractionStatus === 'error'
            ? '请重新识别标段或切回单标段'
            : state.step === 'bid-analysis' && state.bidSectionMode === 'multiple' && !selectedBidSectionValid
              ? '请先选择本次投标范围'
              : state.step === 'bid-analysis' && isBidAnalysisTaskRunning
                ? '招标文件解析任务仍在运行，请等待当前任务结束'
                : state.step === 'bid-analysis' && !requiredBidAnalysisReady
                  ? '招标文件解析完成后才能进入目录生成'
                  : state.step === 'outline-generation' && !state.outlineData
                    ? '目录生成完成后才能进入全局事实设定'
                    : state.step === 'global-facts' && !globalFactsReady
                      ? '全局事实设定完成后才能进入正文生成'
                      : activeIndex >= steps.length - 1
                        ? '当前已经是最后一步'
                        : `进入${stepLabels[steps[activeIndex + 1]]}`;

  const resolveSortLeave = (allowed: boolean) => {
    sortLeaveResolverRef.current?.(allowed);
    sortLeaveResolverRef.current = null;
    setSortLeaveDialogOpen(false);
  };

  const executeWorkflowSwitch = useCallback(async (targetWorkflowKind: TechnicalPlanWorkflowKind) => {
    if (!window.citichic?.technicalPlan.switchWorkflowKind) {
      showToast('技术方案工作流切换服务尚未初始化', 'error');
      return false;
    }

    try {
      setSwitchingWorkflow(true);
      const saved = await window.citichic.technicalPlan.switchWorkflowKind(targetWorkflowKind);
      lastExecutedWorkflowSwitchRef.current = targetWorkflowKind;
      setState((prev) => ({ ...prev, ...saved, workflowKind: targetWorkflowKind }));
      setOriginalPlanMarkdown('');
      showToast(`已切换到${workflowLabel(targetWorkflowKind)}`, 'success');
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : '切换技术方案工作流失败', 'error');
      return false;
    } finally {
      setSwitchingWorkflow(false);
    }
  }, [setState, showToast]);

  const resolveWorkflowSwitch = useCallback((allowed: boolean) => {
    const request = workflowSwitchRequest;
    workflowSwitchResolverRef.current?.(allowed);
    workflowSwitchResolverRef.current = null;
    setWorkflowSwitchRequest(null);
    if (!allowed && request?.navigateBackOnCancel) {
      skippedWorkflowSwitchPromptRef.current = request.to;
      onSectionChange?.(request.from);
    }
  }, [onSectionChange, workflowSwitchRequest]);

  const openWorkflowSwitchDialog = useCallback((targetWorkflowKind: TechnicalPlanWorkflowKind, navigateBackOnCancel: boolean) => {
    setWorkflowSwitchRequest({
      from: state.workflowKind,
      to: targetWorkflowKind,
      navigateBackOnCancel,
    });
    return new Promise<boolean>((resolve) => {
      workflowSwitchResolverRef.current = resolve;
    });
  }, [state.workflowKind]);

  const confirmSortLeaveOnly = useCallback(async () => {
    const guard = sortGuardRef.current;
    if (!guard?.hasUnsavedSort()) {
      return true;
    }

    setSortLeaveDialogOpen(true);
    return new Promise<boolean>((resolve) => {
      sortLeaveResolverRef.current = resolve;
    });
  }, []);

  const confirmPendingSortLeave = useCallback(async (nextSection?: string) => {
    const targetWorkflowKind = workflowKindFromSection(nextSection);
    if (!targetWorkflowKind || targetWorkflowKind === state.workflowKind) {
      return confirmSortLeaveOnly();
    }

    if (hasRunningTechnicalPlanTask(state)) {
      showToast('当前有技术方案任务正在运行，请等待任务结束后再切换模式', 'info');
      return false;
    }

    const sortAllowed = await confirmSortLeaveOnly();
    if (!sortAllowed) {
      return false;
    }

    if (hasWorkflowSpecificProgress(state)) {
      return openWorkflowSwitchDialog(targetWorkflowKind, false);
    }

    return executeWorkflowSwitch(targetWorkflowKind);
  }, [confirmSortLeaveOnly, executeWorkflowSwitch, openWorkflowSwitchDialog, showToast, state]);

  const continueSorting = () => {
    resolveSortLeave(false);
  };

  const discardSortAndLeave = () => {
    sortGuardRef.current?.discardSort();
    resolveSortLeave(true);
  };

  const saveSortAndLeave = async () => {
    const guard = sortGuardRef.current;
    if (!guard) {
      resolveSortLeave(true);
      return;
    }

    try {
      setSavingSortBeforeLeave(true);
      await guard.saveSort();
      resolveSortLeave(true);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '保存排序失败', 'error');
    } finally {
      setSavingSortBeforeLeave(false);
    }
  };

  const cancelWorkflowSwitch = () => {
    resolveWorkflowSwitch(false);
  };

  const confirmWorkflowSwitch = async () => {
    if (!workflowSwitchRequest) {
      return;
    }

    const switched = await executeWorkflowSwitch(workflowSwitchRequest.to);
    if (switched) {
      resolveWorkflowSwitch(true);
    }
  };

  useEffect(() => {
    if (!hydrated) return;

    trackPageView(`${workflowKind}/${state.step}`);
  }, [hydrated, state.step, workflowKind]);

  useEffect(() => {
    if (!hydrated || state.workflowKind === workflowKind) return;
    if (skippedWorkflowSwitchPromptRef.current === workflowKind) return;
    if (lastExecutedWorkflowSwitchRef.current === state.workflowKind) return;
    if (workflowSwitchRequest || switchingWorkflow) return;

    const run = async () => {
      if (hasRunningTechnicalPlanTask(state)) {
        showToast('当前有技术方案任务正在运行，请等待任务结束后再切换模式', 'info');
        onSectionChange?.(state.workflowKind);
        return;
      }

      if (hasWorkflowSpecificProgress(state)) {
        await openWorkflowSwitchDialog(workflowKind, true);
        return;
      }

      const switched = await executeWorkflowSwitch(workflowKind);
      if (!switched) {
        onSectionChange?.(state.workflowKind);
      }
    };

    void run();
  }, [executeWorkflowSwitch, hydrated, onSectionChange, openWorkflowSwitchDialog, showToast, state, switchingWorkflow, workflowKind, workflowSwitchRequest]);

  useEffect(() => {
    if (state.workflowKind === workflowKind) {
      skippedWorkflowSwitchPromptRef.current = null;
      lastExecutedWorkflowSwitchRef.current = null;
    }
  }, [state.workflowKind, workflowKind]);

  useEffect(() => {
    let cancelled = false;
    window.citichic?.config.load().then((cfg) => {
      if (!cancelled && cfg?.export_format) {
        setExportFormat(cfg.export_format);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!registerLeaveGuard) return;
    registerLeaveGuard(confirmPendingSortLeave);
    return () => registerLeaveGuard(null);
  }, [confirmPendingSortLeave, registerLeaveGuard]);

  const switchStep = async (step: TechnicalPlanStep) => {
    if (step === state.step) {
      return;
    }
    const allowed = await confirmPendingSortLeave();
    if (!allowed) {
      return;
    }

    setState((prev) => ({ ...prev, step }));
    window.citichic?.technicalPlan.updateStep(step).catch((error) => {
      showToast(error instanceof Error ? error.message : '保存技术方案步骤失败', 'error');
    });
  };

  const goToOffset = async (offset: number) => {
    const nextStep = steps[activeIndex + offset];
    if (nextStep) {
      await switchStep(nextStep);
    }
  };

  useEffect(() => {
    if (!window.citichic?.tasks) {
      return;
    }

    const unsubscribe = window.citichic.tasks.onTaskEvent<typeof state>((event) => {
      if (!isTechnicalPlanTaskEventForProject(event, activeTechnicalProjectId)) {
        return;
      }
      const taskType = (event.task as { type?: string } | undefined)?.type;
      const latestTask = trimTaskLogs(event.task as BackgroundTaskState | undefined);
      const technicalPlan = event.technicalPlanPatch || event.technicalPlan;

      if (!technicalPlan) {
        return;
      }

      setState((prev) => {
        if (taskType === 'bid-section-extraction') {
          return {
            ...prev,
            bidSectionExtractionTask: trimTaskLogs(technicalPlan.bidSectionExtractionTask) || latestTask,
            bidSectionMode: technicalPlan.bidSectionMode ?? prev.bidSectionMode,
            bidSections: Array.isArray(technicalPlan.bidSections) ? technicalPlan.bidSections : prev.bidSections,
            bidSectionExtractionStatus: technicalPlan.bidSectionExtractionStatus ?? prev.bidSectionExtractionStatus,
            bidSectionExtractionError: technicalPlan.bidSectionExtractionError ?? prev.bidSectionExtractionError,
            tenderFile: technicalPlan.tenderFile ?? prev.tenderFile,
            bidAnalysisTask: hasOwnField(technicalPlan, 'bidAnalysisTask') ? trimTaskLogs(technicalPlan.bidAnalysisTask) : prev.bidAnalysisTask,
            bidAnalysisTasks: hasOwnField(technicalPlan, 'bidAnalysisTasks') ? (technicalPlan.bidAnalysisTasks || {}) : prev.bidAnalysisTasks,
            bidAnalysisProgress: technicalPlan.bidAnalysisProgress ?? prev.bidAnalysisProgress,
            projectOverview: technicalPlan.projectOverview ?? prev.projectOverview,
            techRequirements: technicalPlan.techRequirements ?? prev.techRequirements,
            outlineData: hasOwnField(technicalPlan, 'outlineData') ? (technicalPlan.outlineData || null) : prev.outlineData,
            outlineGenerationTask: hasOwnField(technicalPlan, 'outlineGenerationTask') ? trimTaskLogs(technicalPlan.outlineGenerationTask) : prev.outlineGenerationTask,
            referenceKnowledgeDocumentIds: Array.isArray(technicalPlan.referenceKnowledgeDocumentIds) ? technicalPlan.referenceKnowledgeDocumentIds : prev.referenceKnowledgeDocumentIds,
            globalFactsTask: hasOwnField(technicalPlan, 'globalFactsTask') ? trimTaskLogs(technicalPlan.globalFactsTask) : prev.globalFactsTask,
            globalFacts: hasOwnField(technicalPlan, 'globalFacts') ? (technicalPlan.globalFacts || []) : prev.globalFacts,
            contentGenerationTask: hasOwnField(technicalPlan, 'contentGenerationTask') ? trimTaskLogs(technicalPlan.contentGenerationTask) : prev.contentGenerationTask,
            contentGenerationOptions: hasOwnField(technicalPlan, 'contentGenerationOptions') ? technicalPlan.contentGenerationOptions : prev.contentGenerationOptions,
            contentGenerationSections: hasOwnField(technicalPlan, 'contentGenerationSections') ? (technicalPlan.contentGenerationSections || {}) : prev.contentGenerationSections,
            contentGenerationPlans: hasOwnField(technicalPlan, 'contentGenerationPlans') ? (technicalPlan.contentGenerationPlans || {}) : prev.contentGenerationPlans,
            contentIllustrationPlan: hasOwnField(technicalPlan, 'contentIllustrationPlan') ? technicalPlan.contentIllustrationPlan : prev.contentIllustrationPlan,
            contentGenerationRuntime: hasOwnField(technicalPlan, 'contentGenerationRuntime') ? technicalPlan.contentGenerationRuntime : prev.contentGenerationRuntime,
          };
        }

        if (taskType === 'bid-analysis') {
          const outlineDataReset = hasOwnField(technicalPlan, 'outlineData') && technicalPlan.outlineData === null;
          return {
            ...prev,
            bidAnalysisTask: trimTaskLogs(technicalPlan.bidAnalysisTask) || latestTask,
            bidAnalysisMode: technicalPlan.bidAnalysisMode ?? prev.bidAnalysisMode,
            bidAnalysisSelectedTaskIds: Array.isArray(technicalPlan.bidAnalysisSelectedTaskIds)
              ? technicalPlan.bidAnalysisSelectedTaskIds
              : prev.bidAnalysisSelectedTaskIds,
            bidAnalysisTasks: {
              ...prev.bidAnalysisTasks,
              ...(technicalPlan.bidAnalysisTasks || {}),
              ...(event.bidItem ? { [event.bidItem.id]: event.bidItem } : {}),
            },
            bidAnalysisProgress: technicalPlan.bidAnalysisProgress ?? prev.bidAnalysisProgress,
            projectOverview: technicalPlan.projectOverview ?? prev.projectOverview,
            techRequirements: technicalPlan.techRequirements ?? prev.techRequirements,
            outlineGenerationTask: outlineDataReset ? undefined : prev.outlineGenerationTask,
            globalFactsTask: outlineDataReset ? undefined : prev.globalFactsTask,
            globalFacts: outlineDataReset ? [] : prev.globalFacts,
            contentGenerationTask: outlineDataReset ? undefined : prev.contentGenerationTask,
            contentGenerationOptions: outlineDataReset ? undefined : prev.contentGenerationOptions,
            contentGenerationSections: outlineDataReset ? {} : prev.contentGenerationSections,
            contentGenerationPlans: outlineDataReset ? {} : prev.contentGenerationPlans,
            contentIllustrationPlan: outlineDataReset ? undefined : prev.contentIllustrationPlan,
            contentGenerationRuntime: outlineDataReset ? undefined : prev.contentGenerationRuntime,
            outlineData: hasOwnField(technicalPlan, 'outlineData') ? (technicalPlan.outlineData || null) : prev.outlineData,
          };
        }

        if (taskType === 'outline-generation') {
          const hasOutlineData = hasOwnField(technicalPlan, 'outlineData');
          const nextOutlineData = hasOutlineData ? (technicalPlan.outlineData || null) : prev.outlineData;
          const outlineDataChanged = nextOutlineData !== prev.outlineData;

          return {
            ...prev,
            outlineGenerationTask: trimTaskLogs(technicalPlan.outlineGenerationTask) || latestTask,
            outlineMode: technicalPlan.outlineMode ?? prev.outlineMode,
            outlineExpansionMode: technicalPlan.outlineExpansionMode ?? prev.outlineExpansionMode,
            referenceKnowledgeDocumentIds: Array.isArray(technicalPlan.referenceKnowledgeDocumentIds)
              ? technicalPlan.referenceKnowledgeDocumentIds
              : prev.referenceKnowledgeDocumentIds,
            outlineData: nextOutlineData,
            globalFactsTask: hasOwnField(technicalPlan, 'globalFactsTask') ? trimTaskLogs(technicalPlan.globalFactsTask) : prev.globalFactsTask,
            globalFacts: hasOwnField(technicalPlan, 'globalFacts') ? (technicalPlan.globalFacts || []) : prev.globalFacts,
            contentGenerationTask: hasOwnField(technicalPlan, 'contentGenerationTask') ? trimTaskLogs(technicalPlan.contentGenerationTask) : (outlineDataChanged ? undefined : prev.contentGenerationTask),
            contentGenerationSections: hasOwnField(technicalPlan, 'contentGenerationSections') ? (technicalPlan.contentGenerationSections || {}) : (outlineDataChanged ? {} : prev.contentGenerationSections),
            contentGenerationPlans: hasOwnField(technicalPlan, 'contentGenerationPlans') ? (technicalPlan.contentGenerationPlans || {}) : (outlineDataChanged ? {} : prev.contentGenerationPlans),
            contentIllustrationPlan: hasOwnField(technicalPlan, 'contentIllustrationPlan') ? technicalPlan.contentIllustrationPlan : (outlineDataChanged ? undefined : prev.contentIllustrationPlan),
            contentGenerationRuntime: hasOwnField(technicalPlan, 'contentGenerationRuntime') ? technicalPlan.contentGenerationRuntime : (outlineDataChanged ? undefined : prev.contentGenerationRuntime),
          };
        }

        if (taskType === 'global-facts-generation') {
          const hasGlobalFacts = hasOwnField(technicalPlan, 'globalFacts');
          const globalFactsChanged = hasGlobalFacts && technicalPlan.globalFacts !== prev.globalFacts;
          return {
            ...prev,
            globalFactsTask: trimTaskLogs(technicalPlan.globalFactsTask) || latestTask,
            globalFacts: hasGlobalFacts ? (technicalPlan.globalFacts || []) : prev.globalFacts,
            contentGenerationTask: globalFactsChanged ? undefined : prev.contentGenerationTask,
            contentGenerationSections: globalFactsChanged ? {} : prev.contentGenerationSections,
            contentGenerationPlans: globalFactsChanged ? {} : prev.contentGenerationPlans,
            contentIllustrationPlan: globalFactsChanged ? undefined : prev.contentIllustrationPlan,
            contentGenerationRuntime: globalFactsChanged ? undefined : prev.contentGenerationRuntime,
          };
        }

        if (taskType === 'content-generation') {
          const hasPatchOutlineData = hasOwnField(technicalPlan, 'outlineData') || hasOwnField(event, 'outlineData');
          const patchOutlineData = hasOwnField(technicalPlan, 'outlineData') ? technicalPlan.outlineData : event.outlineData;
          const contentSection = event.contentSection;
          const nextSections = hasOwnField(technicalPlan, 'contentGenerationSections')
            ? (technicalPlan.contentGenerationSections || {})
            : contentSection
              ? { ...prev.contentGenerationSections, [contentSection.id]: contentSection }
              : prev.contentGenerationSections;
          const nextOutlineData = hasPatchOutlineData
            ? (patchOutlineData || null)
            : contentSection?.content !== undefined && prev.outlineData
              ? { ...prev.outlineData, outline: updateOutlineItemContent(prev.outlineData.outline, contentSection.id, contentSection.content) }
              : prev.outlineData;
          return {
            ...prev,
            contentGenerationTask: latestTask || trimTaskLogs(technicalPlan.contentGenerationTask),
            outlineMode: technicalPlan.outlineMode ?? prev.outlineMode,
            referenceKnowledgeDocumentIds: Array.isArray(technicalPlan.referenceKnowledgeDocumentIds)
              ? technicalPlan.referenceKnowledgeDocumentIds
              : prev.referenceKnowledgeDocumentIds,
            contentGenerationSections: nextSections,
            contentGenerationPlans: hasOwnField(technicalPlan, 'contentGenerationPlans') ? (technicalPlan.contentGenerationPlans || {}) : prev.contentGenerationPlans,
            contentIllustrationPlan: hasOwnField(technicalPlan, 'contentIllustrationPlan') ? technicalPlan.contentIllustrationPlan : prev.contentIllustrationPlan,
            contentGenerationRuntime: hasOwnField(technicalPlan, 'contentGenerationRuntime') ? technicalPlan.contentGenerationRuntime : prev.contentGenerationRuntime,
            outlineData: nextOutlineData,
          };
        }

        return prev;
      });
    });
    window.citichic.tasks.getActiveTasks().catch((error) => {
      console.warn('获取后台任务状态失败', error);
    });

    return unsubscribe;
  }, [activeTechnicalProjectId, setState]);

  useEffect(() => {
    if (state.step !== 'document-analysis') {
      return;
    }
    if (!state.tenderFile) {
      setTenderMarkdown('');
      return;
    }
    let mounted = true;
    window.citichic?.technicalPlan.readTenderMarkdown().then((markdown) => {
      if (mounted) setTenderMarkdown(markdown || '');
    }).catch((error) => {
      if (mounted) showToast(error instanceof Error ? error.message : '读取招标文件 Markdown 失败', 'error');
    });
    return () => {
      mounted = false;
    };
  }, [showToast, state.step, state.tenderFile]);

  useEffect(() => {
    if (state.step !== 'document-analysis' || !requiresOriginalPlan) {
      setOriginalPlanMarkdown('');
      return;
    }
    if (!state.originalPlanFile || state.originalPlanUsage !== 'same-project-draft') {
      setOriginalPlanMarkdown('');
      return;
    }
    let mounted = true;
    window.citichic?.technicalPlan.readOriginalPlanMarkdown().then((markdown) => {
      if (mounted) setOriginalPlanMarkdown(markdown || '');
    }).catch((error) => {
      if (mounted) showToast(error instanceof Error ? error.message : '读取原方案 Markdown 失败', 'error');
    });
    return () => {
      mounted = false;
    };
  }, [requiresOriginalPlan, showToast, state.originalPlanFile, state.originalPlanUsage, state.step]);

  const loadExportTemplates = useCallback(async () => {
    setExportTemplatesLoading(true);
    try {
      const templates = await window.citichic?.templates.list();
      const nextTemplates = templates || [];
      setExportTemplates(nextTemplates);
      setSelectedExportTemplateId((prev) => (
        prev === BUILT_IN_EXPORT_TEMPLATE_ID || nextTemplates.some((template) => template.template_id === prev)
          ? prev
          : BUILT_IN_EXPORT_TEMPLATE_ID
      ));
    } catch (error) {
      setExportTemplates([]);
      setSelectedExportTemplateId(BUILT_IN_EXPORT_TEMPLATE_ID);
      showToast(error instanceof Error ? error.message : '读取导出模板失败', 'error');
    } finally {
      setExportTemplatesLoading(false);
    }
  }, [showToast]);

  const loadTechnicalExportProjectContext = useCallback(async () => {
    const bridge = window.citichic?.bidWriting;
    if (!bridge?.listProjects) {
      setActiveExportProjectId('');
      setActiveExportProjectName('');
      setTechnicalExportHistory([]);
      return;
    }

    try {
      const projectList = await bridge.listProjects() as BidWritingProjectList;
      const activeProject = projectList.projects.find((project) => project.id === projectList.active_project_id)
        || projectList.projects[0]
        || null;
      const projectId = activeProject?.id || '';
      setActiveExportProjectId(projectId);
      setActiveExportProjectName(activeProject?.name || '');
      if (projectId && bridge.listExportHistory) {
        const history = await bridge.listExportHistory(projectId, 'technical');
        setTechnicalExportHistory(history || []);
      } else {
        setTechnicalExportHistory([]);
      }
      return activeProject;
    } catch (error) {
      setActiveExportProjectId('');
      setActiveExportProjectName('');
      setTechnicalExportHistory([]);
      showToast(error instanceof Error ? error.message : '读取当前项目与导出历史失败', 'info');
      return null;
    }
  }, [showToast]);

  const collectTechnicalExportMaterials = async (sourceState: TechnicalPlanState): Promise<TechnicalExportMaterial[]> => {
    const materials: TechnicalExportMaterial[] = [];
    if (sourceState.tenderFile) {
      const content = await window.citichic?.technicalPlan.readTenderMarkdown().catch(() => '') || '';
      materials.push({ id: 'technical-tender', name: sourceState.tenderFile.fileName, role: 'tender', content });
    }
    if (sourceState.originalPlanFile && sourceState.originalPlanUsage === 'same-project-draft') {
      const content = await window.citichic?.technicalPlan.readOriginalPlanMarkdown().catch(() => '') || '';
      materials.push({ id: 'technical-current-draft', name: sourceState.originalPlanFile.fileName, role: 'current-project-source', content });
    }
    const referenceMaterials = await Promise.all((sourceState.referenceKnowledgeDocumentIds || []).map(async (documentId) => ({
      id: documentId,
      name: '知识库参考资料 ' + documentId,
      role: 'reference-only',
      content: await window.citichic?.knowledgeBase.readMarkdown(documentId).catch(() => '') || '',
    })));
    return materials.concat(referenceMaterials);
  };

  const openExportTemplateDialog = async () => {
    const activeProject = await loadTechnicalExportProjectContext();
    const projectId = activeProject?.id || '';
    if (!projectId) return;

    try {
      const currentState = await window.citichic?.technicalPlan.loadState(projectId);
      if (!currentState || currentState.projectId !== projectId) {
        throw new Error('当前项目技术方案状态校验失败');
      }
      setState(currentState);
      if (!currentState.outlineData?.outline?.length) {
        showToast('请先为当前项目生成目录', 'info');
        return;
      }
      const suggestedProjectName = currentState.outlineData.project_name || activeProject?.name || '';
      setExportCoverFields((previous) => ({ ...previous, projectName: suggestedProjectName || previous.projectName }));
      setExportTemplateDialogOpen(true);
      setExportTemplateSearch('');
      await loadExportTemplates();
    } catch (error) {
      showToast(error instanceof Error ? error.message : '读取当前项目技术方案失败', 'error');
    }
  };

  const runExportWord = async (latestExportFormat: ExportFormatConfig) => {
    if (!exportCoverFields.documentTitle.trim() || !exportCoverFields.projectName.trim() || !exportCoverFields.bidder.trim()) {
      showToast('请完整填写文档名称、项目名称和投标人', 'info');
      return;
    }

    const activeProject = await loadTechnicalExportProjectContext();
    const exportProjectId = activeProject?.id || '';
    if (!exportProjectId) {
      showToast('当前投标项目未加载，无法导出技术方案', 'error');
      return;
    }

    let exportState: TechnicalPlanState;
    try {
      const currentState = await window.citichic?.technicalPlan.loadState(exportProjectId);
      if (!currentState || currentState.projectId !== exportProjectId) throw new Error('当前项目技术方案状态校验失败');
      exportState = currentState;
      setState(currentState);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '读取当前项目技术方案失败', 'error');
      return;
    }
    if (!exportState.outlineData?.outline?.length) {
      showToast('请先为当前项目生成目录', 'info');
      return;
    }

    const requestId = 'technical-export-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    const mermaidCount = countOutlineMermaidDiagrams(exportState.outlineData.outline);
    let unsubscribe: (() => void) | undefined;

    try {
      const materials = await collectTechnicalExportMaterials(exportState);
      const basePayload = buildTechnicalWordExportPayload({
        requestId,
        projectId: exportProjectId,
        companyId: session.companyId,
        projectName: exportCoverFields.projectName,
        documentTitle: exportCoverFields.documentTitle,
        tenderNumber: exportCoverFields.tenderNumber,
        bidder: exportCoverFields.bidder,
        documentDate: exportCoverFields.documentDate,
        confidentiality: exportCoverFields.confidentiality,
        includeToc,
        outline: exportState.outlineData.outline,
        exportFormat: latestExportFormat,
        materials,
      });
      setExportProgress({
        open: true,
        running: true,
        progress: 2,
        message: mermaidCount
          ? '检测到 ' + mermaidCount + ' 张 Mermaid 图，导出时会转换为 Word 图片，可能需要稍等。'
          : '正在准备导出 Word。',
        warnings: [],
        mermaidCount,
      });

      unsubscribe = window.citichic?.export.onWordExportProgress((event: WordExportProgressEvent) => {
        if (event.requestId && event.requestId !== requestId) return;
        setExportProgress((previous) => ({
          ...previous,
          open: true,
          running: event.phase === 'running',
          progress: event.progress,
          message: event.message,
          warnings: event.warnings || previous.warnings,
          error: event.phase === 'error' ? event.message : undefined,
        }));
      });

      let result = await window.citichic?.export.exportWord(basePayload) as WordExportResult | undefined;
      if (result?.blocked && result.preflight?.findings.length) {
        const findingSummary = result.preflight.findings.slice(0, 5)
          .map((finding) => (finding.material_name || '历史参考资料') + '：' + finding.value)
          .join('；');
        setExportProgress((previous) => ({
          ...previous,
          open: false,
          running: false,
          progress: 0,
          message: result?.message || '导出前检查发现疑似历史项目事实。',
          filePath: undefined,
        }));
        const approved = await confirm({
          title: '导出前需要确认',
          message: '发现疑似沿用历史项目事实：' + findingSummary + (result.preflight.findings.length > 5 ? ' 等' : '') + '。请逐项核对；确认这些内容适用于当前项目后，才能继续导出。',
          tone: 'danger',
          confirmLabel: '已核对，继续导出',
          cancelLabel: '返回修改',
        });
        if (!approved) {
          setExportProgress(initialExportProgress);
          showToast('已取消导出，未生成 Word 文件；请修正疑似历史项目内容后重试', 'info');
          return;
        }
        setExportProgress((previous) => ({
          ...previous,
          running: true,
          progress: 2,
          message: '已记录人工确认，正在生成 Word 文档。',
        }));
        result = await window.citichic?.export.exportWord({ ...basePayload, preflight_override: true }) as WordExportResult | undefined;
      }

      if (result?.canceled) {
        setExportProgress(initialExportProgress);
        showToast('已取消导出', 'info');
        return;
      }
      if (!result?.success || !result.path) {
        throw new Error(result?.message || '导出 Word 失败');
      }

      setExportProgress((previous) => ({
        ...previous,
        open: true,
        running: false,
        progress: 100,
        message: result?.message || 'Word 已导出，请打开文档核对图片、表格和版式。',
        warnings: result?.warnings || previous.warnings,
        filePath: result.path,
      }));
      showToast(result.message || 'Word 已导出', result.warnings?.length ? 'info' : 'success');

      const bridge = window.citichic?.bidWriting;
      if (bridge?.recordExport) {
        try {
          await bridge.recordExport(exportProjectId, {
            kind: 'technical',
            file_name: result.file_name || result.path.split(/[\/]/).pop() || '技术方案.docx',
            path: result.path,
            template_name: result.template_name || selectedExportTemplate?.template_name || DEFAULT_EXPORT_FORMAT.template_name,
            sha256: result.sha256 || '',
            size_bytes: result.size_bytes || 0,
            preflight: result.preflight || null,
            exported_at: result.exported_at || new Date().toISOString(),
          });
          const history = await bridge.listExportHistory(exportProjectId, 'technical');
          setTechnicalExportHistory(history || []);
        } catch (historyError) {
          showToast(historyError instanceof Error ? historyError.message : 'Word 已导出，但写入导出历史失败', 'info');
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '导出 Word 失败';
      setExportProgress((previous) => ({
        ...previous,
        open: true,
        running: false,
        progress: 100,
        message,
        error: message,
      }));
      showToast(message, 'error');
    } finally {
      unsubscribe?.();
    }
  };

  const handleOpenExportedFile = async () => {
    if (!exportProgress.filePath) return;

    try {
      await window.citichic?.export.openFile(exportProgress.filePath);
    } catch (error) {
      const message = error instanceof Error ? error.message : '打开文件失败';
      showToast(message, 'error');
    }
  };

  const confirmExportTemplate = async () => {
    if (!exportCoverFields.documentTitle.trim() || !exportCoverFields.projectName.trim() || !exportCoverFields.bidder.trim()) {
      showToast('请完整填写文档名称、项目名称和投标人', 'info');
      return;
    }
    if (!activeExportProjectId) {
      showToast('当前项目尚未加载，请关闭后重新打开导出窗口', 'error');
      return;
    }
    setExportTemplateDialogOpen(false);
    await runExportWord(selectedExportFormat);
  };

  const createExportTemplate = () => {
    if (!onSectionChange) {
      showToast('请从左侧菜单进入模板设置新建模板', 'info');
      return;
    }

    setExportTemplateDialogOpen(false);
    onSectionChange('new-template');
  };

  const saveChapterContent = async (item: OutlineItem, content: string) => {
    if (!state.outlineData?.outline?.length) {
      throw new Error('当前没有可保存的目录');
    }

    const updatedOutlineData = {
      ...state.outlineData,
      outline: updateOutlineItemContent(state.outlineData.outline, item.id, content),
    };
    const updatedSections = {
      ...state.contentGenerationSections,
      [item.id]: {
        id: item.id,
        title: item.title || '未命名章节',
        status: content.trim() ? 'success' as const : 'idle' as const,
        content,
        updated_at: new Date().toISOString(),
      },
    };

    setState((prev) => ({
      ...prev,
      outlineData: updatedOutlineData,
      contentGenerationSections: updatedSections,
    }));
    const saved = await window.citichic?.technicalPlan.saveChapterContent({ nodeId: item.id, content });
    if (saved) setState((prev) => ({ ...prev, ...saved }));
  };

  const resetTechnicalPlan = async () => {
    if (!(await confirm({ message: '会清空整个技术方案编写进度，是否确认？', tone: 'danger', confirmLabel: '清空' }))) {
      return;
    }

    try {
      const result = await window.citichic?.technicalPlan.clear();
      setState(result?.state || { ...resetState, projectId: activeTechnicalProjectId || state.projectId, workflowKind });
      setTenderMarkdown('');
      setOriginalPlanMarkdown('');
      showToast(result?.message || '技术方案已重置', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '重置技术方案失败', 'error');
    }
  };

  const saveContentGenerationOptions = async (contentGenerationOptions: ContentGenerationOptions) => {
    const saved = await window.citichic?.technicalPlan.saveContentGenerationOptions(contentGenerationOptions);
    setState((prev) => ({ ...prev, ...(saved || {}), contentGenerationOptions }));
  };

  const saveGlobalFacts = async (globalFacts: GlobalFactGroupState[]) => {
    const saved = await window.citichic?.technicalPlan.saveGlobalFacts(globalFacts);
    setState((prev) => ({ ...prev, ...(saved || {}), globalFacts }));
  };

  const saveOutline = async (request: SaveOutlineRequest) => {
    const saved = await window.citichic?.technicalPlan.saveOutline(request);
    setState((prev) => ({ ...prev, ...(saved || {}), outlineData: saved?.outlineData || request.outlineData }));
  };

  const generatedContentCount = state.outlineData?.outline
    ? collectLeafItems(state.outlineData.outline).filter((item) => item.content?.trim()).length
    : 0;
  const workflowSwitchClearText = workflowSwitchRequest?.to === 'technical-plan'
    ? '原方案、目录、全局事实、正文和生成进度'
    : '目录、全局事实、正文和生成进度';

  const navigationActions = state.step === 'content-edit'
    ? [
      {
        id: 'previous-step',
        label: '上一步',
        icon: <ToolbarArrowLeftIcon />,
        disabled: activeIndex <= 0,
        tooltip: activeIndex <= 0 ? '当前已经是第一步' : `返回${stepLabels[steps[activeIndex - 1]]}`,
        onClick: () => { void goToOffset(-1); },
      },
      {
        id: 'export-word',
        label: isExporting ? '导出中...' : '导出 Word',
        icon: <ToolbarDocumentIcon />,
        variant: 'primary' as const,
        disabled: isContentGenerating || isExporting || !state.outlineData,
        tooltip: isContentGenerating ? '正文生成或暂停处理中，完成暂停后再导出' : isExporting ? 'Word 正在导出，请稍候' : isContentPaused ? '正文生成已暂停，可导出当前已完成内容' : generatedContentCount ? '导出当前技术方案正文' : '可导出空目录文档，建议先生成正文',
        onClick: () => { void openExportTemplateDialog(); },
      },
    ]
    : [
      {
        id: 'previous-step',
        label: '上一步',
        icon: <ToolbarArrowLeftIcon />,
        disabled: activeIndex <= 0,
        tooltip: activeIndex <= 0 ? '当前已经是第一步' : `返回${stepLabels[steps[activeIndex - 1]]}`,
        onClick: () => { void goToOffset(-1); },
      },
      {
        id: 'next-step',
        label: '下一步',
        icon: <ToolbarArrowRightIcon />,
        variant: 'primary' as const,
        disabled: isNextDisabled,
        tooltip: nextTooltip,
        onClick: () => { void goToOffset(1); },
      },
    ];

  const toolbarGroups = [
    {
      id: 'technical-plan-reset',
      actions: [
        {
          id: 'reset',
          label: '重置',
          variant: 'danger' as const,
          tooltip: '清空当前技术方案流程',
          onClick: resetTechnicalPlan,
        },
        {
          id: 'home',
          label: '首页',
          variant: state.step === 'document-analysis' ? 'primary' as const : 'secondary' as const,
          tooltip: '回到选择标书',
          onClick: () => { void switchStep('document-analysis'); },
        },
      ],
    },
    {
      id: 'technical-plan-navigation',
      actions: navigationActions,
    },
  ];

  return (
    <div className="page-stack technical-workbench">
      <DocumentWritingWorkbench kind="technical" defaultExpanded={false} />

      <section className="technical-plan-mode-banner" aria-label="当前技术方案流程">
        <div className="technical-plan-mode-banner-copy">
          <span>当前文档：技术方案</span>
          <strong>{workflowLabel(workflowKind)}</strong>
          <small>技术路线、系统功能与实施方案</small>
        </div>
        <div className="technical-plan-mode-banner-status" aria-label="技术方案流程类型">
          <span className={workflowKind === 'technical-plan' ? 'is-active' : ''}>生成技术方案</span>
          <span className={workflowKind === 'existing-plan-expansion' ? 'is-active' : ''}>已有方案扩写</span>
        </div>
      </section>

      {state.step === 'document-analysis' && (
        <DocumentAnalysisPage
          workflowKind={workflowKind}
          tenderFile={state.tenderFile}
          tenderFiles={state.tenderFiles || []}
          tenderMarkdown={tenderMarkdown}
          originalPlanFile={state.originalPlanFile}
          originalPlanUsage={state.originalPlanUsage}
          originalPlanMarkdown={originalPlanMarkdown}
          onFileImported={(nextState, markdown) => {
            setState((prev) => ({ ...prev, ...nextState }));
            setTenderMarkdown(markdown);
          }}
          onOriginalPlanImported={(nextState, markdown) => {
            setState((prev) => ({ ...prev, ...nextState }));
            setOriginalPlanMarkdown(markdown);
          }}
          onOriginalPlanUsageChanged={(nextState) => {
            setState((prev) => ({ ...prev, ...nextState }));
            if (nextState.originalPlanUsage !== 'same-project-draft') setOriginalPlanMarkdown('');
          }}
        />
      )}

      {state.step === 'document-analysis' && (
        <section className="technical-plan-requirements-panel">
          <div className="technical-plan-requirements-head">
            <span className="section-kicker">编写要求</span>
            <strong>技术方案编写要求</strong>
            <p>填写后作为整个编写流程的参考（重点突出、语言风格、字数要求等），可随时修改，扩写时也会遵循。</p>
          </div>
          <textarea
            className="technical-plan-requirements-textarea"
            value={userRequirements}
            onChange={(event) => setUserRequirements(event.target.value)}
            placeholder={'示例：\n• 这是煤矿智能化改造项目，重点突出我们的矿用防爆机器人和自动化控制系统\n• 语言风格偏专业严肃，不要营销话术\n• 软件部分写详细，硬件部分简洁\n• 参考我们往期项目标书风格\n• 不少于 30000 字'}
            rows={6}
          />
        </section>
      )}

      {state.step === 'bid-analysis' && (
        <BidAnalysisPage
          hasTenderFile={Boolean(state.tenderFile)}
          mode={state.bidAnalysisMode}
          selectedTaskIds={state.bidAnalysisSelectedTaskIds}
          skipped={state.bidAnalysisSkipped}
          skippedAt={state.bidAnalysisSkippedAt}
          bidSectionMode={state.bidSectionMode}
          bidSections={state.bidSections}
          bidSectionExtractionTask={state.bidSectionExtractionTask}
          bidSectionExtractionStatus={state.bidSectionExtractionStatus}
          bidSectionExtractionError={state.bidSectionExtractionError}
          selectedSectionTitle={state.tenderFile?.selectedSectionTitle}
          tasks={state.bidAnalysisTasks}
          task={state.bidAnalysisTask}
          progress={state.bidAnalysisProgress}
          onProgressChange={(progress) => setState((prev) => ({ ...prev, bidAnalysisProgress: progress }))}
          onConfigSaved={(nextState) => setState((prev) => ({ ...prev, ...nextState }))}
        />
      )}
      {state.step === 'outline-generation' && (
        <OutlineEditPage
          workflowKind={workflowKind}
          projectOverview={state.projectOverview}
          techRequirements={state.techRequirements}
          outlineExpansionMode={state.outlineExpansionMode || 'ai-complement'}
          referenceKnowledgeDocumentIds={state.referenceKnowledgeDocumentIds}
          outlineData={state.outlineData}
          task={state.outlineGenerationTask}
          contentTaskStatus={state.contentGenerationTask?.status}
          onOutlineConfigChange={({ referenceKnowledgeDocumentIds, outlineExpansionMode }) => {
            setState((prev) => ({ ...prev, outlineMode: 'aligned', outlineExpansionMode, referenceKnowledgeDocumentIds }));
            window.citichic?.technicalPlan.saveOutlineConfig({ referenceKnowledgeDocumentIds, outlineExpansionMode }).then((saved) => {
              setState((prev) => ({ ...prev, ...saved }));
            }).catch((error) => {
              showToast(error instanceof Error ? error.message : '保存目录配置失败', 'error');
            });
          }}
          onOutlineSaved={saveOutline}
          onSortGuardChange={(guard) => {
            sortGuardRef.current = guard;
          }}
        />
      )}
      {state.step === 'global-facts' && (
        <GlobalFactsPage
          outlineData={state.outlineData}
          globalFacts={state.globalFacts}
          task={state.globalFactsTask}
          onGlobalFactsSaved={saveGlobalFacts}
        />
      )}
      {state.step === 'content-edit' && (
        <ContentEditPage
          workflowKind={workflowKind}
          outlineData={state.outlineData}
          task={state.contentGenerationTask}
          contentGenerationOptions={state.contentGenerationOptions}
          contentIllustrationPlan={state.contentIllustrationPlan}
          sections={state.contentGenerationSections}
          onContentGenerationOptionsChange={saveContentGenerationOptions}
          onContentSaved={saveChapterContent}
        />
      )}
      {state.step === 'expand' && (
        <ExpansionWorkbench
          workflowKind={workflowKind}
          tenderMarkdown={tenderMarkdown}
          originalPlanMarkdown={originalPlanMarkdown}
          userRequirements={userRequirements}
        />
      )}

      <Dialog.Root open={sortLeaveDialogOpen} onOpenChange={(open) => !open && continueSorting()}>
        <Dialog.Portal>
          <Dialog.Overlay className="content-regenerate-modal" />
          <Dialog.Content className="content-regenerate-card outline-sort-leave-card">
            <div className="content-regenerate-card-head">
              <span className="section-kicker">目录排序</span>
              <Dialog.Title>排序结果是否保存</Dialog.Title>
              <Dialog.Description>
                当前目录排序还没有保存。保存后会更新目录编号并保留已生成正文；不保存则丢弃本次排序草稿。
              </Dialog.Description>
            </div>
            <div className="content-regenerate-actions">
              <button type="button" className="secondary-action" onClick={continueSorting} disabled={savingSortBeforeLeave}>继续排序</button>
              <button type="button" className="secondary-action" onClick={discardSortAndLeave} disabled={savingSortBeforeLeave}>不保存</button>
              <button type="button" className="primary-action" onClick={() => { void saveSortAndLeave(); }} disabled={savingSortBeforeLeave}>
                {savingSortBeforeLeave ? '正在保存...' : '保存排序'}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={Boolean(workflowSwitchRequest)} onOpenChange={(open) => !open && !switchingWorkflow && cancelWorkflowSwitch()}>
        <Dialog.Portal>
          <Dialog.Overlay className="content-regenerate-modal" />
          <Dialog.Content className="content-regenerate-card workflow-switch-card">
            <div className="content-regenerate-card-head">
              <span className="section-kicker">切换模式</span>
              <Dialog.Title>确认切换到{workflowSwitchRequest ? workflowLabel(workflowSwitchRequest.to) : '新模式'}</Dialog.Title>
              <Dialog.Description>
                {workflowSwitchRequest
                  ? `当前保存的进度是「${workflowLabel(workflowSwitchRequest.from)}」模式生成的。切换到「${workflowLabel(workflowSwitchRequest.to)}」会清空之前的已有进度。是否继续？`
                  : '切换模式会清空当前模式下的生成进度。'}
              </Dialog.Description>
            </div>
            <div className="workflow-switch-summary">
              <span>保留：招标文件、招标文件解析结果、参考知识库选择</span>
              <span>清空：{workflowSwitchClearText}</span>
            </div>
            <div className="content-regenerate-actions">
              <button type="button" className="secondary-action" onClick={cancelWorkflowSwitch} disabled={switchingWorkflow}>取消</button>
              <button type="button" className="primary-action" onClick={() => { void confirmWorkflowSwitch(); }} disabled={switchingWorkflow}>
                {switchingWorkflow ? '正在切换...' : '继续切换'}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={exportTemplateDialogOpen} onOpenChange={(open) => !open && !isExporting && setExportTemplateDialogOpen(false)}>
        <Dialog.Portal>
          <Dialog.Overlay className="content-regenerate-modal" />
          <Dialog.Content className="export-template-select-dialog">
            <div className="export-template-select-head">
              <div>
                <span className="section-kicker">Word 导出</span>
                <Dialog.Title>选择 Word 版式</Dialog.Title>
                <Dialog.Description>可直接使用内置标准格式，也可选择已保存的自定义模板。</Dialog.Description>
              </div>
              <Dialog.Close className="detail-help-close" type="button" aria-label="关闭模板选择" disabled={isExporting}>×</Dialog.Close>
            </div>

            <div className="export-template-select-body">
              <section className="export-template-select-list-panel" aria-label="模板列表">
                <input
                  className="export-template-select-search"
                  type="text"
                  value={exportTemplateSearch}
                  onChange={(event) => setExportTemplateSearch(event.target.value)}
                  placeholder="搜索模板名称"
                />
                <div className="export-template-select-list">
                  {!exportTemplatesLoading ? (
                    <button
                      type="button"
                      className={`export-template-select-row${selectedExportTemplateId === BUILT_IN_EXPORT_TEMPLATE_ID ? ' is-active' : ''}`}
                      onClick={() => setSelectedExportTemplateId(BUILT_IN_EXPORT_TEMPLATE_ID)}
                    >
                      <strong>内置标准格式</strong>
                      <span>无需新建模板，可直接导出正式 Word 文档</span>
                    </button>
                  ) : null}
                  {exportTemplatesLoading ? (
                    <div className="export-template-select-empty"><strong>正在读取模板</strong><span>请稍候...</span></div>
                  ) : null}
                  {!exportTemplatesLoading && filteredExportTemplates.length === 0 ? (
                    <div className="export-template-select-empty">
                      <strong>{exportTemplates.length ? '没有匹配的自定义模板' : '暂无自定义模板'}</strong>
                      <span>{exportTemplates.length ? '请更换关键词，或直接使用内置标准格式。' : '内置标准格式可直接导出，也可以按需新建模板。'}</span>
                      <button type="button" className="secondary-action" onClick={createExportTemplate} disabled={isExporting}>新建模板</button>
                    </div>
                  ) : null}
                  {!exportTemplatesLoading && filteredExportTemplates.map((template) => {
                    const selected = selectedExportTemplate?.template_id === template.template_id;
                    return (
                      <button
                        type="button"
                        className={`export-template-select-row${selected ? ' is-active' : ''}`}
                        key={template.template_id}
                        onClick={() => setSelectedExportTemplateId(template.template_id)}
                      >
                        <strong>{template.template_name}</strong>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="export-template-select-preview" aria-label="模板预览">
                <div className="export-template-select-preview-head">
                  <span className="section-kicker">预览</span>
                  <strong>{selectedExportTemplate?.template_name || '内置标准格式'}</strong>
                </div>
                <TemplatePreview config={selectedExportFormat} previewStyle={exportTemplatePreviewStyle} />
              </section>
            </div>

            <section className="technical-export-settings" aria-label="Word 文档设置">
              <header className="technical-export-settings-head">
                <div>
                  <span className="section-kicker">正式文档</span>
                  <strong>封面与目录</strong>
                </div>
                <span>当前项目：{activeExportProjectName || exportCoverFields.projectName || '未加载'}</span>
              </header>
              <div className="technical-export-settings-grid">
                <label>
                  <span>文档名称</span>
                  <input value={exportCoverFields.documentTitle} onChange={(event) => setExportCoverFields((previous) => ({ ...previous, documentTitle: event.target.value }))} disabled={isExporting} />
                </label>
                <label>
                  <span>项目名称</span>
                  <input value={exportCoverFields.projectName} onChange={(event) => setExportCoverFields((previous) => ({ ...previous, projectName: event.target.value }))} disabled={isExporting} />
                </label>
                <label>
                  <span>招标编号</span>
                  <input value={exportCoverFields.tenderNumber} onChange={(event) => setExportCoverFields((previous) => ({ ...previous, tenderNumber: event.target.value }))} placeholder="可选" disabled={isExporting} />
                </label>
                <label>
                  <span>投标人</span>
                  <input value={exportCoverFields.bidder} onChange={(event) => { bidderWasEditedRef.current = true; setExportCoverFields((previous) => ({ ...previous, bidder: event.target.value })); }} disabled={isExporting} />
                </label>
                <label>
                  <span>编制日期</span>
                  <input type="date" value={exportCoverFields.documentDate} onChange={(event) => setExportCoverFields((previous) => ({ ...previous, documentDate: event.target.value }))} disabled={isExporting} />
                </label>
                <label>
                  <span>密级</span>
                  <input value={exportCoverFields.confidentiality} onChange={(event) => setExportCoverFields((previous) => ({ ...previous, confidentiality: event.target.value }))} placeholder="可选，例如：内部资料" disabled={isExporting} />
                </label>
                <label className="technical-export-toc-option">
                  <input type="checkbox" checked={includeToc} onChange={(event) => setIncludeToc(event.target.checked)} disabled={isExporting} />
                  <span>生成可更新的 Word 目录页</span>
                </label>
              </div>
              {technicalExportHistory.length ? (
                <div className="technical-export-history">
                  <strong>当前项目最近导出</strong>
                  {technicalExportHistory.slice(0, 3).map((record) => (
                    <div key={record.id} className="technical-export-history-row">
                      <span title={record.path}>{record.file_name}</span>
                      <small>{formatExportHistoryTime(record.exported_at)} · {formatExportHistorySize(record.size_bytes)} · {record.preflight ? '已完成安全检查' : '无预检记录'}{record.sha256 ? ' · SHA-256 ' + record.sha256.slice(0, 12) : ''}</small>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>

            <div className="content-regenerate-actions export-template-select-actions">
              <button type="button" className="secondary-action" onClick={createExportTemplate} disabled={isExporting}>新建模板</button>
              <Dialog.Close className="secondary-action" type="button" disabled={isExporting}>取消</Dialog.Close>
              <button type="button" className="primary-action" onClick={() => { void confirmExportTemplate(); }} disabled={exportTemplatesLoading || isExporting}>继续导出</button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root
        open={exportProgress.open}
        onOpenChange={(open) => {
          if (!open && !exportProgress.running) {
            setExportProgress(initialExportProgress);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="content-regenerate-modal" />
          <Dialog.Content className="export-progress-card">
            <div className="content-regenerate-card-head">
              <span className="section-kicker">Word 导出</span>
              <Dialog.Title>
                {exportProgress.running
                  ? '正在导出 Word'
                  : exportProgress.error
                    ? '导出失败'
                    : exportProgress.filePath
                      ? '导出完成'
                      : '导出未完成'}
              </Dialog.Title>
              <Dialog.Description>
                {exportProgress.running
                  ? exportProgress.mermaidCount > 0
                    ? `本次包含 ${exportProgress.mermaidCount} 张 Mermaid 图，正在本地转换成 Word 图片。`
                    : '正在将正文、表格和图片写入 Word 文档。'
                  : exportProgress.error
                    ? 'Word 文件未生成，请根据下方提示处理后重试。'
                    : exportProgress.filePath
                      ? 'Word 文件已保存到本机，可直接打开或核对保存位置。'
                      : 'Word 文件尚未生成。'}
              </Dialog.Description>
            </div>
            <div className="export-progress-body">
              <div className="content-generation-progress-track" aria-label={`Word 导出进度 ${exportProgress.progress}%`}>
                <span style={{ width: `${exportProgress.progress}%` }} />
              </div>
              <p>{exportProgress.message || '正在处理导出任务，请稍候。'}</p>
              {exportProgress.warnings.length > 0 && (
                <div className="export-warning-list">
                  <strong>需要核对</strong>
                  {exportProgress.warnings.slice(0, 4).map((warning) => <small key={warning}>{warning}</small>)}
                  {exportProgress.warnings.length > 4 && <small>还有 {exportProgress.warnings.length - 4} 条图片提示，请打开导出的 Word 核对。</small>}
                </div>
              )}
              {!exportProgress.running && !exportProgress.error && exportProgress.filePath && (
                <div className="export-output-location">
                  <strong>保存位置</strong>
                  <small className="export-output-path" title={exportProgress.filePath}>{exportProgress.filePath}</small>
                </div>
              )}
            </div>
            {!exportProgress.running && (
              <div className="content-regenerate-actions">
                {!exportProgress.error && exportProgress.filePath && <button className="primary-action" type="button" onClick={() => { void handleOpenExportedFile(); }}>打开文件</button>}
                <Dialog.Close className={exportProgress.filePath && !exportProgress.error ? 'secondary-action' : 'primary-action'} type="button">知道了</Dialog.Close>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <FloatingToolbar groups={toolbarGroups} label="技术方案工具条" />
    </div>
  );
}

export default TechnicalPlanHome;
