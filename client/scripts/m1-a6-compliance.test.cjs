const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('sidebar exposes neutral service support without payment or fixed company branding', () => {
  const sidebar = read('src/components/Sidebar.tsx');

  assert.match(sidebar, /服务与支持/);
  assert.match(sidebar, /useBrand\(\)/);
  assert.doesNotMatch(sidebar, /支持我们|微信收款码|wechat-qr|扫码支持|定制开发/);
  assert.doesNotMatch(sidebar, /citic-logo|logoUrl/);
});

test('about page presents runtime identity, compliance, update and privacy information', () => {
  const about = read('src/features/settings/components/AboutSettingsSection.tsx');

  assert.match(about, /useBrand\(\)/);
  assert.match(about, /getBrandDisplay\(brand\)/);
  assert.match(about, /版本信息/);
  assert.match(about, /LICENSE/);
  assert.match(about, /NOTICE/);
  assert.match(about, /第三方/);
  assert.match(about, /源码获取/);
  assert.match(about, /检查更新/);
  assert.match(about, /隐私/);
  assert.match(about, /致敬原开源开发者/);
  assert.match(about, /版本信息暂不可用/);
  assert.doesNotMatch(about, /appVersion \|\| '\.\.\.'/);
  assert.doesNotMatch(about, /citic-logo|citic-hq|定制开发者|定制开发：/);
});

test('commercial asset bundle contains no legacy company or personal payment artwork', () => {
  const entryHtml = read('index.html');
  const assets = fs.readdirSync(path.join(root, 'assets'));
  const forbiddenAssets = assets.filter((name) => /citic|wechat[-_. ]?qr|payment[-_. ]?qr|收款码/i.test(name));

  assert.match(entryHtml, /<title>SmartBid<\/title>/);
  assert.doesNotMatch(entryHtml, /中信重工|开诚|自动化技术部|殷力鹏/);
  assert.deepEqual(forbiddenAssets, []);
});


test('managed brand logos resolve through the hardened local asset protocol', async () => {
  const modulePath = path.join(root, 'src/features/platform/brandLogo.ts');
  assert.equal(fs.existsSync(modulePath), true, 'brandLogo.ts must centralize renderer-safe Logo URLs');
  const { toBrandLogoUrl } = await import(pathToFileURL(modulePath).href);

  assert.equal(
    toBrandLogoUrl('C:\\Users\\demo\\AppData\\Roaming\\SmartBid\\branding\\tenant-a\\logo.png'),
    'citichic-asset://branding/tenant-a/logo.png',
  );
  assert.equal(toBrandLogoUrl(''), '');
  assert.equal(toBrandLogoUrl('C:\\outside\\logo.png'), '');
  assert.equal(toBrandLogoUrl('citichic-asset://branding/platform/logo.png'), 'citichic-asset://branding/platform/logo.png');

  const assetRoots = read('electron/utils/assetRoots.cjs');
  assert.match(assetRoots, /branding:\s*path\.join\(app\.getPath\(['"]userData['"]\), ['"]branding['"]\)/);

  const main = read('electron/main.cjs');
  assert.match(main, /getAssetRoots\(app\)/);
  assert.match(main, /resolveAssetPath\(app,\s*request\.url\)/);
});
