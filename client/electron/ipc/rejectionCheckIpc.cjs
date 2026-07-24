const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerRejectionCheckIpc({ rejectionCheckStore }) {
  ipcMain.handle(IPC_CHANNELS.REJECTION_CHECK_LOAD_STATE, () => rejectionCheckStore.loadRejectionCheck());
  ipcMain.handle(IPC_CHANNELS.REJECTION_CHECK_IMPORT_DOCUMENT, (_event, role) => rejectionCheckStore.importDocument(role));
  ipcMain.handle(IPC_CHANNELS.REJECTION_CHECK_IMPORT_TENDER_FROM_TECHNICAL_PLAN, () => rejectionCheckStore.importTenderFromTechnicalPlan());
  ipcMain.handle(IPC_CHANNELS.REJECTION_CHECK_REMOVE_DOCUMENT, (_event, role, documentId) => rejectionCheckStore.removeDocument(role, documentId));
  ipcMain.handle(IPC_CHANNELS.REJECTION_CHECK_SAVE_UI_STATE, (_event, payload) => rejectionCheckStore.saveUiState(payload));
  ipcMain.handle(IPC_CHANNELS.REJECTION_CHECK_UPDATE_STATE, (_event, partial) => rejectionCheckStore.updateRejectionCheck(partial));
  ipcMain.handle(IPC_CHANNELS.REJECTION_CHECK_CLEAR, () => rejectionCheckStore.clearRejectionCheck());
}

module.exports = {
  registerRejectionCheckIpc,
};
