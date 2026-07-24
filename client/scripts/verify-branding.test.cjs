const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { scanBranding, verifyPackagingCompliance } = require('./verify-branding.cjs');

function createFixture() {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-branding-'));
  const clientRoot = path.join(repoRoot, 'client');
  fs.mkdirSync(clientRoot, { recursive: true });
  return { repoRoot, clientRoot };
}

function write(root, relativePath, content) {
  const target = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

test('reports forbidden branding with stable file, line and column diagnostics', (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.repoRoot, { recursive: true, force: true }));
  write(fixture.clientRoot, 'src/example.ts', 'const ok = true;\nconst label = "中信重工";\n');
  write(fixture.clientRoot, 'dist/app.js', 'console.log("自动化技术部");\n');
  write(fixture.clientRoot, 'assets/wechat-qr.jpg', Buffer.from([1, 2, 3]));
  write(fixture.clientRoot, 'electron/clean.cjs', 'module.exports = true;\n');
  write(fixture.clientRoot, 'package.json', '{}');

  const violations = scanBranding(fixture.clientRoot);
  assert.deepEqual(
    violations.map(({ relativePath, line, column, term }) => ({ relativePath, line, column, term })),
    [
      { relativePath: 'assets/wechat-qr.jpg', line: 1, column: 1, term: 'personal payment QR asset' },
      { relativePath: 'dist/app.js', line: 1, column: 14, term: '自动化技术部' },
      { relativePath: 'src/example.ts', line: 2, column: 16, term: '中信重工' },
    ],
  );
});

test('requires LICENSE and NOTICE to exist and be included as extra resources', (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.repoRoot, { recursive: true, force: true }));
  write(fixture.repoRoot, 'LICENSE', 'AGPL-3.0');
  write(fixture.repoRoot, 'NOTICE', 'attribution');

  const compliant = {
    build: {
      extraResources: [
        { from: '../LICENSE', to: 'LICENSE' },
        { from: '../NOTICE', to: 'NOTICE' },
      ],
    },
  };
  assert.deepEqual(verifyPackagingCompliance(fixture.clientRoot, compliant), []);

  const missingNotice = { build: { extraResources: [{ from: '../LICENSE', to: 'LICENSE' }] } };
  assert.match(verifyPackagingCompliance(fixture.clientRoot, missingNotice).join('\n'), /NOTICE.*extraResources/);
});

test('reports only the longest forbidden term when matches overlap', (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.repoRoot, { recursive: true, force: true }));
  write(fixture.clientRoot, 'src/company.ts', 'export const company = "中信重工开诚智能装备有限公司";\n');
  write(fixture.clientRoot, 'package.json', '{}');

  const violations = scanBranding(fixture.clientRoot);
  assert.deepEqual(violations.map(({ term }) => term), ['中信重工开诚智能装备有限公司']);
});
