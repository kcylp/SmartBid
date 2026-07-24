const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const asar = require('@electron/asar');
const yaml = require('js-yaml');
const { scanFiles } = require('./verify-no-private-ai-config.cjs');

const REQUIRED_ZIP_PATHS = [
  'resources/app.asar',
  'resources/app-update.yml',
  'resources/opencode/win32-x64/opencode.exe',
  'resources/opencode-tools/win32-x64/bin/rg.exe',
  'resources/opencode-tools/win32-x64/bin/fd.exe',
  'resources/opencode-tools/win32-x64/bin/jq.exe',
  'resources/LICENSE',
  'resources/NOTICE',
];

function readArg(name, fallback = '') {
  const index = process.argv.indexOf(name);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  const inline = process.argv.find((item) => item.startsWith(name + '='));
  return inline ? inline.slice(name.length + 1) : fallback;
}

function sha512File(filePath) {
  return crypto.createHash('sha512').update(fs.readFileSync(filePath)).digest('base64');
}

function assertFile(filePath, description) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    throw new Error(description + ' is missing: ' + filePath);
  }
}

function renderArtifactName(packageJson, ext) {
  const build = packageJson.build && typeof packageJson.build === 'object' ? packageJson.build : {};
  const version = String(packageJson.version || '').trim();
  const productName = String(build.productName || packageJson.productName || '').trim();
  const packageName = String(packageJson.name || '').trim();
  const template = String(build.artifactName || '').trim()
    || (productName ? '${productName}-${version}-${os}-${arch}.${ext}' : '');
  if (!template) {
    throw new Error('package.json build.artifactName is missing and build.productName cannot provide a fallback');
  }

  const values = { version, os: 'win', arch: 'x64', ext, productName, name: packageName };
  const rendered = template.replace(/\$\{([^}]+)\}/g, (_match, key) => {
    if (!Object.prototype.hasOwnProperty.call(values, key)) {
      throw new Error('Unsupported build.artifactName variable: ' + key);
    }
    const value = values[key];
    if (!value) throw new Error('build.artifactName variable has no value: ' + key);
    return value;
  });
  if (/\$\{[^}]+\}/.test(rendered)) {
    throw new Error('build.artifactName contains an unresolved variable: ' + rendered);
  }
  if (!rendered || path.basename(rendered) !== rendered) {
    throw new Error('build.artifactName must render to a file name: ' + rendered);
  }
  return rendered;
}

function assertSingleMatchingAsset(releaseDir, matcher, description, expectedName) {
  const matches = fs.readdirSync(releaseDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && matcher.test(entry.name))
    .map((entry) => entry.name);
  if (matches.length !== 1 || matches[0] !== expectedName) {
    throw new Error(description + ' must be exactly ' + expectedName + '; found: ' + (matches.join(', ') || '(none)'));
  }
  return path.join(releaseDir, expectedName);
}

function normalizeZipEntry(entryName) {
  return entryName.replace(/\\/g, '/').replace(/^\.\//, '');
}

function assertSafeZipEntry(entryName) {
  const normalized = normalizeZipEntry(entryName);
  const segments = normalized.split('/');
  if (!normalized || normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized) || segments.includes('..')) {
    throw new Error('Unsafe ZIP entry path: ' + entryName);
  }
  return normalized;
}

function assertPortableZipContents(zipPath, extractRoot) {
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries();
  const entryNames = new Set();
  for (const entry of entries) entryNames.add(assertSafeZipEntry(entry.entryName));

  const topLevelExecutables = [...entryNames].filter((entryName) => !entryName.includes('/') && /\.exe$/i.test(entryName));
  if (topLevelExecutables.length !== 1) {
    throw new Error('Portable ZIP must contain exactly one top-level EXE; found: ' + (topLevelExecutables.join(', ') || '(none)'));
  }
  for (const requiredPath of REQUIRED_ZIP_PATHS) {
    if (!entryNames.has(requiredPath)) throw new Error('Portable ZIP is missing ' + requiredPath);
  }

  zip.extractAllTo(extractRoot, true);
  return {
    topLevelExecutable: topLevelExecutables[0],
    asarPath: path.join(extractRoot, 'resources', 'app.asar'),
  };
}

function assertNoPrivateConfiguration(zipExtractRoot, asarPath, asarExtractRoot) {
  asar.extractAll(asarPath, asarExtractRoot);
  // Dependencies are installed from the lockfile; inspect application-owned files for secrets.
  const findings = scanFiles([zipExtractRoot, asarExtractRoot], {
    skippedDirectories: new Set(['node_modules']),
  });
  if (findings.length === 0) return;
  const summary = findings.map((finding) => finding.rule + ': ' + finding.file).join('\n');
  throw new Error('Packaged private configuration check failed:\n' + summary);
}

function validateLatestManifest(latestPath, expected) {
  const manifest = yaml.load(fs.readFileSync(latestPath, 'utf8'));
  if (!manifest || typeof manifest !== 'object') throw new Error('latest.yml must contain a YAML object');
  if (manifest.version !== expected.version) {
    throw new Error('latest.yml version must be ' + expected.version + '; found: ' + String(manifest.version));
  }
  if (manifest.path !== expected.installerName) {
    throw new Error('latest.yml path must be ' + expected.installerName + '; found: ' + String(manifest.path));
  }
  if (manifest.sha512 !== expected.sha512) {
    throw new Error('latest.yml SHA-512 must match the installer');
  }

  if (!Array.isArray(manifest.files) || manifest.files.length !== 1) {
    throw new Error('latest.yml files must contain exactly one NSIS installer entry');
  }
  const file = manifest.files[0];
  if (!file || file.url !== expected.installerName) {
    throw new Error('latest.yml files[0].url must be ' + expected.installerName);
  }
  if (Number(file.size) !== expected.size) {
    throw new Error('latest.yml files[0].size must match the installer size ' + expected.size);
  }
  if (file.sha512 !== expected.sha512) {
    throw new Error('latest.yml files[0].SHA-512 must match the installer');
  }
}

function verifyWindowsReleaseAssets(options = {}) {
  const releaseDir = path.resolve(options.releaseDir || 'release');
  const packageJsonPath = path.resolve(options.packageJsonPath || path.join(__dirname, '..', 'package.json'));
  const tagName = String(options.tagName || '').trim();
  assertFile(packageJsonPath, 'package.json');
  if (!fs.existsSync(releaseDir) || !fs.statSync(releaseDir).isDirectory()) {
    throw new Error('Release directory is missing: ' + releaseDir);
  }

  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const version = String(packageJson.version || '').trim();
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error('package.json contains an invalid version: ' + version);
  }
  if (tagName !== 'v' + version) {
    throw new Error('Release tag must exactly match package version: expected v' + version + ', found ' + (tagName || '(empty)'));
  }

  const installerName = renderArtifactName(packageJson, 'exe');
  const zipName = renderArtifactName(packageJson, 'zip');
  const blockmapName = installerName + '.blockmap';
  const installerPath = assertSingleMatchingAsset(releaseDir, /-win-x64\.exe$/i, 'Windows NSIS installer', installerName);
  const zipPath = assertSingleMatchingAsset(releaseDir, /-win-x64\.zip$/i, 'Windows portable ZIP', zipName);
  const blockmapPath = assertSingleMatchingAsset(releaseDir, /-win-x64\.exe\.blockmap$/i, 'Windows installer blockmap', blockmapName);
  const latestPath = path.join(releaseDir, 'latest.yml');
  assertFile(latestPath, 'latest.yml');

  const installerSize = fs.statSync(installerPath).size;
  const installerSha512 = sha512File(installerPath);
  validateLatestManifest(latestPath, {
    version,
    installerName,
    size: installerSize,
    sha512: installerSha512,
  });

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-windows-release-'));
  try {
    const zipExtractRoot = path.join(tempRoot, 'zip');
    const asarExtractRoot = path.join(tempRoot, 'asar');
    fs.mkdirSync(zipExtractRoot, { recursive: true });
    fs.mkdirSync(asarExtractRoot, { recursive: true });
    const portable = assertPortableZipContents(zipPath, zipExtractRoot);
    assertNoPrivateConfiguration(zipExtractRoot, portable.asarPath, asarExtractRoot);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }

  return {
    version,
    tagName,
    installerPath,
    zipPath,
    blockmapPath,
    latestPath,
    installerSize,
    installerSha512,
  };
}

function main() {
  const result = verifyWindowsReleaseAssets({
    releaseDir: readArg('--release', 'release'),
    packageJsonPath: readArg('--package', path.join(__dirname, '..', 'package.json')),
    tagName: readArg('--tag'),
  });
  console.log('Windows release assets verified: ' + path.basename(result.installerPath) + ', ' + path.basename(result.zipPath));
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error && (error.stack || error.message) || String(error));
    process.exit(1);
  }
}

module.exports = { verifyWindowsReleaseAssets };
