const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const hookPath = path.join(__dirname, 'useTechnicalPlanWorkflow.ts');
const homePath = path.join(__dirname, '..', 'pages', 'TechnicalPlanHome.tsx');

test('technical plan UI resolves bid project and never hydrates authoritative state from global localStorage', () => {
  const source = fs.readFileSync(hookPath, 'utf8');
  assert.doesNotMatch(source, /technicalPlanStorage/);
  assert.match(source, /bidWriting\.listProjects\(\)/);
  assert.match(source, /technicalPlan\.loadState\(projectId\)/);
  assert.match(source, /window\.addEventListener\('focus', loadCurrentProjectState\)/);
});

test('formal technical export reloads and validates the current project before building its payload', () => {
  const source = fs.readFileSync(homePath, 'utf8');
  assert.match(source, /technicalPlan\.loadState\(exportProjectId\)/);
  assert.match(source, /currentState\.projectId !== exportProjectId/);
  assert.match(source, /collectTechnicalExportMaterials\(exportState\)/);
  assert.match(source, /outline: exportState\.outlineData\.outline/);
  assert.match(source, /citichic-technical-plan-requirements:' \+ activeTechnicalProjectId/);
});
