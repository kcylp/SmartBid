const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');

function requireWithElectronMock(modulePath, electronMock) {
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === 'electron') return electronMock;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const resolved = require.resolve(modulePath);
    delete require.cache[resolved];
    return require(resolved);
  } finally {
    Module._load = originalLoad;
  }
}

test('technical plan IPC activates the supplied project before a mutation', async () => {
  const handlers = new Map();
  const calls = [];
  const { registerTechnicalPlanIpc } = requireWithElectronMock(
    path.join(__dirname, 'technicalPlanIpc.cjs'),
    { ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) } },
  );
  const store = {
    loadTechnicalPlan(projectId) {
      calls.push(['load', projectId]);
      return { projectId };
    },
    saveOutline(payload) {
      calls.push(['save-outline', payload]);
      return { projectId: 'project-b' };
    },
  };
  registerTechnicalPlanIpc({ technicalPlanStore: store });

  assert.deepEqual(await handlers.get('technical-plan:load-state')({}, 'project-a'), { projectId: 'project-a' });
  const payload = { outlineData: { outline: [] } };
  await handlers.get('technical-plan:save-outline')({}, 'project-b', payload);
  assert.deepEqual(calls, [
    ['load', 'project-a'],
    ['load', 'project-b'],
    ['save-outline', payload],
  ]);
});

test('preload remembers loadState project and injects it into later technical plan calls', async () => {
  const invokes = [];
  let exposedBridge;
  const ipcRenderer = {
    invoke(channel, ...args) {
      invokes.push([channel, ...args]);
      if (channel === 'technical-plan:load-state') return Promise.resolve({ projectId: args[0] });
      return Promise.resolve({ success: true });
    },
    on() {},
    removeListener() {},
  };
  requireWithElectronMock(
    path.join(__dirname, '..', 'preload.cjs'),
    {
      contextBridge: {
        exposeInMainWorld: (name, bridge) => {
          if (name === 'citichic') exposedBridge = bridge;
        },
      },
      ipcRenderer,
    },
  );

  await exposedBridge.technicalPlan.loadState('project-a');
  const payload = { nodeId: 'chapter-1', content: 'A content' };
  await exposedBridge.technicalPlan.saveChapterContent(payload);
  assert.deepEqual(invokes.slice(-2), [
    ['technical-plan:load-state', 'project-a'],
    ['technical-plan:save-chapter-content', 'project-a', payload],
  ]);

  await exposedBridge.tasks.startContentGeneration({ retryContentCorrection: true });
  await exposedBridge.tasks.pauseContentGeneration();
  assert.deepEqual(invokes.slice(-2), [
    ['tasks:start-content-generation', { retryContentCorrection: true, project_id: 'project-a' }],
    ['tasks:pause-content-generation', { project_id: 'project-a' }],
  ]);
});
