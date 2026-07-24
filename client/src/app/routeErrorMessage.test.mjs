import assert from 'node:assert/strict';
import test from 'node:test';
import { getRouteErrorDisplayMessage } from './routeErrorMessage.mjs';

test('route errors never expose internal English messages to users', () => {
  const message = getRouteErrorDisplayMessage(new Error('Failed to fetch dynamically imported module: C:/private/path/Page.tsx'));
  assert.equal(message, '页面模块加载失败，请重试；如仍失败，请返回标书生成后重新进入。');
  assert.doesNotMatch(message, /Failed|private|Page.tsx/);
});
