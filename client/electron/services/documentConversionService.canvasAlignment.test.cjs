const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');

const {
  getPdfRenderCanvasInfo,
} = require('./documentConversionService.cjs');

test('PDF rendering uses the same @napi-rs/canvas instance that pdfjs-dist loads', () => {
  const info = getPdfRenderCanvasInfo();
  assert.ok(info && info.packagePath, 'getPdfRenderCanvasInfo() must expose the resolved canvas package.json path');

  const pdfjsRequire = createRequire(require.resolve('pdfjs-dist/package.json'));
  const pdfjsCanvasPackagePath = pdfjsRequire.resolve('@napi-rs/canvas/package.json');

  const serviceDir = path.dirname(info.packagePath);
  const pdfjsDir = path.dirname(pdfjsCanvasPackagePath);

  assert.equal(
    serviceDir,
    pdfjsDir,
    `Service canvas (${info.version} @ ${serviceDir}) must match pdfjs canvas (${pdfjsDir}). ` +
      'A version mismatch between the top-level @napi-rs/canvas and pdfjs-dist\'s nested copy crashes page.render() in Electron.',
  );
});
