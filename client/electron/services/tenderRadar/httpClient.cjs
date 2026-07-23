'use strict';

// ─────────────────────────────────────────────────────────────
// 代理支持：兼容 VPN / 企业代理用户。
// 读取环境变量 HTTP_PROXY / HTTPS_PROXY / ALL_PROXY（大小写均支持）。
// Electron 主进程的 fetch 基于 undici，默认不走系统代理；
// 显式设置全局 dispatcher 后，所有 fetch（含重定向）都会走代理。
// undici 已是该应用运行时依赖（package.json: undici ^7.25.0）。
// ─────────────────────────────────────────────────────────────
let undici = null;
try {
  undici = require('undici');
} catch (e) {
  // undici 不可用时退回原生 fetch（无代理能力，但功能不中断）
  console.warn('[tender-radar] undici 未安装，代理支持不可用:', e && e.message);
}

/**
 * 从环境变量解析代理地址。返回 null 表示不走代理（直连）。
 * 优先级：HTTPS_PROXY > HTTP_PROXY > ALL_PROXY（均兼容小写）。
 */
function resolveProxyUrl() {
  const candidates = [
    process.env.HTTPS_PROXY, process.env.https_proxy,
    process.env.HTTP_PROXY, process.env.http_proxy,
    process.env.ALL_PROXY, process.env.all_proxy,
  ];
  for (const raw of candidates) {
    const v = String(raw || '').trim();
    if (v) return v;
  }
  return null;
}

/** 是否已启用代理（用于错误提示区分“代理问题”还是“直连问题”） */
let proxyEnabled = false;
let activeProxyUrl = '';

/**
 * 初始化全局代理 dispatcher。幂等：重复调用安全。
 * 应在服务 init 阶段调用一次。代理失败不阻断功能，仅记录警告。
 */
function setupProxy() {
  if (!undici || typeof undici.setGlobalDispatcher !== 'function') return false;
  const proxyUrl = resolveProxyUrl();
  if (!proxyUrl) {
    proxyEnabled = false;
    activeProxyUrl = '';
    return false;
  }
  try {
    const agent = new undici.ProxyAgent(proxyUrl);
    undici.setGlobalDispatcher(agent);
    proxyEnabled = true;
    activeProxyUrl = proxyUrl;
    console.log('[tender-radar] 已启用代理:', proxyUrl);
    return true;
  } catch (e) {
    console.warn('[tender-radar] 代理 dispatcher 创建失败，回退直连:', e && e.message);
    proxyEnabled = false;
    activeProxyUrl = '';
    return false;
  }
}

// 模块加载即尝试初始化一次（环境变量在进程启动时已就绪）
setupProxy();

const UA_POOL = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.0.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
];

const DEFAULT_UA = UA_POOL[0];

// 各数据源的默认 Referer，用于反爬伪装
const DEFAULT_REFERERS = {
  cebpubservice: 'https://www.cebpubservice.com/',
  ccgp: 'http://www.ccgp.gov.cn/',
  ggzy: 'https://deal.ggzy.gov.cn/ds/deal/dealList.jsp',
  stonedt: 'https://www.stonedt.com/',
};

// 简易进程内 Cookie Jar：按源域名存储，进程重启自动清空（安全，不持久化第三方 Cookie）
const cookieJar = new Map();

function getHost(url) {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

function storeCookies(url, headers) {
  const host = getHost(url);
  if (!host) return;
  const setCookies = [];
  if (typeof headers.getSetCookie === 'function') {
    setCookies.push(...headers.getSetCookie());
  } else if (headers.get && headers.get('set-cookie')) {
    setCookies.push(...String(headers.get('set-cookie')).split(',').map((s) => s.split(';')[0].trim()).filter(Boolean));
  }
  if (!setCookies.length) return;
  const existing = cookieJar.get(host) || new Map();
  for (const sc of setCookies) {
    const pair = String(sc).split(';')[0];
    const eq = pair.indexOf('=');
    if (eq > 0) {
      existing.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }
  cookieJar.set(host, existing);
}

function getCookieHeader(url) {
  const host = getHost(url);
  const jar = cookieJar.get(host);
  if (!jar || !jar.size) return '';
  return Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
}

function clearCookies() {
  cookieJar.clear();
}

function pickUA() {
  return UA_POOL[Math.floor(Math.random() * UA_POOL.length)];
}

function randomDelayMs(minMs = 2000, maxMs = 5000) {
  return minMs + Math.floor(Math.random() * (maxMs - minMs));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─────────────────────────────────────────────────────────────
// 纯 JS 实现的 DES-ECB（PKCS7 填充）
//
// Electron/Node 使用的 OpenSSL 3.x 已移除 DES 算法，createCipheriv('des-ecb')
// 会抛 ERR_OSSL_EVP_UNSUPPORTED。此处以位运算实现单重 DES，与官方前端 JS
// 的加密行为保持一致，用于中招联 custominfo 接口的加解密。
// ─────────────────────────────────────────────────────────────
const DES_IP = [
  58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
  62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
  57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
  61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];
const DES_FP = [
  40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
  38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
  36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
  34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25,
];
const DES_E = [
  32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9, 8, 9, 10, 11,
  12, 13, 12, 13, 14, 15, 16, 17, 16, 17, 18, 19, 20, 21, 20, 21,
  22, 23, 24, 25, 24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1,
];
const DES_P = [
  16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10,
  2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25,
];
const DES_PC1 = [
  57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18,
  10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
  63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22,
  14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4,
];
const DES_PC2 = [
  14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10,
  23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2,
  41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48,
  44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];
const DES_SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
const DES_SBOX = [
  [
    [14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7],
    [0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8],
    [4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0],
    [15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13],
  ],
  [
    [15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10],
    [3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5],
    [0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15],
    [13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9],
  ],
  [
    [10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8],
    [13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1],
    [13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7],
    [1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12],
  ],
  [
    [7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15],
    [13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9],
    [10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4],
    [3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14],
  ],
  [
    [2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9],
    [14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6],
    [4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14],
    [11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3],
  ],
  [
    [12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11],
    [10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8],
    [9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6],
    [4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13],
  ],
  [
    [4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1],
    [13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6],
    [1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2],
    [6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12],
  ],
  [
    [13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7],
    [1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2],
    [7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8],
    [2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11],
  ],
];

function permute(inputBits, table) {
  const out = new Array(table.length);
  for (let i = 0; i < table.length; i += 1) out[i] = inputBits[table[i] - 1];
  return out;
}

function bytesToBits(bytes) {
  const bits = [];
  for (const b of bytes) {
    for (let i = 7; i >= 0; i -= 1) bits.push((b >> i) & 1);
  }
  return bits;
}

function bitsToBytes(bits) {
  const bytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | (bits[i + j] || 0);
    bytes.push(b);
  }
  return bytes;
}

function rotl(arr, n) {
  return arr.slice(n).concat(arr.slice(0, n));
}

function desSubKeys(keyBytes) {
  const keyBits = bytesToBits(keyBytes);
  const permuted = permute(keyBits, DES_PC1);
  let c = permuted.slice(0, 28);
  let d = permuted.slice(28, 56);
  const subKeys = [];
  for (let i = 0; i < 16; i += 1) {
    c = rotl(c, DES_SHIFTS[i]);
    d = rotl(d, DES_SHIFTS[i]);
    subKeys.push(permute(c.concat(d), DES_PC2));
  }
  return subKeys;
}

function desF(rBits, subKey) {
  const expanded = permute(rBits, DES_E);
  const xored = expanded.map((b, i) => b ^ subKey[i]);
  const out = [];
  for (let i = 0; i < 8; i += 1) {
    const block = xored.slice(i * 6, i * 6 + 6);
    const row = (block[0] << 1) | block[5];
    const col = (block[1] << 3) | (block[2] << 2) | (block[3] << 1) | block[4];
    const val = DES_SBOX[i][row][col];
    out.push((val >> 3) & 1, (val >> 2) & 1, (val >> 1) & 1, val & 1);
  }
  return permute(out, DES_P);
}

function desCryptBlock(blockBytes, subKeys, decrypt) {
  const bits = bytesToBits(blockBytes);
  const ip = permute(bits, DES_IP);
  let l = ip.slice(0, 32);
  let r = ip.slice(32, 64);
  const order = decrypt ? [...subKeys].reverse() : subKeys;
  for (let i = 0; i < 16; i += 1) {
    const f = desF(r, order[i]);
    const newL = r;
    const newR = l.map((b, j) => b ^ f[j]);
    l = newL;
    r = newR;
  }
  const combined = r.concat(l); // 最后交换 L/R
  return bitsToBytes(permute(combined, DES_FP));
}

function pkcs7Pad(bytes) {
  const padLen = 8 - (bytes.length % 8);
  const out = bytes.slice();
  for (let i = 0; i < padLen; i += 1) out.push(padLen);
  return out;
}

function pkcs7Unpad(bytes) {
  if (!bytes.length) return bytes;
  const padLen = bytes[bytes.length - 1];
  if (padLen < 1 || padLen > 8) return bytes;
  return bytes.slice(0, bytes.length - padLen);
}

function desEcbCrypt(dataBytes, key, decrypt) {
  const subKeys = desSubKeys(key);
  const out = [];
  for (let i = 0; i < dataBytes.length; i += 8) {
    out.push(...desCryptBlock(dataBytes.slice(i, i + 8), subKeys, decrypt));
  }
  return out;
}

function desEcbEncrypt(text, key) {
  const keyBytes = Buffer.from(key, 'utf8').subarray(0, 8);
  const padded = pkcs7Pad([...Buffer.from(text, 'utf8')]);
  return Buffer.from(desEcbCrypt(padded, keyBytes, false)).toString('hex');
}

function desEcbDecrypt(hex, key) {
  const keyBytes = Buffer.from(key, 'utf8').subarray(0, 8);
  const dataBytes = [...Buffer.from(hex, 'hex')];
  const plain = pkcs7Unpad(desEcbCrypt(dataBytes, keyBytes, true));
  return Buffer.from(plain).toString('utf8');
}

class TenderFetchError extends Error {
  constructor(message, { sourceId, url, status, retriable, kind } = {}) {
    super(message);
    this.name = 'TenderFetchError';
    this.sourceId = sourceId || '';
    this.url = url || '';
    this.status = status || 0;
    this.retriable = retriable !== false;
    // 错误分类：timeout / refused / dns / ssl / reset / http / proxy / network
    this.kind = kind || 'network';
  }
}

/**
 * 把底层网络异常归类为可读的分类，用于：
 *  1. 决定是否重试（dns/ssl 通常不可重试，timeout/refused 可重试）
 *  2. 向用户给出针对性提示（“请检查代理/DNS”而不是笼统的“网络错误”）
 */
function classifyNetworkError(error) {
  const msg = String((error && error.message) || error || '').toLowerCase();
  const code = String((error && error.code) || '').toUpperCase();
  // 超时
  if (error && error.name === 'AbortError') return { kind: 'timeout', retriable: true };
  if (code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'ETIMEDOUT' || /connect timeout|timed? ?out/.test(msg)) {
    return { kind: 'timeout', retriable: true };
  }
  // DNS 解析失败
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || /getaddrinfo|resolve|dns/.test(msg)) {
    return { kind: 'dns', retriable: false };
  }
  // 连接被拒绝（端口未开放 / 服务未启动）
  if (code === 'ECONNREFUSED' || /econnrefused|connection refused/.test(msg)) {
    return { kind: 'refused', retriable: true };
  }
  // 连接重置（常为反爬/防火墙主动断连）
  if (code === 'ECONNRESET' || code === 'EPIPE' || /econnreset|socket hang up|reset/.test(msg)) {
    return { kind: 'reset', retriable: true };
  }
  // SSL / 证书错误（部分政府站证书过期或自签名）
  if (code === 'CERT_HAS_EXPIRED' || code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
      code === 'CERT_SIGNATURE_FAILURE' || code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
      /certificate|ssl|tls|unable to verify/.test(msg)) {
    return { kind: 'ssl', retriable: false };
  }
  // 代理相关（用户配了代理但代理不可用）
  if (code === 'UND_ERR_PROXY' || /proxy|socks|tunnel/.test(msg)) {
    return { kind: 'proxy', retriable: false };
  }
  return { kind: 'network', retriable: true };
}

/**
 * 把分类转换为面向用户的中文提示
 */
function humanizeErrorKind(kind) {
  switch (kind) {
    case 'timeout': return '连接超时，目标站点响应过慢或网络不稳定';
    case 'dns': return '域名解析失败，请检查网络/DNS 或是否需要开启 VPN/代理';
    case 'refused': return '连接被拒绝，目标站点可能暂时不可用或限制访问';
    case 'ssl': return 'SSL 证书校验失败，目标站点证书可能已过期或不受信任';
    case 'proxy': return '代理连接失败，请检查代理设置（HTTP_PROXY / HTTPS_PROXY）';
    case 'reset': return '连接被重置，目标站点可能存在反爬或防火墙拦截';
    default: return '网络连接失败';
  }
}

async function fetchText(url, { sourceId, method = 'GET', headers = {}, body, timeoutMs = 20000, retries = 3, retryBaseMs = 1200, useRandomUA = false } = {}) {
  // 兼容：允许调用方显式传 noRetry / 更短超时，但默认给政府站更宽容的 20s/3次
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const cookieHeader = getCookieHeader(url);
      const referer = headers.Referer || headers.referer || DEFAULT_REFERERS[sourceId];
      const response = await fetch(url, {
        method,
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': useRandomUA ? pickUA() : DEFAULT_UA,
          'Accept': 'application/json, text/html, application/xhtml+xml, */*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9',
          ...(referer ? { Referer: referer } : {}),
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          ...headers,
        },
        body,
      });
      clearTimeout(timer);
      storeCookies(url, response.headers);
      const text = await response.text();
      if (!response.ok) {
        // 405/401/404 多为接口/鉴权/方法问题，重试无意义；500/429/403 可重试
        const retriable = response.status >= 500 || response.status === 429 || response.status === 403;
        throw new TenderFetchError('HTTP ' + response.status, {
          sourceId, url, status: response.status, retriable, kind: 'http',
        });
      }
      return { text, status: response.status, url: response.url || url };
    } catch (error) {
      clearTimeout(timer);
      if (error instanceof TenderFetchError) {
        lastError = error;
      } else {
        const cls = classifyNetworkError(error);
        lastError = new TenderFetchError(
          error && error.name === 'AbortError' ? 'request timeout' : (error && error.message) || 'network error',
          { sourceId, url, retriable: cls.retriable, kind: cls.kind },
        );
      }
      if (!lastError.retriable || attempt >= retries) {
        throw lastError;
      }
      await sleep(retryBaseMs * Math.pow(2, attempt));
    }
  }
  throw lastError || new TenderFetchError('unknown fetch failure', { sourceId, url });
}

async function fetchJson(url, options = {}) {
  const { text, status } = await fetchText(url, { ...options, headers: { ...(options.headers || {}) } });
  try {
    return { data: JSON.parse(text), status };
  } catch (error) {
    throw new TenderFetchError('invalid JSON response: ' + (error && error.message), { sourceId: options.sourceId, url, retriable: false });
  }
}

module.exports = {
  fetchText,
  fetchJson,
  TenderFetchError,
  DEFAULT_UA,
  desEcbEncrypt,
  desEcbDecrypt,
  randomDelayMs,
  sleep,
  clearCookies,
  pickUA,
  DEFAULT_REFERERS,
  setupProxy,
  resolveProxyUrl,
  classifyNetworkError,
  humanizeErrorKind,
  isProxyEnabled: () => proxyEnabled,
  getActiveProxyUrl: () => activeProxyUrl,
};
