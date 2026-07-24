const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerLicenseIpc({ licenseService }) {
  ipcMain.handle(IPC_CHANNELS.LICENSE_GET_STATUS, () => licenseService.getStatus());
  ipcMain.handle(IPC_CHANNELS.LICENSE_REFRESH, () => licenseService.refresh());
  ipcMain.handle(IPC_CHANNELS.LICENSE_IMPORT_OFFLINE_FILE, () => licenseService.importOfflineFile());
  ipcMain.handle(IPC_CHANNELS.LICENSE_ACTIVATE_OFFLINE_CODE, (_event, code) => licenseService.activateOfflineCode(code));
}

module.exports = {
  registerLicenseIpc,
};
