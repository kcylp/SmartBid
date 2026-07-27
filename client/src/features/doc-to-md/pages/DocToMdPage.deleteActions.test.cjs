const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('conversion history exposes per-record and selected-record delete actions', () => {
  const page = fs.readFileSync(path.join(__dirname, 'DocToMdPage.tsx'), 'utf8');
  const hook = fs.readFileSync(path.join(__dirname, '../hooks/useConversion.ts'), 'utf8');

  assert.match(page, /aria-label=\{`删除 \$\{record\.source_name\}`\}/);
  assert.match(page, /删除选中\{selectedCount \? ` \(\$\{selectedCount\}\)` : ''\}/);
  assert.match(page, /removeMany\(selectedIds\)/);
  assert.match(hook, /getBridge\(\)\.delete\(ids\)/);
});
