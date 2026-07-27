const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const clientRoot = path.resolve(__dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(clientRoot, 'package.json'), 'utf8'));

test('packaging includes the shared IPC catalog and exposes a packaged artifact smoke gate', () => {
  assert.ok(packageJson.build.files.includes('shared/**/*'));
  assert.equal(packageJson.scripts['test:packaged'], 'npm run build && npm run rebuild:electron && electron-builder --win dir && npm run smoke:packaged');
  assert.equal(packageJson.scripts['smoke:packaged'], 'electron scripts/packaged-artifact-smoke.cjs');
  assert.ok(fs.existsSync(path.join(clientRoot, 'scripts', 'packaged-artifact-smoke.cjs')));
  const smokeSource = fs.readFileSync(path.join(clientRoot, 'scripts', 'packaged-artifact-smoke.cjs'), 'utf8');
  assert.match(smokeSource, /process\.exit\(0\)/);
});

test('Windows packaging force-rebuilds native modules and smoke-tests the packaged app', () => {
  assert.equal(
    packageJson.scripts['dist:win'],
    'npm run generate-build-attestation && npm run build && npm run verify:no-private-ai-config && npm run verify:branding && npm run rebuild:electron && electron-builder --win && npm run smoke:packaged',
  );
  assert.equal(
    packageJson.scripts['test:packaged'],
    'npm run build && npm run rebuild:electron && electron-builder --win dir && npm run smoke:packaged',
  );

  const workflowPath = path.resolve(clientRoot, '..', '.github', 'workflows', 'release.yml');
  const workflowSource = fs.readFileSync(workflowPath, 'utf8');
  assert.match(workflowSource, /Build Windows EXE and ZIP[\s\S]*?npm run rebuild:electron[\s\S]*?electron-builder --win nsis zip/);
  assert.match(workflowSource, /Verify packaged runtime[\s\S]*?npm run smoke:packaged/);
});

test('@electron/rebuild is a direct development dependency', () => {
  assert.match(packageJson.devDependencies?.['@electron/rebuild'] || '', /^\^?4\./);
});

function listProductionCommonJsFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listProductionCommonJsFiles(fullPath);
    return entry.isFile() && entry.name.endsWith('.cjs') && !entry.name.endsWith('.test.cjs') ? [fullPath] : [];
  });
}

test('every production CommonJS strict directive remains in the directive prologue', () => {
  const offenders = listProductionCommonJsFiles(path.join(clientRoot, 'electron')).filter((file) => {
    const source = fs.readFileSync(file, 'utf8');
    return /^['"]use strict['"];/m.test(source) && !/^['"]use strict['"];/m.test(source.trimStart().split(/\r?\n/, 1)[0]);
  });
  assert.deepEqual(offenders, []);
});
