const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerAgentIpc({ agentService, mainWindow }) {
  ipcMain.handle(IPC_CHANNELS.AGENT_RUN, async (_event, payload) => agentService.runTask(payload));
  ipcMain.handle(IPC_CHANNELS.AGENT_SELF_CHECK, async () => agentService.selfCheck());
  ipcMain.handle(IPC_CHANNELS.AGENT_EXPORT_SELF_CHECK_REPORT, async (_event, payload) => agentService.exportSelfCheckReport(payload));
  ipcMain.handle(IPC_CHANNELS.AGENT_GET_STATUS, async () => agentService.getStatus());
  ipcMain.handle(IPC_CHANNELS.AGENT_RESTART, async (_event, reason) => agentService.restart(reason || 'manual'));

  agentService.onStatus?.((status) => {
    if (!mainWindow?.isDestroyed?.() && !mainWindow?.webContents?.isDestroyed?.()) {
      mainWindow.webContents.send(IPC_CHANNELS.AGENT_STATUS, status);
    }
  });
}

module.exports = {
  registerAgentIpc,
};
