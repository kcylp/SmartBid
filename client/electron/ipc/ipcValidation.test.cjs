const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { assertSafePath, assertSafeUrl, assertMaxBytes, assertEnum, validateArgs, validateArgsAsResult } = require('./ipcValidation.cjs');
test('IPC URL validation accepts approved web URLs and rejects executable schemes', () => { assert.equal(assertSafeUrl('https://github.com/kcylp/release'), 'https://github.com/kcylp/release'); assert.throws(() => assertSafeUrl('javascript:alert(1)'), /协议/); assert.throws(() => assertSafeUrl('https://user:pass@example.com'), /身份信息/); });
test('IPC path, byte-size and enum validation enforce boundaries', () => { const absolute = path.resolve('tmp', 'report.docx'); assert.equal(assertSafePath(absolute), absolute); assert.throws(() => assertSafePath('relative/report.docx'), /绝对路径/); assert.equal(assertMaxBytes('投标文件', 64), 12); assert.throws(() => assertMaxBytes('x'.repeat(65), 64), /大小/); assert.equal(assertEnum('business', ['technical', 'business']), 'business'); assert.throws(() => assertEnum('unknown', ['technical', 'business']), /枚举/); });
test('validateArgs applies validators before invoking the handler', async () => { let called = false; const handler = validateArgs([assertSafeUrl], async (_event, url) => { called = true; return url; }); await assert.rejects(() => handler({}, 'file:///etc/passwd'), /协议/); assert.equal(called, false); assert.equal(await handler({}, 'https://example.com'), 'https://example.com/'); });
test('validateArgsAsResult preserves an object result contract for validation and handler failures', async () => {
  let called = false;
  const failures = [];
  const handler = validateArgsAsResult(
    [assertSafeUrl],
    async (_event, url) => {
      called = true;
      if (url.includes('handler-failure')) throw new Error('shell failed');
      return { success: true, url };
    },
    { failureMessage: '外部链接打开失败', onError: (error) => failures.push(error.message) },
  );

  assert.deepEqual(await handler({}, 'javascript:alert(1)'), { success: false, message: '外部链接打开失败' });
  assert.equal(called, false);
  assert.deepEqual(await handler({}, 'https://handler-failure.example.com'), { success: false, message: '外部链接打开失败' });
  assert.equal(called, true);
  assert.deepEqual(await handler({}, 'https://example.com'), { success: true, url: 'https://example.com/' });
  assert.deepEqual(failures, ['URL 协议不允许', 'shell failed']);
});
