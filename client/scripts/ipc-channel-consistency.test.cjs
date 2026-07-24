const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..');
const channelsPath = path.join(clientRoot, 'shared', 'ipc-channels.json');
const preloadPath = path.join(clientRoot, 'electron', 'preload.cjs');

function walkCjs(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return walkCjs(target);
    return entry.isFile() && target.endsWith('.cjs') && !target.endsWith('.test.cjs') ? [target] : [];
  });
}

function keysMatching(source, expression) {
  return new Set([...source.matchAll(expression)].map((match) => match[1]));
}

function referencedKeys(source) {
  return keysMatching(source, /IPC_CHANNELS\.([A-Z0-9_]+)/g);
}

function union(...sets) {
  return new Set(sets.flatMap((set) => [...set]));
}

function assertSameSet(actual, expected, label) {
  assert.deepEqual([...actual].sort(), [...expected].sort(), label);
}

test('JSON, preload and main process use the exact same IPC channel catalog', () => {
  const channels = JSON.parse(fs.readFileSync(channelsPath, 'utf8'));
  const expectedKeys = new Set(Object.keys(channels));
  assert.ok(expectedKeys.size > 100, 'catalog must cover the existing client bridge, not a partial subset');
  assert.equal(new Set(Object.values(channels)).size, expectedKeys.size, 'channel values must be unique');

  const preload = fs.readFileSync(preloadPath, 'utf8');
  assert.match(preload, /require\('\.\.\/shared\/ipc-channels\.json'\)/);
  assertSameSet(referencedKeys(preload), expectedKeys, 'preload channel keys drifted from JSON');

  const mainFiles = walkCjs(path.join(clientRoot, 'electron')).filter((file) => file !== preloadPath);
  const mainSource = mainFiles.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
  assert.match(mainSource, /require\([^)]*shared[\\/]ipc-channels\.json[^)]*\)/);
  assertSameSet(referencedKeys(mainSource), expectedKeys, 'main-process channel keys drifted from JSON');

  const preloadInvokes = union(
    keysMatching(preload, /ipcRenderer\.invoke\(IPC_CHANNELS\.([A-Z0-9_]+)/g),
    keysMatching(preload, /invokeTechnicalPlan\(IPC_CHANNELS\.([A-Z0-9_]+)/g),
    keysMatching(preload, /invokeTechnicalTask\(IPC_CHANNELS\.([A-Z0-9_]+)/g),
  );
  const mainHandles = union(
    keysMatching(mainSource, /ipcMain\.handle\(IPC_CHANNELS\.([A-Z0-9_]+)/g),
    keysMatching(mainSource, /handleForProject\(IPC_CHANNELS\.([A-Z0-9_]+)/g),
  );
  assertSameSet(mainHandles, preloadInvokes, 'ipcMain.handle registrations drifted from preload invoke calls');

  const preloadSends = keysMatching(preload, /ipcRenderer\.send\(IPC_CHANNELS\.([A-Z0-9_]+)/g);
  const mainListeners = keysMatching(mainSource, /ipcMain\.on\(IPC_CHANNELS\.([A-Z0-9_]+)/g);
  assertSameSet(mainListeners, preloadSends, 'ipcMain.on registrations drifted from preload send calls');

  const preloadListeners = keysMatching(preload, /ipcRenderer\.on\(IPC_CHANNELS\.([A-Z0-9_]+)/g);
  const mainEmits = union(
    keysMatching(mainSource, /(?:event\.sender|webContents)\.send\(IPC_CHANNELS\.([A-Z0-9_]+)/g),
    keysMatching(mainSource, /sendToWebContents\([^,]+,\s*IPC_CHANNELS\.([A-Z0-9_]+)/g),
  );
  assertSameSet(mainEmits, preloadListeners, 'main event emissions drifted from preload listeners');

  const channelLiteral = /(['"])([a-z][a-z0-9-]*:[a-z0-9-]+)\1/g;
  const forbidden = new Set(Object.values(channels));
  assert.deepEqual([...preload.matchAll(channelLiteral)].map((match) => match[2]).filter((value) => forbidden.has(value)), [], 'preload contains hard-coded IPC channels');
  assert.deepEqual([...mainSource.matchAll(channelLiteral)].map((match) => match[2]).filter((value) => forbidden.has(value)), [], 'main process contains hard-coded IPC channels');
});
