const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerDocumentConversionIpc({ documentConversionService }) {
  if (!documentConversionService) {
    throw new Error('registerDocumentConversionIpc requires documentConversionService');
  }

  ipcMain.handle(IPC_CHANNELS.DOC_TO_MD_CONVERT, (_event, payload) => documentConversionService.convert(payload || {}));
  ipcMain.handle(IPC_CHANNELS.DOC_TO_MD_LIST, (_event, payload) => documentConversionService.list(payload || {}));
  ipcMain.handle(IPC_CHANNELS.DOC_TO_MD_READ, (_event, id) => documentConversionService.read(id));
  ipcMain.handle(IPC_CHANNELS.DOC_TO_MD_SAVE, (_event, payload) => documentConversionService.save(payload || {}));
  ipcMain.handle(IPC_CHANNELS.DOC_TO_MD_UPDATE_TAGS, (_event, id, tags) => documentConversionService.updateTags(id, tags || []));
  ipcMain.handle(IPC_CHANNELS.DOC_TO_MD_DELETE, (_event, idOrIds) => documentConversionService.deleteConversion(idOrIds));
}

module.exports = { registerDocumentConversionIpc };
