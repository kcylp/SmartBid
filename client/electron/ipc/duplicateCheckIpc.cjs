const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerDuplicateCheckIpc({ duplicateCheckStore }) {
  ipcMain.handle(IPC_CHANNELS.DUPLICATE_CHECK_LOAD_STATE, () => duplicateCheckStore.loadDuplicateCheck());
  ipcMain.handle(IPC_CHANNELS.DUPLICATE_CHECK_SAVE_FILES, (_event, payload) => duplicateCheckStore.saveFiles(payload));
  ipcMain.handle(IPC_CHANNELS.DUPLICATE_CHECK_SAVE_UI_STATE, (_event, payload) => duplicateCheckStore.saveUiState(payload));
  ipcMain.handle(IPC_CHANNELS.DUPLICATE_CHECK_UPDATE_STATE, (_event, partial) => duplicateCheckStore.updateDuplicateCheck(partial));
  ipcMain.handle(IPC_CHANNELS.DUPLICATE_CHECK_CLEAR, () => duplicateCheckStore.clearDuplicateCheck());
}

module.exports = {
  registerDuplicateCheckIpc,
};
