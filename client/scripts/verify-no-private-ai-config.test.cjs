const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { scanFiles, createDefaultScanOptions } = require('./verify-no-private-ai-config.cjs');

function makeTempRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'private-ai-config-scan-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('default private AI config scan ignores non-packaged collaboration metadata', (t) => {
  const root = makeTempRoot(t);
  fs.mkdirSync(path.join(root, '.collab', 'logs'), { recursive: true });
  fs.writeFileSync(
    path.join(root, '.collab', 'logs', 'events.log'),
    'freeze report fixture api_key: "sk-collaborationfixture1234567890"',
    'utf8',
  );
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src', 'index.ts'), 'export const ok = true;\n', 'utf8');

  assert.deepEqual(scanFiles([root], createDefaultScanOptions()), []);
});

test('default private AI config scan still catches packaged source secrets', (t) => {
  const root = makeTempRoot(t);
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'src', 'secret.ts'),
    'export const apiKey = "sk-packagedsource1234567890";\n',
    'utf8',
  );

  const findings = scanFiles([root], createDefaultScanOptions());
  assert.equal(findings.length, 1);
  assert.match(findings[0].file, /secret\.ts$/);
  assert.equal(findings[0].rule, 'literal-api-secret');
});
