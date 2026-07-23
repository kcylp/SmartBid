const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { scanFiles } = require('./verify-no-private-ai-config.cjs');

function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-secret-scan-'));
  for (const [relativePath, content] of Object.entries(files)) {
    const target = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf8');
  }
  return root;
}

test('accepts empty API configuration and public provider URLs', (t) => {
  const root = fixture({
    'config.cjs': "const config = { api_key: '', base_url: 'https://api.openai.com/v1' };",
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.deepEqual(scanFiles([root]), []);
});

test('accepts environment-variable secret references', (t) => {
  const root = fixture({
    'opencode.cjs': "const config = { apiKey: '{env:CITICHIC_OPENCODE_PROXY_TOKEN}' };",
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.deepEqual(scanFiles([root]), []);
});
test('blocks literal secrets and local CC Switch references', (t) => {
  const root = fixture({
    'secret.json': JSON.stringify({ api_key: 'sk-example-secret-value-1234567890' }),
    'path.txt': 'load from C:\\Users\\example\\.cc-switch\\settings.json',
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const findings = scanFiles([root]);
  assert.equal(findings.length, 2);
  assert.ok(findings.some((item) => item.rule === 'literal-api-secret'));
  assert.ok(findings.some((item) => item.rule === 'cc-switch-local-data'));
  assert.ok(findings.every((item) => !item.preview.includes('1234567890')));
});

test('blocks common environment file names even when empty', (t) => {
  const root = fixture({ '.env.production': '' });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const findings = scanFiles([root]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].rule, 'environment-file');
});

test('scans vendor text instead of excluding it from release safety checks', (t) => {
  const root = fixture({
    'vendor/opencode/private.json': JSON.stringify({ api_key: 'sk-vendor-secret-value-12345678901234567890' }),
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const findings = scanFiles([root]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].rule, 'literal-api-secret');
});
