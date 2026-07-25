const assert = require('node:assert/strict');
const fs = require('node:fs');

const DEFAULT_EXIT_TIMEOUT_MS = 45000;

function readReadyEvidence(readyFile, fsModule = fs) {
  if (!fsModule.existsSync(readyFile)) return null;
  return JSON.parse(fsModule.readFileSync(readyFile, 'utf8'));
}

function removeSmokeDirectory(directoryPath, fsModule = fs) {
  fsModule.rmSync(directoryPath, {
    recursive: true,
    force: true,
    maxRetries: 20,
    retryDelay: 100,
  });
}

function waitForReadyEvidence({ child, readyFile, timeoutMs = 60000, pollMs = 100, fsModule = fs }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let interval;
    let timeout;

    const cleanup = () => {
      clearInterval(interval);
      clearTimeout(timeout);
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
    };
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback(value);
    };
    const checkReady = () => {
      try {
        const evidence = readReadyEvidence(readyFile, fsModule);
        if (evidence) finish(resolve, evidence);
      } catch (error) {
        finish(reject, new Error(`Unable to read packaged startup evidence: ${error.message || error}`));
      }
    };
    const onExit = (code, signal) => {
      try {
        const evidence = readReadyEvidence(readyFile, fsModule);
        if (evidence) {
          finish(resolve, evidence);
          return;
        }
      } catch (error) {
        finish(reject, error);
        return;
      }
      finish(reject, new Error(`Packaged process exited before main-window ready (code ${String(code)}, signal ${String(signal)})`));
    };
    const onError = (error) => finish(reject, new Error(`Unable to start packaged process: ${error.message || error}`));

    child.once('exit', onExit);
    child.once('error', onError);
    interval = setInterval(checkReady, pollMs);
    timeout = setTimeout(() => {
      finish(reject, new Error(`Timed out after ${timeoutMs}ms waiting for packaged main-window ready`));
    }, timeoutMs);
    checkReady();
  });
}

function assertReadyEvidence(evidence) {
  assert.equal(evidence?.event, 'did-finish-load', '打包程序未报告 did-finish-load');
  assert.ok(Number.isInteger(evidence?.pid) && evidence.pid > 0, '打包程序 ready 证据缺少有效 PID');
  assert.match(String(evidence?.title || ''), /SmartBid/, '打包程序主窗口标题不是 SmartBid');
  assert.match(
    String(evidence?.url || ''),
    /^file:\/\//i,
    '打包程序主窗口没有加载本地 file:// 页面',
  );
}

function assertNoFatalStartupOutput(stderr = '') {
  const output = String(stderr || '');
  assert.doesNotMatch(
    output,
    /UnhandledPromiseRejection|uncaught exception|ERR_UNHANDLED_REJECTION/i,
    `Packaged process reported an unhandled startup failure:\n${output}`,
  );
}

function waitForChildExit(child, timeoutMs = DEFAULT_EXIT_TIMEOUT_MS) {
  if (child.exitCode !== null) return Promise.resolve(child.exitCode);
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.removeListener('exit', onExit);
      reject(new Error(`Packaged process did not exit within ${timeoutMs}ms after ready`));
    }, timeoutMs);
    const onExit = (code) => {
      clearTimeout(timeout);
      resolve(code);
    };
    child.once('exit', onExit);
  });
}

module.exports = {
  DEFAULT_EXIT_TIMEOUT_MS,
  assertNoFatalStartupOutput,
  assertReadyEvidence,
  removeSmokeDirectory,
  waitForChildExit,
  waitForReadyEvidence,
};
