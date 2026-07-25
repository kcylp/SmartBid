const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { getAssetRoots, resolveAssetPath } = require('./assetRoots.cjs');

function createApp(userDataDir = path.resolve('C:\\smartbid-test-user-data')) {
  return {
    getPath(name) {
      assert.equal(name, 'userData');
      return userDataDir;
    },
  };
}

test('asset roots expose exactly the four registered asset domains', () => {
  assert.deepEqual(
    Object.keys(getAssetRoots(createApp())).sort(),
    ['branding', 'generated-images', 'image-library', 'imported-images'],
  );
});

test('asset URL resolves inside its registered root', () => {
  const app = createApp();
  const result = resolveAssetPath(
    app,
    'citichic-asset://generated-images/technical-plan/projects/project-a/illustrations/rev/item.png',
  );

  assert.equal(
    result,
    path.resolve(
      'C:\\smartbid-test-user-data',
      'workspace',
      'generated-images',
      'technical-plan',
      'projects',
      'project-a',
      'illustrations',
      'rev',
      'item.png',
    ),
  );
});

test('asset URL rejects unknown domains and path traversal', () => {
  const app = createApp();

  assert.equal(resolveAssetPath(app, 'citichic-asset://unknown/file.png'), null);
  assert.equal(resolveAssetPath(app, 'citichic-asset://constructor/file.png'), null);
  assert.equal(resolveAssetPath(app, 'citichic-asset://toString/file.png'), null);
  assert.equal(resolveAssetPath(app, 'citichic-asset://__proto__/file.png'), null);
  assert.equal(resolveAssetPath(app, 'citichic-asset://generated-images/%2e%2e/secret.txt'), null);
  assert.equal(resolveAssetPath(app, 'citichic-asset://generated-images/'), null);
});

test('asset URL rejects files reached through a junction outside the registered root', (t) => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-asset-root-'));
  t.after(() => fs.rmSync(userDataDir, { recursive: true, force: true }));
  const generatedRoot = path.join(userDataDir, 'workspace', 'generated-images');
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-asset-outside-'));
  t.after(() => fs.rmSync(outsideDir, { recursive: true, force: true }));
  fs.mkdirSync(generatedRoot, { recursive: true });
  fs.writeFileSync(path.join(outsideDir, 'secret.txt'), 'outside');
  fs.symlinkSync(outsideDir, path.join(generatedRoot, 'escape'), process.platform === 'win32' ? 'junction' : 'dir');

  assert.equal(
    resolveAssetPath(createApp(userDataDir), 'citichic-asset://generated-images/escape/secret.txt'),
    null,
  );
});
