'use strict';

const { fetchText, TenderFetchError, humanizeErrorKind } = require('../httpClient.cjs');

const SOURCE_ID = 'ggzy';

function formatDate(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' 00:00:00';
}

/**
 * 全国公共资源交易平台适配器
 *
 * 关键点：
 * - 必须携带 Referer 指向列表页，否则服务端拒绝（此前 fetch failed 的根因）
 * - 时间范围硬限制在最近 10 天内
 * - DEAL_TIME/DEAL_CLASSIFY/DEAL_STAGE 等固定参数决定返回的是交易公告
 *
 * 容错：网络/接口失败降级为 unreachable（空结果 + 明确原因），不抛异常拖垮整体。
 */
async function search({ keyword, page = 1 }) {
  const now = new Date();
  const begin = new Date(now.getTime() - 9 * 86400000);

  const url = 'https://deal.ggzy.gov.cn/ds/deal/dealList_find.jsp';
  const body = JSON.stringify({
    TIMEBEGIN: formatDate(begin),
    TIMEEND: formatDate(now),
    DEAL_TIME: '02',
    DEAL_CLASSIFY: '00',
    DEAL_STAGE: '0000',
    DEAL_PROVINCE: '0',
    DEAL_CITY: '0',
    DEAL_PLATFORM: '0',
    BID_PLATFORM: '0',
    DEAL_TRADE: '0',
    isShowAll: '1',
    PAGENUMBER: String(page),
    FINDTXT: keyword || '',
  });

  try {
    const { text } = await fetchText(url, {
      sourceId: SOURCE_ID,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
        'Origin': 'https://deal.ggzy.gov.cn',
        Referer: 'https://deal.ggzy.gov.cn/ds/deal/dealList.jsp',
      },
      body,
      timeoutMs: 25000,
      retries: 2,
      useRandomUA: true,
    });

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        items: [],
        hasMore: false,
        unreachable: true,
        error: '公共资源交易平台返回非 JSON 数据（可能被反爬重定向到验证页）',
      };
    }

    const list = (parsed && parsed.data) || [];
    const items = [];
    for (const row of list) {
      const title = row.title || '';
      if (!title) continue;
      const detailUrl = row.url || '';
      const fullUrl = /^https?:\/\//i.test(detailUrl)
        ? detailUrl
        : 'https://deal.ggzy.gov.cn' + (detailUrl.startsWith('/') ? detailUrl : '/' + detailUrl);
      items.push({
        title,
        sourceUrl: fullUrl,
        publishTime: String(row.timeShow || row.time || '').slice(0, 10),
        externalId: String(row.id || row.detailId || ''),
        province: row.provinceName || row.districtName || '',
        purchaserName: row.purchaser || row.tenderee || '',
        content: row.content || '',
      });
    }

    return { items, hasMore: items.length >= 10 };
  } catch (error) {
    const reason = error instanceof TenderFetchError
      ? humanizeErrorKind(error.kind)
      : '公共资源交易平台访问失败：' + (error && error.message ? error.message : String(error));
    return { items: [], hasMore: false, unreachable: true, error: reason };
  }
}

module.exports = { SOURCE_ID, search };
