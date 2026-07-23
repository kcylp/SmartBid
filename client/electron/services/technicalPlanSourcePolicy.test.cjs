const assert = require('node:assert/strict');
const test = require('node:test');

const {
  ORIGINAL_PLAN_USAGE,
  isSameProjectExpansion,
  assertSameProjectExpansionSource,
  REFERENCE_ONLY_SOURCE_POLICY,
} = require('./technicalPlanSourcePolicy.cjs');

test('legacy or unconfirmed original plans cannot enter same-project restoration', () => {
  const legacy = { workflowKind: 'existing-plan-expansion', originalPlanFile: { fileName: 'old.docx' } };
  assert.equal(isSameProjectExpansion(legacy), false);
  assert.throws(() => assertSameProjectExpansionSource(legacy), /\u786e\u8ba4.*\u540c\u4e00\u9879\u76ee/);
});

test('only an explicitly confirmed same-project draft enables restoration', () => {
  const current = { workflowKind: 'existing-plan-expansion', originalPlanUsage: ORIGINAL_PLAN_USAGE.SAME_PROJECT, originalPlanFile: { fileName: 'current.docx' } };
  assert.equal(isSameProjectExpansion(current), true);
  assert.doesNotThrow(() => assertSameProjectExpansionSource(current));
});

test('cross-project references are never treated as restorable current-project drafts', () => {
  const historical = { workflowKind: 'existing-plan-expansion', originalPlanUsage: ORIGINAL_PLAN_USAGE.CROSS_PROJECT, originalPlanFile: { fileName: 'history.docx' } };
  assert.equal(isSameProjectExpansion(historical), false);
  assert.throws(() => assertSameProjectExpansionSource(historical), /\u5386\u53f2\u53c2\u8003/);
  assert.match(REFERENCE_ONLY_SOURCE_POLICY, /\u9879\u76ee\u540d\u79f0/);
  assert.match(REFERENCE_ONLY_SOURCE_POLICY, /\u4eba\u5458/);
  assert.match(REFERENCE_ONLY_SOURCE_POLICY, /\u627f\u8bfa/);
});
