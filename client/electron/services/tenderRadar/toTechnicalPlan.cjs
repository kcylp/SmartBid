'use strict';

function cleanInline(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

function formatBudget(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return '';
  return `${(amount / 10000).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 万元`;
}

function buildTenderAnnouncementMarkdown(announcement = {}) {
  const title = cleanInline(announcement.title);
  if (!title) throw new Error('公告标题不能为空');

  const metadata = [
    ['公告来源', announcement.sourceName || announcement.sourceId],
    ['公告类型', announcement.noticeTypeLabel || announcement.noticeType],
    ['项目编号', announcement.projectNumber],
    ['采购/招标人', announcement.purchaserName],
    ['代理机构', announcement.agencyName],
    ['所属地区', announcement.province],
    ['发布时间', announcement.publishTime],
    ['投标截止', announcement.bidDeadline],
    ['预算金额', formatBudget(announcement.budgetAmount)],
    ['原公告', announcement.sourceUrl],
  ].filter(([, value]) => cleanInline(value));

  const body = String(announcement.rawContent || '').trim()
    || '该数据源暂未返回公告正文，请通过“原公告”链接查看完整内容和附件。';

  return [
    `# ${title}`,
    '',
    '> 本文档由“招标雷达”转入，用于后续招标文件分析与技术方案编制。正式投标前请以原公告及附件为准。',
    '',
    '## 公告信息',
    '',
    ...metadata.map(([label, value]) => `- ${label}：${cleanInline(value)}`),
    '',
    '## 公告正文',
    '',
    body,
    '',
  ].join('\n');
}

module.exports = {
  buildTenderAnnouncementMarkdown,
  formatBudget,
};