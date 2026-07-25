const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { fitMainWindowToWorkArea } = require('../electron/windowSizing.cjs');

const root = path.resolve(__dirname, '..');

test('main window keeps preferred bounds when the work area is large enough', () => {
  assert.deepEqual(fitMainWindowToWorkArea({ width: 1920, height: 1080 }), {
    width: 1440,
    height: 920,
    minWidth: 1040,
    minHeight: 720,
  });
});

test('main window bounds and minimums stay inside a scaled Windows work area', () => {
  assert.deepEqual(fitMainWindowToWorkArea({ width: 1280, height: 680 }), {
    width: 1280,
    height: 680,
    minWidth: 1040,
    minHeight: 680,
  });
});

test('main process reads Electron DIP work area without changing renderer zoom', () => {
  const main = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8');

  assert.match(main, /\bscreen\b/);
  assert.match(main, /fitMainWindowToWorkArea\(screen\.getPrimaryDisplay\(\)\.workAreaSize\)/);
  assert.doesNotMatch(main, /zoomFactor|setZoomLevel|setZoomFactor/);
});
