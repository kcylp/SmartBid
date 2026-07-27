const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { _internals } = require('./knowledgeBaseService.cjs');

const { removePathSafely } = _internals;

function isReadOnly(filePath) {
  const st = fs.statSync(filePath);
  return (st.mode & 0o200) === 0;
}

function setReadOnly(filePath) {
  execFileSync('attrib', ['+R', filePath]);
}

test('removePathSafely deletes a single ReadOnly file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rmsafe-file-'));
  const file = path.join(dir, 'source.pdf');
  fs.writeFileSync(file, 'content');
  setReadOnly(file);
  assert.equal(isReadOnly(file), true, 'precondition: file should be ReadOnly');
  // removePathSafely on the file directly
  assert.doesNotThrow(() => removePathSafely(file));
  assert.equal(fs.existsSync(file), false, 'file should be deleted');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('removePathSafely deletes a directory tree containing ReadOnly files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rmsafe-tree-'));
  // build: root/sub/readonly.pdf + root/readonly.txt + root/readwrite.txt
  const sub = path.join(root, 'sub');
  fs.mkdirSync(sub, { recursive: true });
  const roPdf = path.join(sub, 'source.pdf');
  const roTxt = path.join(root, 'readonly.txt');
  const rwTxt = path.join(root, 'readwrite.txt');
  fs.writeFileSync(roPdf, 'pdf');
  fs.writeFileSync(roTxt, 'ro');
  fs.writeFileSync(rwTxt, 'rw');
  setReadOnly(roPdf);
  setReadOnly(roTxt);
  assert.equal(isReadOnly(roPdf), true);
  assert.equal(isReadOnly(roTxt), true);
  // removePathSafely clears ReadOnly recursively then deletes
  assert.doesNotThrow(() => removePathSafely(root));
  assert.equal(fs.existsSync(root), false, 'entire tree should be deleted');
});

test('removePathSafely does not throw when target does not exist', () => {
  const ghost = path.join(os.tmpdir(), 'rmsafe-ghost-' + Date.now());
  assert.equal(fs.existsSync(ghost), false);
  // force:true semantics: missing path is fine
  assert.doesNotThrow(() => removePathSafely(ghost));
});
