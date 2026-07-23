const { ipcMain } = require('electron');

function registerAiEvaluationIpc({ aiEvaluationService }) {
  ipcMain.handle('ai-evaluation:pick-document', () => aiEvaluationService.pickDocument());
  ipcMain.handle('ai-evaluation:evaluate', (_event, payload) => aiEvaluationService.evaluate(payload || {}));
  ipcMain.handle('ai-evaluation:default-criteria', () => aiEvaluationService.getDefaultCriteria());
}

module.exports = { registerAiEvaluationIpc };
