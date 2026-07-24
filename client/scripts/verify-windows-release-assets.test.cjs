const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const asar = require('@electron/asar');
const yaml = require('js-yaml');

const VERIFIER_PATH = path.join(__dirname, 'verify-windows-release-assets.cjs');
const DEFAULT_ARTIFACT_NAME = 'SmartBid-${version}-${os}-${arch}.${ext}';

function loadVerifier() {
  assert.ok(fs.existsSync(VERIFIER_PATH), 'Windows release verifier must exist');
  return require(VERIFIER_PATH).verifyWindowsReleaseAssets;
}

async function createFixture(t, options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-release-assets-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const releaseDir = path.join(root, 'release');
  const asarSource = path.join(root, 'asar-source');
  fs.mkdirSync(releaseDir, { recursive: true });
  fs.mkdirSync(asarSource, { recursive: true });

  const packageVersion = options.packageVersion || '1.0.2';
  const productName = options.productName || 'SmartBid';
  const artifactName = options.artifactName === undefined ? DEFAULT_ARTIFACT_NAME : options.artifactName;
  const fixtureTemplate = options.fixtureTemplate || artifactName || '${productName}-${version}-${os}-${arch}.${ext}';
  const renderFixtureName = (ext) => fixtureTemplate
    .replace(/\$\{version\}/g, packageVersion)
    .replace(/\$\{os\}/g, 'win')
    .replace(/\$\{arch\}/g, 'x64')
    .replace(/\$\{ext\}/g, ext)
    .replace(/\$\{productName\}/g, productName);
  const installerName = renderFixtureName('exe');
  const zipName = renderFixtureName('zip');
  const installerBytes = Buffer.from(options.installerContent || 'test NSIS installer bytes');
  const installerPath = path.join(releaseDir, installerName);
  fs.writeFileSync(installerPath, installerBytes);
  fs.writeFileSync(path.join(releaseDir, installerName + '.blockmap'), 'blockmap');

  const asarFiles = {
    'package.json': JSON.stringify({ name: 'citichic-bid-client', version: packageVersion }),
    'dist/index.js': 'console.log("safe packaged application");',
    ...(options.asarFiles || {}),
  };
  for (const [relativePath, content] of Object.entries(asarFiles)) {
    const target = path.join(asarSource, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }

  const asarPath = path.join(root, 'app.asar');
  await asar.createPackage(asarSource, asarPath);

  const zipEntries = {
    'SmartBid.exe': Buffer.from('portable executable'),
    'resources/app.asar': fs.readFileSync(asarPath),
    'resources/app-update.yml': Buffer.from('provider: github\nowner: kcylp\nrepo: CITICHIC-Bid-Client\n'),
    'resources/opencode/win32-x64/opencode.exe': Buffer.from('opencode'),
    'resources/opencode-tools/win32-x64/bin/rg.exe': Buffer.from('rg'),
    'resources/opencode-tools/win32-x64/bin/fd.exe': Buffer.from('fd'),
    'resources/opencode-tools/win32-x64/bin/jq.exe': Buffer.from('jq'),
    'resources/LICENSE': Buffer.from('license text'),
    'resources/NOTICE': Buffer.from('notice text'),
    ...(options.zipEntries || {}),
  };
  for (const omitted of options.omitZipEntries || []) delete zipEntries[omitted];

  const zip = new AdmZip();
  for (const [entryName, content] of Object.entries(zipEntries)) zip.addFile(entryName, content);
  zip.writeZip(path.join(releaseDir, zipName));

  const actualSha512 = crypto.createHash('sha512').update(installerBytes).digest('base64');
  const latest = {
    version: options.manifestVersion || packageVersion,
    files: [{
      url: options.manifestPath || installerName,
      sha512: options.manifestSha512 || actualSha512,
      size: options.manifestSize ?? installerBytes.length,
    }],
    path: options.manifestPath || installerName,
    sha512: options.manifestSha512 || actualSha512,
    releaseDate: '2026-07-23T00:00:00.000Z',
  };
  fs.writeFileSync(path.join(releaseDir, 'latest.yml'), yaml.dump(latest), 'utf8');

  const packageJsonPath = path.join(root, 'package.json');
  fs.writeFileSync(packageJsonPath, JSON.stringify({
    version: packageVersion,
    build: {
      productName,
      ...(artifactName ? { artifactName } : {}),
    },
  }), 'utf8');
  return { releaseDir, packageJsonPath, installerName, zipName, packageVersion };
}

test('accepts a complete Windows x64 release and validates its manifest', async (t) => {
  const fixture = await createFixture(t);
  const verifyWindowsReleaseAssets = loadVerifier();
  const result = verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  });

  assert.equal(result.version, fixture.packageVersion);
  assert.equal(path.basename(result.installerPath), fixture.installerName);
  assert.equal(path.basename(result.zipPath), fixture.zipName);
});

test('derives Windows assets from build.artifactName', async (t) => {
  const fixture = await createFixture(t, { packageVersion: '1.1.0' });
  const verifyWindowsReleaseAssets = loadVerifier();
  const result = verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  });

  assert.equal(path.basename(result.installerPath), 'SmartBid-1.1.0-win-x64.exe');
  assert.equal(path.basename(result.zipPath), 'SmartBid-1.1.0-win-x64.zip');
});

test('accepts current assets when preserved historical release files coexist', async (t) => {
  const fixture = await createFixture(t, { packageVersion: '1.1.0' });
  fs.writeFileSync(path.join(fixture.releaseDir, 'CITICHIC-Bid-1.0.2-win-x64.exe'), 'historical installer');
  fs.writeFileSync(path.join(fixture.releaseDir, 'CITICHIC-Bid-1.0.2-win-x64.exe.blockmap'), 'historical blockmap');
  fs.writeFileSync(path.join(fixture.releaseDir, 'CITICHIC-Bid-1.0.2-win-x64.zip'), 'historical portable archive');

  const verifyWindowsReleaseAssets = loadVerifier();
  const result = verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  });

  assert.equal(path.basename(result.installerPath), fixture.installerName);
  assert.equal(path.basename(result.zipPath), fixture.zipName);
});

test('falls back to build.productName when artifactName is absent', async (t) => {
  const fixture = await createFixture(t, { artifactName: '' });
  const verifyWindowsReleaseAssets = loadVerifier();
  const result = verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  });

  assert.equal(path.basename(result.installerPath), 'SmartBid-1.0.2-win-x64.exe');
  assert.equal(path.basename(result.zipPath), 'SmartBid-1.0.2-win-x64.zip');
});

const requiredReleaseAssets = [
  { name: (fixture) => fixture.installerName, error: /NSIS installer/i },
  { name: (fixture) => fixture.zipName, error: /portable ZIP/i },
  { name: (fixture) => fixture.installerName + '.blockmap', error: /blockmap/i },
  { name: () => 'latest.yml', error: /latest\.yml/i },
];

for (const asset of requiredReleaseAssets) {
  test('rejects a release missing required asset ' + asset.error.source, async (t) => {
    const fixture = await createFixture(t);
    const missingName = asset.name(fixture);
    fs.rmSync(path.join(fixture.releaseDir, missingName));
    const verifyWindowsReleaseAssets = loadVerifier();
    assert.throws(() => verifyWindowsReleaseAssets({
      releaseDir: fixture.releaseDir,
      packageJsonPath: fixture.packageJsonPath,
      tagName: 'v' + fixture.packageVersion,
    }), asset.error);
  });
}

const requiredZipEntries = [
  'SmartBid.exe',
  'resources/app.asar',
  'resources/app-update.yml',
  'resources/opencode/win32-x64/opencode.exe',
  'resources/opencode-tools/win32-x64/bin/rg.exe',
  'resources/opencode-tools/win32-x64/bin/fd.exe',
  'resources/opencode-tools/win32-x64/bin/jq.exe',
  'resources/LICENSE',
  'resources/NOTICE',
];

for (const requiredEntry of requiredZipEntries) {
  test('rejects a portable ZIP missing ' + requiredEntry, async (t) => {
    const fixture = await createFixture(t, { omitZipEntries: [requiredEntry] });
    const verifyWindowsReleaseAssets = loadVerifier();
    const escapedEntry = requiredEntry.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const expectedError = requiredEntry.endsWith('.exe') && !requiredEntry.includes('/')
      ? /top-level EXE/i
      : new RegExp(escapedEntry, 'i');
    assert.throws(() => verifyWindowsReleaseAssets({
      releaseDir: fixture.releaseDir,
      packageJsonPath: fixture.packageJsonPath,
      tagName: 'v' + fixture.packageVersion,
    }), expectedError);
  });
}
test('rejects a common environment file name inside the ASAR', async (t) => {
  const fixture = await createFixture(t, { asarFiles: { '.env.production': '' } });
  const verifyWindowsReleaseAssets = loadVerifier();
  assert.throws(() => verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  }), /environment-file/i);
});

test('rejects a literal API key in expanded ASAR text', async (t) => {
  const fixture = await createFixture(t, {
    asarFiles: { 'dist/private.json': JSON.stringify({ api_key: 'sk-live-secret-value-12345678901234567890' }) },
  });
  const verifyWindowsReleaseAssets = loadVerifier();
  assert.throws(() => verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  }), /literal-api-secret/i);
});

test('scans text under scripts directories inside the expanded ASAR', async (t) => {
  const fixture = await createFixture(t, {
    asarFiles: { 'scripts/private.cjs': 'const apiKey = "sk-packaged-script-secret-12345678901234567890";' },
  });
  const verifyWindowsReleaseAssets = loadVerifier();
  assert.throws(() => verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  }), /literal-api-secret/i);
});

test('scans packaged files even when their names look like tests', async (t) => {
  const fixture = await createFixture(t, {
    asarFiles: { 'dist/private.test.cjs': 'const apiKey = "sk-packaged-test-secret-12345678901234567890";' },
  });
  const verifyWindowsReleaseAssets = loadVerifier();
  assert.throws(() => verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  }), /literal-api-secret/i);
});

test('rejects a CC Switch local path in expanded ZIP text', async (t) => {
  const fixture = await createFixture(t, {
    zipEntries: { 'resources/config.txt': Buffer.from('C:\\Users\\someone\\.cc-switch\\settings.json') },
  });
  const verifyWindowsReleaseAssets = loadVerifier();
  assert.throws(() => verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  }), /cc-switch-local-data/i);
});

test('rejects latest.yml with a version different from the tag and package', async (t) => {
  const fixture = await createFixture(t, { manifestVersion: '9.9.9' });
  const verifyWindowsReleaseAssets = loadVerifier();
  assert.throws(() => verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  }), /latest\.yml version/i);
});

test('rejects latest.yml that points to a different installer', async (t) => {
  const fixture = await createFixture(t, { manifestPath: 'wrong-installer.exe' });
  const verifyWindowsReleaseAssets = loadVerifier();
  assert.throws(() => verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  }), /latest\.yml path/i);
});

test('rejects latest.yml with an incorrect installer size', async (t) => {
  const fixture = await createFixture(t, { manifestSize: 1 });
  const verifyWindowsReleaseAssets = loadVerifier();
  assert.throws(() => verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  }), /size/i);
});

test('rejects latest.yml with an incorrect installer SHA-512', async (t) => {
  const fixture = await createFixture(t, { manifestSha512: Buffer.alloc(64, 1).toString('base64') });
  const verifyWindowsReleaseAssets = loadVerifier();
  assert.throws(() => verifyWindowsReleaseAssets({
    releaseDir: fixture.releaseDir,
    packageJsonPath: fixture.packageJsonPath,
    tagName: 'v' + fixture.packageVersion,
  }), /SHA-512/i);
});
