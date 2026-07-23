'use strict';

const { fetchText, desEcbEncrypt, desEcbDecrypt, TenderFetchError } = require('../httpClient.cjs');

const SOURCE_ID = 'cebpubservice';
const DES_KEY = '1qaz@wsx3e';

// 候选端点：官方前端 JS 实际调用的路径存在 `cutominfoapi` 笔误，
// 部分镜像/CDN 改为 `custominfoapi`。两个都试，提高连通率。
const ENDPOINT_VARIANTS = [
  'https://custominfo.cebpubservice.com/cutominfoapi/recommand/type/5',
  'https://custominfo.cebpubservice.com/custominfoapi/recommand/type/5',
];

function buildUrl(base, pageSize, page) {
  return `${base}/pagesize/${Number(pageSize) || 20}/currentpage/${Number(page) || 1}`;
}

/**
 * 把底层错误转换为面向用户的中文原因（依赖 httpClient 的 kind 分类）。
 */
function explainError(error) {
  if (!error) return '未知错误';
  if (error instanceof TenderFetchError) {
    if (error.status === 405 || error.status === 401 || error.status === 403) {
      return `公共服务平台拒绝访问（HTTP ${error.status}），疑似 WAF/反爬拦截，请稍后重试或检查代理`;
    }
    if (error.status === 404) {
      return '公共服务平台接口地址已变更（HTTP 404）';
    }
    if (error.kind === 'timeout') return '公共服务平台响应超时';
    if (error.kind === 'dns') return '无法解析公共服务平台域名，请检查网络或开启 VPN/代理';
    if (error.kind === 'ssl') return '公共服务平台 SSL 证书校验失败';
    if (error.kind === 'proxy') return '代理连接失败，请检查代理设置';
    if (error.kind === 'refused' || error.kind === 'reset') {
      return '公共服务平台拒绝/重置连接（可能被反爬拦截）';
    }
    return `公共服务平台访问失败：HTTP ${error.status || error.message}`;
  }
  return '公共服务平台访问失败：' + (error.message || String(error));
}

/**
 * 中国招标投标公共服务平台适配器
 *
 * 平台前端 ctbpsp.com 实际调用 custominfo 接口，返回 DES-ECB 加密内容。
 * 密钥硬编码在官方前端 JS 中，属公开可见常量。
 *
 * 容错策略：该接口常被 WAF 拦截（405）或证书/DNS 问题导致不可达。
 * 任何失败都降级为 unreachable（返回空结果 + 明确原因），不抛异常拖垮整体采集。
 */
async function search({ keyword, page = 1, pageSize = 20 }) {
  const payload = JSON.stringify({
    keyword: keyword || '',
    page: Number(page) || 1,
    pagesize: Number(pageSize) || 20,
    type: 5,
  });

  const encryptedBody = desEcbEncrypt(payload, DES_KEY);
  let lastError = null;

  for (const base of ENDPOINT_VARIANTS) {
    const url = buildUrl(base, pageSize, page);
    let text = '';
    try {
      const resp = await fetchText(url, {
        sourceId: SOURCE_ID,
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
          'Origin': 'https://www.cebpubservice.com',
        },
        body: encryptedBody,
        useRandomUA: true,
        timeoutMs: 20000,
        retries: 2,
      });
      text = resp.text;

      let decrypted;
      try {
        decrypted = desEcbDecrypt(text.trim(), DES_KEY);
      } catch {
        // 解密失败：可能返回了 HTML 错误页（405/500 时），换下一个端点
        lastError = new Error('响应解密失败（可能返回了错误页）');
        continue;
      }

      let parsed;
      try {
        parsed = JSON.parse(decrypted);
      } catch {
        lastError = new Error('解密后非 JSON 数据');
        continue;
      }

      const list = (parsed && (parsed.list || (parsed.data && parsed.data.list) || parsed.data)) || [];
      const rows = Array.isArray(list) ? list : [];
      const items = [];

      for (const row of rows) {
        const title = row.name || row.title || '';
        if (!title) continue;
        const detailUrl = row.url || row.detailUrl || row.link || '';
        const fullUrl = /^https?:\/\//i.test(detailUrl)
          ? detailUrl
          : 'https://bulletin.cebpubservice.com' + (detailUrl.startsWith('/') ? detailUrl : '/' + detailUrl);
        items.push({
          title,
          sourceUrl: fullUrl,
          publishTime: String(row.publishDate || row.date || row.time || '').slice(0, 10),
          externalId: String(row.id || row.bulletinId || ''),
          province: row.areaName || row.province || '',
          industryName: row.industryName || '',
          purchaserName: row.tenderee || row.purchaser || '',
          agencyName: row.agency || '',
          content: row.content || row.summary || '',
        });
      }

      return { items, hasMore: items.length >= (Number(pageSize) || 20) };
    } catch (error) {
      lastError = error;
      // 405/401/403/404 等不可恢复错误，无需再试其它端点变体（根因相同）
      if (error instanceof TenderFetchError && error.status >= 400 && error.status < 500 && error.status !== 429) {
        break;
      }
      // 网络层不可恢复错误（dns/ssl/proxy），也直接跳出
      if (error instanceof TenderFetchError && !error.retriable) {
        break;
      }
      // 否则尝试下一个端点变体
    }
  }

  // 全部端点失败：降级为 unreachable，不拖垮整体采集
  return {
    items: [],
    hasMore: false,
    unreachable: true,
    error: explainError(lastError),
  };
}

module.exports = { SOURCE_ID, search };
