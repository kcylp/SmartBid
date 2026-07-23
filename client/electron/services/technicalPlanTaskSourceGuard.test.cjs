const assert = require('node:assert/strict');
const test = require('node:test');

const { runOutlineGenerationTask } = require('./outlineGenerationTask.cjs');
const { runGlobalFactsTask } = require('./globalFactsTask.cjs');
const { runContentGenerationTask } = require('./contentGenerationTask.cjs');

function createUnconfirmedExpansionPlan() {
  return {
    workflowKind: 'existing-plan-expansion',
    originalPlanUsage: 'unknown',
    originalPlanFile: { fileName: 'legacy-plan.docx' },
    tenderFile: { fileName: 'current-tender.docx' },
    outlineData: {
      project_name: '当前项目',
      outline: [{ id: '1', title: '技术方案', content: '' }],
    },
    globalFacts: [{ title: '项目名称', value: '当前项目', source: '招标文件' }],
    globalFactsTask: { status: 'success' },
    bidAnalysisTasks: {},
  };
}

function createWorkspaceStore(plan) {
  let current = { ...plan };
  return {
    loadTechnicalPlan: () => current,
    updateTechnicalPlan: (partial) => {
      current = { ...current, ...partial };
      return current;
    },
    readTenderMarkdown: () => '# 当前项目招标文件',
    readOriginalPlanMarkdown: () => '# 未确认来源的旧方案',
  };
}

const updateTask = (partial) => partial;

test('outline generation rejects an unconfirmed original plan before any restoration', async () => {
  await assert.rejects(
    runOutlineGenerationTask({
      aiService: {},
      agentService: {},
      workspaceStore: createWorkspaceStore(createUnconfirmedExpansionPlan()),
      knowledgeBaseService: {},
      updateTask,
      payload: {},
    }),
    /确认.*同一项目/,
  );
});

test('global-facts generation rejects an unconfirmed original plan before fact extraction', async () => {
  await assert.rejects(
    runGlobalFactsTask({
      aiService: {},
      workspaceStore: createWorkspaceStore(createUnconfirmedExpansionPlan()),
      knowledgeBaseService: {},
      updateTask,
    }),
    /确认.*同一项目/,
  );
});

test('content generation rejects an unconfirmed original plan before restoration or coverage repair', async () => {
  await assert.rejects(
    runContentGenerationTask({
      aiService: {},
      agentService: {},
      workspaceStore: createWorkspaceStore(createUnconfirmedExpansionPlan()),
      knowledgeBaseService: {},
      updateTask,
      payload: {},
      taskControl: {},
    }),
    /确认.*同一项目/,
  );
});
