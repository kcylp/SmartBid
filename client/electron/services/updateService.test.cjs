const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

function loadFreshUpdateService() {
  const modulePath = require.resolve('./updateService.cjs');
  delete require.cache[modulePath];
  return require(modulePath);
}

test('Windows update check uses electron-updater without requiring GitHub REST metadata', async () => {
  const { checkAndDownloadUpdate } = loadFreshUpdateService();
  const updater = new EventEmitter();
  let checkCalls = 0;
  let downloadCalls = 0;

  updater.setFeedURL = () => {};
  updater.checkForUpdates = async () => {
    checkCalls += 1;
    return { updateInfo: { version: '1.0.3' } };
  };
  updater.downloadUpdate = async () => {
    downloadCalls += 1;
    updater.emit('update-downloaded', { version: '1.0.3' });
    return [];
  };

  const result = await checkAndDownloadUpdate({
    app: { isPackaged: true, getVersion: () => '1.0.2' },
    autoUpdater: updater,
  });

  assert.equal(checkCalls, 1);
  assert.equal(downloadCalls, 1);
  assert.deepEqual(result, {
    enabled: true,
    updateAvailable: true,
    version: '1.0.3',
    downloaded: true,
    channel: 'github',
  });
});

test('Windows update check does not download when electron-updater reports current version', async () => {
  const { checkAndDownloadUpdate } = loadFreshUpdateService();
  const updater = new EventEmitter();
  let downloadCalls = 0;

  updater.setFeedURL = () => {};
  updater.checkForUpdates = async () => ({ updateInfo: { version: '1.0.2' } });
  updater.downloadUpdate = async () => {
    downloadCalls += 1;
    return [];
  };

  const result = await checkAndDownloadUpdate({
    app: { isPackaged: true, getVersion: () => '1.0.2' },
    autoUpdater: updater,
  });

  assert.equal(downloadCalls, 0);
  assert.deepEqual(result, { enabled: true, updateAvailable: false, channel: 'github' });
});

test('packaged Windows startup configures the provided electron-updater instance', () => {
  const { setupAutoUpdate } = loadFreshUpdateService();
  const updater = new EventEmitter();
  let feedOptions = null;

  updater.setFeedURL = (options) => {
    feedOptions = options;
  };

  assert.doesNotThrow(() => setupAutoUpdate({
    app: { isPackaged: true },
    mainWindow: { isDestroyed: () => false, setProgressBar() {} },
    autoUpdater: updater,
  }));
  assert.deepEqual(feedOptions, {
    provider: 'github',
    owner: 'kcylp',
    repo: 'CITICHIC-Bid-Client',
    releaseType: 'release',
  });
});
