'use strict';

const { fetchText } = require('../httpClient.cjs');

const SOURCE_ID = 'stonedt';

let cachedToken = '';
let tokenExpiresAt = 0;

/**
 * 思通数据免费招标聚合 API
 *
 * 认证：appId + appSecret 换取 JWT，缓存于内存，过期自动刷新。
 * appId/appSecret 需用户自行在思通数据公众号申请后，在 sources.json 或设置中填写。
 * 端点覆盖全国重点行业招标，含煤矿/非煤矿山设备。
 */
async function ensureToken(config) {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60000) return cachedToken;

  const appId = (config && config.appId) || '';
  const appSecret = (config && config.appSecret) || '';
  if (!appId || !appSecret) {
    throw new Error('思通数据未配置 appId/appSecret，请在设置中填写后启用');
  }

  const { text } = await fetchText('http://data.stonedt.com/api/token', {
    sourceId: SOURCE_ID,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ appId, appSecret }),
    timeoutMs: 15000,
  });

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('思通数据 token 接口返回异常');
  }

  const token = data && (data.token || (data.data && data.data.token));
  if (!token) throw new Error('思通数据 token 获取失败');
  cachedToken = token;
  tokenExpiresAt = now + (data.expiresIn || 3600) * 1000;
  return cachedToken;
}

async function search({ keyword, page = 1, config }) {
  const token = await ensureToken(config);

  const { text } = await fetchText('http://data.stonedt.com/api/invitationOftenderlist', {
    sourceId: SOURCE_ID,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      keyword: keyword || '',
      page: Number(page) || 1,
      pageSize: 20,
      type: 'all',
    }),
    timeoutMs: 20000,
  });

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('思通数据返回非 JSON 数据');
  }

  const rows = (parsed && (parsed.data || parsed.list)) || [];
  const items = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const title = row.title || '';
    if (!title) continue;
    items.push({
      title,
      sourceUrl: row.url || row.link || '',
      publishTime: String(row.publishDate || row.publishTime || '').slice(0, 10),
      externalId: String(row.id || ''),
      province: row.province || row.region || '',
      purchaserName: row.purchaser || row.tenderer || '',
      content: row.content || row.summary || '',
    });
  }

  return { items, hasMore: items.length >= 20 };
}

module.exports = { SOURCE_ID, search };
