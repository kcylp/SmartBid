const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { registerAppBoundaryIpc } = require('./appBoundaryIpc.cjs');
const { registerExportIpc, validateWordExportPayload } = require('./exportIpc.cjs');

const ipcTypesSource = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'shared', 'types', 'ipc.ts'), 'utf8');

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

test('Task events use a complete discriminated BackgroundTask union', () => {
  const taskTypes = [
    'bid-section-extraction', 'bid-analysis', 'outline-generation',
    'global-facts-generation', 'content-generation',
    'rejection-items-extraction', 'rejection-check-run', 'duplicate-analysis',
  ];
  assert.ok(ipcTypesSource.includes('export type BackgroundTaskType ='));
  assert.ok(ipcTypesSource.includes('task: BackgroundTask;'));
  assert.ok(!ipcTypesSource.includes('task: unknown;'));
  taskTypes.forEach((type) => assert.ok(ipcTypesSource.includes(`'${type}'`), 'missing task type: ' + type));
});
