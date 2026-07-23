const assert = require('node:assert/strict');
const test = require('node:test');

const { GLOBAL_FACTS_SYSTEM_PROMPT } = require('./globalFactsTask.cjs');

test('global facts prompt never invents missing current-project values', () => {
  assert.match(GLOBAL_FACTS_SYSTEM_PROMPT, /待补充/);
  assert.match(GLOBAL_FACTS_SYSTEM_PROMPT, /待确认/);
  assert.match(GLOBAL_FACTS_SYSTEM_PROMPT, /不得模拟/);
  assert.doesNotMatch(GLOBAL_FACTS_SYSTEM_PROMPT, /模拟生成合理/);
});
