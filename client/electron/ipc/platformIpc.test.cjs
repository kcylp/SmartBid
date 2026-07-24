const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const IPC_CHANNELS = require('../../shared/ipc-channels.json');

function loadRegisterPlatformIpc(handlers) {
  const originalLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'electron') {
      return { ipcMain: { handle(channel, handler) { handlers.set(channel, handler); } } };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[require.resolve('./platformIpc.cjs')];
    return require('./platformIpc.cjs').registerPlatformIpc;
  } finally {
    Module._load = originalLoad;
  }
}

test('brand IPC registers the standard API and preserves tenant compatibility aliases', async () => {
  const handlers = new Map();
  const calls = [];
  const registerPlatformIpc = loadRegisterPlatformIpc(handlers);
  const noop = new Proxy({}, { get: () => () => ({}) });
  const brandService = {
    getBrand(companyId) { calls.push(['get', companyId]); return { company_id: companyId }; },
    updateBrand(companyId, patch) { calls.push(['update', companyId, patch]); return patch; },
    resetBrand(companyId) { calls.push(['reset', companyId]); return { company_id: companyId }; },
    pickLogo(companyId) { calls.push(['pickLogo', companyId]); return { canceled: true }; },
    upsertBrand(companyId, patch) { calls.push(['legacyUpdate', companyId, patch]); return patch; },
    getDefaultBrand() { calls.push(['default']); return {}; },
  };

  registerPlatformIpc({ authService: noop, entitlementService: noop, brandService, userAdminService: noop });

  for (const key of ['BRAND_GET', 'BRAND_UPDATE', 'BRAND_RESET', 'BRAND_PICK_LOGO']) {
    assert.equal(typeof handlers.get(IPC_CHANNELS[key]), 'function', key + ' must be registered');
  }
  assert.equal(typeof handlers.get(IPC_CHANNELS.TENANT_GET_BRAND), 'function');
  assert.equal(typeof handlers.get(IPC_CHANNELS.TENANT_UPSERT_BRAND), 'function');

  await handlers.get(IPC_CHANNELS.BRAND_GET)({}, 'tenant-a');
  await handlers.get(IPC_CHANNELS.BRAND_UPDATE)({}, 'tenant-a', { full_name: '甲公司' });
  await handlers.get(IPC_CHANNELS.BRAND_RESET)({}, 'tenant-a');
  await handlers.get(IPC_CHANNELS.BRAND_PICK_LOGO)({}, 'tenant-a');

  assert.deepEqual(calls.slice(-4), [
    ['get', 'tenant-a'],
    ['update', 'tenant-a', { full_name: '甲公司' }],
    ['reset', 'tenant-a'],
    ['pickLogo', 'tenant-a'],
  ]);
});
