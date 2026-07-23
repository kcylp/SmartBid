const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const WORKSPACE_KINDS = new Set(['technical', 'business']);
const ROLE_LABELS = {
  tender: '招标文件',
  agreement: '技术协议',
  product: '产品资料',
  history: '历史方案',
  template: '商务模板',
  company: '公司资料',
  quotation: '报价资料',
  reference: '其他参考资料',
};

function getRoleLabel(kind, role) {
  if (role === 'history') return kind === 'business' ? '历史商务标/案例' : '历史技术方案';
  return ROLE_LABELS[role] || '其他参考资料';
}

function nowIso() {
  return new Date().toISOString();
}

function createEmptyWorkspace(kind) {
  return {
    kind,
    instruction: '',
    analysis: '',
    materials: [],
    messages: [],
    draft: '',
    draft_updated_at: '',
    updated_at: nowIso(),
  };
}

function normalizeMaterial(material) {
  return {
    id: String(material?.id || crypto.randomUUID()),
    name: String(material?.name || '未命名资料'),
    role: String(material?.role || 'reference'),
    content: String(material?.content || ''),
    parser_provider: String(material?.parser_provider || 'local'),
    enabled: material?.enabled !== false,
    added_at: String(material?.added_at || nowIso()),
  };
}

function normalizeMessage(message) {
  return {
    id: String(message?.id || crypto.randomUUID()),
    role: message?.role === 'assistant' ? 'assistant' : 'user',
    content: String(message?.content || ''),
    created_at: String(message?.created_at || nowIso()),
  };
}

function normalizeWorkspace(kind, workspace) {
  const empty = createEmptyWorkspace(kind);
  return {
    ...empty,
    ...workspace,
    kind,
    instruction: String(workspace?.instruction || ''),
    analysis: String(workspace?.analysis || ''),
    materials: Array.isArray(workspace?.materials) ? workspace.materials.map(normalizeMaterial) : [],
    messages: Array.isArray(workspace?.messages) ? workspace.messages.map(normalizeMessage).slice(-40) : [],
    draft: String(workspace?.draft || ''),
    draft_updated_at: String(workspace?.draft_updated_at || ''),
    updated_at: String(workspace?.updated_at || nowIso()),
  };
}

function normalizeState(state) {
  return {
    technical: normalizeWorkspace('technical', state?.technical),
    business: normalizeWorkspace('business', state?.business),
  };
}

function assertKind(kind) {
  if (!WORKSPACE_KINDS.has(kind)) throw new Error('不支持的标书工作台类型');
}

function clipText(value, maxChars) {
  const text = String(value || '').trim();
  if (text.length <= maxChars) return text;
  const headLength = Math.ceil(maxChars * 0.72);
  const tailLength = maxChars - headLength;
  return `${text.slice(0, headLength)}\n\n[中间内容因上下文长度已省略]\n\n${text.slice(-tailLength)}`;
}

function buildMaterialContext(materials, maxTotalChars = 180000, kind = 'technical') {
  const enabled = (materials || []).filter((material) => material.enabled && material.content.trim());
  if (!enabled.length) return '当前没有已启用的资料。';
  const perMaterial = Math.max(8000, Math.min(50000, Math.floor(maxTotalChars / enabled.length)));
  return enabled.map((material, index) => {
    const role = getRoleLabel(kind, material.role);
    const usage = material.role === 'history' || material.role === 'template' ? 'reference-only' : 'current-project-source';
    return `<source index="${index + 1}" role="${role}" usage="${usage}" name="${material.name}">\n${clipText(material.content, perMaterial)}\n</source>`;
  }).join('\n\n');
}

function buildSourcePolicy(kind) {
  if (kind === 'business') {
    return [
      '当前项目事实优先级：新项目招标文件最高；公司资料和报价资料只在其明确记载的范围内补充当前项目事实。',
      '商务模板和历史商务标/案例仅用于借鉴章节结构、字段组织、表格形式和表达方式，不是当前项目事实来源。',
      '新项目招标文件、公司资料和报价资料决定当前项目事实；资料之间冲突时，优先采用新项目招标文件，并标出冲突待确认。',
      '严禁把旧项目名称、单位名称、地址、金额、日期、证书编号、人员和业绩直接复制到新项目。',
      '生成前必须做一次新旧项目隔离检查；无法从当前项目资料确认的字段统一写“待补充”，并在文末列出待确认清单。',
    ].join('\n');
  }
  return [
    '当前项目事实优先级：新项目招标文件最高；技术协议和产品资料只在其明确记载的范围内补充当前项目事实。',
    '历史技术方案仅用于借鉴章节结构、表达方式和排版组织，不是当前项目事实来源。',
    '招标文件和技术协议是当前项目事实的最高优先级；资料之间冲突时，优先采用招标文件，并标出冲突待确认。',
    '严禁把旧项目名称、地址、参数、金额、日期、证书、人员和承诺直接复制到新项目。',
    '生成前必须做一次新旧项目隔离检查；无法从当前项目资料确认的型号、参数、接口、工期、标准和承诺统一写“待补充”，并在文末列出待确认清单。',
  ].join('\n');
}

function buildSystemPrompt(kind) {
  if (kind === 'business') {
    return [
      '你是企业商务投标文件编制助手。',
      '只能依据用户已启用的招标文件、商务模板、公司资料、报价资料和其他参考资料回答。',
      '优先保持商务模板的章节顺序、字段名称和表格口径，不得擅自改变模板结构。',
      '资料没有明确说明的公司信息、金额、日期、证书编号、人员、业绩和承诺，必须写“待补充”或提出问题，禁止编造。',
      buildSourcePolicy(kind),
      '回答使用正式、审慎、可直接审阅的中文投标语言。',
    ].join('\n');
  }
  return [
    '你是工业自动化与矿山机器人技术投标方案编制助手。',
    '只能依据用户已启用的招标文件、技术协议、产品资料、历史方案和其他参考资料回答。',
    '所有型号、参数、性能、接口、工期、标准和承诺必须能在资料中找到依据。',
    '资料没有明确说明的内容必须写“待补充”或提出问题，禁止编造。',
    buildSourcePolicy(kind),
    '回答使用正式、专业、可落地、适合投标文件的中文，并保留清晰的 Markdown 层级。',
  ].join('\n');
}

function buildUserContext(workspace) {
  return [
    workspace.instruction.trim() ? `用户长期写作要求：\n${workspace.instruction.trim()}` : '用户尚未填写长期写作要求。',
    workspace.analysis.trim() ? `资料分析结论：\n${workspace.analysis.trim()}` : '尚未形成资料分析结论。',
    `已启用原始资料：\n${buildMaterialContext(workspace.materials, 180000, workspace.kind)}`,
  ].join('\n\n');
}

function createBidWritingWorkspace({ app, fileService, aiService }) {
  if (!app?.getPath) throw new Error('Bid writing workspace requires app.getPath');
  if (!fileService?.importTechnicalPlanDocument) throw new Error('Bid writing workspace requires fileService');
  if (!aiService?.chat) throw new Error('Bid writing workspace requires aiService');

  const workspaceDirectory = path.join(app.getPath('userData'), 'workspace');
  const workspacePath = path.join(workspaceDirectory, 'bid_writing_workspace.json');

  function readState() {
    try {
      return normalizeState(JSON.parse(fs.readFileSync(workspacePath, 'utf8')));
    } catch (error) {
      if (error?.code !== 'ENOENT' && error?.name !== 'SyntaxError') throw error;
      return normalizeState({});
    }
  }

  function writeState(state) {
    fs.mkdirSync(workspaceDirectory, { recursive: true });
    const normalized = normalizeState(state);
    const temporaryPath = `${workspacePath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(normalized, null, 2), 'utf8');
    fs.renameSync(temporaryPath, workspacePath);
    return normalized;
  }

  function update(kind, updater) {
    assertKind(kind);
    const state = readState();
    const workspace = normalizeWorkspace(kind, updater(normalizeWorkspace(kind, state[kind])));
    workspace.updated_at = nowIso();
    state[kind] = workspace;
    return writeState(state)[kind];
  }

  function load(kind) {
    assertKind(kind);
    return readState()[kind];
  }

  async function uploadMaterials(kind, role = 'reference') {
    assertKind(kind);
    const label = kind === 'business' ? '商务标资料' : '技术方案资料';
    const result = await fileService.importTechnicalPlanDocument(label, { multiple: true });
    if (!result?.success) return { success: false, message: result?.message || '未导入资料', workspace: load(kind) };
    const documents = Array.isArray(result.documents) ? result.documents : [];
    const workspace = update(kind, (current) => ({
      ...current,
      materials: [
        ...current.materials,
        ...documents.map((document) => normalizeMaterial({
          name: document.file_name,
          role,
          content: document.file_content,
          parser_provider: document.parser_provider,
        })),
      ],
      analysis: '',
    }));
    return { success: true, message: result.message || `已导入 ${documents.length} 份资料`, workspace };
  }

  function removeMaterial(kind, materialId) {
    return update(kind, (current) => ({
      ...current,
      materials: current.materials.filter((material) => material.id !== materialId),
      analysis: '',
    }));
  }

  function setMaterialEnabled(kind, materialId, enabled) {
    return update(kind, (current) => ({
      ...current,
      materials: current.materials.map((material) => material.id === materialId ? { ...material, enabled: Boolean(enabled) } : material),
      analysis: '',
    }));
  }

  function saveInstruction(kind, instruction) {
    return update(kind, (current) => ({ ...current, instruction: String(instruction || '') }));
  }

  function saveDraft(kind, draft) {
    return update(kind, (current) => ({ ...current, draft: String(draft || ''), draft_updated_at: nowIso() }));
  }

  function clearConversation(kind) {
    return update(kind, (current) => ({ ...current, messages: [] }));
  }

  async function analyze(kind) {
    const workspace = load(kind);
    if (!workspace.materials.some((material) => material.enabled && material.content.trim())) {
      return { success: false, message: '请先上传并启用至少一份资料', workspace };
    }
    const response = await aiService.chat({
      messages: [
        { role: 'system', content: buildSystemPrompt(kind) },
        { role: 'user', content: `${buildUserContext(workspace)}\n\n请分析这些资料，输出：1. 项目与采购范围；2. 强制要求；3. 可直接引用的事实与参数；4. 模板结构；5. 缺失信息和需要向用户确认的问题。每条结论标注资料名称。` },
      ],
      temperature: 0.1,
      timeout_ms: 180000,
      timeout_message: '资料分析超时，请减少单次启用的资料数量后重试',
      logTitle: kind === 'business' ? '商务标资料分析' : '技术方案资料分析',
    });
    const next = update(kind, (current) => ({ ...current, analysis: String(response || '').trim() }));
    return { success: true, message: '资料分析已完成', workspace: next };
  }

  async function chat(kind, message) {
    const content = String(message || '').trim();
    if (!content) return { success: false, message: '请输入需求或问题', workspace: load(kind) };
    const workspace = load(kind);
    if (!workspace.materials.some((material) => material.enabled && material.content.trim())) {
      return { success: false, message: '请先上传并启用至少一份资料', workspace };
    }
    const history = workspace.messages.slice(-12).map((item) => ({ role: item.role, content: item.content }));
    const response = await aiService.chat({
      messages: [
        { role: 'system', content: buildSystemPrompt(kind) },
        { role: 'user', content: buildUserContext(workspace) },
        ...history,
        { role: 'user', content },
      ],
      temperature: 0.2,
      timeout_ms: 180000,
      timeout_message: '写作对话超时，请减少启用资料或缩短本次要求',
      logTitle: kind === 'business' ? '商务标写作对话' : '技术方案写作对话',
    });
    const timestamp = nowIso();
    const next = update(kind, (current) => ({
      ...current,
      messages: [
        ...current.messages,
        { id: crypto.randomUUID(), role: 'user', content, created_at: timestamp },
        { id: crypto.randomUUID(), role: 'assistant', content: String(response || '').trim(), created_at: nowIso() },
      ].slice(-40),
    }));
    return { success: true, message: '已完成', workspace: next };
  }

  async function generate(kind, request) {
    const instruction = String(request || '').trim();
    const workspace = load(kind);
    if (!workspace.materials.some((material) => material.enabled && material.content.trim())) {
      return { success: false, message: '请先上传并启用至少一份资料', workspace };
    }
    const task = instruction || (kind === 'business' ? '根据资料和模板生成商务标初稿。' : '根据资料生成技术方案初稿。');
    const response = await aiService.chat({
      messages: [
        { role: 'system', content: buildSystemPrompt(kind) },
        { role: 'user', content: buildUserContext(workspace) },
        { role: 'user', content: `本次生成任务：${task}\n\n请输出完整可编辑初稿。生成前先检查新项目与历史资料的边界，历史资料只能复用结构和表达，不能复用旧项目事实。凡资料没有明确说明之处必须标记“待补充”，并在文末列出待确认清单。` },
      ],
      temperature: 0.2,
      timeout_ms: 300000,
      timeout_message: '初稿生成超时，请减少启用资料或分章节生成',
      logTitle: kind === 'business' ? '商务标初稿生成' : '技术方案初稿生成',
    });
    const next = update(kind, (current) => ({ ...current, draft: String(response || '').trim(), draft_updated_at: nowIso() }));
    return { success: true, message: '初稿已生成', workspace: next };
  }

  return {
    load,
    uploadMaterials,
    removeMaterial,
    setMaterialEnabled,
    saveInstruction,
    saveDraft,
    clearConversation,
    analyze,
    chat,
    generate,
  };
}

module.exports = {
  buildMaterialContext,
  buildSystemPrompt,
  createBidWritingWorkspace,
  normalizeWorkspace,
};
