const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerAiIpc({ aiService }) {
  ipcMain.handle(IPC_CHANNELS.AI_CHAT, (_event, request) => aiService.chat(request));
  ipcMain.handle(IPC_CHANNELS.AI_REQUEST_JSON, (_event, request) => aiService.requestJson(request));
  ipcMain.handle(IPC_CHANNELS.AI_TEST_IMAGE_MODEL, (_event, config) => aiService.testImageModel(config));
}

module.exports = {
  registerAiIpc,
};
