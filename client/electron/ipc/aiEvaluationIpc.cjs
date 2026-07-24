const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerAiEvaluationIpc({ aiEvaluationService }) {
  ipcMain.handle(IPC_CHANNELS.AI_EVALUATION_PICK_DOCUMENT, () => aiEvaluationService.pickDocument());
  ipcMain.handle(IPC_CHANNELS.AI_EVALUATION_EVALUATE, (_event, payload) => aiEvaluationService.evaluate(payload || {}));
  ipcMain.handle(IPC_CHANNELS.AI_EVALUATION_DEFAULT_CRITERIA, () => aiEvaluationService.getDefaultCriteria());
}

module.exports = { registerAiEvaluationIpc };
