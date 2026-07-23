const assert = require('node:assert/strict');
const test = require('node:test');

const { __promptSafetyBuilders } = require('./contentGenerationTask.cjs');

function joined(messages) {
  return messages.map((message) => String(message.content || '')).join('\n');
}

test('cross-project reference material is limited to structure and general methods', () => {
  const messages = __promptSafetyBuilders.buildChapterContentMessages({
    chapter: { id: '1.1', title: 'Technical solution', description: 'Current tender' },
    projectOverview: 'Current project facts',
    selectedFactsText: '',
    regenerateRequirement: '',
    contentPlan: { table: { needed: false } },
    knowledgeContents: ['OLD-PROJECT-2024 old staff old amount'],
    preSectionInstruction: '',
  });
  const prompt = joined(messages);

  assert.match(prompt, /\u5176\u4ed6\u9879\u76ee/);
  assert.match(prompt, /\u53ea\u53ef\u590d\u7528\u7ed3\u6784/);
  assert.match(prompt, /\u9879\u76ee\u540d\u79f0/);
  assert.match(prompt, /\u8bc1\u4e66\u53f7/);
  assert.match(prompt, /\u4eba\u5458/);
  assert.match(prompt, /\u91d1\u989d/);
  assert.match(prompt, /\u627f\u8bfa/);
});

test('restored original-plan content is explicitly treated as same-project expansion', () => {
  const messages = __promptSafetyBuilders.buildRestoredChapterContentMessages({
    chapter: { id: '1.1', title: 'Technical solution', description: '' },
    projectOverview: 'Current project facts',
    selectedFactsText: '',
    regenerateRequirement: '',
    contentPlan: { table: { needed: false } },
    knowledgeContents: [],
    restoredContent: 'Existing same-project technical content',
  });
  const prompt = joined(messages);

  assert.match(prompt, /\u540c\u4e00\u9879\u76ee/);
  assert.match(prompt, /\u5fc5\u987b\u4fdd\u7559/);
  assert.match(prompt, /\u8bbe\u5907\u53c2\u6570/);
  assert.match(prompt, /\u4eba\u5458\u5b89\u6392/);
});

test('agent restoration prompt carries the same-project boundary', () => {
  const prompt = __promptSafetyBuilders.buildAgentRestoredChapterContentPrompt();

  assert.match(prompt, /\u540c\u4e00\u9879\u76ee/);
  assert.match(prompt, /\u5176\u4ed6\u9879\u76ee/);
  assert.match(prompt, /\u53c2\u8003\u7d20\u6750/);
  assert.match(prompt, /\u9879\u76ee\u540d\u79f0/);
  assert.match(prompt, /\u8bc1\u4e66\u53f7/);
  assert.match(prompt, /\u5177\u4f53\u53c2\u6570/);
  assert.match(prompt, /\u5de5\u671f/);
  assert.match(prompt, /\u627f\u8bfa/);
  assert.match(prompt, /\u5f85\u8865\u5145/);
});

test('original material mapping prompt identifies the input as same-project material', () => {
  const messages = __promptSafetyBuilders.buildOriginalMaterialRestoreMessages({
    targets: [],
    originalSegments: [],
    projectOverview: '',
    bidAnalysisFactsText: '',
    globalFactTitlesText: '',
  });

  assert.match(joined(messages), /\u540c\u4e00\u9879\u76ee/);
});
