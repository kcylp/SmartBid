const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_CLIENT_ROOT = path.resolve(__dirname, '..');
const TEXT_EXTENSIONS = new Set(['.cjs', '.css', '.html', '.js', '.json', '.mjs', '.ts', '.tsx']);
const SOURCE_ROOTS = ['src', 'electron', 'dist'];
const BLOCKED_TEXT_TERMS = [
  '中信重工开诚智能装备有限公司',
  '中信重工开诚智能',
  '中信重工',
  '开诚',
  '自动化技术部',
  '殷力鹏',
  '微信收款码',
  '支持我们',
];
const PAYMENT_ASSET_PATTERN = /(?:wechat[-_. ]?qr|payment[-_. ]?qr|收款码)/i;
const EXPECTED_IDENTITY = {
  name: 'smartbid-client',
  author: 'kcylp',
  productName: 'SmartBid',
  appId: 'com.smartbid.workbench',
  owner: 'kcylp',
  repo: 'CITICHIC-Bid-Client',
};

function toPosix(relativePath) {
  return relativePath.split(path.sep).join('/');
}

function shouldSkipTextFile(relativePath) {
  const normalized = toPosix(relativePath);
  return normalized === 'scripts/verify-branding.cjs'
    || normalized.endsWith('.test.cjs')
    || normalized.endsWith('.test.ts')
    || normalized.endsWith('.test.tsx');
}

function collectFiles(rootDir) {
  if (!fs.existsSync(rootDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const absolutePath = path.join(rootDir, entry.name);
    if (entry.isDirectory()) results.push(...collectFiles(absolutePath));
    else results.push(absolutePath);
  }
  return results;
}

function locate(text, offset) {
  const before = text.slice(0, offset);
  const lines = before.split(/\r?\n/);
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

function scanTextFile(clientRoot, absolutePath, violations) {
  const relativePath = toPosix(path.relative(clientRoot, absolutePath));
  if (shouldSkipTextFile(relativePath)) return;
  const extension = path.extname(absolutePath).toLowerCase();
  if (!TEXT_EXTENSIONS.has(extension) && path.basename(absolutePath) !== 'package.json') return;

  const text = fs.readFileSync(absolutePath, 'utf8');
  const occupiedRanges = [];
  const termsByLength = [...BLOCKED_TEXT_TERMS].sort((left, right) => right.length - left.length);
  for (const term of termsByLength) {
    let offset = text.indexOf(term);
    while (offset >= 0) {
      const end = offset + term.length;
      const overlapsLongerMatch = occupiedRanges.some(([start, occupiedEnd]) => offset < occupiedEnd && end > start);
      if (!overlapsLongerMatch) {
        violations.push({ relativePath, ...locate(text, offset), term });
        occupiedRanges.push([offset, end]);
      }
      offset = text.indexOf(term, offset + term.length);
    }
  }
}

function scanBranding(clientRoot = DEFAULT_CLIENT_ROOT) {
  const violations = [];
  for (const rootName of SOURCE_ROOTS) {
    const rootDir = path.join(clientRoot, rootName);
    for (const absolutePath of collectFiles(rootDir)) scanTextFile(clientRoot, absolutePath, violations);
  }

  const packagePath = path.join(clientRoot, 'package.json');
  if (fs.existsSync(packagePath)) scanTextFile(clientRoot, packagePath, violations);

  const assetsRoot = path.join(clientRoot, 'assets');
  for (const absolutePath of collectFiles(assetsRoot)) {
    const relativePath = toPosix(path.relative(clientRoot, absolutePath));
    if (PAYMENT_ASSET_PATTERN.test(relativePath)) {
      violations.push({ relativePath, line: 1, column: 1, term: 'personal payment QR asset' });
    }
  }

  return violations.sort((left, right) => (
    left.relativePath.localeCompare(right.relativePath, 'en')
    || left.line - right.line
    || left.column - right.column
    || left.term.localeCompare(right.term, 'zh-CN')
  ));
}

function getExtraResources(packageJson) {
  return Array.isArray(packageJson.build?.extraResources) ? packageJson.build.extraResources : [];
}

function hasResourceMapping(extraResources, expectedFrom, expectedTo) {
  return extraResources.some((entry) => {
    if (typeof entry === 'string') return false;
    return entry && entry.from === expectedFrom && entry.to === expectedTo;
  });
}

function verifyPackagingCompliance(clientRoot = DEFAULT_CLIENT_ROOT, packageJson) {
  const errors = [];
  const extraResources = getExtraResources(packageJson);
  for (const name of ['LICENSE', 'NOTICE']) {
    const source = path.resolve(clientRoot, '..', name);
    if (!fs.existsSync(source)) errors.push(`${name} source file is missing: ${source}`);
    if (!hasResourceMapping(extraResources, `../${name}`, name)) {
      errors.push(`${name} must be included in package.json build.extraResources as ../${name} -> ${name}`);
    }
  }
  return errors;
}

function verifyReleaseIdentity(packageJson) {
  const actual = {
    name: packageJson.name,
    author: packageJson.author,
    productName: packageJson.build?.productName,
    appId: packageJson.build?.appId,
    owner: packageJson.build?.publish?.[0]?.owner,
    repo: packageJson.build?.publish?.[0]?.repo,
  };
  const errors = [];
  for (const [key, expected] of Object.entries(EXPECTED_IDENTITY)) {
    if (actual[key] !== expected) {
      errors.push(`package.json identity mismatch: ${key} = ${JSON.stringify(actual[key])}, expected ${JSON.stringify(expected)}`);
    }
  }
  return errors;
}

function formatViolation(violation) {
  return `${violation.relativePath}:${violation.line}:${violation.column} [${violation.term}]`;
}

function run(clientRoot = DEFAULT_CLIENT_ROOT) {
  const packagePath = path.join(clientRoot, 'package.json');
  const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  const violations = scanBranding(clientRoot);
  const errors = [
    ...verifyReleaseIdentity(packageJson),
    ...verifyPackagingCompliance(clientRoot, packageJson),
  ];

  if (violations.length || errors.length) {
    const lines = ['Branding verification failed.'];
    if (violations.length) lines.push(...violations.map(formatViolation));
    if (errors.length) lines.push(...errors.map((error) => `package.json:1:1 [packaging] ${error}`));
    throw new Error(lines.join('\n'));
  }

  console.log('Branding verification passed: SmartBid commercial package contains no legacy company or personal payment branding.');
}

if (require.main === module) {
  try {
    run();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

module.exports = {
  BLOCKED_TEXT_TERMS,
  scanBranding,
  verifyPackagingCompliance,
  verifyReleaseIdentity,
  run,
};
