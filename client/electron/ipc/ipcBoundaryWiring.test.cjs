const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateWordExportPayload } = require('./exportIpc.cjs');

const indexSource = fs.readFileSync(path.join(__dirname, 'index.cjs'), 'utf8');
const exportSource = fs.readFileSync(path.join(__dirname, 'exportIpc.cjs'), 'utf8');
const ipcTypesSource = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'shared', 'types', 'ipc.ts'), 'utf8');

function sourceWindow(source, marker, length = 500) {
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, 'missing source marker: ' + marker);
  return source.slice(start, start + length);
}

test('open-external is wired through the shared URL boundary validator', () => {
  assert.ok(indexSource.includes("require('./ipcValidation.cjs')"));
  assert.ok(sourceWindow(indexSource, 'APP_OPEN_EXTERNAL').includes('validateArgsAsResult([assertSafeUrl]'));
  assert.ok(!indexSource.includes('function normalizeExternalUrl'));
});

test('Word export and file opening are wired through shared payload and path validators', () => {
  assert.ok(exportSource.includes('validateWordExportPayload'));
  assert.ok(sourceWindow(exportSource, 'EXPORT_WORD').includes('validateArgs([validateWordExportPayload]'));
  assert.ok(sourceWindow(exportSource, 'EXPORT_OPEN_FILE').includes('validateArgs([validateOpenFilePath]'));
  assert.ok(exportSource.includes('validateExportOpenPath'));
  assert.ok(exportSource.includes('getOpenFileAllowedRoots'));
});

test('Word export payload validation normalizes kind and enforces enum and size limits', () => {
  assert.equal(validateWordExportPayload({ outline: [] }).document_kind, 'technical');
  assert.equal(validateWordExportPayload({ document_kind: 'business', outline: [] }).document_kind, 'business');
  assert.throws(() => validateWordExportPayload({ document_kind: 'unknown', outline: [] }), /枚举/);
  assert.throws(() => validateWordExportPayload({ document_kind: 'technical', outline: ['x'.repeat(100 * 1024 * 1024)] }), /大小/);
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
