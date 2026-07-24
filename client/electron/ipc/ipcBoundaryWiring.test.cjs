const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const backgroundTaskTypeCatalog = require('../../shared/background-task-types.json');
const { registerAppBoundaryIpc } = require('./appBoundaryIpc.cjs');
const { registerExportIpc, validateWordExportPayload } = require('./exportIpc.cjs');
const { listTaskDefinitionTypes } = require('../services/taskService.cjs');


function captureHandlers() {
  const handlers = new Map();
  return {
    handlers,
    ipcMain: {
      handle(channel, handler) {
        handlers.set(channel, handler);
      },
    },
  };
}

test('open-external registers an executable URL boundary handler', async () => {
  const { handlers, ipcMain } = captureHandlers();
  const opened = [];
  registerAppBoundaryIpc({
    ipcMain,
    shell: {
      openExternal: async (url) => opened.push(url),
    },
    logger: { warn() {} },
  });

  const handler = handlers.get(IPC_CHANNELS.APP_OPEN_EXTERNAL);
  assert.equal(typeof handler, 'function');
  assert.deepEqual(await handler({}, 'file:///C:/Windows/System32/calc.exe'), {
    success: false,
    message: '外部链接打开失败',
  });
  assert.deepEqual(opened, []);
  assert.deepEqual(await handler({}, 'www.example.com'), { success: true });
  assert.deepEqual(opened, ['https://www.example.com/']);
});

test('Word export and file opening register executable payload and path boundaries', async () => {
  const { handlers, ipcMain } = captureHandlers();
  const exported = [];
  const opened = [];
  const allowedRoot = path.join(__dirname, 'approved-exports');
  registerExportIpc({
    ipcMain,
    exportService: {
      exportWord: async (payload) => { exported.push(payload); return { success: true }; },
      getOpenFileAllowedRoots: () => [allowedRoot],
    },
    shell: {
      openPath: async (targetPath) => { opened.push(targetPath); return ''; },
    },
  });

  const exportHandler = handlers.get(IPC_CHANNELS.EXPORT_WORD);
  const openHandler = handlers.get(IPC_CHANNELS.EXPORT_OPEN_FILE);
  assert.equal(typeof exportHandler, 'function');
  assert.equal(typeof openHandler, 'function');
  await assert.rejects(() => exportHandler({ sender: { send() {} } }, { document_kind: 'unknown', outline: [] }), /枚举/);
  assert.deepEqual(exported, []);
  await assert.rejects(() => openHandler({}, path.join(__dirname, 'outside.docx')), /允许范围/);
  assert.deepEqual(opened, []);
});

test('Word export payload validation normalizes kind and enforces enum and size limits', () => {
  assert.equal(validateWordExportPayload({ outline: [] }).document_kind, 'technical');
  assert.equal(validateWordExportPayload({ document_kind: 'business', outline: [] }).document_kind, 'business');
  assert.throws(() => validateWordExportPayload({ document_kind: 'unknown', outline: [] }), /枚举/);
  assert.throws(() => validateWordExportPayload({ document_kind: 'technical', outline: ['x'.repeat(100 * 1024 * 1024)] }), /大小/);
  assert.throws(() => validateWordExportPayload({ document_kind: 'technical', outline: [], preamble: 'x'.repeat(100 * 1024 * 1024) }), /大小/);
});

test('task service definitions match the shared background task catalog', () => {
  assert.deepEqual(listTaskDefinitionTypes().sort(), Object.keys(backgroundTaskTypeCatalog).sort());
});
