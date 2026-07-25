const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const clientRoot = path.resolve(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(clientRoot, relativePath), 'utf8');
}

function cssRule(source, selector) {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = source.match(new RegExp(`${escapedSelector}\\s*\\{([\\s\\S]*?)\\}`));
  assert.ok(match, `Missing CSS rule: ${selector}`);
  return match[1];
}

function withoutCssComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '');
}

test('global app dialog constrains height while keeping message scrollable and actions reachable', () => {
  const source = read('src/styles/shared-dialog.css');
  const dialogRule = cssRule(source, '.app-dialog');
  const messageRule = cssRule(source, '.app-dialog-message');
  const actionsRule = cssRule(source, '.app-dialog-actions');

  assert.match(dialogRule, /max-height:\s*min\([^;]+100vh[^;]+\)/);
  assert.match(dialogRule, /overflow:\s*hidden/);
  assert.match(messageRule, /min-height:\s*0/);
  assert.match(messageRule, /overflow:\s*auto/);
  assert.match(actionsRule, /flex:\s*0\s+0\s+auto/);
});

test('writing prompt textareas have no fixed maximum height and keep useful row fallbacks', () => {
  const css = read('src/styles/feature-bid-writing.css');
  const workbench = read('src/features/bid-writing/components/DocumentWritingWorkbench.tsx');
  const contentEdit = read('src/features/technical-plan/pages/ContentEditPage.tsx');

  assert.doesNotMatch(cssRule(css, '.instruction-section textarea'), /max-height:\s*180px/);
  assert.doesNotMatch(cssRule(css, '.bid-writing-composer textarea'), /max-height:\s*160px/);
  assert.match(workbench, /<textarea\s+rows=\{6\}\s+value=\{instruction\}/);
  assert.match(workbench, /<textarea\s+rows=\{5\}\s+value=\{request\}/);
  assert.match(workbench, /<textarea\s+rows=\{16\}\s+value=\{draft\}/);
  assert.match(contentEdit, /<textarea\s+rows=\{8\}\s+value=\{regenerateRequirement\}/);
});

test('HTML image type editor keeps a useful fluid height without blocking dialog shrink', () => {
  const source = read('src/styles/feature-technical-plan.css');
  const rule = cssRule(source, '.html-image-types-card textarea');

  assert.match(rule, /height:\s*clamp\(/);
  assert.match(rule, /min-height:\s*0/);
  assert.doesNotMatch(rule, /min-height:\s*260px/);
});

test('short viewport rules lower workbench floors and preserve normal typography', () => {
  const bidWriting = read('src/styles/feature-bid-writing.css');
  const technicalPlan = read('src/styles/feature-technical-plan.css');
  const bidShortViewport = bidWriting.slice(bidWriting.lastIndexOf('@media (max-height: 46rem)'));
  const technicalShortViewport = technicalPlan.slice(technicalPlan.lastIndexOf('@media (max-height: 46rem)'));

  assert.match(bidShortViewport, /max-height:\s*calc\(100vh - 10rem\)/);
  assert.match(bidShortViewport, /\.bid-writing-body\s*\{[^}]*overflow:\s*auto/);
  assert.match(bidShortViewport, /@media \(max-width: 51\.25rem\) and \(max-height: 46rem\)/);
  assert.match(bidShortViewport, /grid-template-rows:\s*auto minmax\(min\(24rem, 62vh\), 1fr\)/);
  assert.doesNotMatch(bidShortViewport, /font-size\s*:/);
  assert.match(technicalShortViewport, /\.analysis-result-card textarea\s*\{[^}]*min-height:\s*clamp\(/);
  assert.doesNotMatch(technicalShortViewport, /font-size\s*:/);
});

test('material analysis uses content-sized space while long analysis remains scrollable', () => {
  const bidWriting = read('src/styles/feature-bid-writing.css');
  const mainRule = cssRule(bidWriting, '.bid-writing-main');
  const analysisRule = cssRule(bidWriting, '.bid-writing-analysis');
  const contentRule = cssRule(bidWriting, '.bid-writing-analysis-content');

  assert.match(mainRule, /grid-template-rows:\s*auto minmax\(17\.5rem, 1fr\)/);
  assert.match(analysisRule, /max-height:\s*clamp\(/);
  assert.match(contentRule, /overflow:\s*auto/);
  assert.doesNotMatch(mainRule, /0\.38fr|145px/);
});

test('content generation option list keeps its existing scroll contract', () => {
  const technicalPlan = read('src/styles/feature-technical-plan.css');
  const listRule = cssRule(technicalPlan, '.content-generation-config-list');

  assert.match(listRule, /min-height:\s*0/);
  assert.match(listRule, /overflow:\s*auto/);
});

test('technical plan requirements remain parsed and reachable above the toolbar on short displays', () => {
  const technicalPlan = withoutCssComments(read('src/styles/feature-technical-plan.css'));
  const panelRule = cssRule(technicalPlan, '.technical-plan-requirements-panel');
  const textareaRule = cssRule(technicalPlan, '.technical-plan-requirements-textarea');
  const shortViewport = technicalPlan.slice(technicalPlan.lastIndexOf('@media (max-height: 46rem)'));

  assert.match(panelRule, /display:\s*grid/);
  assert.match(textareaRule, /width:\s*100%/);
  assert.match(shortViewport, /\.technical-workbench\s*\{[^}]*overflow-y:\s*auto/);
  assert.match(shortViewport, /\.technical-workbench\s*>\s*\.plan-step-body\s*\{[^}]*height:\s*auto/);
  assert.match(shortViewport, /\.technical-workbench\s*>\s*\.plan-step-body\s*\{[^}]*overflow:\s*visible/);
  assert.match(shortViewport, /\.technical-workbench\s*>\s*\.floating-toolbar\s*\{[^}]*position:\s*static/);
  assert.match(shortViewport, /\.technical-workbench\s*>\s*\.floating-toolbar\s*\{[^}]*flex:\s*0\s+0\s+auto/);
});

test('writing workbench header adapts to its own available width beside the app sidebar', () => {
  const source = withoutCssComments(read('src/styles/feature-bid-writing.css'));
  const workbenchRule = cssRule(source, '.bid-writing-workbench');
  const containerQuery = source.slice(source.indexOf('@container (max-width: 64rem)'));

  assert.match(workbenchRule, /container-type:\s*inline-size/);
  assert.match(containerQuery, /\.bid-writing-header\s*\{[^}]*align-items:\s*flex-start/);
  assert.match(containerQuery, /\.bid-writing-title-block\s*\{[^}]*width:\s*100%/);
  assert.match(containerQuery, /\.bid-writing-header-actions\s*\{[^}]*width:\s*100%/);
  assert.match(containerQuery, /\.bid-writing-header-actions\s*\{[^}]*flex-wrap:\s*wrap/);
});
