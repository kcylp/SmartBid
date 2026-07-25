const path = require('node:path');
const {
  getGeneratedImagesDir,
  getImageLibraryDir,
  getImportedImagesDir,
} = require('./paths.cjs');

function getAssetRoots(app) {
  return {
    'generated-images': getGeneratedImagesDir(app),
    'imported-images': getImportedImagesDir(app),
    'image-library': getImageLibraryDir(app),
    branding: path.join(app.getPath('userData'), 'branding'),
  };
}

function hasTraversalSegment(value) {
  const match = String(value || '').match(/^citichic-asset:\/\/[^/?#]+(?<path>[^?#]*)/i);
  if (!match) return true;

  let candidate = match.groups?.path || '';
  for (let pass = 0; pass < 3; pass += 1) {
    const segments = candidate.split(/[\\/]/);
    if (segments.some((segment) => segment === '.' || segment === '..')) {
      return true;
    }

    try {
      const decoded = decodeURIComponent(candidate);
      if (decoded === candidate) break;
      candidate = decoded;
    } catch {
      return true;
    }
  }

  return candidate.split(/[\\/]/).some((segment) => segment === '.' || segment === '..');
}

function resolveAssetPath(app, value) {
  if (!app?.getPath || hasTraversalSegment(value)) return null;

  let assetUrl;
  try {
    assetUrl = new URL(String(value));
  } catch {
    return null;
  }

  if (assetUrl.protocol !== 'citichic-asset:') return null;
  const rootDir = getAssetRoots(app)[assetUrl.hostname];
  if (!rootDir) return null;

  let relativePath;
  try {
    relativePath = decodeURIComponent(assetUrl.pathname.replace(/^\/+/, ''));
  } catch {
    return null;
  }
  if (!relativePath || relativePath.includes('\0')) return null;

  const baseDir = path.resolve(rootDir);
  const filePath = path.resolve(baseDir, relativePath);
  if (filePath === baseDir || !filePath.startsWith(`${baseDir}${path.sep}`)) {
    return null;
  }

  return filePath;
}

module.exports = {
  getAssetRoots,
  resolveAssetPath,
};
