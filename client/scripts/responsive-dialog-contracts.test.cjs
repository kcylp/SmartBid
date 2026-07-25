const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const clientRoot = path.resolve(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(clientRoot, relativePath), 'utf8');
}

function cssRule(source, selector) {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = source.match(new RegExp(`${escapedSelector}\\s*\\{([\\s\\S]*?)\\}`));
  assert.ok(match, `Missing CSS rule: ${selector}`);
  return match[1];
}

test('global app dialog constrains height while keeping message scrollable and actions reachable', () => {
  const source = read('src/styles/shared-dialog.css');
  const dialogRule = cssRule(source, '.app-dialog');
  const messageRule = cssRule(source, '.app-dialog-message');
  const actionsRule = cssRule(source, '.app-dialog-actions');

  assert.match(dialogRule, /max-height:\s*min\([^;]+100vh[^;]+\)/);
  assert.match(dialogRule, /overflow:\s*hidden/);
  assert.match(messageRule, /min-height:\s*0/);
  assert.match(messageRule, /overflow:\s*auto/);
  assert.match(actionsRule, /flex:\s*0\s+0\s+auto/);
});
