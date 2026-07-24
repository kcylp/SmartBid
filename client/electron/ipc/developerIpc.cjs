const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { BrowserWindow, ipcMain } = require('electron');

function requireDeveloperMode(configStore) {
  if (!configStore.load()?.developer_mode) {
    throw new Error('请先开启开发者模式');
  }
}

function broadcastTextTokenStats(stats) {
  BrowserWindow.getAllWindows().forEach((window) => {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send(IPC_CHANNELS.DEVELOPER_TOKEN_STATS_CHANGED, stats);
    }
  });
}

function registerDeveloperIpc({ configStore, aiService, openDeveloperTokenStatsWindow, developerExpansionReplaceTestService }) {
  aiService.onTextTokenStatsChanged((stats) => {
    broadcastTextTokenStats(stats);
  });

  ipcMain.handle(IPC_CHANNELS.DEVELOPER_TOKEN_STATS_OPEN_WINDOW, () => {
    requireDeveloperMode(configStore);
    return openDeveloperTokenStatsWindow();
  });

  ipcMain.handle(IPC_CHANNELS.DEVELOPER_TOKEN_STATS_GET, () => {
    requireDeveloperMode(configStore);
    return aiService.getTextTokenStats();
  });

  ipcMain.handle(IPC_CHANNELS.DEVELOPER_TOKEN_STATS_RESET, () => {
    requireDeveloperMode(configStore);
    return aiService.resetTextTokenStats();
  });

  ipcMain.handle(IPC_CHANNELS.DEVELOPER_EXPANSION_REPLACE_TEST_RUN, (_event, payload) => {
    requireDeveloperMode(configStore);
    return developerExpansionReplaceTestService.run(payload);
  });
}

module.exports = {
  registerDeveloperIpc,
};
