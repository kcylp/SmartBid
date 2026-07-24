const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('developer stylesheet excludes retired demo and placeholder selectors', () => {
  const css = read('src/styles/feature-developer.css');
  const retiredSelectors = [
    /\.developer-secondary-/,
    /\.demo-/,
    /\.business-bid-demo\b/,
    /\.opportunity-(?:hero-card|card-list|radar-card|radar-ring)\b/,
    /\.developer-expansion-replace-check\b/,
  ];

  for (const selector of retiredSelectors) {
    assert.doesNotMatch(css, selector);
  }
});

test('developer stylesheet keeps selectors required by live developer surfaces', () => {
  const css = read('src/styles/feature-developer.css');
  const liveSources = [
    read('src/features/developer/pages/DeveloperTestPage.tsx'),
    read('src/features/developer/pages/ContentExpansionReplaceTestPage.tsx'),
    read('src/features/developer/pages/DeveloperTokenStatsWindow.tsx'),
  ].join('\n');

  for (const selector of [
    'developer-test-panel',
    'developer-expansion-replace-test-page',
    'developer-expansion-replace-panel',
    'token-stats-window',
    'token-stats-card',
  ]) {
    assert.match(css, new RegExp('\\.' + selector + '\\b'));
    assert.match(liveSources, new RegExp('[\"\'][^\"\']*\\b' + selector + '\\b'));
  }
});
