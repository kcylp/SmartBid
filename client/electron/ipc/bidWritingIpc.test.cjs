const assert = require('node:assert/strict');
const test = require('node:test');

const { registerBidWritingIpc } = require('./bidWritingIpc.cjs');

function createWorkspace() {
  const calls = [];
  const workspace = {};
  for (const method of ['load', 'uploadMaterials', 'removeMaterial', 'setMaterialEnabled', 'saveInstruction', 'saveDraft', 'clearConversation', 'analyze', 'chat', 'generate']) {
    workspace[method] = (...args) => {
      calls.push([method, ...args]);
      return { method, args };
    };
  }
  return { workspace, calls };
}

test('registers all bid writing channels and forwards normalized payloads', async () => {
  const handlers = new Map();
  const ipcMain = {
    handle(channel, handler) {
      handlers.set(channel, handler);
    },
  };
  const { workspace, calls } = createWorkspace();

  registerBidWritingIpc({ bidWritingWorkspace: workspace, ipcMain });

  assert.deepEqual([...handlers.keys()].sort(), [
    'bid-writing:analyze',
    'bid-writing:chat',
    'bid-writing:clear-conversation',
    'bid-writing:create-project',
    'bid-writing:generate',
    'bid-writing:list-export-history',
    'bid-writing:list-projects',
    'bid-writing:load',
    'bid-writing:record-export',
    'bid-writing:remove-material',
    'bid-writing:save-draft',
    'bid-writing:save-instruction',
    'bid-writing:set-active-project',
    'bid-writing:set-material-enabled',
    'bid-writing:upload-materials',
  ]);

  await handlers.get('bid-writing:load')({}, 'technical');
  await handlers.get('bid-writing:upload-materials')({}, { kind: 'business', role: 'template' });
  await handlers.get('bid-writing:remove-material')({}, { kind: 'technical', materialId: 'm1' });
  await handlers.get('bid-writing:set-material-enabled')({}, { kind: 'technical', materialId: 'm1', enabled: false });
  await handlers.get('bid-writing:save-instruction')({}, { kind: 'business', instruction: '严格按模板' });
  await handlers.get('bid-writing:save-draft')({}, { kind: 'business', draft: '草稿' });
  await handlers.get('bid-writing:clear-conversation')({}, 'business');
  await handlers.get('bid-writing:analyze')({}, 'technical');
  await handlers.get('bid-writing:chat')({}, { kind: 'technical', message: '写系统架构' });
  await handlers.get('bid-writing:generate')({}, { kind: 'business', request: '生成报价章节' });

  assert.deepEqual(calls, [
    ['load', 'technical'],
    ['uploadMaterials', 'business', 'template'],
    ['removeMaterial', 'technical', 'm1'],
    ['setMaterialEnabled', 'technical', 'm1', false],
    ['saveInstruction', 'business', '严格按模板'],
    ['saveDraft', 'business', '草稿'],
    ['clearConversation', 'business'],
    ['analyze', 'technical'],
    ['chat', 'technical', '写系统架构'],
    ['generate', 'business', '生成报价章节'],
  ]);
});
test('registers project management channels and forwards project-aware loads', async () => {
  const handlers = new Map();
  const calls = [];
  const ipcMain = { handle: (channel, handler) => handlers.set(channel, handler) };
  const bidWritingWorkspace = {
    listProjects: () => calls.push(['listProjects']),
    createProject: (payload) => calls.push(['createProject', payload]),
    setActiveProject: (projectId) => calls.push(['setActiveProject', projectId]),
    load: (kind, projectId) => calls.push(['load', kind, projectId]),
  };

  registerBidWritingIpc({ bidWritingWorkspace, ipcMain });
  assert.equal(handlers.has('bid-writing:list-projects'), true);
  assert.equal(handlers.has('bid-writing:create-project'), true);
  assert.equal(handlers.has('bid-writing:set-active-project'), true);

  await handlers.get('bid-writing:list-projects')({});
  await handlers.get('bid-writing:create-project')({}, { name: 'Alpha' });
  await handlers.get('bid-writing:set-active-project')({}, 'project-1');
  await handlers.get('bid-writing:load')({}, { kind: 'technical', projectId: 'project-1' });

  assert.deepEqual(calls, [
    ['listProjects'],
    ['createProject', { name: 'Alpha' }],
    ['setActiveProject', 'project-1'],
    ['load', 'technical', 'project-1'],
  ]);
});
