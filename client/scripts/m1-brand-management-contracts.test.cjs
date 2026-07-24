const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('brand API is exposed through catalog, preload and renderer types', () => {
  const channels = JSON.parse(read('shared/ipc-channels.json'));
  const preload = read('electron/preload.cjs');
  const types = read('src/shared/types/ipc.ts');

  assert.equal(channels.BRAND_GET, 'brand:get');
  assert.equal(channels.BRAND_UPDATE, 'brand:update');
  assert.equal(channels.BRAND_RESET, 'brand:reset');
  assert.equal(channels.BRAND_PICK_LOGO, 'brand:pick-logo');
  assert.match(preload, /brand:\s*\{/);
  assert.match(preload, /get:\s*\(companyId\).*BRAND_GET/);
  assert.match(preload, /update:\s*\(companyId, patch\).*BRAND_UPDATE/);
  assert.match(preload, /reset:\s*\(companyId\).*BRAND_RESET/);
  assert.match(preload, /pickLogo:\s*\(companyId\).*BRAND_PICK_LOGO/);
  assert.match(types, /brand:\s*\{/);
  assert.match(types, /reset:\s*\(companyId\?: string\)/);
});

test('brand context exposes immediate refresh, update and reset actions', () => {
  const source = read('src/features/platform/brandContext.tsx');
  assert.match(source, /interface BrandContextValue/);
  assert.match(source, /refreshBrand/);
  assert.match(source, /updateBrand/);
  assert.match(source, /resetBrand/);
  assert.match(source, /window\.smartbid\?\.brand/);
});

test('initialization wizard and settings page share managed brand editing', () => {
  const wizard = read('src/features/platform/pages/InitWizardPage.tsx');
  const settings = read('src/features/settings/pages/SettingsPage.tsx');
  const editor = read('src/features/platform/components/BrandSettingsPanel.tsx');

  assert.match(wizard, /企业品牌/);
  assert.match(wizard, /brand.update/);
  assert.match(wizard, /BrandSettingsPanel/);
  assert.match(settings, /type SettingsTab = .*'brand'/);
  assert.match(settings, /{ id: 'brand', label: '品牌' }/);
  assert.match(settings, /BrandSettingsPanel/);
  assert.match(editor, /pickLogo/);
  assert.match(editor, /resetBrand/);
  assert.match(editor, /type="color"/);
  assert.match(editor, /品牌预览/);
});
