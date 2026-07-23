const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createBidWritingWorkspace } = require('./bidWritingWorkspace.cjs');

function createHarness() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-bid-writing-'));
  const calls = [];
  const service = createBidWritingWorkspace({
    app: { getPath: () => root },
    fileService: {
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
    aiService: {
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
