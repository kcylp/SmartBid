const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(clientRoot, relativePath), 'utf8');

test('token stats window runs inside AppProviders', () => {
  const source = read('src/main.tsx');
  const providerStart = source.indexOf('<AppProviders>');
  const tokenStats = source.indexOf('<DeveloperTokenStatsWindow />');
  const providerEnd = source.indexOf('</AppProviders>');
  assert.ok(providerStart >= 0 && providerStart < tokenStats && tokenStats < providerEnd);
});

test('router has a recoverable error boundary and no null or duplicate routes', () => {
  const router = read('src/app/AppRouter.tsx');
  const boundary = read('src/shared/ui/RouteErrorBoundary.tsx');
  assert.match(router, /<RouteErrorBoundary[^>]*resetKey={activeSection}/);
  assert.match(router, /页面不存在/);
  assert.match(boundary, /重试/);
  assert.doesNotMatch(router, /case 'developer-test':\s*return null/);
  assert.doesNotMatch(router, /case 'export-format':/);
});

test('visible developer menu entries all map to implemented routes', () => {
  const menu = read('src/app/menuConfig.ts');
  const router = read('src/app/AppRouter.tsx');
  const childIds = [...menu.matchAll(/id: '(developer-[^']+)'/g)].map((match) => match[1]).filter((id) => id !== 'developer-test');
  for (const id of childIds) assert.match(router, new RegExp(`case '${id}':`), `missing route for ${id}`);
  assert.doesNotMatch(menu, /developer-prompt-lab|developer-parser-sandbox|developer-export-preview/);
});

test('update source is fixed to GitHub and version is read from the runtime bridge', () => {
  const settings = read('src/features/settings/pages/SettingsPage.tsx');
  assert.doesNotMatch(settings, /normalizeUpdateChannel|updateChannelOptions|updateUpdateChannel/);
  assert.doesNotMatch(settings, /<select[\s\S]{0,400}update_channel/);
  assert.match(settings, /GitHub Release（固定渠道）/);
  assert.match(settings, /window\.citichic\?\.getVersion\(\)\.then\(setAppVersion\)/);
});

test('sidebar collapse state is persisted locally', () => {
  const sidebar = read('src/components/Sidebar.tsx');
  assert.match(sidebar, /SIDEBAR_COLLAPSED_STORAGE_KEY/);
  assert.match(sidebar, /localStorage.getItem/);
  assert.match(sidebar, /localStorage.setItem/);
});
