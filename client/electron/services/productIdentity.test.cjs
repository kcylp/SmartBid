const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const clientRoot = path.resolve(__dirname, '../..');

function read(relativePath) {
  return fs.readFileSync(path.join(clientRoot, relativePath), 'utf8');
}

test('product identity uses the full company name and the kcylp release channel', () => {
  const packageJson = JSON.parse(read('package.json'));
  const updateService = read('electron/services/updateService.cjs');
  const sourceText = [
    updateService,
    read('src/components/Sidebar.tsx'),
    read('src/features/settings/pages/SettingsPage.tsx'),
  ].join('\n');

  assert.equal(packageJson.author, 'kcylp');
  assert.match(packageJson.build.copyright, /中信重工开诚智能装备有限公司 自动化技术部/);
  assert.equal(packageJson.build.publish[0].owner, 'kcylp');
  assert.equal(packageJson.build.publish[0].repo, 'CITICHIC-Bid-Client');
  assert.match(updateService, /kcylp\/CITICHIC-Bid-Client/);
  assert.match(sourceText, /中信重工开诚智能装备有限公司/);
  assert.doesNotMatch(sourceText, /中信重工开诚智能自动化技术部/);
});

function readRuntimeSources(relativeDirectory) {
  const root = path.join(clientRoot, relativeDirectory);
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const relativePath = path.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) return readRuntimeSources(relativePath);
    if (!/\.(?:cjs|js|ts|tsx)$/.test(entry.name) || entry.name.endsWith('.test.cjs')) return [];
    return [read(relativePath)];
  });
}

test('project notices use the full legal company name', () => {
  const identityDocs = [
    read('../NOTICE'),
    read('../../../PROJECT_MEMORY.md'),
  ].join('\n');

  assert.match(identityDocs, /中信重工开诚智能装备有限公司/);
  assert.doesNotMatch(identityDocs, /中信重工开诚智能自动化技术部/);
  assert.doesNotMatch(identityDocs, /中信重工开诚智能 ·/);
});
test('runtime code contains no legacy remote notice or analytics service', () => {
  const runtimeSource = [
    ...readRuntimeSources('electron'),
    ...readRuntimeSources('src'),
  ].join('\n');

  assert.doesNotMatch(read('src/app/UpdateNotifier.tsx'), /fetchRemoteNotice|remoteNotice/);
  assert.doesNotMatch(read('src/features/settings/pages/SettingsPage.tsx'), /匿名埋点|上报到 Cloudflare/);
});
test('distribution configuration is Windows only', () => {
  const packageJson = JSON.parse(read('package.json'));

  assert.equal(packageJson.scripts['dist:mac'], undefined);
  assert.equal(packageJson.build.mac, undefined);
  assert.equal(packageJson.build.dmg, undefined);
  assert.deepEqual(packageJson.build.win.target.map((item) => item.target), ['nsis', 'zip']);
});
