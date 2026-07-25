const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const clientRoot = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(clientRoot, relativePath), 'utf8');

test('technical Word preflight closes the progress modal before asking for override confirmation', () => {
  const source = read('src/features/technical-plan/pages/TechnicalPlanHome.tsx');
  const blockedStart = source.indexOf('if (result?.blocked && result.preflight?.findings.length)');
  const confirmStart = source.indexOf('const approved = await confirm({', blockedStart);

  assert.notEqual(blockedStart, -1);
  assert.notEqual(confirmStart, -1);

  const beforeConfirm = source.slice(blockedStart, confirmStart);
  assert.match(beforeConfirm, /open:\s*false/);
  assert.match(beforeConfirm, /filePath:\s*undefined/);
});

test('technical Word dialog only reports completion when an exported file path exists', () => {
  const source = read('src/features/technical-plan/pages/TechnicalPlanHome.tsx');

  assert.match(source, /exportProgress\.filePath\s*\?\s*'导出完成'/);
  assert.match(source, /className="export-output-path"/);
  assert.match(source, /\{exportProgress\.filePath\}/);
  assert.match(source, /未生成 Word 文件/);
});

test('global confirmation dialog stays above standard feature modals', () => {
  const sharedDialogCss = read('src/styles/shared-dialog.css');
  const technicalCss = read('src/styles/feature-technical-plan.css');
  const overlayZ = Number(sharedDialogCss.match(/\.app-dialog-overlay\s*\{[\s\S]*?z-index:\s*(\d+)/)?.[1]);
  const dialogZ = Number(sharedDialogCss.match(/\.app-dialog\s*\{[\s\S]*?z-index:\s*(\d+)/)?.[1]);
  const progressZ = Number(technicalCss.match(/\.export-progress-card\s*\{[\s\S]*?z-index:\s*(\d+)/)?.[1]);

  assert.ok(Number.isFinite(overlayZ));
  assert.ok(Number.isFinite(dialogZ));
  assert.ok(Number.isFinite(progressZ));
  assert.ok(overlayZ > progressZ, `confirmation overlay z-index ${overlayZ} must exceed ${progressZ}`);
  assert.ok(dialogZ > overlayZ, `confirmation dialog z-index ${dialogZ} must exceed overlay ${overlayZ}`);
});
