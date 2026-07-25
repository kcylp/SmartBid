const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');

const clientRoot = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(clientRoot, relativePath), 'utf8');
const documentModeEntryUrl = pathToFileURL(
  path.join(clientRoot, 'src/shared/services/documentModeEntry.mjs'),
).href;

function readMenuEntry(source, id) {
  const match = source.match(new RegExp(
    `id:\\s*'${id}',[\\s\\S]*?label:\\s*'([^']+)',[\\s\\S]*?description:\\s*'([^']+)'`,
  ));
  assert.ok(match, `missing menu entry: ${id}`);
  return { label: match[1], description: match[2] };
}

test('technical plan entry never describes its deliverable as a bid document', () => {
  const technical = readMenuEntry(read('src/app/menuConfig.ts'), 'technical-plan');
  assert.doesNotMatch(technical.description, /标书/);
});

test('business bid entry exposes the searchable 标书 keyword in its label', () => {
  const business = readMenuEntry(read('src/app/menuConfig.ts'), 'business-bid');
  assert.match(business.label, /标书/);
});

test('business and technical modes expose distinct non-empty identity labels', async () => {
  const { DOCUMENT_MODE_OPTIONS } = await import(documentModeEntryUrl);
  assert.ok(DOCUMENT_MODE_OPTIONS.business.badgeLabel.trim());
  assert.ok(DOCUMENT_MODE_OPTIONS.technical.badgeLabel.trim());
  assert.notEqual(
    DOCUMENT_MODE_OPTIONS.business.badgeLabel,
    DOCUMENT_MODE_OPTIONS.technical.badgeLabel,
  );
});

test('empty business workspace requires document mode confirmation', async () => {
  const { shouldConfirmDocumentModeEntry } = await import(documentModeEntryUrl);
  assert.equal(
    shouldConfirmDocumentModeEntry('business-bid', {
      businessWorkspace: {
        instruction: '',
        analysis: '',
        materials: [],
        messages: [],
        draft: '',
      },
    }),
    true,
  );
});

test('existing business content continues without document mode confirmation', async () => {
  const { shouldConfirmDocumentModeEntry } = await import(documentModeEntryUrl);
  assert.equal(
    shouldConfirmDocumentModeEntry('business-bid', {
      businessWorkspace: {
        instruction: '',
        analysis: '',
        materials: [{ id: 'material-1' }],
        messages: [],
        draft: '',
      },
    }),
    false,
  );
});

test('existing technical progress continues without document mode confirmation', async () => {
  const { shouldConfirmDocumentModeEntry } = await import(documentModeEntryUrl);
  assert.equal(
    shouldConfirmDocumentModeEntry('technical-plan', {
      technicalState: {
        step: 'outline-generation',
        tenderFile: { id: 'tender-1' },
        tenderFiles: [],
        originalPlanFile: null,
        projectOverview: '',
        techRequirements: '',
        bidSections: [],
        outlineData: null,
        globalFacts: [],
        contentGenerationSections: {},
        contentGenerationPlans: {},
      },
    }),
    false,
  );
});

test('document mode selection resolves to different real workflow routes', async () => {
  const { resolveDocumentModeTarget } = await import(documentModeEntryUrl);
  assert.equal(resolveDocumentModeTarget('business', 'technical-plan'), 'business-bid');
  assert.equal(resolveDocumentModeTarget('technical', 'business-bid'), 'technical-plan');
  assert.equal(
    resolveDocumentModeTarget('technical', 'existing-plan-expansion'),
    'existing-plan-expansion',
  );
});

test('sidebar assigns distinct icons to the three document workflow entries', () => {
  const source = read('src/components/Sidebar.tsx');
  const iconNames = [
    'technical-plan',
    'existing-plan-expansion',
    'business-bid',
  ].map((section) => {
    const match = source.match(new RegExp(`'${section}':\\s*([A-Za-z0-9_]+)`));
    assert.ok(match, `missing sidebar icon mapping: ${section}`);
    return match[1];
  });
  assert.equal(new Set(iconNames).size, 3);
});

test('business and technical workbenches have explicit visual mode styles', () => {
  const source = read('src/styles/feature-bid-writing.css');
  assert.match(source, /\.bid-writing-workbench\.is-business\b/);
  assert.match(source, /\.bid-writing-workbench\.is-technical\b/);
  assert.match(source, /\.bid-writing-mode-badge\b/);
});

test('technical six-step workflow keeps a visible document mode banner', () => {
  const source = read('src/features/technical-plan/pages/TechnicalPlanHome.tsx');
  assert.match(source, /technical-plan-mode-banner/);
  assert.match(source, /当前文档：技术方案/);
  assert.match(source, /生成技术方案/);
  assert.match(source, /已有方案扩写/);
});
