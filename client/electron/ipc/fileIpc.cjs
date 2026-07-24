const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerFileIpc({ fileService }) {
  ipcMain.handle(IPC_CHANNELS.FILE_SELECT_DUPLICATE_CHECK_FILES, (_event, options) => fileService.selectDuplicateCheckFiles(options));
}

module.exports = {
  registerFileIpc,
};
