const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  assertNoFatalStartupOutput,
  assertReadyEvidence,
  removeSmokeDirectory,
  waitForChildExit,
  waitForReadyEvidence,
} = require('./packaged-startup-smoke.cjs');

const clientRoot = path.resolve(__dirname, '..');
const defaultUnpackedDir = path.join(clientRoot, 'release', 'win-unpacked');
const requestedPath = process.argv[2] ? path.resolve(process.argv[2]) : defaultUnpackedDir;
const archivePath = path.basename(requestedPath).toLowerCase() === 'app.asar'
  ? requestedPath
  : path.join(requestedPath, 'resources', 'app.asar');
const unpackedDir = path.dirname(path.dirname(archivePath));
const executablePath = path.join(unpackedDir, 'SmartBid.exe');
const catalogPath = path.join(archivePath, 'shared', 'ipc-channels.json');

function forceStopProcessTree(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
    return;
  }
  child.kill('SIGKILL');
}

async function run() {
  assert.equal(process.platform, 'win32', '打包程序启动冒烟仅支持 Windows');
  assert.ok(fs.existsSync(archivePath), '找不到打包产物 app.asar：' + archivePath);
  assert.ok(fs.existsSync(catalogPath), '打包产物缺少 shared/ipc-channels.json：' + catalogPath);
  assert.ok(fs.existsSync(executablePath), '找不到打包程序 SmartBid.exe：' + executablePath);

  const channels = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const channelValues = Object.values(channels);
  assert.ok(channelValues.length > 0, '打包产物中的 IPC 通道目录为空');
  assert.equal(new Set(channelValues).size, channelValues.length, '打包产物中的 IPC 通道存在重复值');

  const smokeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-packaged-smoke-'));
  const readyFile = path.join(smokeRoot, 'main-window-ready.json');
  const userDataDir = path.join(smokeRoot, 'user-data');
  fs.mkdirSync(userDataDir, { recursive: true });
  let child;
  let stderr = '';

  try {
    const env = { ...process.env };
    delete env.ELECTRON_RENDERER_URL;
    delete env.ELECTRON_RUN_AS_NODE;
    env.SMARTBID_SMOKE_USER_DATA_DIR = userDataDir;
    env.SMARTBID_SMOKE_READY_FILE = readyFile;
    env.SMARTBID_SMOKE_EXIT_AFTER_READY = '1';

    child = spawn(executablePath, [], {
      cwd: unpackedDir,
      env,
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: false,
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    const evidence = await waitForReadyEvidence({ child, readyFile });
    assertReadyEvidence(evidence);
    const exitCode = await waitForChildExit(child);
    assertNoFatalStartupOutput(stderr);
    assert.equal(exitCode, 0, '打包程序在主窗口 ready 后未正常退出');

    process.stdout.write(
      'Packaged startup smoke passed: ' + channelValues.length +
      ' IPC channels; main window ready at ' + evidence.url + '\n',
    );
  } finally {
    forceStopProcessTree(child);
    removeSmokeDirectory(smokeRoot);
  }
}

run().then(
  () => process.exit(0),
  (error) => {
    console.error('[packaged-smoke] ' + (error?.stack || error?.message || String(error)));
    process.exit(1);
  },
);
