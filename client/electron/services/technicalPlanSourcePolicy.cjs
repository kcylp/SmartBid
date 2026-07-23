const ORIGINAL_PLAN_USAGE = Object.freeze({
  UNKNOWN: 'unknown',
  SAME_PROJECT: 'same-project-draft',
  CROSS_PROJECT: 'cross-project-reference',
});

const REFERENCE_ONLY_SOURCE_POLICY = [
  '跨项目历史资料和知识库内容只是参考素材，只可复用结构、写作风格、通用技术原理和通用方法。',
  '严禁继承其他项目的项目名称、编号、单位、地址、日期、金额、人员及分工、证书号、型号、具体参数、工期、质保、验收指标、商务条款和承诺。',
  '当前项目资料未提供具体值时，必须标记为“待补充”或“待确认”，不得从参考素材猜测、复制或补齐。',
].join('\n');

function normalizeOriginalPlanUsage(value) {
  const normalized = String(value || '').trim();
  return Object.values(ORIGINAL_PLAN_USAGE).includes(normalized) ? normalized : ORIGINAL_PLAN_USAGE.UNKNOWN;
}

function isSameProjectExpansion(plan) {
  return plan?.workflowKind === 'existing-plan-expansion'
    && normalizeOriginalPlanUsage(plan?.originalPlanUsage) === ORIGINAL_PLAN_USAGE.SAME_PROJECT;
}

function assertSameProjectExpansionSource(plan) {
  if (plan?.workflowKind !== 'existing-plan-expansion') return;
  const usage = normalizeOriginalPlanUsage(plan?.originalPlanUsage);
  if (usage === ORIGINAL_PLAN_USAGE.SAME_PROJECT) return;
  if (usage === ORIGINAL_PLAN_USAGE.CROSS_PROJECT) {
    throw new Error('该文档已标记为跨项目历史参考，不能进入同一项目原文还原和覆盖修复流程。');
  }
  throw new Error('请先确认上传的原方案属于同一项目，再启动扩写。');
}

module.exports = { ORIGINAL_PLAN_USAGE, REFERENCE_ONLY_SOURCE_POLICY, normalizeOriginalPlanUsage, isSameProjectExpansion, assertSameProjectExpansionSource };
