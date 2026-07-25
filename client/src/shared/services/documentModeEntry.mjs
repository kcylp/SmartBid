export const DOCUMENT_MODE_OPTIONS = Object.freeze({
  business: Object.freeze({
    label: '商务标书',
    badgeLabel: '当前：商务标书',
    hint: '报价、资质、承诺与商务响应',
    decisionHint: '招标要求出现报价、资格、授权、承诺或商务条款时选这里',
  }),
  technical: Object.freeze({
    label: '技术方案',
    badgeLabel: '当前：技术方案',
    hint: '技术路线、系统功能与实施方案',
    decisionHint: '招标要求出现技术参数、功能、施工或实施方案时选这里',
  }),
});

const documentModeSections = new Set([
  'business-bid',
  'technical-plan',
  'existing-plan-expansion',
]);

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasItems(value) {
  return Array.isArray(value) && value.length > 0;
}

function hasEntries(value) {
  return Boolean(value && typeof value === 'object' && Object.keys(value).length > 0);
}

export function isDocumentModeEntry(section) {
  return documentModeSections.has(section);
}

export function hasBidWritingContent(workspace) {
  if (!workspace) return false;

  return Boolean(
    hasText(workspace.instruction)
    || hasText(workspace.analysis)
    || hasText(workspace.draft)
    || hasItems(workspace.materials)
    || hasItems(workspace.messages),
  );
}

export function hasTechnicalPlanContent(state) {
  if (!state) return false;

  return Boolean(
    state.tenderFile
    || hasItems(state.tenderFiles)
    || state.originalPlanFile
    || hasText(state.projectOverview)
    || hasText(state.techRequirements)
    || hasItems(state.bidSections)
    || state.outlineData
    || hasItems(state.globalFacts)
    || hasEntries(state.bidAnalysisTasks)
    || hasItems(state.referenceKnowledgeDocumentIds)
    || state.bidSectionExtractionTask
    || state.bidAnalysisTask
    || state.outlineGenerationTask
    || state.globalFactsTask
    || state.contentGenerationTask
    || state.contentGenerationOptions
    || hasEntries(state.contentGenerationSections)
    || hasEntries(state.contentGenerationPlans)
    || state.contentIllustrationPlan
    || state.contentGenerationRuntime
    || (state.step && state.step !== 'document-analysis'),
  );
}

export function shouldConfirmDocumentModeEntry(section, context = {}) {
  if (!isDocumentModeEntry(section)) return false;
  if (section === 'business-bid') {
    return !hasBidWritingContent(context.businessWorkspace);
  }
  return !hasTechnicalPlanContent(context.technicalState);
}

export function resolveDocumentModeTarget(mode, requestedSection) {
  if (mode === 'business') return 'business-bid';
  if (requestedSection === 'existing-plan-expansion') return 'existing-plan-expansion';
  return 'technical-plan';
}
