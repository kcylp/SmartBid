const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerSystemFontIpc({ systemFontService }) {
  ipcMain.handle(IPC_CHANNELS.SYSTEM_FONTS_LIST, () => systemFontService.list());
}

module.exports = {
  registerSystemFontIpc,
};
