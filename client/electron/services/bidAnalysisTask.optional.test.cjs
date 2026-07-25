const assert = require('node:assert/strict');
const test = require('node:test');

const {
  normalizeBidAnalysisConfig,
  runBidAnalysisTask,
} = require('./bidAnalysisTask.cjs');

function createHarness(aiBehavior) {
  let state = {
    bidAnalysisTasks: {},
    bidSectionMode: 'single',
    tenderFile: {},
  };
  const updates = [];
  let chatCalls = 0;

  const workspaceStore = {
    readTenderMarkdown() {
      return '# 技术要求\n设备必须满足防爆、远程控制和故障诊断要求。';
    },
    loadTechnicalPlan() {
      return state;
    },
    updateTechnicalPlan(partial) {
      state = { ...state, ...partial };
      return state;
    },
  };
  const aiService = {
    getConfig() {
      return {};
    },
    async chat() {
      chatCalls += 1;
      return aiBehavior();
    },
  };
  const updateTask = (partial) => {
    updates.push(partial);
    return {
      type: 'bid-analysis',
      task_id: 'test-task',
      status: partial.status || 'idle',
      progress: partial.progress || 0,
      logs: partial.logs || [],
      error: partial.error,
    };
  };

  return {
    aiService,
    workspaceStore,
    updateTask,
    getState: () => state,
    getUpdates: () => updates,
    getChatCalls: () => chatCalls,
  };
}

test('custom bid analysis configuration preserves an empty selection', () => {
  assert.deepEqual(normalizeBidAnalysisConfig('custom', []), {
    mode: 'custom',
    taskIds: [],
  });
});

test('zero selected tasks completes without calling AI', async () => {
  const harness = createHarness(() => {
    throw new Error('AI must not be called');
  });

  await runBidAnalysisTask({
    ...harness,
    payload: { mode: 'custom', selected_task_ids: [] },
  });

  assert.equal(harness.getChatCalls(), 0);
  assert.equal(harness.getState().bidAnalysisTask.status, 'success');
  assert.equal(harness.getState().bidAnalysisTask.progress, 100);
});

test('a technical requirements only selection can complete successfully', async () => {
  const harness = createHarness(() => '仅提取技术要求');

  await runBidAnalysisTask({
    ...harness,
    payload: { mode: 'custom', selected_task_ids: ['techRequirements'] },
  });

  assert.equal(harness.getChatCalls(), 1);
  assert.equal(harness.getState().bidAnalysisTasks.techRequirements.status, 'success');
  assert.equal(harness.getState().techRequirements, '仅提取技术要求');
  assert.equal(harness.getState().bidAnalysisTask.status, 'success');
});

test('an empty AI response is recorded as not_found and does not fail the workflow', async () => {
  const harness = createHarness(() => '   ');

  await runBidAnalysisTask({
    ...harness,
    payload: { mode: 'custom', selected_task_ids: ['techRequirements'] },
  });

  assert.equal(harness.getState().bidAnalysisTasks.techRequirements.status, 'not_found');
  assert.equal(harness.getState().bidAnalysisTasks.techRequirements.content, '');
  assert.equal(harness.getState().bidAnalysisTasks.techRequirements.error, undefined);
  assert.equal(harness.getState().bidAnalysisTask.status, 'success');
});

test('an AI exception remains an error and fails the workflow', async () => {
  const harness = createHarness(() => {
    throw new Error('401 invalid api key');
  });

  await runBidAnalysisTask({
    ...harness,
    payload: { mode: 'custom', selected_task_ids: ['techRequirements'] },
  });

  assert.equal(harness.getState().bidAnalysisTasks.techRequirements.status, 'error');
  assert.match(harness.getState().bidAnalysisTasks.techRequirements.error, /401 invalid api key/);
  assert.equal(harness.getState().bidAnalysisTask.status, 'error');
});
