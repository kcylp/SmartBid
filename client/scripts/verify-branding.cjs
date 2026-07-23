const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(clientRoot, 'package.json'), 'utf8'));

const expected = {
  name: 'citichic-bid-client',
  author: 'kcylp',
  productName: '中信重工开诚智能投标专用',
  appId: 'com.citichic.bid.autodept',
  owner: 'kcylp',
  repo: 'CITICHIC-Bid-Client',
};

const actual = {
  name: packageJson.name,
  author: packageJson.author,
  productName: packageJson.build?.productName,
  appId: packageJson.build?.appId,
  owner: packageJson.build?.publish?.[0]?.owner,
  repo: packageJson.build?.publish?.[0]?.repo,
};
for (const [key, value] of Object.entries(expected)) {
  if (actual[key] !== value) throw new Error('Branding mismatch: ' + key + ' = ' + JSON.stringify(actual[key]));
}

const blocked = [
  'OpenBidKit_Yibiao',
  'OpenBidKit',
  '易标投标工具箱',
  '易标 AI',
  'yibiaoai/yibiao-simple',
  'com.yibiao.openbidkit',
];
const allowedFiles = new Set(['NOTICE']);
const ignoredDirectories = new Set(['node_modules', 'dist', 'release', '.git', 'macos-dmg']);
const extensions = new Set(['.cjs', '.js', '.json', '.md', '.tsx', '.ts', '.css', '.html', '.yml', '.yaml']);
function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoredDirectories.has(entry.name)) continue;
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walk(absolute));
    else if (extensions.has(path.extname(entry.name).toLowerCase())) results.push(absolute);
  }
  return results;
}
const hits = [];
for (const file of walk(clientRoot)) {
  const relative = path.relative(clientRoot, file);
  if (allowedFiles.has(relative)) continue;
  if (relative === 'scripts\\verify-branding.cjs' || relative.endsWith('.test.cjs')) continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const term of blocked) if (text.includes(term)) hits.push(relative + ': ' + term);
}
if (hits.length) throw new Error('Legacy branding found\\n' + hits.join('\\n'));
console.log('Branding verification passed: CITICHIC Windows release identity is clean.');
