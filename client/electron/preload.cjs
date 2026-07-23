const { contextBridge, ipcRenderer } = require('electron');

const bridge = {
  appName: '中信重工开诚智能投标专用',
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  getGpuHardwareAccelerationStatus: () => ipcRenderer.invoke('app:get-gpu-hardware-acceleration-status'),
  saveGpuHardwareAccelerationPreference: (enabled) => ipcRenderer.invoke('app:save-gpu-hardware-acceleration-preference', enabled),
  startGpuHardwareAccelerationTrial: () => ipcRenderer.invoke('app:start-gpu-hardware-acceleration-trial'),
  relaunchWithGpuHardwareAccelerationDisabled: () => ipcRenderer.invoke('app:relaunch-with-gpu-hardware-acceleration-disabled'),
  requiredOnlineServices: {
    getStatus: () => ipcRenderer.invoke('required-online-services:get-status'),
  },
  getLatestVersion: () => ipcRenderer.invoke('app:get-latest-version'),
  getUpdateDownloadUrl: () => ipcRenderer.invoke('app:get-update-download-url'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  checkUpdate: () => ipcRenderer.invoke('app:check-update'),
  startUpdate: () => ipcRenderer.invoke('app:start-update'),
  quitAndInstall: () => ipcRenderer.invoke('app:quit-and-install'),
  onUpdateProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('app:update-progress', listener);
    return () => ipcRenderer.removeListener('app:update-progress', listener);
  },
  onUpdateDownloaded: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('app:update-downloaded', listener);
    return () => ipcRenderer.removeListener('app:update-downloaded', listener);
  },
  onUpdateError: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('app:update-error', listener);
    return () => ipcRenderer.removeListener('app:update-error', listener);
  },
  database: {
    getStatus: () => ipcRenderer.invoke('workspace-database:get-status'),
    onStatus: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('workspace-database:status', listener);
      return () => ipcRenderer.removeListener('workspace-database:status', listener);
    },
  },
  config: {
    load: () => ipcRenderer.invoke('config:load'),
    save: (config) => ipcRenderer.invoke('config:save', config),
    listModels: (config) => ipcRenderer.invoke('config:list-models', config),
    openConfigFolder: () => ipcRenderer.invoke('config:open-config-folder'),
  },
  license: {
    getStatus: () => ipcRenderer.invoke('license:get-status'),
    refresh: () => ipcRenderer.invoke('license:refresh'),
    importOfflineFile: () => ipcRenderer.invoke('license:import-offline-file'),
    activateOfflineCode: (code) => ipcRenderer.invoke('license:activate-offline-code', code),
  },
  ai: {
    chat: (request) => ipcRenderer.invoke('ai:chat', request),
    requestJson: (request) => ipcRenderer.invoke('ai:request-json', request),
    testImageModel: (config) => ipcRenderer.invoke('ai:test-image-model', config),
    onHttpError: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('ai:http-error', listener);
      return () => ipcRenderer.removeListener('ai:http-error', listener);
    },
  },
  agent: {
    run: (payload) => ipcRenderer.invoke('agent:run', payload),
    selfCheck: () => ipcRenderer.invoke('agent:self-check'),
    exportSelfCheckReport: (payload) => ipcRenderer.invoke('agent:export-self-check-report', payload),
    getStatus: () => ipcRenderer.invoke('agent:get-status'),
    restart: (reason) => ipcRenderer.invoke('agent:restart', reason),
    onStatus: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('agent:status', listener);
      return () => ipcRenderer.removeListener('agent:status', listener);
    },
  },
  developerTokenStats: {
    openWindow: () => ipcRenderer.invoke('developer-token-stats:open-window'),
    get: () => ipcRenderer.invoke('developer-token-stats:get'),
    reset: () => ipcRenderer.invoke('developer-token-stats:reset'),
    onChanged: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('developer-token-stats:changed', listener);
      return () => ipcRenderer.removeListener('developer-token-stats:changed', listener);
    },
  },
  developerExpansionReplaceTest: {
    run: (payload) => ipcRenderer.invoke('developer-expansion-replace-test:run', payload),
  },
  file: {
    selectDuplicateCheckFiles: (options) => ipcRenderer.invoke('file:select-duplicate-check-files', options),
  },
  knowledgeBase: {
    getMigrationStatus: () => ipcRenderer.invoke('knowledge-base:get-migration-status'),
    migrateLegacy: () => ipcRenderer.invoke('knowledge-base:migrate-legacy'),
    list: () => ipcRenderer.invoke('knowledge-base:list'),
    createFolder: (name) => ipcRenderer.invoke('knowledge-base:create-folder', name),
    renameFolder: (folderId, name) => ipcRenderer.invoke('knowledge-base:rename-folder', folderId, name),
    reorderFolder: (draggedFolderId, targetFolderId, position) => ipcRenderer.invoke('knowledge-base:reorder-folder', draggedFolderId, targetFolderId, position),
    deleteFolder: (folderId) => ipcRenderer.invoke('knowledge-base:delete-folder', folderId),
    deleteDocument: (documentId) => ipcRenderer.invoke('knowledge-base:delete-document', documentId),
    moveDocument: (documentId, targetFolderId, targetDocumentId, position) => ipcRenderer.invoke('knowledge-base:move-document', documentId, targetFolderId, targetDocumentId, position),
    uploadDocuments: (folderId) => ipcRenderer.invoke('knowledge-base:upload-documents', folderId),
    retryDocument: (documentId) => ipcRenderer.invoke('knowledge-base:retry-document', documentId),
    startMatching: (documentId, batchSize) => ipcRenderer.invoke('knowledge-base:start-matching', documentId, batchSize), // batchSize 已忽略
    readMarkdown: (documentId) => ipcRenderer.invoke('knowledge-base:read-markdown', documentId),
    readItems: (documentId) => ipcRenderer.invoke('knowledge-base:read-items', documentId),
    readAnalysis: (documentId) => ipcRenderer.invoke('knowledge-base:read-analysis', documentId),
    onEvent: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('knowledge-base:event', listener);
      return () => ipcRenderer.removeListener('knowledge-base:event', listener);
    },
  },
  technicalPlan: {
    loadState: () => ipcRenderer.invoke('technical-plan:load-state'),
    importTenderDocument: () => ipcRenderer.invoke('technical-plan:import-tender-document'),
    importTenderAnnouncement: (announcement) => ipcRenderer.invoke('technical-plan:import-tender-announcement', announcement),
    importOriginalPlanDocument: () => ipcRenderer.invoke('technical-plan:import-original-plan-document'),
    checkBidSections: () => ipcRenderer.invoke('technical-plan:check-bid-sections'),
    selectBidSection: (selectedSection) => ipcRenderer.invoke('technical-plan:select-bid-section', selectedSection),
    readTenderMarkdown: () => ipcRenderer.invoke('technical-plan:read-tender-markdown'),
    readTenderSourceMarkdown: (sourceId) => ipcRenderer.invoke('technical-plan:read-tender-source-markdown', sourceId),
    readOriginalPlanMarkdown: () => ipcRenderer.invoke('technical-plan:read-original-plan-markdown'),
    updateStep: (step) => ipcRenderer.invoke('technical-plan:update-step', step),
    setWorkflowKind: (workflowKind) => ipcRenderer.invoke('technical-plan:set-workflow-kind', workflowKind),
    switchWorkflowKind: (workflowKind) => ipcRenderer.invoke('technical-plan:switch-workflow-kind', workflowKind),
    saveBidAnalysisConfig: (payload) => ipcRenderer.invoke('technical-plan:save-bid-analysis-config', payload),
    saveOutlineConfig: (payload) => ipcRenderer.invoke('technical-plan:save-outline-config', payload),
    saveOutline: (outlineData) => ipcRenderer.invoke('technical-plan:save-outline', outlineData),
    saveGlobalFacts: (globalFacts) => ipcRenderer.invoke('technical-plan:save-global-facts', globalFacts),
    saveContentGenerationOptions: (options) => ipcRenderer.invoke('technical-plan:save-content-generation-options', options),
    saveChapterContent: (payload) => ipcRenderer.invoke('technical-plan:save-chapter-content', payload),
    clear: () => ipcRenderer.invoke('technical-plan:clear'),
  },
  bidWriting: {
    load: (kind) => ipcRenderer.invoke('bid-writing:load', kind),
    uploadMaterials: (kind, role) => ipcRenderer.invoke('bid-writing:upload-materials', { kind, role }),
    removeMaterial: (kind, materialId) => ipcRenderer.invoke('bid-writing:remove-material', { kind, materialId }),
    setMaterialEnabled: (kind, materialId, enabled) => ipcRenderer.invoke('bid-writing:set-material-enabled', { kind, materialId, enabled }),
    saveInstruction: (kind, instruction) => ipcRenderer.invoke('bid-writing:save-instruction', { kind, instruction }),
    saveDraft: (kind, draft) => ipcRenderer.invoke('bid-writing:save-draft', { kind, draft }),
    clearConversation: (kind) => ipcRenderer.invoke('bid-writing:clear-conversation', kind),
    analyze: (kind) => ipcRenderer.invoke('bid-writing:analyze', kind),
    chat: (kind, message) => ipcRenderer.invoke('bid-writing:chat', { kind, message }),
    generate: (kind, request) => ipcRenderer.invoke('bid-writing:generate', { kind, request }),
  },  tenderRadar: {
    fetchAll: () => ipcRenderer.invoke('tender-radar:fetch-all'),
    testConnection: (sourceId) => ipcRenderer.invoke('tender-radar:test-connection', sourceId),
    getStatus: () => ipcRenderer.invoke('tender-radar:get-status'),
    getSources: () => ipcRenderer.invoke('tender-radar:get-sources'),
    setSourceEnabled: (sourceId, enabled) => ipcRenderer.invoke('tender-radar:set-source-enabled', { sourceId, enabled }),
    query: (filters) => ipcRenderer.invoke('tender-radar:query', filters),
    getDetail: (id) => ipcRenderer.invoke('tender-radar:get-detail', id),
    markRead: (id) => ipcRenderer.invoke('tender-radar:mark-read', id),
    markAllRead: () => ipcRenderer.invoke('tender-radar:mark-all-read'),
    listKeywords: () => ipcRenderer.invoke('tender-radar:list-keywords'),
    addKeyword: (payload) => ipcRenderer.invoke('tender-radar:add-keyword', payload),
    removeKeyword: (id) => ipcRenderer.invoke('tender-radar:remove-keyword', id),
    toggleKeyword: (id, enabled) => ipcRenderer.invoke('tender-radar:toggle-keyword', { id, enabled }),
    getFetchLogs: (limit) => ipcRenderer.invoke('tender-radar:get-fetch-logs', limit),
    getSourceConfig: (sourceId) => ipcRenderer.invoke('tender-radar:get-source-config', sourceId),
    setSourceConfig: (sourceId, config) => ipcRenderer.invoke('tender-radar:set-source-config', { sourceId, config }),
    onStatus: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('tender-radar:status', listener);
      return () => ipcRenderer.removeListener('tender-radar:status', listener);
    },
  },
  duplicateCheck: {
    loadState: () => ipcRenderer.invoke('duplicate-check:load-state'),
    saveFiles: (payload) => ipcRenderer.invoke('duplicate-check:save-files', payload),
    saveUiState: (payload) => ipcRenderer.invoke('duplicate-check:save-ui-state', payload),
    updateState: (partial) => ipcRenderer.invoke('duplicate-check:update-state', partial),
    clear: () => ipcRenderer.invoke('duplicate-check:clear'),
  },
  rejectionCheck: {
    loadState: () => ipcRenderer.invoke('rejection-check:load-state'),
    importDocument: (role) => ipcRenderer.invoke('rejection-check:import-document', role),
    importTenderFromTechnicalPlan: () => ipcRenderer.invoke('rejection-check:import-tender-from-technical-plan'),
    removeDocument: (role, documentId) => ipcRenderer.invoke('rejection-check:remove-document', role, documentId),
    saveUiState: (payload) => ipcRenderer.invoke('rejection-check:save-ui-state', payload),
    updateState: (partial) => ipcRenderer.invoke('rejection-check:update-state', partial),
    clear: () => ipcRenderer.invoke('rejection-check:clear'),
  },
  imageLibrary: {
    list: (payload) => ipcRenderer.invoke('image-library:list', payload),
    categories: () => ipcRenderer.invoke('image-library:categories'),
    update: (imageId, patch) => ipcRenderer.invoke('image-library:update', imageId, patch),
    remove: (imageId) => ipcRenderer.invoke('image-library:remove', imageId),
    importFiles: () => ipcRenderer.invoke('image-library:import-files'),
  },
  aiEvaluation: {
    pickDocument: () => ipcRenderer.invoke('ai-evaluation:pick-document'),
    evaluate: (payload) => ipcRenderer.invoke('ai-evaluation:evaluate', payload),
    getDefaultCriteria: () => ipcRenderer.invoke('ai-evaluation:default-criteria'),
  },
  tenant: {
    login: (payload) => ipcRenderer.invoke('tenant:login', payload),
    logout: (token) => ipcRenderer.invoke('tenant:logout', token),
    validateSession: (token) => ipcRenderer.invoke('tenant:validate-session', token),
    hasAdmin: () => ipcRenderer.invoke('tenant:has-admin'),
    ensureDefaultAdmin: (payload) => ipcRenderer.invoke('tenant:ensure-default-admin', payload),
    resetAdminPassword: (payload) => ipcRenderer.invoke('tenant:reset-admin-password', payload),
    checkEntitlement: (payload) => ipcRenderer.invoke('tenant:check-entitlement', payload),
    getEntitlement: (payload) => ipcRenderer.invoke('tenant:get-entitlement', payload),
    grantEntitlement: (payload) => ipcRenderer.invoke('tenant:grant-entitlement', payload),
    revokeEntitlement: (id) => ipcRenderer.invoke('tenant:revoke-entitlement', id),
    listEntitlements: (targetType, targetId) => ipcRenderer.invoke('tenant:list-entitlements', targetType, targetId),
    getBrand: (companyId) => ipcRenderer.invoke('tenant:get-brand', companyId),
    upsertBrand: (companyId, patch) => ipcRenderer.invoke('tenant:upsert-brand', companyId, patch),
    getDefaultBrand: () => ipcRenderer.invoke('tenant:get-default-brand'),
    listCompanies: () => ipcRenderer.invoke('tenant:list-companies'),
    getCompany: (id) => ipcRenderer.invoke('tenant:get-company', id),
    createCompany: (payload) => ipcRenderer.invoke('tenant:create-company', payload),
    updateCompany: (id, patch) => ipcRenderer.invoke('tenant:update-company', id, patch),
    deleteCompany: (id) => ipcRenderer.invoke('tenant:delete-company', id),
    listDepartments: (companyId) => ipcRenderer.invoke('tenant:list-departments', companyId),
    createDepartment: (payload) => ipcRenderer.invoke('tenant:create-department', payload),
    deleteDepartment: (id) => ipcRenderer.invoke('tenant:delete-department', id),
    listUsers: (companyId) => ipcRenderer.invoke('tenant:list-users', companyId),
    createUser: (payload) => ipcRenderer.invoke('tenant:create-user', payload),
    updateUser: (id, patch) => ipcRenderer.invoke('tenant:update-user', id, patch),
    deleteUser: (id) => ipcRenderer.invoke('tenant:delete-user', id),
  },
  templates: {
    list: () => ipcRenderer.invoke('templates:list'),
    get: (templateId) => ipcRenderer.invoke('templates:get', templateId),
    create: (config) => ipcRenderer.invoke('templates:create', config),
    update: (templateId, config) => ipcRenderer.invoke('templates:update', templateId, config),
    delete: (templateId) => ipcRenderer.invoke('templates:delete', templateId),
  },
  tasks: {
    startBidSectionExtraction: (payload) => ipcRenderer.invoke('tasks:start-bid-section-extraction', payload),
    startBidAnalysis: (payload) => ipcRenderer.invoke('tasks:start-bid-analysis', payload),
    startOutlineGeneration: (payload) => ipcRenderer.invoke('tasks:start-outline-generation', payload),
    startGlobalFactsGeneration: (payload) => ipcRenderer.invoke('tasks:start-global-facts-generation', payload),
    startContentGeneration: (payload) => ipcRenderer.invoke('tasks:start-content-generation', payload),
    pauseContentGeneration: () => ipcRenderer.invoke('tasks:pause-content-generation'),
    startRejectionItemsExtraction: (payload) => ipcRenderer.invoke('tasks:start-rejection-items-extraction', payload),
    startRejectionCheck: (payload) => ipcRenderer.invoke('tasks:start-rejection-check', payload),
    startDuplicateAnalysis: (payload) => ipcRenderer.invoke('tasks:start-duplicate-analysis', payload),
    getActiveTasks: () => ipcRenderer.invoke('tasks:get-active'),
    onTaskEvent: (callback) => {
      ipcRenderer.send('tasks:subscribe');
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('tasks:event', listener);
      return () => ipcRenderer.removeListener('tasks:event', listener);
    },
  },
  export: {
    exportWord: (payload) => ipcRenderer.invoke('export:word', payload),
    openFile: (filePath) => ipcRenderer.invoke('export:open-file', filePath),
    onWordExportProgress: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('export:word-progress', listener);
      return () => ipcRenderer.removeListener('export:word-progress', listener);
    },
  },
  systemFonts: {
    list: () => ipcRenderer.invoke('system-fonts:list'),
  },
};

contextBridge.exposeInMainWorld('citichic', bridge);

contextBridge.exposeInMainWorld('citichicClient', {
  appName: bridge.appName,
  platform: bridge.platform,
});
