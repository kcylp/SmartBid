const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const fs = require('node:fs');
const path = require('node:path');
const { ipcMain, shell } = require('electron');

function registerConfigIpc({ configStore, aiService, onDeveloperModeChange, onConfigChanged }) {
  ipcMain.handle(IPC_CHANNELS.CONFIG_LOAD, () => configStore.load());
  ipcMain.handle(IPC_CHANNELS.CONFIG_SAVE, (_event, config) => {
    const previousConfig = configStore.load();
    const result = configStore.save(config);
    const nextConfig = configStore.load();
    onDeveloperModeChange?.(Boolean(nextConfig?.developer_mode));
    onConfigChanged?.(nextConfig, previousConfig);
    return result;
  });
  ipcMain.handle(IPC_CHANNELS.CONFIG_LIST_MODELS, (_event, config) => aiService.listModels(config));
  ipcMain.handle(IPC_CHANNELS.CONFIG_OPEN_CONFIG_FOLDER, async () => {
    const configFolder = path.dirname(configStore.getConfigFilePath());
    fs.mkdirSync(configFolder, { recursive: true });
    const errorMessage = await shell.openPath(configFolder);

    if (errorMessage) {
      throw new Error(`打开配置文件夹失败：${errorMessage}`);
    }

    return { success: true, path: configFolder };
  });
}

module.exports = {
  registerConfigIpc,
};
