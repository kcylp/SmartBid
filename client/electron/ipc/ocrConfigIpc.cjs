const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerOcrConfigIpc({ ocrConfigService }) {
  if (!ocrConfigService) throw new Error('registerOcrConfigIpc requires ocrConfigService');

  ipcMain.handle(IPC_CHANNELS.CONFIG_GET_OCR_ENDPOINTS, () => ocrConfigService.getEndpoints());
  ipcMain.handle(IPC_CHANNELS.CONFIG_SAVE_OCR_ENDPOINT, (_event, endpoint) => ocrConfigService.saveEndpoint(endpoint));
  ipcMain.handle(IPC_CHANNELS.CONFIG_DELETE_OCR_ENDPOINT, (_event, id) => ocrConfigService.deleteEndpoint(id));
  ipcMain.handle(IPC_CHANNELS.CONFIG_SET_ACTIVE_OCR_ENDPOINT, (_event, id) => ocrConfigService.setActiveEndpoint(id));
  ipcMain.handle(IPC_CHANNELS.CONFIG_TOGGLE_OCR_ENDPOINT, (_event, id, enabled) => ocrConfigService.toggleEndpoint(id, enabled));
  ipcMain.handle(IPC_CHANNELS.CONFIG_TEST_OCR, (_event, id) => ocrConfigService.testConnection(id));
  ipcMain.handle(IPC_CHANNELS.CONFIG_FETCH_OCR_MODELS, (_event, id) => ocrConfigService.fetchModels(id));
  ipcMain.handle(IPC_CHANNELS.CONFIG_GET_OCR_PARSE_MODE, () => ocrConfigService.getParseMode());
  ipcMain.handle(IPC_CHANNELS.CONFIG_SET_OCR_PARSE_MODE, (_event, mode) => ocrConfigService.setParseMode(mode));
}

module.exports = { registerOcrConfigIpc };
