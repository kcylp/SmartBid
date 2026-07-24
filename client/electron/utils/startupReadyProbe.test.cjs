const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const test = require('node:test');

const { applySmokeUserDataOverride, registerStartupReadyProbe } = require('./startupReadyProbe.cjs');

test('smoke startup overrides userData and writes did-finish-load evidence', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-ready-probe-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const readyFile = path.join(root, 'ready.json');
  const userDataDir = path.join(root, 'user-data');
  const webContents = new EventEmitter();
  webContents.getURL = () => 'file:///C:/SmartBid/resources/app.asar/dist/index.html';
  const mainWindow = { getTitle: () => 'SmartBid', webContents };
  const setPaths = [];
  let quitCalls = 0;
  const app = {
    setPath(name, value) { setPaths.push([name, value]); },
    quit() { quitCalls += 1; },
  };
  const env = {
    SMARTBID_SMOKE_USER_DATA_DIR: userDataDir,
    SMARTBID_SMOKE_READY_FILE: readyFile,
    SMARTBID_SMOKE_EXIT_AFTER_READY: '1',
  };

  assert.equal(applySmokeUserDataOverride({ app, env }), true);
  assert.deepEqual(setPaths, [['userData', path.resolve(userDataDir)]]);
  assert.equal(registerStartupReadyProbe({ app, mainWindow, env, processId: 4242 }), true);
  assert.equal(fs.existsSync(readyFile), false);

  webContents.emit('did-finish-load');
  await new Promise((resolve) => setImmediate(resolve));

  const evidence = JSON.parse(fs.readFileSync(readyFile, 'utf8'));
  assert.deepEqual(evidence, {
    event: 'did-finish-load',
    pid: 4242,
    title: 'SmartBid',
    url: 'file:///C:/SmartBid/resources/app.asar/dist/index.html',
  });
  assert.equal(quitCalls, 1);
});

test('startup probe remains inert without smoke environment variables', () => {
  const app = { setPath() { throw new Error('must not be called'); } };
  const webContents = new EventEmitter();
  const mainWindow = { webContents };

  assert.equal(applySmokeUserDataOverride({ app, env: {} }), false);
  assert.equal(registerStartupReadyProbe({ app, mainWindow, env: {} }), false);
  assert.equal(webContents.listenerCount('did-finish-load'), 0);
});
