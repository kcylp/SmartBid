const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const test = require('node:test');

const {
  DEFAULT_EXIT_TIMEOUT_MS,
  assertNoFatalStartupOutput,
  assertReadyEvidence,
  removeSmokeDirectory,
  waitForReadyEvidence,
} = require('./packaged-startup-smoke.cjs');

test('waitForReadyEvidence returns parsed evidence after the packaged window loads', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-packaged-wait-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const readyFile = path.join(root, 'ready.json');
  const child = new EventEmitter();
  child.exitCode = null;

  setTimeout(() => {
    fs.writeFileSync(readyFile, JSON.stringify({
      event: 'did-finish-load',
      pid: 100,
      title: 'SmartBid',
      url: 'file:///C:/SmartBid/resources/app.asar/dist/index.html',
    }), 'utf8');
  }, 20);

  const evidence = await waitForReadyEvidence({ child, readyFile, timeoutMs: 500, pollMs: 5 });
  assert.equal(evidence.pid, 100);
  assert.doesNotThrow(() => assertReadyEvidence(evidence));
});

test('waitForReadyEvidence rejects an early packaged process exit', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-packaged-exit-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const child = new EventEmitter();
  child.exitCode = null;

  const pending = waitForReadyEvidence({ child, readyFile: path.join(root, 'missing.json'), timeoutMs: 500, pollMs: 5 });
  setTimeout(() => {
    child.exitCode = 7;
    child.emit('exit', 7, null);
  }, 20);

  await assert.rejects(pending, /before main-window ready.*code 7/i);
});

test('ready evidence must describe the SmartBid packaged file URL', () => {
  assert.throws(() => assertReadyEvidence({ event: 'did-finish-load', pid: 1, title: 'Other', url: 'https://example.com' }), /SmartBid/);
});

test('removeSmokeDirectory enables bounded retries for transient Windows file locks', () => {
  let call;
  const fsModule = {
    rmSync(target, options) {
      call = { target, options };
    },
  };

  removeSmokeDirectory('C:\\temp\\smartbid-smoke', fsModule);

  assert.deepEqual(call, {
    target: 'C:\\temp\\smartbid-smoke',
    options: { recursive: true, force: true, maxRetries: 20, retryDelay: 100 },
  });
});

test('packaged smoke allows OpenCode startup cleanup to finish before timing out', () => {
  assert.equal(DEFAULT_EXIT_TIMEOUT_MS, 45000);
});

test('packaged smoke rejects unhandled startup failures captured from stderr', () => {
  assert.throws(
    () => assertNoFatalStartupOutput('(node:1) UnhandledPromiseRejectionWarning: TypeError: boom'),
    /unhandled startup failure/i,
  );
  assert.doesNotThrow(() => assertNoFatalStartupOutput('[agent] warmup failed Agent 服务正在关闭'));
});
