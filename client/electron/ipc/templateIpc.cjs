const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerTemplateIpc({ templateStore }) {
  ipcMain.handle(IPC_CHANNELS.TEMPLATES_LIST, () => templateStore.listTemplates());
  ipcMain.handle(IPC_CHANNELS.TEMPLATES_GET, (_event, templateId) => templateStore.getTemplate(templateId));
  ipcMain.handle(IPC_CHANNELS.TEMPLATES_CREATE, (_event, config) => templateStore.createTemplate(config));
  ipcMain.handle(IPC_CHANNELS.TEMPLATES_UPDATE, (_event, templateId, config) => templateStore.updateTemplate(templateId, config));
  ipcMain.handle(IPC_CHANNELS.TEMPLATES_DELETE, (_event, templateId) => templateStore.deleteTemplate(templateId));
}

module.exports = {
  registerTemplateIpc,
};
