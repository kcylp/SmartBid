const IPC_CHANNELS = require('../shared/ipc-channels.json');
const { contextBridge, ipcRenderer } = require('electron');

let activeTechnicalPlanProjectId = '';

async function resolveTechnicalPlanProjectId(projectId) {
  const requestedProjectId = String(projectId || '').trim();
  if (requestedProjectId) {
    activeTechnicalPlanProjectId = requestedProjectId;
    return requestedProjectId;
  }
  if (activeTechnicalPlanProjectId) return activeTechnicalPlanProjectId;

  const projectList = await ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_LIST_PROJECTS);
  const resolvedProjectId = String(projectList?.active_project_id || projectList?.projects?.[0]?.id || '').trim();
  if (!resolvedProjectId) throw new Error('缺少当前投标项目，无法读取技术方案');
  activeTechnicalPlanProjectId = resolvedProjectId;
  return resolvedProjectId;
}

async function invokeTechnicalPlan(channel, ...args) {
  const projectId = await resolveTechnicalPlanProjectId();
  return ipcRenderer.invoke(channel, projectId, ...args);
}

async function invokeTechnicalTask(channel, payload = {}) {
  const projectId = await resolveTechnicalPlanProjectId();
  return ipcRenderer.invoke(channel, { ...(payload || {}), project_id: projectId });
}

const bridge = {
  appName: 'SmartBid',
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_VERSION),
  getGpuHardwareAccelerationStatus: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_GPU_HARDWARE_ACCELERATION_STATUS),
  saveGpuHardwareAccelerationPreference: (enabled) => ipcRenderer.invoke(IPC_CHANNELS.APP_SAVE_GPU_HARDWARE_ACCELERATION_PREFERENCE, enabled),
  startGpuHardwareAccelerationTrial: () => ipcRenderer.invoke(IPC_CHANNELS.APP_START_GPU_HARDWARE_ACCELERATION_TRIAL),
  relaunchWithGpuHardwareAccelerationDisabled: () => ipcRenderer.invoke(IPC_CHANNELS.APP_RELAUNCH_WITH_GPU_HARDWARE_ACCELERATION_DISABLED),
  requiredOnlineServices: {
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.REQUIRED_ONLINE_SERVICES_GET_STATUS),
  },
  getLatestVersion: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_LATEST_VERSION),
  getUpdateDownloadUrl: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_UPDATE_DOWNLOAD_URL),
  openExternal: (url) => ipcRenderer.invoke(IPC_CHANNELS.APP_OPEN_EXTERNAL, url),
  checkUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.APP_CHECK_UPDATE),
  startUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.APP_START_UPDATE),
  quitAndInstall: () => ipcRenderer.invoke(IPC_CHANNELS.APP_QUIT_AND_INSTALL),
  onUpdateProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(IPC_CHANNELS.APP_UPDATE_PROGRESS, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.APP_UPDATE_PROGRESS, listener);
  },
  onUpdateDownloaded: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(IPC_CHANNELS.APP_UPDATE_DOWNLOADED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.APP_UPDATE_DOWNLOADED, listener);
  },
  onUpdateError: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(IPC_CHANNELS.APP_UPDATE_ERROR, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.APP_UPDATE_ERROR, listener);
  },
  database: {
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_DATABASE_GET_STATUS),
    onStatus: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.WORKSPACE_DATABASE_STATUS, listener);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.WORKSPACE_DATABASE_STATUS, listener);
    },
  },
  config: {
    load: () => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_LOAD),
    save: (config) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_SAVE, config),
    listModels: (config) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_LIST_MODELS, config),
    openConfigFolder: () => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_OPEN_CONFIG_FOLDER),
  },
  ocrConfig: {
    getEndpoints: () => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_GET_OCR_ENDPOINTS),
    saveEndpoint: (endpoint) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_SAVE_OCR_ENDPOINT, endpoint),
    deleteEndpoint: (id) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_DELETE_OCR_ENDPOINT, id),
    setActiveEndpoint: (id) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_SET_ACTIVE_OCR_ENDPOINT, id),
    toggleEndpoint: (id, enabled) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_TOGGLE_OCR_ENDPOINT, id, enabled),
    testConnection: (id) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_TEST_OCR, id),
    fetchModels: (id) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_FETCH_OCR_MODELS, id),
    getParseMode: () => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_GET_OCR_PARSE_MODE),
    setParseMode: (mode) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_SET_OCR_PARSE_MODE, mode),
  },
  docToMd: {
    convert: (payload) => ipcRenderer.invoke(IPC_CHANNELS.DOC_TO_MD_CONVERT, payload || {}),
    list: (payload) => ipcRenderer.invoke(IPC_CHANNELS.DOC_TO_MD_LIST, payload || {}),
    read: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOC_TO_MD_READ, id),
    save: (payload) => ipcRenderer.invoke(IPC_CHANNELS.DOC_TO_MD_SAVE, payload || {}),
    updateTags: (id, tags) => ipcRenderer.invoke(IPC_CHANNELS.DOC_TO_MD_UPDATE_TAGS, id, tags || []),
    delete: (idOrIds) => ipcRenderer.invoke(IPC_CHANNELS.DOC_TO_MD_DELETE, idOrIds),
  },
  license: {
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.LICENSE_GET_STATUS),
    refresh: () => ipcRenderer.invoke(IPC_CHANNELS.LICENSE_REFRESH),
    importOfflineFile: () => ipcRenderer.invoke(IPC_CHANNELS.LICENSE_IMPORT_OFFLINE_FILE),
    activateOfflineCode: (code) => ipcRenderer.invoke(IPC_CHANNELS.LICENSE_ACTIVATE_OFFLINE_CODE, code),
  },
  ai: {
    chat: (request) => ipcRenderer.invoke(IPC_CHANNELS.AI_CHAT, request),
    requestJson: (request) => ipcRenderer.invoke(IPC_CHANNELS.AI_REQUEST_JSON, request),
    testImageModel: (config) => ipcRenderer.invoke(IPC_CHANNELS.AI_TEST_IMAGE_MODEL, config),
    onHttpError: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.AI_HTTP_ERROR, listener);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.AI_HTTP_ERROR, listener);
    },
  },
  agent: {
    run: (payload) => ipcRenderer.invoke(IPC_CHANNELS.AGENT_RUN, payload),
    selfCheck: () => ipcRenderer.invoke(IPC_CHANNELS.AGENT_SELF_CHECK),
    exportSelfCheckReport: (payload) => ipcRenderer.invoke(IPC_CHANNELS.AGENT_EXPORT_SELF_CHECK_REPORT, payload),
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.AGENT_GET_STATUS),
    restart: (reason) => ipcRenderer.invoke(IPC_CHANNELS.AGENT_RESTART, reason),
    onStatus: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.AGENT_STATUS, listener);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.AGENT_STATUS, listener);
    },
  },
  developerTokenStats: {
    openWindow: () => ipcRenderer.invoke(IPC_CHANNELS.DEVELOPER_TOKEN_STATS_OPEN_WINDOW),
    get: () => ipcRenderer.invoke(IPC_CHANNELS.DEVELOPER_TOKEN_STATS_GET),
    reset: () => ipcRenderer.invoke(IPC_CHANNELS.DEVELOPER_TOKEN_STATS_RESET),
    onChanged: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.DEVELOPER_TOKEN_STATS_CHANGED, listener);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.DEVELOPER_TOKEN_STATS_CHANGED, listener);
    },
  },
  developerExpansionReplaceTest: {
    run: (payload) => ipcRenderer.invoke(IPC_CHANNELS.DEVELOPER_EXPANSION_REPLACE_TEST_RUN, payload),
  },
  file: {
    selectDuplicateCheckFiles: (options) => ipcRenderer.invoke(IPC_CHANNELS.FILE_SELECT_DUPLICATE_CHECK_FILES, options),
  },
  knowledgeBase: {
    getMigrationStatus: () => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_GET_MIGRATION_STATUS),
    migrateLegacy: () => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_MIGRATE_LEGACY),
    list: () => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_LIST),
    createFolder: (name) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_CREATE_FOLDER, name),
    renameFolder: (folderId, name) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_RENAME_FOLDER, folderId, name),
    reorderFolder: (draggedFolderId, targetFolderId, position) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_REORDER_FOLDER, draggedFolderId, targetFolderId, position),
    deleteFolder: (folderId) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_DELETE_FOLDER, folderId),
    deleteDocument: (documentId) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_DELETE_DOCUMENT, documentId),
    moveDocument: (documentId, targetFolderId, targetDocumentId, position) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_MOVE_DOCUMENT, documentId, targetFolderId, targetDocumentId, position),
    uploadDocuments: (folderId) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_UPLOAD_DOCUMENTS, folderId),
    retryDocument: (documentId) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_RETRY_DOCUMENT, documentId),
    startMatching: (documentId, batchSize) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_START_MATCHING, documentId, batchSize), // batchSize 已忽略
    readMarkdown: (documentId) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_READ_MARKDOWN, documentId),
    readItems: (documentId) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_READ_ITEMS, documentId),
    readAnalysis: (documentId) => ipcRenderer.invoke(IPC_CHANNELS.KNOWLEDGE_BASE_READ_ANALYSIS, documentId),
    onEvent: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.KNOWLEDGE_BASE_EVENT, listener);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.KNOWLEDGE_BASE_EVENT, listener);
    },
  },
  technicalPlan: {
    loadState: async (projectId) => {
      const resolvedProjectId = await resolveTechnicalPlanProjectId(projectId);
      return ipcRenderer.invoke(IPC_CHANNELS.TECHNICAL_PLAN_LOAD_STATE, resolvedProjectId);
    },
    importTenderDocument: () => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_IMPORT_TENDER_DOCUMENT),
    importTenderAnnouncement: (announcement) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_IMPORT_TENDER_ANNOUNCEMENT, announcement),
    importOriginalPlanDocument: (originalPlanUsage) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_IMPORT_ORIGINAL_PLAN_DOCUMENT, originalPlanUsage),
    checkBidSections: () => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_CHECK_BID_SECTIONS),
    selectBidSection: (selectedSection) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SELECT_BID_SECTION, selectedSection),
    readTenderMarkdown: () => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_READ_TENDER_MARKDOWN),
    readTenderSourceMarkdown: (sourceId) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_READ_TENDER_SOURCE_MARKDOWN, sourceId),
    readOriginalPlanMarkdown: () => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_READ_ORIGINAL_PLAN_MARKDOWN),
    updateStep: (step) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_UPDATE_STEP, step),
    setWorkflowKind: (workflowKind) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SET_WORKFLOW_KIND, workflowKind),
    setOriginalPlanUsage: (originalPlanUsage) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SET_ORIGINAL_PLAN_USAGE, originalPlanUsage),
    switchWorkflowKind: (workflowKind) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SWITCH_WORKFLOW_KIND, workflowKind),
    saveBidAnalysisConfig: (payload) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_BID_ANALYSIS_CONFIG, payload),
    saveOutlineConfig: (payload) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_OUTLINE_CONFIG, payload),
    saveOutline: (outlineData) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_OUTLINE, outlineData),
    saveGlobalFacts: (globalFacts) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_GLOBAL_FACTS, globalFacts),
    saveContentGenerationOptions: (options) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_CONTENT_GENERATION_OPTIONS, options),
    saveChapterContent: (payload) => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_CHAPTER_CONTENT, payload),
    clear: () => invokeTechnicalPlan(IPC_CHANNELS.TECHNICAL_PLAN_CLEAR),
  },
  bidWriting: {
    listProjects: () => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_LIST_PROJECTS),
    createProject: (payload) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_CREATE_PROJECT, payload),
    setActiveProject: async (projectId) => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_SET_ACTIVE_PROJECT, projectId);
      activeTechnicalPlanProjectId = String(result?.active_project_id || projectId || '').trim();
      return result;
    },
    load: (kind, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_LOAD, { kind, projectId }),
    uploadMaterials: (kind, role, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_UPLOAD_MATERIALS, { kind, role, projectId }),
    removeMaterial: (kind, materialId, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_REMOVE_MATERIAL, { kind, materialId, projectId }),
    setMaterialEnabled: (kind, materialId, enabled, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_SET_MATERIAL_ENABLED, { kind, materialId, enabled, projectId }),
    saveInstruction: (kind, instruction, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_SAVE_INSTRUCTION, { kind, instruction, projectId }),
    saveDraft: (kind, draft, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_SAVE_DRAFT, { kind, draft, projectId }),
    clearConversation: (kind, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_CLEAR_CONVERSATION, { kind, projectId }),
    analyze: (kind, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_ANALYZE, { kind, projectId }),
    chat: (kind, message, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_CHAT, { kind, message, projectId }),
    generate: (kind, request, projectId) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_GENERATE, { kind, request, projectId }),
    listExportHistory: (projectId, kind) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_LIST_EXPORT_HISTORY, { projectId, kind }),
    recordExport: (projectId, record) => ipcRenderer.invoke(IPC_CHANNELS.BID_WRITING_RECORD_EXPORT, { projectId, record }),
  },  tenderRadar: {
    fetchAll: () => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_FETCH_ALL),
    testConnection: (sourceId) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_TEST_CONNECTION, sourceId),
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_GET_STATUS),
    getSources: () => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_GET_SOURCES),
    setSourceEnabled: (sourceId, enabled) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_SET_SOURCE_ENABLED, { sourceId, enabled }),
    query: (filters) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_QUERY, filters),
    getDetail: (id) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_GET_DETAIL, id),
    markRead: (id) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_MARK_READ, id),
    markAllRead: () => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_MARK_ALL_READ),
    listKeywords: () => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_LIST_KEYWORDS),
    addKeyword: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_ADD_KEYWORD, payload),
    removeKeyword: (id) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_REMOVE_KEYWORD, id),
    toggleKeyword: (id, enabled) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_TOGGLE_KEYWORD, { id, enabled }),
    getFetchLogs: (limit) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_GET_FETCH_LOGS, limit),
    getSourceConfig: (sourceId) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_GET_SOURCE_CONFIG, sourceId),
    setSourceConfig: (sourceId, config) => ipcRenderer.invoke(IPC_CHANNELS.TENDER_RADAR_SET_SOURCE_CONFIG, { sourceId, config }),
    onStatus: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.TENDER_RADAR_STATUS, listener);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.TENDER_RADAR_STATUS, listener);
    },
  },
  duplicateCheck: {
    loadState: () => ipcRenderer.invoke(IPC_CHANNELS.DUPLICATE_CHECK_LOAD_STATE),
    saveFiles: (payload) => ipcRenderer.invoke(IPC_CHANNELS.DUPLICATE_CHECK_SAVE_FILES, payload),
    saveUiState: (payload) => ipcRenderer.invoke(IPC_CHANNELS.DUPLICATE_CHECK_SAVE_UI_STATE, payload),
    updateState: (partial) => ipcRenderer.invoke(IPC_CHANNELS.DUPLICATE_CHECK_UPDATE_STATE, partial),
    clear: () => ipcRenderer.invoke(IPC_CHANNELS.DUPLICATE_CHECK_CLEAR),
  },
  rejectionCheck: {
    loadState: () => ipcRenderer.invoke(IPC_CHANNELS.REJECTION_CHECK_LOAD_STATE),
    importDocument: (role) => ipcRenderer.invoke(IPC_CHANNELS.REJECTION_CHECK_IMPORT_DOCUMENT, role),
    importTenderFromTechnicalPlan: () => ipcRenderer.invoke(IPC_CHANNELS.REJECTION_CHECK_IMPORT_TENDER_FROM_TECHNICAL_PLAN),
    removeDocument: (role, documentId) => ipcRenderer.invoke(IPC_CHANNELS.REJECTION_CHECK_REMOVE_DOCUMENT, role, documentId),
    saveUiState: (payload) => ipcRenderer.invoke(IPC_CHANNELS.REJECTION_CHECK_SAVE_UI_STATE, payload),
    updateState: (partial) => ipcRenderer.invoke(IPC_CHANNELS.REJECTION_CHECK_UPDATE_STATE, partial),
    clear: () => ipcRenderer.invoke(IPC_CHANNELS.REJECTION_CHECK_CLEAR),
  },
  imageLibrary: {
    list: (payload) => ipcRenderer.invoke(IPC_CHANNELS.IMAGE_LIBRARY_LIST, payload),
    categories: () => ipcRenderer.invoke(IPC_CHANNELS.IMAGE_LIBRARY_CATEGORIES),
    update: (imageId, patch) => ipcRenderer.invoke(IPC_CHANNELS.IMAGE_LIBRARY_UPDATE, imageId, patch),
    remove: (imageId) => ipcRenderer.invoke(IPC_CHANNELS.IMAGE_LIBRARY_REMOVE, imageId),
    importFiles: () => ipcRenderer.invoke(IPC_CHANNELS.IMAGE_LIBRARY_IMPORT_FILES),
  },
  aiEvaluation: {
    pickDocument: () => ipcRenderer.invoke(IPC_CHANNELS.AI_EVALUATION_PICK_DOCUMENT),
    evaluate: (payload) => ipcRenderer.invoke(IPC_CHANNELS.AI_EVALUATION_EVALUATE, payload),
    getDefaultCriteria: () => ipcRenderer.invoke(IPC_CHANNELS.AI_EVALUATION_DEFAULT_CRITERIA),
  },
  brand: {
    get: (companyId) => ipcRenderer.invoke(IPC_CHANNELS.BRAND_GET, companyId),
    update: (companyId, patch) => ipcRenderer.invoke(IPC_CHANNELS.BRAND_UPDATE, companyId, patch),
    reset: (companyId) => ipcRenderer.invoke(IPC_CHANNELS.BRAND_RESET, companyId),
    pickLogo: (companyId) => ipcRenderer.invoke(IPC_CHANNELS.BRAND_PICK_LOGO, companyId),
  },
  tenant: {
    login: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_LOGIN, payload),
    logout: (token) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_LOGOUT, token),
    validateSession: (token) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_VALIDATE_SESSION, token),
    hasAdmin: () => ipcRenderer.invoke(IPC_CHANNELS.TENANT_HAS_ADMIN),
    ensureDefaultAdmin: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_ENSURE_DEFAULT_ADMIN, payload),
    resetAdminPassword: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_RESET_ADMIN_PASSWORD, payload),
    checkEntitlement: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_CHECK_ENTITLEMENT, payload),
    getEntitlement: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_GET_ENTITLEMENT, payload),
    grantEntitlement: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_GRANT_ENTITLEMENT, payload),
    revokeEntitlement: (id) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_REVOKE_ENTITLEMENT, id),
    listEntitlements: (targetType, targetId) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_LIST_ENTITLEMENTS, targetType, targetId),
    getBrand: (companyId) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_GET_BRAND, companyId),
    upsertBrand: (companyId, patch) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_UPSERT_BRAND, companyId, patch),
    getDefaultBrand: () => ipcRenderer.invoke(IPC_CHANNELS.TENANT_GET_DEFAULT_BRAND),
    listCompanies: () => ipcRenderer.invoke(IPC_CHANNELS.TENANT_LIST_COMPANIES),
    getCompany: (id) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_GET_COMPANY, id),
    createCompany: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_CREATE_COMPANY, payload),
    updateCompany: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_UPDATE_COMPANY, id, patch),
    deleteCompany: (id) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_DELETE_COMPANY, id),
    listDepartments: (companyId) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_LIST_DEPARTMENTS, companyId),
    createDepartment: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_CREATE_DEPARTMENT, payload),
    deleteDepartment: (id) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_DELETE_DEPARTMENT, id),
    listUsers: (companyId) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_LIST_USERS, companyId),
    createUser: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_CREATE_USER, payload),
    updateUser: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_UPDATE_USER, id, patch),
    deleteUser: (id) => ipcRenderer.invoke(IPC_CHANNELS.TENANT_DELETE_USER, id),
  },
  templates: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.TEMPLATES_LIST),
    get: (templateId) => ipcRenderer.invoke(IPC_CHANNELS.TEMPLATES_GET, templateId),
    create: (config) => ipcRenderer.invoke(IPC_CHANNELS.TEMPLATES_CREATE, config),
    update: (templateId, config) => ipcRenderer.invoke(IPC_CHANNELS.TEMPLATES_UPDATE, templateId, config),
    delete: (templateId) => ipcRenderer.invoke(IPC_CHANNELS.TEMPLATES_DELETE, templateId),
  },
  tasks: {
    startBidSectionExtraction: (payload) => invokeTechnicalTask(IPC_CHANNELS.TASKS_START_BID_SECTION_EXTRACTION, payload),
    startBidAnalysis: (payload) => invokeTechnicalTask(IPC_CHANNELS.TASKS_START_BID_ANALYSIS, payload),
    startOutlineGeneration: (payload) => invokeTechnicalTask(IPC_CHANNELS.TASKS_START_OUTLINE_GENERATION, payload),
    startGlobalFactsGeneration: (payload) => invokeTechnicalTask(IPC_CHANNELS.TASKS_START_GLOBAL_FACTS_GENERATION, payload),
    startContentGeneration: (payload) => invokeTechnicalTask(IPC_CHANNELS.TASKS_START_CONTENT_GENERATION, payload),
    pauseContentGeneration: () => invokeTechnicalTask(IPC_CHANNELS.TASKS_PAUSE_CONTENT_GENERATION),
    startRejectionItemsExtraction: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TASKS_START_REJECTION_ITEMS_EXTRACTION, payload),
    startRejectionCheck: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TASKS_START_REJECTION_CHECK, payload),
    startDuplicateAnalysis: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TASKS_START_DUPLICATE_ANALYSIS, payload),
    getActiveTasks: () => ipcRenderer.invoke(IPC_CHANNELS.TASKS_GET_ACTIVE, activeTechnicalPlanProjectId ? { project_id: activeTechnicalPlanProjectId } : undefined),
    onTaskEvent: (callback) => {
      ipcRenderer.send(IPC_CHANNELS.TASKS_SUBSCRIBE);
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.TASKS_EVENT, listener);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.TASKS_EVENT, listener);
    },
  },
  export: {
    exportWord: (payload) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_WORD, payload),
    openFile: (filePath) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_OPEN_FILE, filePath),
    onWordExportProgress: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.EXPORT_WORD_PROGRESS, listener);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.EXPORT_WORD_PROGRESS, listener);
    },
  },
  systemFonts: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_FONTS_LIST),
  },
};

contextBridge.exposeInMainWorld('citichic', bridge);
contextBridge.exposeInMainWorld('smartbid', bridge);

contextBridge.exposeInMainWorld('citichicClient', {
  appName: bridge.appName,
  platform: bridge.platform,
});
