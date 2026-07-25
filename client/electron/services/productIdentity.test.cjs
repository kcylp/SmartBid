const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const clientRoot = path.resolve(__dirname, '../..');

function read(relativePath) {
  return fs.readFileSync(path.join(clientRoot, relativePath), 'utf8');
}

test('build identity and all customer-facing update links use kcylp/SmartBid', () => {
  const packageJson = JSON.parse(read('package.json'));
  const attestation = JSON.parse(read('electron/resources/build-attestation.json'));
  const generator = read('scripts/generate-build-attestation.cjs');
  const updateService = read('electron/services/updateService.cjs');
  const licensePrompt = read('src/app/LicenseStatusPrompt.tsx');
  const aboutSettings = read('src/features/settings/components/AboutSettingsSection.tsx');

  assert.equal(packageJson.name, 'smartbid-client');
  assert.equal(packageJson.description, '智能投标工作台桌面客户端');
  assert.equal(packageJson.author, 'kcylp');
  assert.equal(packageJson.build.appId, 'com.smartbid.workbench');
  assert.equal(packageJson.build.productName, 'SmartBid');
  assert.equal(packageJson.build.copyright, 'Copyright © 2026 kcylp');
  assert.equal(packageJson.build.artifactName, 'SmartBid-${version}-${os}-${arch}.${ext}');
  assert.equal(packageJson.build.publish[0].owner, 'kcylp');
  assert.equal(packageJson.build.publish[0].repo, 'SmartBid');
  assert.match(updateService, /kcylp\/SmartBid/);
  assert.match(licensePrompt, /github\.com\/kcylp\/SmartBid/);
  assert.match(aboutSettings, /github\.com\/kcylp\/SmartBid/);

  const activeRepositorySources = [
    JSON.stringify(packageJson.build.publish),
    updateService,
    licensePrompt,
    aboutSettings,
  ].join('\\n');
  assert.doesNotMatch(activeRepositorySources, /CITICHIC-Bid-Client/);

  assert.equal(attestation.projectName, 'smartbid-client');
  assert.equal(attestation.appId, 'com.smartbid.workbench');
  assert.equal(attestation.productName, 'SmartBid');
  assert.match(generator, /packageJson\.name \|\| 'smartbid-client'/);
  assert.match(generator, /packageJson\.build\?\.appId \|\| 'com\.smartbid\.workbench'/);
  assert.match(generator, /packageJson\.build\?\.productName \|\| 'SmartBid'/);
  assert.match(generator, /SMARTBID_BUILD_ID/);
  assert.match(generator, /SMARTBID_BUILT_AT/);
  assert.match(generator, /SMARTBID_LICENSE_KEY_ID/);
  assert.match(generator, /SMARTBID_LICENSE_PRIVATE_KEY_JWK/);
  assert.match(generator, /SMARTBID_LICENSE_PUBLIC_KEY_JWK/);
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
  const workspaceMemoryPath = path.join(clientRoot, '../../../PROJECT_MEMORY.md');
  const identityDocs = [
    read('../NOTICE'),
    fs.existsSync(workspaceMemoryPath) ? fs.readFileSync(workspaceMemoryPath, 'utf8') : '',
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
