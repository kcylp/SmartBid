'use strict';

const { fetchText, TenderFetchError, humanizeErrorKind } = require('../httpClient.cjs');

const SOURCE_ID = 'ccgp';

function formatDate(d) {
  return d.getFullYear() + '%3A' + String(d.getMonth() + 1).padStart(2, '0') + '%3A' + String(d.getDate()).padStart(2, '0');
}

function stripTags(s) {
  return String(s || '').replace(/<[^>]+>/g, '').trim();
}

function parseItems(text) {
  const items = [];
  const seen = new Set();

  // 规则 V1：按 <li> 块解析
  const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let match;
  while ((match = liRegex.exec(text)) !== null) {
    const block = match[1];
    const linkMatch = block.match(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;
    const href = linkMatch[1];
    const title = stripTags(linkMatch[2]);
    if (!title || title.length < 4) continue;
    const dateMatch = block.match(/([0-9]{4}[-年][0-9]{1,2}[-月][0-9]{1,2})/);
    const spanMatch = block.match(/<span[^>]*>([\s\S]*?)<\/span>/i);
    const key = href + title;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      title,
      sourceUrl: href.startsWith('http') ? href : 'http://www.ccgp.gov.cn' + href,
      publishTime: dateMatch ? dateMatch[1].replace(/[年月]/g, '-').replace(/日/g, '') : '',
      externalId: href,
      content: spanMatch ? stripTags(spanMatch[1]) : '',
    });
    if (items.length >= 20) break;
  }
  return items;
}

function parseItemsV2(text) {
  // 规则 V2：适配新版页面结构（div 包裹 + 时间独立节点）
  const items = [];
  const seen = new Set();
  const anchorRegex = /<a[^>]*href=["']([^"']*(?:ggzy|notice|bulletin|detail|cggg)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorRegex.exec(text)) !== null) {
    const href = match[1];
    const title = stripTags(match[2]);
    if (!title || title.length < 6) continue;
    const key = href + title;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      title,
      sourceUrl: href.startsWith('http') ? href : 'http://www.ccgp.gov.cn' + href,
      publishTime: '',
      externalId: href,
      content: '',
    });
    if (items.length >= 20) break;
  }
  return items;
}

async function doFetch(baseUrl, keyword, page) {
  const now = new Date();
  const past = new Date(now.getTime() - 30 * 86400000);
  const url = baseUrl + '?searchtype=1'
    + '&page_index=' + page
    + '&bidSort=0&buyerName=&projectId=&pinMu=0&bidType=0&dbselect=bidx'
    + '&kw=' + encodeURIComponent(keyword || '')
    + '&start_time=' + formatDate(past)
    + '&end_time=' + formatDate(now)
    + '&timeType=6&displayZone=&zoneId=&pppStatus=0&agentName=';
  const { text } = await fetchText(url, { sourceId: SOURCE_ID, timeoutMs: 25000, retries: 2 });
  return text;
}

/**
 * 中国政府采购网适配器
 *
 * 该站仅提供 HTML 检索页，无 JSON API。
 * 策略：HTTPS 优先 → HTTP 降级；双正则解析（新版 + 旧版页面结构）。
 * 完全连不上时返回空结果而不是抛异常，避免拖垮整个 fetchAll。
 */
async function search({ keyword, page = 1 }) {
  const bases = ['https://search.ccgp.gov.cn/bxsearch', 'http://search.ccgp.gov.cn/bxsearch'];
  let lastError = null;
  let text = null;

  for (const base of bases) {
    try {
      text = await doFetch(base, keyword, page);
      if (text && text.length > 200) break;
    } catch (error) {
      lastError = error;
      text = null;
    }
  }

  if (!text) {
    // 整站不可达：返回空结果，让其他源继续，不抛异常拖垮整体采集
    const reason = lastError instanceof TenderFetchError
      ? humanizeErrorKind(lastError.kind)
      : (lastError ? String(lastError.message || lastError) : '中国政府采购网不可达');
    return { items: [], hasMore: false, unreachable: true, error: reason };
  }

  let items = parseItems(text);
  if (items.length === 0) items = parseItemsV2(text);
  return { items, hasMore: items.length >= 20 };
}

module.exports = { SOURCE_ID, search };
