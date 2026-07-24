const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain: electronIpcMain } = require('electron');

function normalizeKindPayload(value) {
  if (typeof value === 'string') return { kind: value };
  return value && typeof value === 'object' ? value : {};
}

function callWithOptionalProject(workspace, method, args, projectId) {
  return projectId ? workspace[method](...args, projectId) : workspace[method](...args);
}

function registerBidWritingIpc({ bidWritingWorkspace, ipcMain = electronIpcMain }) {
  if (!bidWritingWorkspace) throw new Error('registerBidWritingIpc requires bidWritingWorkspace');

  ipcMain.handle(IPC_CHANNELS.BID_WRITING_LIST_PROJECTS, () => bidWritingWorkspace.listProjects());
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_CREATE_PROJECT, (_event, payload = {}) => bidWritingWorkspace.createProject(payload));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_SET_ACTIVE_PROJECT, (_event, projectId) => bidWritingWorkspace.setActiveProject(projectId));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_LOAD, (_event, value) => {
    const payload = normalizeKindPayload(value);
    return payload.projectId ? bidWritingWorkspace.load(payload.kind, payload.projectId) : bidWritingWorkspace.load(payload.kind);
  });
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_LIST_EXPORT_HISTORY, (_event, payload = {}) => bidWritingWorkspace.listExportHistory(payload.projectId, payload.kind));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_RECORD_EXPORT, (_event, payload = {}) => bidWritingWorkspace.recordExport(payload.projectId, payload.record));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_UPLOAD_MATERIALS, (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'uploadMaterials', [payload.kind, payload.role], payload.projectId));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_REMOVE_MATERIAL, (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'removeMaterial', [payload.kind, payload.materialId], payload.projectId));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_SET_MATERIAL_ENABLED, (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'setMaterialEnabled', [payload.kind, payload.materialId, payload.enabled], payload.projectId));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_SAVE_INSTRUCTION, (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'saveInstruction', [payload.kind, payload.instruction], payload.projectId));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_SAVE_DRAFT, (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'saveDraft', [payload.kind, payload.draft], payload.projectId));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_CLEAR_CONVERSATION, (_event, value) => {
    const payload = normalizeKindPayload(value);
    return callWithOptionalProject(bidWritingWorkspace, 'clearConversation', [payload.kind], payload.projectId);
  });
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_ANALYZE, (_event, value) => {
    const payload = normalizeKindPayload(value);
    return callWithOptionalProject(bidWritingWorkspace, 'analyze', [payload.kind], payload.projectId);
  });
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_CHAT, (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'chat', [payload.kind, payload.message], payload.projectId));
  ipcMain.handle(IPC_CHANNELS.BID_WRITING_GENERATE, (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'generate', [payload.kind, payload.request], payload.projectId));
}

module.exports = {
  registerBidWritingIpc,
};