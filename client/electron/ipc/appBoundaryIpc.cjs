'use strict';

const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain: electronIpcMain, shell: electronShell } = require('electron');
const { assertSafeUrl, validateArgsAsResult } = require('./ipcValidation.cjs');

function registerAppBoundaryIpc({ ipcMain = electronIpcMain, shell = electronShell, logger = console } = {}) {
  ipcMain.handle(IPC_CHANNELS.APP_OPEN_EXTERNAL, validateArgsAsResult([assertSafeUrl], async (_event, externalUrl) => {
    await shell.openExternal(externalUrl);
    return { success: true };
  }, {
    failureMessage: '外部链接打开失败',
    onError: (error, args) => {
      const rawUrl = String(args[0] || '');
      const preview = rawUrl.length > 300 ? `${rawUrl.slice(0, 300)}...` : rawUrl;
      logger.warn('[app] 打开外部链接失败', { url: preview, message: error.message || String(error) });
    },
  }));
}

module.exports = { registerAppBoundaryIpc };
