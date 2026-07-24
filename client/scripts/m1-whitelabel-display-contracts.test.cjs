const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const clientRoot = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(clientRoot, relativePath), 'utf8');

test('preload keeps the legacy bridge and exposes the SmartBid alias to the same object', () => {
  const preload = read('electron/preload.cjs');
  const windowTypes = read('src/vite-env.d.ts');

  assert.match(preload, /appName:\s*'SmartBid'/);
  assert.match(preload, /exposeInMainWorld\('citichic', bridge\)/);
  assert.match(preload, /exposeInMainWorld\('smartbid', bridge\)/);
  assert.match(windowTypes, /smartbid\?:\s*CitichicBridge/);
});

test('startup and authentication surfaces use neutral runtime branding', () => {
  const sources = [
    read('electron/main.cjs'),
    read('electron/preload.cjs'),
    read('electron/services/licenseService.cjs'),
    read('src/features/platform/brandContext.tsx'),
    read('src/features/platform/pages/LoginPage.tsx'),
    read('src/features/platform/pages/InitWizardPage.tsx'),
    read('src/features/platform/pages/PlatformAdminPage.tsx'),
    read('src/components/Sidebar.tsx'),
    read('src/features/settings/components/AboutSettingsSection.tsx'),
    read('src/styles/tokens.css'),
  ].join('\n');

  assert.doesNotMatch(sources, /中信重工|开诚|自动化技术部|殷力鹏/);
  assert.match(read('src/features/platform/brandContext.tsx'), /SmartBid Workbench/);
  assert.match(read('src/features/platform/pages/LoginPage.tsx'), /getDefaultBrand/);
  assert.doesNotMatch(read('src/features/platform/pages/LoginPage.tsx'), /citic-logo/);
  assert.doesNotMatch(read('src/features/platform/pages/InitWizardPage.tsx'), /citic-logo/);
});

test('export callers carry the authenticated company identity into Word generation', () => {
  const business = read('src/features/bid-writing/components/DocumentWritingWorkbench.tsx');
  const technicalPage = read('src/features/technical-plan/pages/TechnicalPlanHome.tsx');
  const technical = read('src/features/technical-plan/services/technicalWordExportPayload.ts');
  const formatPreview = read('src/features/export-format/pages/ExportFormatPage.tsx');

  assert.match(business, /company_id:\s*session\.companyId/);
  assert.match(business, /bidderName:\s*brandDisplay\.fullName/);
  assert.match(business, /bidderWasEditedRef/);
  assert.match(technicalPage, /companyId:\s*session\.companyId/);
  assert.match(technicalPage, /bidder:\s*brandDisplay\.fullName/);
  assert.match(technicalPage, /bidderWasEditedRef/);
  assert.match(technical, /const companyId = input\.companyId\?\.trim\(\)/);
  assert.match(technical, /company_id:\s*companyId/);
  assert.match(formatPreview, /company_id:\s*session\.companyId/);
});
