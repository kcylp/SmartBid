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

  ipcMain.handle('bid-writing:list-projects', () => bidWritingWorkspace.listProjects());
  ipcMain.handle('bid-writing:create-project', (_event, payload = {}) => bidWritingWorkspace.createProject(payload));
  ipcMain.handle('bid-writing:set-active-project', (_event, projectId) => bidWritingWorkspace.setActiveProject(projectId));
  ipcMain.handle('bid-writing:load', (_event, value) => {
    const payload = normalizeKindPayload(value);
    return payload.projectId ? bidWritingWorkspace.load(payload.kind, payload.projectId) : bidWritingWorkspace.load(payload.kind);
  });
  ipcMain.handle('bid-writing:list-export-history', (_event, payload = {}) => bidWritingWorkspace.listExportHistory(payload.projectId, payload.kind));
  ipcMain.handle('bid-writing:record-export', (_event, payload = {}) => bidWritingWorkspace.recordExport(payload.projectId, payload.record));
  ipcMain.handle('bid-writing:upload-materials', (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'uploadMaterials', [payload.kind, payload.role], payload.projectId));
  ipcMain.handle('bid-writing:remove-material', (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'removeMaterial', [payload.kind, payload.materialId], payload.projectId));
  ipcMain.handle('bid-writing:set-material-enabled', (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'setMaterialEnabled', [payload.kind, payload.materialId, payload.enabled], payload.projectId));
  ipcMain.handle('bid-writing:save-instruction', (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'saveInstruction', [payload.kind, payload.instruction], payload.projectId));
  ipcMain.handle('bid-writing:save-draft', (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'saveDraft', [payload.kind, payload.draft], payload.projectId));
  ipcMain.handle('bid-writing:clear-conversation', (_event, value) => {
    const payload = normalizeKindPayload(value);
    return callWithOptionalProject(bidWritingWorkspace, 'clearConversation', [payload.kind], payload.projectId);
  });
  ipcMain.handle('bid-writing:analyze', (_event, value) => {
    const payload = normalizeKindPayload(value);
    return callWithOptionalProject(bidWritingWorkspace, 'analyze', [payload.kind], payload.projectId);
  });
  ipcMain.handle('bid-writing:chat', (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'chat', [payload.kind, payload.message], payload.projectId));
  ipcMain.handle('bid-writing:generate', (_event, payload = {}) => callWithOptionalProject(bidWritingWorkspace, 'generate', [payload.kind, payload.request], payload.projectId));
}

module.exports = {
  registerBidWritingIpc,
};