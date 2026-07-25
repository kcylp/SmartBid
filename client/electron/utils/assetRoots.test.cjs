const assert = require('node:assert/strict');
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
  assert.equal(resolveAssetPath(app, 'citichic-asset://generated-images/%2e%2e/secret.txt'), null);
  assert.equal(resolveAssetPath(app, 'citichic-asset://generated-images/'), null);
});
