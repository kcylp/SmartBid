import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildBusinessDraftOutline } from './businessDraftOutline.mjs';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

function compact(item) {
  return {
    id: item.id,
    title: item.title,
    content: item.content,
    children: item.children?.map(compact),
  };
}

test('builds a stable H1/H2/H3 outline and keeps parent content', () => {
  const result = buildBusinessDraftOutline([
    '# 商务响应',
    '一级正文。',
    '## 报价说明',
    '二级正文。',
    '### 价格构成',
    '三级正文。',
    '## 交付承诺',
    '交付正文。',
  ].join('\n'), '商务标');

  assert.equal(result.strategy, 'markdown');
  assert.equal(result.warning, undefined);
  assert.deepEqual(result.outline.map(compact), [{
    id: '1',
    title: '商务响应',
    content: '一级正文。',
    children: [
      {
        id: '1.1',
        title: '报价说明',
        content: '二级正文。',
        children: [{ id: '1.1.1', title: '价格构成', content: '三级正文。', children: undefined }],
      },
      { id: '1.2', title: '交付承诺', content: '交付正文。', children: undefined },
    ],
  }]);
});

test('falls back to Chinese numbering only when at least two top-level sections exist', () => {
  const result = buildBusinessDraftOutline([
    '一、投标函',
    '投标函正文。',
    '（一）承诺事项',
    '承诺正文。',
    '1. 交付期限',
    '期限正文。',
    '二、报价表',
    '报价正文。',
  ].join('\n'), '商务标');

  assert.equal(result.strategy, 'chinese-numbering');
  assert.equal(result.outline.length, 2);
  assert.equal(result.outline[0].title, '投标函');
  assert.equal(result.outline[0].children?.[0].title, '承诺事项');
  assert.equal(result.outline[0].children?.[0].children?.[0].title, '交付期限');
  assert.equal(result.outline[1].id, '2');
});

test('keeps introductory text before the first heading as document preamble', () => {
  const markdown = buildBusinessDraftOutline([
    '本投标文件对招标要求作出完整响应。',
    '',
    '# 商务响应',
    '章节正文。',
  ].join('\n'), '商务标');
  const chinese = buildBusinessDraftOutline([
    '本投标文件对招标要求作出完整响应。',
    '',
    '一、投标函',
    '投标函正文。',
    '二、报价说明',
    '报价正文。',
  ].join('\n'), '商务标');

  assert.equal(markdown.preamble, '本投标文件对招标要求作出完整响应。');
  assert.equal(markdown.outline[0].content, '章节正文。');
  assert.equal(chinese.preamble, '本投标文件对招标要求作出完整响应。');
  assert.equal(chinese.outline[0].content, '投标函正文。');
});

test('keeps numbered factual lists as body content during Chinese numbering fallback', () => {
  const result = buildBusinessDraftOutline([
    '一、履约安排',
    '（一）工期承诺',
    '1. 工期 90 天',
    '2. 质保期 24 个月',
    '二、报价说明',
    '报价正文。',
  ].join('\n'), '商务标');

  assert.equal(result.strategy, 'chinese-numbering');
  assert.equal(result.outline[0].children?.[0].title, '工期承诺');
  assert.equal(result.outline[0].children?.[0].children, undefined);
  assert.equal(result.outline[0].children?.[0].content, '1. 工期 90 天\n2. 质保期 24 个月');
});

test('keeps parenthesized factual lines as body while preserving a real Chinese heading', () => {
  const result = buildBusinessDraftOutline([
    '一、履约安排',
    '（1）工期 90 天',
    '（一）90 个日历日',
    '（一）项目概述',
    '项目正文。',
    '二、报价说明',
    '报价正文。',
  ].join('\n'), '商务标');

  assert.equal(result.strategy, 'chinese-numbering');
  assert.equal(result.outline[0].content, '（1）工期 90 天\n（一）90 个日历日');
  assert.equal(result.outline[0].children?.[0].title, '项目概述');
  assert.equal(result.outline[0].children?.[0].content, '项目正文。');
});

test('uses one chapter and returns the required UI warning when no structure exists', () => {
  const result = buildBusinessDraftOutline('这是没有章节标题的完整商务标草稿。', '商务标文件');

  assert.equal(result.strategy, 'single');
  assert.equal(result.warning, '建议为草稿添加章节标题');
  assert.deepEqual(result.outline.map(compact), [{
    id: '1',
    title: '商务标文件',
    content: '这是没有章节标题的完整商务标草稿。',
    children: undefined,
  }]);
});

test('does not treat fenced code content as Markdown headings', () => {
  const result = buildBusinessDraftOutline([
    '~~~text',
    '# 这不是章节',
    '~~~',
    '普通正文。',
  ].join('\n'), '商务标');

  assert.equal(result.strategy, 'single');
  assert.match(result.outline[0].content || '', /# 这不是章节/);
});

test('DocumentWritingWorkbench sends the parsed outline and surfaces the parser warning', () => {
  const componentPath = path.resolve(currentDir, '../components/DocumentWritingWorkbench.tsx');
  const source = fs.readFileSync(componentPath, 'utf8');

  assert.match(source, /buildBusinessDraftOutline/);
  assert.match(source, /outline:\s*outlineResult\.outline/);
  assert.match(source, /preamble:\s*outlineResult\.preamble/);
  assert.match(source, /if \(outlineResult\.warning\)/);
  assert.match(source, /showToast\(outlineResult\.warning, 'info'\)/);
});
