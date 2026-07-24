import assert from 'node:assert/strict';
import test from 'node:test';
import { createRetryableLazyRoute } from './retryableLazyRoute.mjs';

async function settleLazyComponent(component) {
  try {
    component._init(component._payload);
  } catch (pending) {
    if (pending && typeof pending.then === 'function') {
      await pending.catch(() => {});
    }
  }
}

test('a rejected lazy import is replaced with a fresh component and retried', async () => {
  const LoadedPage = () => null;
  let importAttempts = 0;
  const route = createRetryableLazyRoute(async () => {
    importAttempts += 1;
    if (importAttempts === 1) throw new Error('chunk unavailable');
    return { default: LoadedPage };
  });

  const firstComponent = route.getComponent(0);
  await settleLazyComponent(firstComponent);
  assert.throws(() => firstComponent._init(firstComponent._payload), /chunk unavailable/);

  const retryComponent = route.getComponent(1);
  assert.notEqual(retryComponent, firstComponent);
  await settleLazyComponent(retryComponent);
  assert.equal(retryComponent._init(retryComponent._payload), LoadedPage);
  assert.equal(importAttempts, 2);
  assert.equal(route.getComponent(1), retryComponent);
});
