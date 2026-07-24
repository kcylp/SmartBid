const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain, shell } = require('electron');
const { assertSafePath, assertMaxBytes, assertEnum, validateArgs } = require('./ipcValidation.cjs');

const MAX_WORD_EXPORT_BYTES = 100 * 1024 * 1024;

function validateWordExportPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Word 导出参数必须是对象');
  }

  const documentKind = payload.document_kind ?? 'technical';
  assertEnum(documentKind, ['technical', 'business']);
  assertMaxBytes(payload.outline ?? [], MAX_WORD_EXPORT_BYTES);
  return { ...payload, document_kind: documentKind };
}

function registerExportIpc({ exportService }) {
  ipcMain.handle(IPC_CHANNELS.EXPORT_WORD, validateArgs([validateWordExportPayload], async (event, payload) => {
    const requestId = payload.requestId || payload.request_id;
    const sendProgress = (progress) => {
      event.sender.send(IPC_CHANNELS.EXPORT_WORD_PROGRESS, { requestId, ...progress });
    };

    try {
      return await exportService.exportWord(payload, sendProgress);
    } catch (error) {
      sendProgress({
        phase: 'error',
        progress: 100,
        message: error.message || '导出 Word 失败',
      });
      throw error;
    }
  }));

  ipcMain.handle(IPC_CHANNELS.EXPORT_OPEN_FILE, validateArgs([assertSafePath], async (_event, targetPath) => {
    const errorMessage = await shell.openPath(targetPath);
    if (errorMessage) {
      throw new Error(`打开文件失败：${errorMessage}`);
    }

    return { success: true };
  }));
}

module.exports = {
  registerExportIpc,
  validateWordExportPayload,
};
