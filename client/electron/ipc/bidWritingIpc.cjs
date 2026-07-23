const { ipcMain: electronIpcMain } = require('electron');

function registerBidWritingIpc({ bidWritingWorkspace, ipcMain = electronIpcMain }) {
  if (!bidWritingWorkspace) throw new Error('registerBidWritingIpc requires bidWritingWorkspace');

  ipcMain.handle('bid-writing:load', (_event, kind) => bidWritingWorkspace.load(kind));
  ipcMain.handle('bid-writing:upload-materials', (_event, payload = {}) => bidWritingWorkspace.uploadMaterials(payload.kind, payload.role));
  ipcMain.handle('bid-writing:remove-material', (_event, payload = {}) => bidWritingWorkspace.removeMaterial(payload.kind, payload.materialId));
  ipcMain.handle('bid-writing:set-material-enabled', (_event, payload = {}) => bidWritingWorkspace.setMaterialEnabled(payload.kind, payload.materialId, payload.enabled));
  ipcMain.handle('bid-writing:save-instruction', (_event, payload = {}) => bidWritingWorkspace.saveInstruction(payload.kind, payload.instruction));
  ipcMain.handle('bid-writing:save-draft', (_event, payload = {}) => bidWritingWorkspace.saveDraft(payload.kind, payload.draft));
  ipcMain.handle('bid-writing:clear-conversation', (_event, kind) => bidWritingWorkspace.clearConversation(kind));
  ipcMain.handle('bid-writing:analyze', (_event, kind) => bidWritingWorkspace.analyze(kind));
  ipcMain.handle('bid-writing:chat', (_event, payload = {}) => bidWritingWorkspace.chat(payload.kind, payload.message));
  ipcMain.handle('bid-writing:generate', (_event, payload = {}) => bidWritingWorkspace.generate(payload.kind, payload.request));
}

module.exports = {
  registerBidWritingIpc,
};