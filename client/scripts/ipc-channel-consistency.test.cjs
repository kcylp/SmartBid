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

function walkRendererSources(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return walkRendererSources(target);
    return entry.isFile() && /\.(?:ts|tsx)$/.test(target) ? [target] : [];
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

function matchingKeys(source, expression) {
  return [...source.matchAll(expression)].map((match) => match[1]);
}

function findDuplicateValues(values) {
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  return [...counts.entries()].filter(([, count]) => count > 1).map(([value]) => value).sort();
}

function findDuplicateChannelKeys(source, expression) {
  return findDuplicateValues(matchingKeys(source, expression));
}

function findHardCodedChannelLiterals(source) {
  const callPattern = /(?:ipcRenderer\.(?:invoke|send|on)|ipcMain\.(?:handle|on)|(?:event\.sender|webContents)\.send)\(\s*['"]([a-z][a-z0-9-]*:[a-z0-9-]+)['"]/g;
  return [...new Set([...source.matchAll(callPattern)].map((match) => match[1]))].sort();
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
  const duplicateHandles = findDuplicateValues([
    ...matchingKeys(mainSource, /ipcMain\.handle\(IPC_CHANNELS\.([A-Z0-9_]+)/g),
    ...matchingKeys(mainSource, /handleForProject\(IPC_CHANNELS\.([A-Z0-9_]+)/g),
  ]);
  assert.deepEqual(duplicateHandles, [], 'main process registers an IPC handle more than once');

  const preloadSends = keysMatching(preload, /ipcRenderer\.send\(IPC_CHANNELS\.([A-Z0-9_]+)/g);
  const mainListeners = keysMatching(mainSource, /ipcMain\.on\(IPC_CHANNELS\.([A-Z0-9_]+)/g);
  assertSameSet(mainListeners, preloadSends, 'ipcMain.on registrations drifted from preload send calls');
  const duplicateListeners = mainFiles.flatMap((file) => {
    const source = fs.readFileSync(file, 'utf8');
    return findDuplicateChannelKeys(source, /ipcMain\.on\(IPC_CHANNELS\.([A-Z0-9_]+)/g)
      .filter((key) => !source.includes(`removeAllListeners(IPC_CHANNELS.${key})`));
  });
  assert.deepEqual([...new Set(duplicateListeners)].sort(), [], 'main process registers an IPC listener more than once without explicit lifecycle cleanup');

  const preloadListeners = keysMatching(preload, /ipcRenderer\.on\(IPC_CHANNELS\.([A-Z0-9_]+)/g);
  const mainEmits = union(
    keysMatching(mainSource, /(?:event\.sender|webContents)\.send\(IPC_CHANNELS\.([A-Z0-9_]+)/g),
    keysMatching(mainSource, /sendToWebContents\([^,]+,\s*IPC_CHANNELS\.([A-Z0-9_]+)/g),
  );
  assertSameSet(mainEmits, preloadListeners, 'main event emissions drifted from preload listeners');

  assert.deepEqual(findHardCodedChannelLiterals(preload), [], 'preload contains a hard-coded IPC channel outside the JSON catalog');
  assert.deepEqual(findHardCodedChannelLiterals(mainSource), [], 'main process contains a hard-coded IPC channel outside the JSON catalog');
});


test('detects catalog-external literals and duplicate registrations', () => {
  const rogueSource = "ipcRenderer.invoke('rogue:test'); ipcMain.handle(IPC_CHANNELS.CONFIG_LOAD, fn); ipcMain.handle(IPC_CHANNELS.CONFIG_LOAD, other);";
  assert.deepEqual(findHardCodedChannelLiterals(rogueSource), ['rogue:test']);
  assert.deepEqual(findDuplicateChannelKeys(rogueSource, /ipcMain\.handle\(IPC_CHANNELS\.([A-Z0-9_]+)/g), ['CONFIG_LOAD']);
});

test('renderer accesses IPC only through the preload bridge', () => {
  const rendererFiles = walkRendererSources(path.join(clientRoot, 'src'));
  const rawCatalogImports = rendererFiles.filter((file) => fs.readFileSync(file, 'utf8').includes('ipc-channels.json'));
  assert.deepEqual(rawCatalogImports, [], 'renderer must not import the raw IPC catalog');
});
