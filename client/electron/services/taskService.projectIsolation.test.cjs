const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

function deferred() {
  let resolve;
  const promise = new Promise((next) => { resolve = next; });
  return { promise, resolve };
}

function createProjectStore() {
  let activeProjectId = 'project-a';
  const states = new Map([
    ['project-a', { projectId: 'project-a', outlineData: null }],
    ['project-b', { projectId: 'project-b', outlineData: null }],
  ]);

  const base = {
    loadTechnicalPlan(projectId) {
      if (projectId) activeProjectId = String(projectId);
      return states.get(activeProjectId);
    },
    updateTechnicalPlan(partial) {
      const next = { ...states.get(activeProjectId), ...partial, projectId: activeProjectId };
      states.set(activeProjectId, next);
      return next;
    },
    forProject(projectId) {
      const activate = () => { activeProjectId = String(projectId); };
      return {
        loadTechnicalPlan() {
          activate();
          return base.loadTechnicalPlan();
        },
        updateTechnicalPlan(partial) {
          activate();
          return base.updateTechnicalPlan(partial);
        },
      };
    },
  };

  return { base, states };
}

test('technical-plan background task remains bound to its starting project after UI switches projects', async () => {
  const releaseRunner = deferred();
  const runnerCompleted = deferred();
  const outlineModulePath = require.resolve('./outlineGenerationTask.cjs');
  const taskServiceModulePath = require.resolve('./taskService.cjs');
  const outlineModule = require(outlineModulePath);
  const originalRunner = outlineModule.runOutlineGenerationTask;

  outlineModule.runOutlineGenerationTask = async ({ workspaceStore, updateTask }) => {
    await releaseRunner.promise;
    const outlineData = {
      project_name: 'Project A generated outline',
      outline: [{ id: '1', title: 'A chapter', content: '' }],
    };
    const state = workspaceStore.updateTechnicalPlan({ outlineData });
    updateTask({ status: 'success', progress: 100 }, state, { outlineData });
    runnerCompleted.resolve();
  };
  delete require.cache[taskServiceModulePath];

  try {
    const { createTaskService } = require(taskServiceModulePath);
    const { base: technicalPlanStore, states } = createProjectStore();
    const events = [];
    const taskService = createTaskService({
      technicalPlanStore,
      rejectionCheckStore: { loadRejectionCheck: () => ({}), updateRejectionCheck: (value) => value },
      duplicateCheckStore: { loadDuplicateCheck: () => ({}), updateDuplicateCheck: (value) => value },
    });
    taskService.subscribe({
      isDestroyed: () => false,
      send(channel, event) {
        if (channel === 'tasks:event') events.push(event);
      },
      once() {},
    });

    const started = taskService.startOutlineGeneration({ project_id: 'project-a' });
    assert.equal(started.project_id, 'project-a');

    technicalPlanStore.loadTechnicalPlan('project-b');
    releaseRunner.resolve();
    await runnerCompleted.promise;
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(states.get('project-a').outlineData.project_name, 'Project A generated outline');
    assert.equal(states.get('project-b').outlineData, null);
    assert.ok(events.length > 0);
    assert.ok(events.every((event) => event.project_id === 'project-a'));
    assert.ok(events.every((event) => event.task.project_id === 'project-a'));
  } finally {
    outlineModule.runOutlineGenerationTask = originalRunner;
    delete require.cache[taskServiceModulePath];
  }
});
