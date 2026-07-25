const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const clientRoot = path.resolve(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(clientRoot, relativePath), 'utf8');
}

function readFunction(source, functionName) {
  const start = source.indexOf(`function ${functionName}`);
  assert.notEqual(start, -1, `missing function ${functionName}`);
  const next = source.indexOf('\nfunction ', start + 1);
  return source.slice(start, next === -1 ? source.length : next);
}

test('bid analysis tasks are optional in both renderer and main process', () => {
  const rendererWorkflow = read('src/features/technical-plan/services/bidAnalysisWorkflow.ts');
  const mainTask = read('electron/services/bidAnalysisTask.cjs');
  const analysisPage = read('src/features/technical-plan/pages/BidAnalysisPage.tsx');

  assert.doesNotMatch(rendererWorkflow, /required:\s*true/);
  assert.doesNotMatch(mainTask, /required:\s*true/);
  assert.doesNotMatch(analysisPage, />必选</);
  assert.match(analysisPage, /跳过解析，直接下一步/);
});

test('missing analysis content has a non-error not_found status', () => {
  const types = read('src/features/technical-plan/types.ts');
  const analysisPage = read('src/features/technical-plan/pages/BidAnalysisPage.tsx');

  assert.match(types, /'not_found'/);
  assert.match(analysisPage, /未发现\s*\/\s*待补充/);
});

test('outline generation no longer requires project overview and technical requirements together', () => {
  const outlinePage = read('src/features/technical-plan/pages/OutlineEditPage.tsx');
  const outlineTask = read('electron/services/outlineGenerationTask.cjs');

  assert.doesNotMatch(outlinePage, /projectOverview\s*&&\s*techRequirements/);
  assert.doesNotMatch(outlinePage, /!projectOverview\s*\|\|\s*!techRequirements/);
  assert.doesNotMatch(outlineTask, /getMissingRequiredBidAnalysisLabels/);
  assert.doesNotMatch(outlineTask, /请先完成关键招标文件解析项/);
});

test('outline prompts explicitly forbid inventing missing project facts', () => {
  const outlineTask = read('electron/services/outlineGenerationTask.cjs');

  assert.match(outlineTask, /const OUTLINE_FACT_GUARDRAILS =/);
  assert.match(outlineTask, /禁止推断/);
  assert.match(outlineTask, /禁止填充示例值/);
  assert.match(outlineTask, /禁止编造项目名称/);
  assert.match(outlineTask, /甲方名称/);
  assert.match(outlineTask, /金额/);
  assert.match(outlineTask, /工期/);
  assert.match(outlineTask, /未提及/);
  assert.match(outlineTask, /待补充/);

  [
    'buildOutlineSharedContextMessages',
    'generateChildrenStructureRepairMessages',
    'buildFinalOutlineReviewMessages',
    'buildOutlineAgentRecoveryPrompt',
    'buildExpansionChildSharedMessages',
    'buildExpansionChildPatchRepairMessages',
    'buildKnowledgePatchSharedMessages',
    'generateKnowledgeAdditionRepairMessages',
  ].forEach((functionName) => {
    assert.match(
      readFunction(outlineTask, functionName),
      /OUTLINE_FACT_GUARDRAILS/,
      `${functionName} must include the shared fact guardrails`,
    );
  });
});

test('technical plan navigation recognizes an explicit skipped analysis state', () => {
  const home = read('src/features/technical-plan/pages/TechnicalPlanHome.tsx');

  assert.match(home, /bidAnalysisSkipped/);
  assert.doesNotMatch(home, /areRequiredBidAnalysisTasksReady/);
});
