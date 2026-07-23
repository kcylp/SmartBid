import { useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownRenderer, useConfirm, useToast } from '../../../shared/ui';
import type { WordExportProgressEvent } from '../../../shared/types/ipc';
import type {
  BidWritingActionResult,
  BidWritingKind,
  BidWritingMaterialRole,
  BidWritingWorkspaceState,
} from '../types';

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

const initialExportState: WorkbenchExportState = {
  running: false,
  progress: 0,
  message: '',
  warnings: [],
};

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

function DocumentWritingWorkbench({ kind, defaultExpanded = kind === 'business' }: DocumentWritingWorkbenchProps) {
  const copy = workbenchCopy[kind];
  const roles = roleOptions[kind];
  const [workspace, setWorkspace] = useState<BidWritingWorkspaceState | null>(null);
  const [selectedRole, setSelectedRole] = useState<BidWritingMaterialRole>(roles[0].value);
  const [instruction, setInstruction] = useState('');
  const [request, setRequest] = useState('');
  const [draft, setDraft] = useState('');
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('conversation');
  const [busyAction, setBusyAction] = useState<BusyAction>('load');
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [exportState, setExportState] = useState<WorkbenchExportState>(initialExportState);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  const bridge = window.citichic?.bidWriting;
  const enabledMaterials = useMemo(
    () => workspace?.materials.filter((material) => material.enabled) || [],
    [workspace?.materials],
  );
  const roleLabelMap = useMemo(() => new Map(roles.map((item) => [item.value, item.label])), [roles]);
  const instructionDirty = instruction !== (workspace?.instruction || '');
  const draftDirty = draft !== (workspace?.draft || '');
  const busy = busyAction !== null;

  const applyWorkspace = (
    next: BidWritingWorkspaceState,
    options: { preserveInstruction?: boolean; preserveDraft?: boolean } = {},
  ) => {
    setWorkspace(next);
    if (!options.preserveInstruction) setInstruction(next.instruction || '');
    if (!options.preserveDraft) setDraft(next.draft || '');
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
    bridge.load(kind)
      .then((next) => {
        if (!cancelled) applyWorkspace(next);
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
  }, [kind]);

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
    () => bridge!.uploadMaterials(kind, selectedRole),
    '导入资料失败',
    { preserveInstruction: instructionDirty, preserveDraft: draftDirty },
  );

  const handleToggleMaterial = (materialId: string, enabled: boolean) => updateWorkspace(
    'material',
    () => bridge!.setMaterialEnabled(kind, materialId, enabled),
    enabled ? '资料已启用' : '资料已停用',
    '更新资料状态失败',
    { preserveInstruction: instructionDirty, preserveDraft: draftDirty },
  );

  const handleRemoveMaterial = async (materialId: string, materialName: string) => {
    if (!(await confirm({ message: `确定移除“${materialName}”吗？原始文件不会被删除。`, tone: 'danger', confirmLabel: '移除' }))) return;
    void updateWorkspace('material', () => bridge!.removeMaterial(kind, materialId), '资料已移除', '移除资料失败', { preserveInstruction: instructionDirty, preserveDraft: draftDirty });
  };

  const handleSaveInstruction = () => updateWorkspace(
    'instruction',
    () => bridge!.saveInstruction(kind, instruction),
    '长期写作要求已保存',
    '保存写作要求失败',
    { preserveDraft: draftDirty },
  );

  const saveInstructionBeforeAi = async () => {
    if (instructionDirty) await bridge!.saveInstruction(kind, instruction);
  };

  const handleAnalyze = () => runResultAction(
    'analyze',
    async () => {
      await saveInstructionBeforeAi();
      return bridge!.analyze(kind);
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
        return bridge!.chat(kind, message);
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
        return bridge!.generate(kind, request.trim());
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
    () => bridge!.saveDraft(kind, draft),
    '草稿已保存到本机工作区',
    '保存草稿失败',
    { preserveInstruction: instructionDirty },
  );

  const handleExportWord = async () => {
    const content = draft.trim();
    if (!content) {
      showToast('请先生成或填写草稿内容', 'info');
      setActiveTab('draft');
      return;
    }
    if (!window.citichic?.export?.exportWord) {
      showToast('Word 导出服务尚未加载，请重启软件后再试', 'error');
      return;
    }

    const requestId = `bid-writing-export-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let unsubscribe: (() => void) | undefined;
    setBusyAction('export');
    setExportState({
      running: true,
      progress: 2,
      message: '正在准备 Word 文档。',
      warnings: [],
    });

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

      const result = await window.citichic.export.exportWord({
        requestId,
        project_name: getExportProjectName(kind, workspace?.materials || []),
        outline: [
          {
            id: `${kind}-draft`,
            title: kind === 'business' ? '商务标正文' : '技术方案正文',
            description: '',
            content,
          },
        ],
      });

      if (result.canceled) {
        setExportState(initialExportState);
        showToast('已取消导出', 'info');
        return;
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

  const handleClearConversation = async () => {
    if (!workspace?.messages.length || !(await confirm({ message: '确定清空当前工作台的全部对话记录吗？', tone: 'danger', confirmLabel: '清空' }))) return;
    void updateWorkspace('clear', () => bridge!.clearConversation(kind), '对话已清空', '清空对话失败', { preserveInstruction: instructionDirty, preserveDraft: draftDirty });
  };

  return (
    <section className={`bid-writing-workbench is-${kind} ${expanded ? 'is-expanded' : 'is-collapsed'}`}>
      <header className="bid-writing-header">
        <div className="bid-writing-title-block">
          <span className="bid-writing-kicker">资料驱动写作</span>
          <h2>{copy.title}</h2>
          <div className="bid-writing-summary" aria-label="工作台状态">
            <span>{workspace?.materials.length || 0} 份资料</span>
            <span>{enabledMaterials.length} 份启用</span>
            <span>{workspace?.messages.length || 0} 条对话</span>
            {draftDirty && <span className="is-warning">草稿未保存</span>}
          </div>
        </div>
        <button
          type="button"
          className="bid-writing-collapse-button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
        >
          {expanded ? '收起工作台' : '展开工作台'}
        </button>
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
                    {roles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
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
                {workspace?.materials.map((material) => (
                  <article key={material.id} className={`bid-writing-material ${material.enabled ? 'is-enabled' : 'is-disabled'}`}>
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
                      <small>{roleLabelMap.get(material.role) || '其他资料'} · {material.content.length.toLocaleString('zh-CN')} 字符</small>
                    </div>
                    <button
                      type="button"
                      className="bid-writing-icon-button"
                      title="移除资料"
                      aria-label={`移除资料 ${material.name}`}
                      disabled={busy}
                      onClick={() => handleRemoveMaterial(material.id, material.name)}
                    >
                      ×
                    </button>
                  </article>
                ))}
              </div>
            </section>

            <section className="bid-writing-section instruction-section">
              <div className="bid-writing-section-head">
                <span>{copy.instructionLabel}</span>
                {instructionDirty && <small>未保存</small>}
              </div>
              <textarea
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
                      <button type="button" onClick={() => void handleExportWord()} disabled={busy || !draft.trim()}>{busyAction === 'export' ? '导出中...' : '导出 Word'}</button>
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
                  {(exportState.running || exportState.message || exportState.error || exportState.filePath) && (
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
