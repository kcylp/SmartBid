const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { dialog, ipcMain, shell } = require('electron');
const { registerAgentIpc } = require('./agentIpc.cjs');
const { registerAiIpc } = require('./aiIpc.cjs');
const { registerBidWritingIpc } = require('./bidWritingIpc.cjs');
const { registerConfigIpc } = require('./configIpc.cjs');
const { registerOcrConfigIpc } = require('./ocrConfigIpc.cjs');
const { registerDeveloperIpc } = require('./developerIpc.cjs');
const { registerDuplicateCheckIpc } = require('./duplicateCheckIpc.cjs');
const { registerDocumentConversionIpc } = require('./documentConversionIpc.cjs');
const { registerExportIpc } = require('./exportIpc.cjs');
const { registerAppBoundaryIpc } = require('./appBoundaryIpc.cjs');
const { registerFileIpc } = require('./fileIpc.cjs');
const { registerKnowledgeBaseIpc } = require('./knowledgeBaseIpc.cjs');
const { registerLicenseIpc } = require('./licenseIpc.cjs');
const { registerRejectionCheckIpc } = require('./rejectionCheckIpc.cjs');
const { registerTaskIpc } = require('./taskIpc.cjs');
const { registerTechnicalPlanIpc } = require('./technicalPlanIpc.cjs');
const { registerTemplateIpc } = require('./templateIpc.cjs');
const { registerSystemFontIpc } = require('./systemFontIpc.cjs');
const { registerTenderRadarIpc } = require('./tenderRadarIpc.cjs');
const { registerImageLibraryIpc } = require('./imageLibraryIpc.cjs');
const { registerAiEvaluationIpc } = require('./aiEvaluationIpc.cjs');
const { createTenderRadarService } = require('../services/tenderRadar/service.cjs');
const { createImageLibraryStore } = require('../services/imageLibraryStore.cjs');
const { createAiEvaluationService } = require('../services/aiEvaluationService.cjs');
const { createAuthService } = require('../services/authService.cjs');
const { createEntitlementService } = require('../services/entitlementService.cjs');
const { createBrandService } = require('../services/brandService.cjs');
const { createUserAdminService } = require('../services/userAdminService.cjs');
const { registerPlatformIpc } = require('./platformIpc.cjs');
const { createAgentService } = require('../services/agentService.cjs');
const { createAiService } = require('../services/aiService.cjs');
const { createBidWritingWorkspace } = require('../services/bidWritingWorkspace.cjs');
const { createConfigStore } = require('../services/configStore.cjs');
const { createOcrConfigService } = require('../services/ocrConfigService.cjs');
const { createDeveloperExpansionReplaceTestService } = require('../services/developerExpansionReplaceTest.cjs');
const { createDuplicateCheckService } = require('../services/duplicateCheckService.cjs');
const { createDuplicateCheckStore } = require('../services/duplicateCheckStore.cjs');
const { createDocumentConversionService } = require('../services/documentConversionService.cjs');
const { createExportService } = require('../services/exportService.cjs');
const { createFileService } = require('../services/fileService.cjs');
const { createKnowledgeBaseService } = require('../services/knowledgeBaseService.cjs');
const { createKnowledgeBaseStore } = require('../services/knowledgeBaseStore.cjs');
const { createLicenseService } = require('../services/licenseService.cjs');
const { createRejectionCheckStore } = require('../services/rejectionCheckStore.cjs');
const { createSqliteDatabase } = require('../services/sqliteDatabase.cjs');
const { createSystemFontService } = require('../services/systemFontService.cjs');
const { createTaskService } = require('../services/taskService.cjs');
const { createTechnicalPlanStore } = require('../services/technicalPlanStore.cjs');
const { createTemplateStore } = require('../services/templateStore.cjs');
const { checkRequiredOnlineServices, getRequiredOnlineServiceStatus } = require('../services/requiredOnlineServices.cjs');
const { initLocalImageRenderService } = require('../services/localImageRenderService.cjs');
const { validateArgs } = require('./ipcValidation.cjs');


function sendToWebContents(webContents, channel, payload) {
  if (!webContents || webContents.isDestroyed?.()) {
    return false;
  }

  try {
    webContents.send(channel, payload);
    return true;
  } catch (error) {
    console.warn('[ipc] 发送渲染进程事件失败', { channel, message: error?.message || String(error) });
    return false;
  }
}

const workspaceDatabaseChannels = [
  IPC_CHANNELS.TECHNICAL_PLAN_LOAD_STATE,
  IPC_CHANNELS.TECHNICAL_PLAN_IMPORT_TENDER_DOCUMENT,
  IPC_CHANNELS.TECHNICAL_PLAN_IMPORT_TENDER_ANNOUNCEMENT,
  IPC_CHANNELS.TECHNICAL_PLAN_IMPORT_ORIGINAL_PLAN_DOCUMENT,
  IPC_CHANNELS.TECHNICAL_PLAN_CHECK_BID_SECTIONS,
  IPC_CHANNELS.TECHNICAL_PLAN_SELECT_BID_SECTION,
  IPC_CHANNELS.TECHNICAL_PLAN_READ_TENDER_MARKDOWN,
  IPC_CHANNELS.TECHNICAL_PLAN_READ_ORIGINAL_PLAN_MARKDOWN,
  IPC_CHANNELS.TECHNICAL_PLAN_UPDATE_STEP,
  IPC_CHANNELS.TECHNICAL_PLAN_SET_WORKFLOW_KIND,
  IPC_CHANNELS.TECHNICAL_PLAN_SAVE_OUTLINE_CONFIG,
  IPC_CHANNELS.TECHNICAL_PLAN_SAVE_OUTLINE,
  IPC_CHANNELS.TECHNICAL_PLAN_SAVE_GLOBAL_FACTS,
  IPC_CHANNELS.TECHNICAL_PLAN_SAVE_CONTENT_GENERATION_OPTIONS,
  IPC_CHANNELS.TECHNICAL_PLAN_SAVE_CHAPTER_CONTENT,
  IPC_CHANNELS.TECHNICAL_PLAN_CLEAR,
  IPC_CHANNELS.DUPLICATE_CHECK_LOAD_STATE,
  IPC_CHANNELS.DUPLICATE_CHECK_SAVE_FILES,
  IPC_CHANNELS.DUPLICATE_CHECK_SAVE_UI_STATE,
  IPC_CHANNELS.DUPLICATE_CHECK_UPDATE_STATE,
  IPC_CHANNELS.DUPLICATE_CHECK_CLEAR,
  IPC_CHANNELS.REJECTION_CHECK_LOAD_STATE,
  IPC_CHANNELS.REJECTION_CHECK_IMPORT_DOCUMENT,
  IPC_CHANNELS.REJECTION_CHECK_IMPORT_TENDER_FROM_TECHNICAL_PLAN,
  IPC_CHANNELS.REJECTION_CHECK_REMOVE_DOCUMENT,
  IPC_CHANNELS.REJECTION_CHECK_SAVE_UI_STATE,
  IPC_CHANNELS.REJECTION_CHECK_UPDATE_STATE,
  IPC_CHANNELS.REJECTION_CHECK_CLEAR,
  IPC_CHANNELS.KNOWLEDGE_BASE_GET_MIGRATION_STATUS,
  IPC_CHANNELS.KNOWLEDGE_BASE_MIGRATE_LEGACY,
  IPC_CHANNELS.KNOWLEDGE_BASE_LIST,
  IPC_CHANNELS.KNOWLEDGE_BASE_CREATE_FOLDER,
  IPC_CHANNELS.KNOWLEDGE_BASE_RENAME_FOLDER,
  IPC_CHANNELS.KNOWLEDGE_BASE_DELETE_FOLDER,
  IPC_CHANNELS.KNOWLEDGE_BASE_DELETE_DOCUMENT,
  IPC_CHANNELS.KNOWLEDGE_BASE_UPLOAD_DOCUMENTS,
  IPC_CHANNELS.KNOWLEDGE_BASE_START_MATCHING,
  IPC_CHANNELS.KNOWLEDGE_BASE_READ_MARKDOWN,
  IPC_CHANNELS.KNOWLEDGE_BASE_READ_ITEMS,
  IPC_CHANNELS.KNOWLEDGE_BASE_READ_ANALYSIS,
  IPC_CHANNELS.TASKS_START_BID_SECTION_EXTRACTION,
  IPC_CHANNELS.TASKS_START_BID_ANALYSIS,
  IPC_CHANNELS.TASKS_START_OUTLINE_GENERATION,
  IPC_CHANNELS.TASKS_START_GLOBAL_FACTS_GENERATION,
  IPC_CHANNELS.TASKS_START_CONTENT_GENERATION,
  IPC_CHANNELS.TASKS_PAUSE_CONTENT_GENERATION,
  IPC_CHANNELS.TASKS_START_REJECTION_ITEMS_EXTRACTION,
  IPC_CHANNELS.TASKS_START_REJECTION_CHECK,
  IPC_CHANNELS.TASKS_START_DUPLICATE_ANALYSIS,
  IPC_CHANNELS.TASKS_GET_ACTIVE,
  IPC_CHANNELS.TEMPLATES_LIST,
  IPC_CHANNELS.TEMPLATES_GET,
  IPC_CHANNELS.TEMPLATES_CREATE,
  IPC_CHANNELS.TEMPLATES_UPDATE,
  IPC_CHANNELS.TEMPLATES_DELETE,
  IPC_CHANNELS.TENDER_RADAR_FETCH_ALL,
  IPC_CHANNELS.TENDER_RADAR_TEST_CONNECTION,
  IPC_CHANNELS.TENDER_RADAR_GET_STATUS,
  IPC_CHANNELS.TENDER_RADAR_GET_SOURCES,
  IPC_CHANNELS.TENDER_RADAR_SET_SOURCE_ENABLED,
  IPC_CHANNELS.TENDER_RADAR_QUERY,
  IPC_CHANNELS.TENDER_RADAR_GET_DETAIL,
  IPC_CHANNELS.TENDER_RADAR_MARK_READ,
  IPC_CHANNELS.TENDER_RADAR_MARK_ALL_READ,
  IPC_CHANNELS.TENDER_RADAR_LIST_KEYWORDS,
  IPC_CHANNELS.TENDER_RADAR_ADD_KEYWORD,
  IPC_CHANNELS.TENDER_RADAR_REMOVE_KEYWORD,
  IPC_CHANNELS.TENDER_RADAR_TOGGLE_KEYWORD,
  IPC_CHANNELS.TENDER_RADAR_GET_FETCH_LOGS,
  IPC_CHANNELS.IMAGE_LIBRARY_LIST,
  IPC_CHANNELS.IMAGE_LIBRARY_CATEGORIES,
  IPC_CHANNELS.IMAGE_LIBRARY_UPDATE,
  IPC_CHANNELS.IMAGE_LIBRARY_REMOVE,
  IPC_CHANNELS.IMAGE_LIBRARY_IMPORT_FILES,
  IPC_CHANNELS.AI_EVALUATION_PICK_DOCUMENT,
  IPC_CHANNELS.AI_EVALUATION_EVALUATE,
  IPC_CHANNELS.AI_EVALUATION_DEFAULT_CRITERIA,
  IPC_CHANNELS.TENANT_LOGIN,
  IPC_CHANNELS.TENANT_LOGOUT,
  IPC_CHANNELS.TENANT_VALIDATE_SESSION,
  IPC_CHANNELS.TENANT_HAS_ADMIN,
  IPC_CHANNELS.TENANT_ENSURE_DEFAULT_ADMIN,
  IPC_CHANNELS.TENANT_RESET_ADMIN_PASSWORD,
  IPC_CHANNELS.TENANT_CHECK_ENTITLEMENT,
  IPC_CHANNELS.TENANT_GET_ENTITLEMENT,
  IPC_CHANNELS.TENANT_GRANT_ENTITLEMENT,
  IPC_CHANNELS.TENANT_REVOKE_ENTITLEMENT,
  IPC_CHANNELS.TENANT_LIST_ENTITLEMENTS,
  IPC_CHANNELS.BRAND_GET,
  IPC_CHANNELS.BRAND_UPDATE,
  IPC_CHANNELS.BRAND_RESET,
  IPC_CHANNELS.BRAND_PICK_LOGO,
  IPC_CHANNELS.TENANT_GET_BRAND,
  IPC_CHANNELS.TENANT_UPSERT_BRAND,
  IPC_CHANNELS.TENANT_GET_DEFAULT_BRAND,
  IPC_CHANNELS.TENANT_LIST_COMPANIES,
  IPC_CHANNELS.TENANT_GET_COMPANY,
  IPC_CHANNELS.TENANT_CREATE_COMPANY,
  IPC_CHANNELS.TENANT_UPDATE_COMPANY,
  IPC_CHANNELS.TENANT_DELETE_COMPANY,
  IPC_CHANNELS.TENANT_LIST_DEPARTMENTS,
  IPC_CHANNELS.TENANT_CREATE_DEPARTMENT,
  IPC_CHANNELS.TENANT_DELETE_DEPARTMENT,
  IPC_CHANNELS.TENANT_LIST_USERS,
  IPC_CHANNELS.TENANT_CREATE_USER,
  IPC_CHANNELS.TENANT_UPDATE_USER,
  IPC_CHANNELS.TENANT_DELETE_USER,
];

function clearWorkspaceDatabaseIpc() {
  workspaceDatabaseChannels.forEach((channel) => ipcMain.removeHandler(channel));
  ipcMain.removeAllListeners(IPC_CHANNELS.TASKS_SUBSCRIBE);
}

function registerPendingWorkspaceDatabaseIpc(getStatus) {
  clearWorkspaceDatabaseIpc();
  const throwPending = () => {
    const status = getStatus();
    const message = status?.message || '本地数据库正在检查或升级，请稍候';
    throw new Error(message);
  };
  workspaceDatabaseChannels.forEach((channel) => ipcMain.handle(channel, throwPending));
  ipcMain.on(IPC_CHANNELS.TASKS_SUBSCRIBE, () => {});
}

function registerUnavailableWorkspaceDatabaseIpc(error) {
  const message = `工作区数据库初始化失败：${error?.message || String(error)}`;
  const throwUnavailable = () => {
    throw new Error(message);
  };

  console.error('[ipc] 工作区数据库初始化失败', error);
  clearWorkspaceDatabaseIpc();
  workspaceDatabaseChannels.forEach((channel) => ipcMain.handle(channel, throwUnavailable));
  ipcMain.on(IPC_CHANNELS.TASKS_SUBSCRIBE, () => {});
}

function registerWorkspaceDatabaseStatusIpc({ mainWindow }) {
  let status = {
    phase: 'checking',
    ready: false,
    message: '正在准备本地数据库',
    updatedAt: new Date().toISOString(),
  };

  const updateStatus = (nextStatus) => {
    status = {
      ...status,
      ...nextStatus,
      ready: nextStatus?.phase === 'ready' ? true : Boolean(nextStatus?.ready),
      updatedAt: new Date().toISOString(),
    };
    if (!mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.WORKSPACE_DATABASE_STATUS, status);
    }
  };

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_DATABASE_GET_STATUS, () => status);

  return {
    getStatus: () => status,
    updateStatus,
  };
}

function registerWorkspaceDatabaseServices({ app, mainWindow, configStore, aiService, agentService, fileService, updateStatus }) {
  const sqliteDatabase = createSqliteDatabase(app, { onStatus: updateStatus });
  const knowledgeBaseStore = createKnowledgeBaseStore({ app, db: sqliteDatabase.db });
  const knowledgeBaseService = createKnowledgeBaseService({ app, aiService, configStore, knowledgeBaseStore });
  const technicalPlanStore = createTechnicalPlanStore({ app, db: sqliteDatabase.db, fileService });
  const duplicateCheckStore = createDuplicateCheckStore({ app, db: sqliteDatabase.db });
  const rejectionCheckStore = createRejectionCheckStore({ app, db: sqliteDatabase.db, fileService, technicalPlanStore });
  const templateStore = createTemplateStore({ db: sqliteDatabase.db });
  const duplicateCheckService = createDuplicateCheckService({ app, configStore, workspaceStore: duplicateCheckStore });
  const taskService = createTaskService({ aiService, agentService, technicalPlanStore, rejectionCheckStore, duplicateCheckStore, knowledgeBaseService, duplicateCheckService });

  clearWorkspaceDatabaseIpc();
  registerKnowledgeBaseIpc({ knowledgeBaseService });
  registerTechnicalPlanIpc({ technicalPlanStore });
  registerDuplicateCheckIpc({ duplicateCheckStore });
  registerRejectionCheckIpc({ rejectionCheckStore });
  registerTemplateIpc({ templateStore });
  const imageLibraryStore = createImageLibraryStore({ app, db: sqliteDatabase.db });
  registerImageLibraryIpc({ imageLibraryStore, app });
  const aiEvaluationService = createAiEvaluationService({ app, aiService, configStore });
  registerAiEvaluationIpc({ aiEvaluationService });
  const authService = createAuthService({ backend: 'local', db: sqliteDatabase.db });
  const entitlementService = createEntitlementService({ backend: 'local', db: sqliteDatabase.db });
  const brandService = createBrandService({ backend: 'local', db: sqliteDatabase.db, app, dialog });
  const userAdminService = createUserAdminService({ backend: 'local', db: sqliteDatabase.db });
  registerPlatformIpc({ authService, entitlementService, brandService, userAdminService });
  const tenderRadarService = createTenderRadarService({ db: sqliteDatabase.db, mainWindow });
  tenderRadarService.init();
  registerTenderRadarIpc({ tenderRadarService });

  registerTaskIpc({ taskService });
  updateStatus({ phase: 'ready', ready: true, message: '本地数据库已就绪' });
  return { sqliteDatabase, tenderRadarService, brandService };
}

function registerIpcHandlers({ app, mainWindow, checkAndDownloadUpdate, triggerUpdateDownload, quitAndInstall, getLatestVersion, getUpdateDownloadUrl, gpuStartupState = {}, gpuTrialArg = '--citichic-trial-hardware-acceleration', forceDisableGpuArgs = [], openDeveloperTokenStatsWindow, closeDeveloperTokenStatsWindow }) {
  void checkRequiredOnlineServices();
  const configStore = createConfigStore(app);
  initLocalImageRenderService({ configStore });
  const licenseService = createLicenseService({ app, configStore });
  const aiService = createAiService({ app, configStore });
  const developerExpansionReplaceTestService = createDeveloperExpansionReplaceTestService({ aiService });
  const agentService = createAgentService({ app, configStore, mainWindow });
  const fileService = createFileService({ app, configStore });
  const ocrConfigService = createOcrConfigService({ configStore });
  const documentConversionService = createDocumentConversionService({ app, dialog, configStore });
  const bidWritingWorkspace = createBidWritingWorkspace({ app, fileService, aiService });
  let workspaceDatabaseServices = null;
  const exportBrandService = {
    getBrand(companyId) {
      return workspaceDatabaseServices?.brandService?.getBrand(companyId);
    },
  };
  const exportService = createExportService({ configStore, brandService: exportBrandService });
  const systemFontService = createSystemFontService();
  const databaseStatus = registerWorkspaceDatabaseStatusIpc({ mainWindow });
  let workspaceDatabaseStarted = false;
  let gpuTrialRelaunchStarted = false;

  const closeServices = async () => {
    workspaceDatabaseServices?.tenderRadarService?.stopScheduler?.();
    workspaceDatabaseServices?.sqliteDatabase?.close?.();
    workspaceDatabaseServices = null;
    await agentService.close?.();
  };

  const closeServicesBeforeExit = async () => {
    try {
      await closeServices();
    } catch (error) {
      console.warn('[ipc] 关闭后台服务失败', error?.message || String(error));
    }
  };

  const saveGpuHardwareAccelerationPreference = (enabled) => {
    const nextEnabled = Boolean(enabled);
    const currentConfig = configStore.load();
    const result = configStore.save({
      ...currentConfig,
      gpu_hardware_acceleration_enabled: nextEnabled,
      gpu_hardware_acceleration_configured: true,
    });
    return {
      ...result,
      enabled: nextEnabled,
      configured: true,
      restartRequired: nextEnabled !== Boolean(gpuStartupState.hardwareAccelerationEnabled),
    };
  };

  const buildGpuTrialRelaunchArgs = () => {
    const excludedArgs = new Set([gpuTrialArg, ...forceDisableGpuArgs]);
    return process.argv
      .slice(1)
      .filter((arg) => !excludedArgs.has(String(arg).split('=')[0]))
      .concat(gpuTrialArg);
  };

  const buildGpuDisabledRelaunchArgs = () => {
    const excludedArgs = new Set([gpuTrialArg, ...forceDisableGpuArgs]);
    return process.argv
      .slice(1)
      .filter((arg) => !excludedArgs.has(String(arg).split('=')[0]))
      .concat('--disable-gpu');
  };

  const openDeveloperTokenStatsWindowOnStartup = () => {
    try {
      const config = configStore.load();
      if (config.developer_mode && config.developer_token_stats_auto_open) {
        openDeveloperTokenStatsWindow?.();
      }
    } catch (error) {
      console.warn('[developer] 自动打开 Token 统计小窗失败', error?.message || String(error));
    }
  };

  registerConfigIpc({
    configStore,
    aiService,
    onConfigChanged(nextConfig, previousConfig) {
      agentService.handleConfigChanged?.(nextConfig, previousConfig);
    },
    onDeveloperModeChange(developerMode) {
      if (!developerMode) {
        closeDeveloperTokenStatsWindow?.();
      }
    },
  });
  registerOcrConfigIpc({ ocrConfigService });
  registerDeveloperIpc({ configStore, aiService, openDeveloperTokenStatsWindow, developerExpansionReplaceTestService });
  registerLicenseIpc({ licenseService });
  registerAiIpc({ aiService });
  registerAgentIpc({ agentService, mainWindow });
  registerFileIpc({ fileService });
  registerDocumentConversionIpc({ documentConversionService });
  registerBidWritingIpc({ bidWritingWorkspace });
  registerExportIpc({ exportService });
  registerSystemFontIpc({ systemFontService });
  registerPendingWorkspaceDatabaseIpc(databaseStatus.getStatus);

  setTimeout(() => {
    void agentService.warmup?.().catch((error) => {
      console.warn('[agent] warmup failed', error?.message || String(error));
    });
  }, 500);

  setTimeout(() => {
    void licenseService.refreshOnStartup?.().catch((error) => {
      console.warn('[license] startup refresh failed', error?.message || String(error));
    });
  }, 800);

  const startWorkspaceDatabase = () => {
    if (workspaceDatabaseStarted) return;
    workspaceDatabaseStarted = true;
    databaseStatus.updateStatus({ phase: 'checking', ready: false, message: '正在检查本地数据库' });
    setTimeout(() => {
      try {
        workspaceDatabaseServices = registerWorkspaceDatabaseServices({ app, mainWindow, configStore, aiService, agentService, fileService, updateStatus: databaseStatus.updateStatus });
      } catch (error) {
        databaseStatus.updateStatus({
          phase: 'error',
          ready: false,
          message: `本地数据库初始化失败：${error?.message || String(error)}`,
        });
        registerUnavailableWorkspaceDatabaseIpc(error);
      }
    }, 120);
  };

  if (mainWindow.webContents.isLoading()) {
    mainWindow.webContents.once('did-finish-load', () => {
      startWorkspaceDatabase();
      openDeveloperTokenStatsWindowOnStartup();
    });
  } else {
    startWorkspaceDatabase();
    openDeveloperTokenStatsWindowOnStartup();
  }

  ipcMain.handle(IPC_CHANNELS.APP_GET_VERSION, () => app.getVersion());
  ipcMain.handle(IPC_CHANNELS.REQUIRED_ONLINE_SERVICES_GET_STATUS, () => getRequiredOnlineServiceStatus());

  ipcMain.handle(IPC_CHANNELS.APP_GET_GPU_HARDWARE_ACCELERATION_STATUS, () => {
    const config = configStore.load();
    return {
      configured: Boolean(config.gpu_hardware_acceleration_configured),
      enabled: Boolean(config.gpu_hardware_acceleration_enabled),
      currentEnabled: Boolean(gpuStartupState.hardwareAccelerationEnabled),
      trial: Boolean(gpuStartupState.trial),
      forcedDisabled: Boolean(gpuStartupState.forcedDisabled),
    };
  });

  ipcMain.handle(IPC_CHANNELS.APP_SAVE_GPU_HARDWARE_ACCELERATION_PREFERENCE, (_event, enabled) => saveGpuHardwareAccelerationPreference(enabled));

  ipcMain.handle(IPC_CHANNELS.APP_START_GPU_HARDWARE_ACCELERATION_TRIAL, async () => {
    if (gpuTrialRelaunchStarted) {
      return { success: true };
    }

    gpuTrialRelaunchStarted = true;
    const args = buildGpuTrialRelaunchArgs();
    await closeServicesBeforeExit();
    app.relaunch({ args });
    app.exit(0);
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.APP_RELAUNCH_WITH_GPU_HARDWARE_ACCELERATION_DISABLED, async () => {
    saveGpuHardwareAccelerationPreference(false);
    if (gpuTrialRelaunchStarted) {
      return { success: true };
    }

    gpuTrialRelaunchStarted = true;
    const args = buildGpuDisabledRelaunchArgs();
    await closeServicesBeforeExit();
    app.relaunch({ args });
    app.exit(0);
    return { success: true };
  });

  registerAppBoundaryIpc({ ipcMain, shell });

  ipcMain.handle(IPC_CHANNELS.APP_GET_LATEST_VERSION, () => getLatestVersion({ configStore }));
  ipcMain.handle(IPC_CHANNELS.APP_GET_UPDATE_DOWNLOAD_URL, () => getUpdateDownloadUrl({ configStore }));
  ipcMain.handle(IPC_CHANNELS.APP_QUIT_AND_INSTALL, async () => {
    await closeServicesBeforeExit();
    return quitAndInstall({ app });
  });

  ipcMain.handle(IPC_CHANNELS.APP_CHECK_UPDATE, (event) => {
    const webContents = event.sender;
    return checkAndDownloadUpdate({
      app,
      mainWindow,
      configStore,
      onProgress: (percent) => {
        sendToWebContents(webContents, IPC_CHANNELS.APP_UPDATE_PROGRESS, { percent });
      },
      onDownloaded: (version) => {
        sendToWebContents(webContents, IPC_CHANNELS.APP_UPDATE_DOWNLOADED, { version });
      },
      onError: (message) => {
        sendToWebContents(webContents, IPC_CHANNELS.APP_UPDATE_ERROR, { message });
      },
    });
  });

  ipcMain.handle(IPC_CHANNELS.APP_START_UPDATE, (event) => {
    const webContents = event.sender;
    return triggerUpdateDownload({
      app,
      mainWindow,
      configStore,
      onProgress: (percent) => {
        sendToWebContents(webContents, IPC_CHANNELS.APP_UPDATE_PROGRESS, { percent });
      },
      onDownloaded: (version) => {
        sendToWebContents(webContents, IPC_CHANNELS.APP_UPDATE_DOWNLOADED, { version });
      },
      onError: (message) => {
        sendToWebContents(webContents, IPC_CHANNELS.APP_UPDATE_ERROR, { message });
      },
    });
  });

  return {
    closeServices,
  };
}

module.exports = {
  registerIpcHandlers,
};
