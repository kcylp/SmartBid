const fs = require('node:fs');
const path = require('node:path');

const TEXT_EXTENSIONS = new Set([
  '.cjs', '.js', '.mjs', '.ts', '.tsx', '.jsx', '.json', '.md', '.txt', '.yml', '.yaml', '.html', '.css', '.env',
  '.toml', '.ini', '.cfg', '.conf', '.properties', '.xml', '.csv', '.log',
]);
const TEXT_FILE_NAMES = new Set(['license', 'notice', 'version']);
const SOURCE_SKIPPED_DIRECTORIES = new Set(['node_modules', 'release', 'scripts', '.git', '.collab']);
const SKIPPED_FILE_PATTERNS = [/\.test\.[cm]?[jt]sx?$/i, /\.spec\.[cm]?[jt]sx?$/i];
const ENVIRONMENT_FILE_PATTERN = /^\.env(?:\..+)?$/i;
const RULES = [
  {
    name: 'cc-switch-local-data',
    pattern: /(?:\.cc-switch|[A-Za-z]:\\Users\\[^\\\r\n]+\\\.cc-switch)/i,
  },
  {
    name: 'local-user-path',
    pattern: /[A-Za-z]:\\Users\\lenovo(?:\\|\/)/i,
  },
  {
    name: 'literal-api-secret',
    pattern: /(?:sk-(?:ant-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|(?:api[_-]?key|apiKey|access[_-]?token|secret)\s*[:=]\s*["'][^"'\r\n]{16,}["'])/i,
  },
  {
    name: 'literal-bearer-token',
    pattern: /Authorization\s*[:=]\s*["']Bearer\s+[A-Za-z0-9._-]{16,}["']/i,
  },
];

function isEnvironmentFile(filePath) {
  return ENVIRONMENT_FILE_PATTERN.test(path.basename(filePath));
}

function shouldScanFile(filePath, options = {}) {
  if (options.skipTestFiles && SKIPPED_FILE_PATTERNS.some((pattern) => pattern.test(filePath))) return false;
  const extension = path.extname(filePath).toLowerCase();
  const basename = path.basename(filePath).toLowerCase();
  return isEnvironmentFile(filePath) || TEXT_EXTENSIONS.has(extension) || TEXT_FILE_NAMES.has(basename);
}

function collectFiles(targetPath, output = [], options = {}) {
  if (!fs.existsSync(targetPath)) return output;
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    if (shouldScanFile(targetPath, options)) output.push(targetPath);
    return output;
  }

  const skippedDirectories = options.skippedDirectories || new Set();
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.isDirectory() && skippedDirectories.has(entry.name)) continue;
    collectFiles(path.join(targetPath, entry.name), output, options);
  }
  return output;
}

function createDefaultScanOptions() {
  return { skippedDirectories: SOURCE_SKIPPED_DIRECTORIES, skipTestFiles: true };
}

function scanFiles(targetPaths, options = {}) {
  const findings = [];
  const files = targetPaths.flatMap((targetPath) => collectFiles(path.resolve(targetPath), [], options));
  for (const filePath of files) {
    if (isEnvironmentFile(filePath)) {
      findings.push({
        file: filePath,
        rule: 'environment-file',
        preview: '[REDACTED: environment files must not be packaged]',
      });
      continue;
    }

    const content = fs.readFileSync(filePath, 'utf8');
    const contentWithoutEnvironmentReferences = content.replace(/\{env:[A-Z0-9_]+\}/g, '');
    const rule = RULES.find((candidate) => candidate.pattern.test(contentWithoutEnvironmentReferences));
    if (!rule) continue;
    findings.push({
      file: filePath,
      rule: rule.name,
      preview: '[REDACTED: private AI configuration must not be packaged]',
    });
  }
  return findings;
}

function main() {
  const root = path.resolve(__dirname, '..');
  const findings = scanFiles([root], createDefaultScanOptions());
  if (findings.length > 0) {
    console.error('Private AI configuration check failed:');
    findings.forEach((finding) => console.error('- ' + path.relative(root, finding.file) + ' (' + finding.rule + ')'));
    process.exitCode = 1;
    return;
  }
  console.log('Private AI configuration check passed: no bundled keys, environment files or CC Switch local data found.');
}

if (require.main === module) main();

module.exports = { scanFiles, createDefaultScanOptions };
