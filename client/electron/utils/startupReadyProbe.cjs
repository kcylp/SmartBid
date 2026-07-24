const fs = require('node:fs');
const path = require('node:path');

function resolveEnvironmentPath(value) {
  const raw = String(value || '').trim();
  return raw ? path.resolve(raw) : '';
}

function applySmokeUserDataOverride({ app, env = process.env }) {
  const userDataDir = resolveEnvironmentPath(env.SMARTBID_SMOKE_USER_DATA_DIR);
  if (!userDataDir) return false;
  app.setPath('userData', userDataDir);
  return true;
}

function writeJsonAtomic(filePath, payload, fsModule = fs) {
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fsModule.mkdirSync(path.dirname(filePath), { recursive: true });
  try {
    fsModule.writeFileSync(tempPath, JSON.stringify(payload), 'utf8');
    fsModule.renameSync(tempPath, filePath);
  } finally {
    try { fsModule.rmSync(tempPath, { force: true }); } catch {}
  }
}

function registerStartupReadyProbe({
  app,
  mainWindow,
  env = process.env,
  fsModule = fs,
  processId = process.pid,
  schedule = setImmediate,
}) {
  const readyFile = resolveEnvironmentPath(env.SMARTBID_SMOKE_READY_FILE);
  if (!readyFile) return false;

  mainWindow.webContents.once('did-finish-load', () => {
    try {
      writeJsonAtomic(readyFile, {
        event: 'did-finish-load',
        pid: processId,
        title: mainWindow.getTitle(),
        url: mainWindow.webContents.getURL(),
      }, fsModule);
    } catch (error) {
      console.error('[packaged-smoke] Failed to write startup-ready evidence.', error?.stack || error);
      schedule(() => app.exit(1));
      return;
    }

    if (env.SMARTBID_SMOKE_EXIT_AFTER_READY === '1') {
      schedule(() => app.quit());
    }
  });
  return true;
}

module.exports = {
  applySmokeUserDataOverride,
  registerStartupReadyProbe,
  writeJsonAtomic,
};
