const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { registerExportIpc, validateExportOpenPath } = require('./exportIpc.cjs');

test('export open-file accepts only local docx files inside approved roots', () => {
  const allowedRoot = path.join(os.tmpdir(), 'smartbid-approved-exports');
  const approved = path.join(allowedRoot, 'bid.docx');

  assert.equal(validateExportOpenPath(approved, { allowedRoots: [allowedRoot] }), path.resolve(approved));
  assert.throws(
    () => validateExportOpenPath(path.join(os.tmpdir(), 'outside', 'bid.docx'), { allowedRoots: [allowedRoot] }),
    /允许范围/,
  );
  assert.throws(
    () => validateExportOpenPath(path.join(allowedRoot, 'payload.exe'), { allowedRoots: [allowedRoot] }),
    /Word 文档/,
  );
  assert.throws(
    () => validateExportOpenPath(String.raw`\\server\share\bid.docx`, { allowedRoots: [allowedRoot] }),
    /网络共享/,
  );
});

test('export open-file handler uses the export service approved roots before shell.openPath', async () => {
  const handlers = new Map();
  const opened = [];
  const allowedRoot = path.join(os.tmpdir(), 'smartbid-session-exports');
  const exportService = {
    getOpenFileAllowedRoots: () => [allowedRoot],
    exportWord: async () => ({ success: true }),
  };
  registerExportIpc({
    exportService,
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    shell: { openPath: async (targetPath) => { opened.push(targetPath); return ''; } },
  });

  const handler = handlers.get('export:open-file');
  assert.equal(typeof handler, 'function');
  const approved = path.join(allowedRoot, 'bid.docx');
  assert.deepEqual(await handler({}, approved), { success: true });
  await assert.rejects(() => handler({}, path.join(os.tmpdir(), 'outside.docx')), /允许范围/);
  assert.deepEqual(opened, [path.resolve(approved)]);
});
