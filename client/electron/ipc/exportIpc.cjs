const path = require('node:path');
const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain: electronIpcMain, shell: electronShell } = require('electron');
const { assertSafePath, assertMaxBytes, assertEnum, validateArgs } = require('./ipcValidation.cjs');

const MAX_WORD_EXPORT_BYTES = 100 * 1024 * 1024;

function validateWordExportPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Word 导出参数必须是对象');
  }

  const documentKind = payload.document_kind ?? 'technical';
  assertEnum(documentKind, ['technical', 'business']);
  const normalizedPayload = { ...payload, document_kind: documentKind };
  assertMaxBytes(normalizedPayload, MAX_WORD_EXPORT_BYTES);
  return normalizedPayload;
}

function validateExportOpenPath(value, options = {}) {
  const raw = String(value ?? '').trim();
  if (/^[\\/]{2}[^\\/]/.test(raw)) {
    throw new TypeError('不允许打开网络共享路径');
  }
  const allowedRoots = Array.isArray(options.allowedRoots) ? options.allowedRoots.filter(Boolean) : [];
  if (!allowedRoots.length) throw new TypeError('没有可用的导出目录');
  const resolved = assertSafePath(raw, { allowedRoots });
  if (path.extname(resolved).toLowerCase() !== '.docx') {
    throw new TypeError('只能打开已导出的 Word 文档');
  }
  return resolved;
}

function registerExportIpc({ exportService, ipcMain = electronIpcMain, shell = electronShell }) {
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

  const validateOpenFilePath = (targetPath) => validateExportOpenPath(targetPath, {
    allowedRoots: exportService.getOpenFileAllowedRoots?.() || [],
  });
  ipcMain.handle(IPC_CHANNELS.EXPORT_OPEN_FILE, validateArgs([validateOpenFilePath], async (_event, targetPath) => {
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
  validateExportOpenPath,
};
