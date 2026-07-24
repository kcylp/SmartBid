const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..');
const skippedDirectories = new Set(['node_modules', 'dist', 'release']);

function walkRuntimeModules(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory() && skippedDirectories.has(entry.name)) return [];
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return walkRuntimeModules(target);
    return entry.isFile() && /\.(?:cjs|mjs|js)$/.test(target) ? [target] : [];
  });
}

test('runtime JavaScript modules never import TypeScript source files', () => {
  const violations = [];
  const importPatterns = [
    /from\s+['"]([^'"]+\.(?:ts|tsx))['"]/g,
    /import\s*\(\s*['"]([^'"]+\.(?:ts|tsx))['"]\s*\)/g,
    /require\s*\(\s*['"]([^'"]+\.(?:ts|tsx))['"]\s*\)/g,
  ];

  for (const file of walkRuntimeModules(clientRoot)) {
    const source = fs.readFileSync(file, 'utf8');
    for (const pattern of importPatterns) {
      for (const match of source.matchAll(pattern)) {
        violations.push(path.relative(clientRoot, file) + ' -> ' + match[1]);
      }
    }
  }

  assert.deepEqual(violations, [], 'runtime modules must not depend on Node type stripping');
});
