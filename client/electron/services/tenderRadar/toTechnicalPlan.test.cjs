'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTenderAnnouncementMarkdown } = require('./toTechnicalPlan.cjs');

test('builds a complete technical-plan markdown document from a radar announcement', () => {
  const markdown = buildTenderAnnouncementMarkdown({
    title: '煤矿巡检机器人采购项目',
    sourceName: '中国政府采购网',
    sourceUrl: 'https://example.com/tender/1',
    noticeTypeLabel: '招标公告',
    projectNumber: 'KC-2026-001',
    purchaserName: '某矿业集团',
    agencyName: '某招标公司',
    province: '河南',
    publishTime: '2026-07-17',
    bidDeadline: '2026-08-01',
    budgetAmount: 12500000,
    rawContent: '采购防爆巡检机器人及配套平台。',
  });

  assert.match(markdown, /^# 煤矿巡检机器人采购项目/m);
  assert.match(markdown, /项目编号：KC-2026-001/);
  assert.match(markdown, /预算金额：1,250\.00 万元/);
  assert.match(markdown, /原公告：https:\/\/example\.com\/tender\/1/);
  assert.match(markdown, /采购防爆巡检机器人及配套平台。/);
});

test('rejects announcements without a title', () => {
  assert.throws(() => buildTenderAnnouncementMarkdown({ rawContent: 'content' }), /公告标题不能为空/);
});

test('uses explicit fallback text when the source has no detail body', () => {
  const markdown = buildTenderAnnouncementMarkdown({ title: '测试公告', rawContent: '' });
  assert.match(markdown, /该数据源暂未返回公告正文/);
});