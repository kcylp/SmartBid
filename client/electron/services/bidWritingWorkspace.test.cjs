const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createBidWritingWorkspace } = require('./bidWritingWorkspace.cjs');

function createHarness(overrides = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-bid-writing-'));
  const calls = [];
  const service = createBidWritingWorkspace({
    app: { getPath: () => root },
    fileService: overrides.fileService || {
      async importTechnicalPlanDocument() {
        return {
          success: true,
          documents: [
            { file_name: '技术协议.docx', file_content: '设备工作温度为 -20℃ 至 50℃。', parser_provider: 'local' },
            { file_name: '产品手册.pdf', file_content: '机器人负载能力为 80kg。', parser_provider: 'local' },
          ],
        };
      },
    },
    aiService: overrides.aiService || {
      async chat(request) {
        calls.push(request);
        return '已依据资料生成。';
      },
    },
  });
  return { root, calls, service };
}

test('uploads multiple source documents and persists them locally', async (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));

  const result = await harness.service.uploadMaterials('technical', 'product');
  assert.equal(result.success, true);
  assert.equal(result.workspace.materials.length, 2);
  assert.equal(result.workspace.materials[0].role, 'product');
  assert.match(harness.service.load('technical').materials[0].content, /工作温度/);
});

test('technical chat is grounded in enabled source material and persists conversation', async (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));
  await harness.service.uploadMaterials('technical', 'product');
  harness.service.saveInstruction('technical', '使用正式投标语言，所有参数必须有资料依据。');

  const result = await harness.service.chat('technical', '编写主要技术参数响应。');
  const prompt = harness.calls[0].messages.map((message) => message.content).join('\n');
  assert.match(prompt, /技术协议\.docx/);
  assert.match(prompt, /机器人负载能力为 80kg/);
  assert.match(prompt, /资料没有明确说明/);
  assert.equal(result.workspace.messages.length, 2);
  assert.equal(harness.service.load('technical').messages[1].role, 'assistant');
});

test('historical technical material is reference-only and current project facts take priority', async (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));
  await harness.service.uploadMaterials('technical', 'history');

  await harness.service.chat('technical', '按新项目要求编写技术响应。');
  const prompt = harness.calls[0].messages.map((message) => message.content).join('\n');
  assert.match(prompt, /历史技术方案/);
  assert.match(prompt, /仅用于借鉴章节结构、表达方式和排版组织/);
  assert.match(prompt, /招标文件和技术协议是当前项目事实的最高优先级/);
  assert.match(prompt, /旧项目名称、地址、参数、金额、日期、证书/);
  assert.match(prompt, /待补充/);
});

test('business generation follows uploaded template and stores editable draft', async (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));
  await harness.service.uploadMaterials('business', 'template');

  const result = await harness.service.generate('business', '生成商务响应初稿');
  const prompt = harness.calls[0].messages.map((message) => message.content).join('\n');
  assert.match(prompt, /优先保持商务模板的章节顺序、字段名称和表格口径/);
  assert.equal(result.workspace.draft, '已依据资料生成。');
  assert.ok(result.workspace.draft_updated_at);
});

test('business generation supports historical bids as a structure reference without reusing old facts', async (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));
  await harness.service.uploadMaterials('business', 'history');

  await harness.service.generate('business', '根据新项目招标文件生成商务标初稿。');
  const prompt = harness.calls[0].messages.map((message) => message.content).join('\n');
  assert.match(prompt, /历史商务标\/案例/);
  assert.match(prompt, /仅用于借鉴章节结构、字段组织、表格形式和表达方式/);
  assert.match(prompt, /新项目招标文件、公司资料和报价资料决定当前项目事实/);
  assert.match(prompt, /旧项目名称、单位名称、地址、金额、日期、证书编号、人员和业绩/);
});

test('migrates legacy global workspaces into a deterministic project without data loss', (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));
  const workspaceDirectory = path.join(harness.root, 'workspace');
  fs.mkdirSync(workspaceDirectory, { recursive: true });
  fs.writeFileSync(path.join(workspaceDirectory, 'bid_writing_workspace.json'), JSON.stringify({
    technical: {
      kind: 'technical',
      instruction: 'legacy instruction',
      draft: 'legacy technical draft',
      materials: [],
      messages: [],
    },
    business: {
      kind: 'business',
      draft: 'legacy business draft',
      materials: [],
      messages: [],
    },
  }, null, 2), 'utf8');

  const technical = harness.service.load('technical');
  const projects = harness.service.listProjects();
  const persisted = JSON.parse(fs.readFileSync(path.join(workspaceDirectory, 'bid_writing_workspace.json'), 'utf8'));

  assert.equal(technical.project_id, 'legacy-project');
  assert.equal(technical.draft, 'legacy technical draft');
  assert.equal(projects.active_project_id, 'legacy-project');
  assert.equal(projects.projects.length, 1);
  assert.equal(persisted.schema_version, 2);
  assert.equal(persisted.workspaces['legacy-project'].business.draft, 'legacy business draft');
  assert.equal(projects.projects[0].name, '\u5386\u53f2\u5de5\u4f5c\u533a');
  assert.ok(fs.existsSync(path.join(workspaceDirectory, 'bid_writing_workspace.v1.backup.json')));
});

test('creates and switches isolated project workspaces', (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));

  const firstProject = harness.service.createProject({ name: 'Project Alpha' });
  harness.service.saveDraft('technical', 'Alpha technical draft');
  harness.service.saveInstruction('business', 'Alpha business rules');

  const secondProject = harness.service.createProject({ name: 'Project Beta' });
  assert.notEqual(secondProject.id, firstProject.id);
  assert.equal(harness.service.load('technical').draft, '');
  harness.service.saveDraft('technical', 'Beta technical draft');

  harness.service.setActiveProject(firstProject.id);
  assert.equal(harness.service.load('technical').draft, 'Alpha technical draft');
  assert.equal(harness.service.load('business').instruction, 'Alpha business rules');

  harness.service.setActiveProject(secondProject.id);
  assert.equal(harness.service.load('technical').draft, 'Beta technical draft');
  assert.equal(harness.service.load('business').instruction, '');
});

test('stores export history inside the originating project', (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));

  const alpha = harness.service.createProject({ name: 'Alpha' });
  harness.service.recordExport(alpha.id, {
    kind: 'business',
    file_name: 'alpha.docx',
    path: 'C:/exports/alpha.docx',
    sha256: 'abc123',
    size_bytes: 1024,
  });
  const beta = harness.service.createProject({ name: 'Beta' });

  assert.equal(harness.service.listExportHistory(beta.id).length, 0);
  assert.equal(harness.service.listExportHistory(alpha.id).length, 1);
  assert.equal(harness.service.listExportHistory(alpha.id, 'technical').length, 0);
  assert.equal(harness.service.listExportHistory(alpha.id, 'business')[0].file_name, 'alpha.docx');
  assert.ok(harness.service.listExportHistory(alpha.id)[0].exported_at);
});


test('uses readable default project names and keeps explicit project context on early returns', async (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));

  const initial = harness.service.listProjects();
  assert.equal(initial.projects[0].name, '\u5f53\u524d\u9879\u76ee');

  const alpha = harness.service.createProject({ name: 'Alpha' });
  harness.service.createProject({ name: 'Beta' });
  const result = await harness.service.chat('technical', '', alpha.id);

  assert.equal(result.success, false);
  assert.equal(result.workspace.project_id, alpha.id);
});

test('upload cancellation returns the workspace that initiated the operation', async (t) => {
  let resolveImport;
  const harness = createHarness({
    fileService: {
      importTechnicalPlanDocument() {
        return new Promise((resolve) => { resolveImport = resolve; });
      },
    },
  });
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));

  const alpha = harness.service.createProject({ name: 'Alpha' });
  const pending = harness.service.uploadMaterials('technical', 'tender', alpha.id);
  harness.service.createProject({ name: 'Beta' });
  resolveImport({ success: false, message: '\u7528\u6237\u53d6\u6d88' });
  const result = await pending;

  assert.equal(result.success, false);
  assert.equal(result.workspace.project_id, alpha.id);
});

test('isolates corrupt workspace JSON instead of silently overwriting it', (t) => {
  const harness = createHarness();
  t.after(() => fs.rmSync(harness.root, { recursive: true, force: true }));
  const workspaceDirectory = path.join(harness.root, 'workspace');
  fs.mkdirSync(workspaceDirectory, { recursive: true });
  const workspacePath = path.join(workspaceDirectory, 'bid_writing_workspace.json');
  fs.writeFileSync(workspacePath, '{not-json', 'utf8');

  const projects = harness.service.listProjects();
  const isolated = fs.readdirSync(workspaceDirectory).filter((name) => name.startsWith('bid_writing_workspace.corrupt-'));

  assert.equal(projects.projects[0].name, '\u5f53\u524d\u9879\u76ee');
  assert.equal(isolated.length, 1);
  assert.equal(fs.readFileSync(path.join(workspaceDirectory, isolated[0]), 'utf8'), '{not-json');
  assert.equal(fs.existsSync(workspacePath), false);
});
