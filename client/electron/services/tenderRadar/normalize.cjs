'use strict';

const crypto = require('node:crypto');

function cleanText(value) {
  return String(value == null ? '' : value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeForFingerprint(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[\s\-_（）()\[\]【】,，.。:：;；'""]/g, '');
}

function buildFingerprint({ title, purchaserName, projectNumber, province, publishDate }) {
  const raw = [
    normalizeForFingerprint(title),
    normalizeForFingerprint(purchaserName),
    normalizeForFingerprint(projectNumber),
    normalizeForFingerprint(province),
    normalizeForFingerprint(publishDate ? String(publishDate).slice(0, 10) : ''),
  ].join('|');
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

const INDUSTRY_RULES = [
  { category: 'COAL_MINE', label: '煤矿', words: ['煤矿','矿井','井下','综采','综掘','采煤机','掘进机','液压支架','刮板输送机','选煤厂','洗煤厂','瓦斯','矿用防爆','煤安','煤矿智能化','智慧煤矿','矿用机器人','巡检机器人','防爆机器人','煤流'] },
  { category: 'NON_COAL_MINE', label: '非煤矿山', words: ['非煤矿山','金矿','铜矿','铁矿','钼矿','镍矿','锂矿','稀土','铝土矿','磷矿','石灰石矿','砂石骨料','露天矿','地下矿山','采矿','凿岩','铲运机','矿用卡车','破碎','筛分','磨矿','尾矿'] },
  { category: 'INDUSTRIAL_ROBOT', label: '工业机器人', words: ['工业机器人','机器人','机械臂','机械手','AGV','智能仓储','自动化产线','自动化改造','智能制造','焊接机器人','码垛','上下料','视觉检测','无人化'] },
  { category: 'GENERAL_AUTOMATION', label: '通用自动化', words: ['自动化','智能化改造','控制系统','PLC','DCS','SCADA','变频','传感器','仪器仪表','电气成套'] },
];

function classifyIndustry(title, content) {
  const haystack = (cleanText(title) + ' ' + cleanText(content)).toLowerCase();
  let best = { category: 'OTHER', label: '其他', score: 0 };
  for (const rule of INDUSTRY_RULES) {
    let score = 0;
    for (const word of rule.words) {
      if (haystack.includes(word.toLowerCase())) score += 1;
    }
    if (score > best.score) best = { category: rule.category, label: rule.label, score };
  }
  return best;
}

const NOTICE_TYPE_MAP = [
  { type: 'TENDER', label: '招标公告', words: ['招标公告','公开招标','邀请招标','采购公告','招标预审'] },
  { type: 'CANDIDATE_RESULT', label: '中标候选人', words: ['中标候选人','预中标','成交候选人'] },
  { type: 'AWARD_RESULT', label: '中标结果', words: ['中标结果','中标公告','成交结果','成交公告','结果公告'] },
  { type: 'CORRECTION', label: '更正公告', words: ['更正公告','变更公告','澄清','补遗','答疑'] },
  { type: 'TERMINATED', label: '终止/废标', words: ['终止','废标','流标'] },
];

function classifyNoticeType(title) {
  const t = cleanText(title);
  for (const rule of NOTICE_TYPE_MAP) {
    if (rule.words.some((w) => t.includes(w))) return { type: rule.type, label: rule.label };
  }
  return { type: 'OTHER', label: '其他' };
}

const PROVINCES = ['北京','天津','河北','山西','内蒙古','辽宁','吉林','黑龙江','上海','江苏','浙江','安徽','福建','江西','山东','河南','湖北','湖南','广东','广西','海南','重庆','四川','贵州','云南','西藏','陕西','甘肃','青海','宁夏','新疆'];

function detectProvince(text) {
  const t = cleanText(text);
  for (const p of PROVINCES) {
    if (t.includes(p)) return p;
  }
  return '';
}

function extractBudget(text) {
  const t = cleanText(text);
  const patterns = [
    /预算金额[：:\s]*([0-9,.]+)\s*(万元|元)/,
    /最高限价[：:\s]*([0-9,.]+)\s*(万元|元)/,
    /项目预算[：:\s]*([0-9,.]+)\s*(万元|元)/,
    /([0-9,.]+)\s*万元/,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m) {
      const num = parseFloat(String(m[1]).replace(/,/g, ''));
      if (Number.isFinite(num)) {
        const unit = m[2] === '元' ? 1 : 10000;
        return Math.round(num * unit * 100) / 100;
      }
    }
  }
  return null;
}

function extractDeadline(text) {
  const t = cleanText(text);
  const patterns = [
    /(?:投标截止|递交投标文件截止|截止时间|开标时间)[^0-9]{0,20}([0-9]{4})[年\-\/\.]([0-9]{1,2})[月\-\/\.]([0-9]{1,2})/,
    /([0-9]{4})[年\-\/\.]([0-9]{1,2})[月\-\/\.]([0-9]{1,2})[^0-9]{0,10}(?:截止|开标)/,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m) {
      const y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
      if (y >= 2020 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      }
    }
  }
  return '';
}

function normalizeAnnouncement(raw, sourceId) {
  const title = cleanText(raw.title);
  const content = cleanText(raw.content || raw.description || '');
  const industry = classifyIndustry(title, content);
  const noticeType = classifyNoticeType(title);
  const province = cleanText(raw.province) || detectProvince(title + ' ' + content);
  const publishDate = raw.publishTime ? String(raw.publishTime).slice(0, 10) : '';
  const budgetAmount = raw.budgetAmount != null ? raw.budgetAmount : extractBudget(content);
  const bidDeadline = raw.bidDeadline || extractDeadline(content);
  const fingerprint = buildFingerprint({
    title,
    purchaserName: raw.purchaserName || raw.tendererName || '',
    projectNumber: raw.projectNumber || '',
    province,
    publishDate,
  });
  return {
    source_id: sourceId,
    source_notice_id: cleanText(raw.externalId || ''),
    source_url: cleanText(raw.sourceUrl),
    title,
    notice_type: noticeType.type,
    notice_type_label: noticeType.label,
    industry_category: industry.category,
    industry_label: industry.label,
    project_number: cleanText(raw.projectNumber || ''),
    purchaser_name: cleanText(raw.purchaserName || raw.tendererName || ''),
    agency_name: cleanText(raw.agencyName || ''),
    province,
    publish_time: publishDate,
    bid_deadline: bidDeadline,
    budget_amount: budgetAmount,
    raw_content: content.slice(0, 12000),
    content_hash: crypto.createHash('sha256').update(title + '|' + content, 'utf8').digest('hex'),
    project_fingerprint: fingerprint,
    attachments_json: JSON.stringify(Array.isArray(raw.attachments) ? raw.attachments.slice(0, 20) : []),
  };
}

module.exports = { cleanText, buildFingerprint, classifyIndustry, classifyNoticeType, detectProvince, extractBudget, extractDeadline, normalizeAnnouncement, INDUSTRY_RULES };
