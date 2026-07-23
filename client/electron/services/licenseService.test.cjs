const assert = require('node:assert/strict');
const test = require('node:test');

const { createLicenseService } = require('./licenseService.cjs');

test('license is permanent and local for every installation', async () => {
  const service = createLicenseService({
    app: {
      isPackaged: true,
      getVersion: () => '1.0.0',
      getPath: () => 'unused',
    },
    configStore: {
      load: () => ({}),
    },
  });

  const status = await service.getStatus();
  assert.equal(status.status, 'active');
  assert.equal(status.licenseStatus, 'active');
  assert.equal(status.plan, 'enterprise_permanent');
  assert.equal(status.activationMode, 'permanent_local');
  assert.equal(status.expiresAt, '');
  assert.equal(status.sourceTrusted, true);
  assert.equal(status.config.expirePopupEnabled, false);

  const refreshed = await service.refreshOnStartup();
  assert.deepEqual(refreshed, status);
});