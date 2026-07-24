'use strict';

const IPC_CHANNELS = require('../../../shared/ipc-channels.json');

const path = require('node:path');
const fs = require('node:fs');
const { createTenderRadarStore } = require('./store.cjs');
const { normalizeAnnouncement } = require('./normalize.cjs');
const proxyClient = require('./httpClient.cjs');
const cebpubservice = require('./adapters/cebpubservice.cjs');
const ccgp = require('./adapters/ccgp.cjs');
const ggzy = require('./adapters/ggzy.cjs');
const stonedt = require('./adapters/stonedt.cjs');

const ADAPTERS = {
  cebpubservice,
  ccgp,
  ggzy,
  stonedt,
};

function loadSourcesConfig() {
  const configPath = path.join(__dirname, 'sources.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw);
}

function createTenderRadarService({ db, mainWindow }) {
  const store = createTenderRadarStore({ db });
  let config = loadSourcesConfig();
  let fetchTimer = null;
  let fetching = false;
  let lastFetchResult = null;

  // 读取某数据源的鉴权配置（如思通数据的 appId/appSecret），从 settings 表持久化
  function getSourceConfig(sourceId) {
    try {
      const raw = store.getSetting('source_' + sourceId + '_config');
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function setSourceConfig(sourceId, cfg) {
    store.setSetting('source_' + sourceId + '_config', JSON.stringify(cfg || {}));
  }

  function sendStatus(payload) {
    const webContents = mainWindow?.webContents;
    if (!mainWindow || mainWindow.isDestroyed() || !webContents || webContents.isDestroyed()) return;
    try {
      webContents.send(IPC_CHANNELS.TENDER_RADAR_STATUS, payload);
    } catch (error) {
      console.warn('[tender-radar] 发送状态失败', error?.message || String(error));
    }
  }

  function getSourceList() {
    return config.sources.map((s) => ({
      id: s.id,
      name: s.name,
      shortName: s.shortName,
      enabled: s.enabled,
      description: s.description,
      homepage: s.homepage,
      hasAdapter: Boolean(ADAPTERS[s.id]),
      requiresToken: Boolean(s.requiresToken),
    }));
  }

  function setSourceEnabled(sourceId, enabled) {
    const source = config.sources.find((s) => s.id === sourceId);
    if (source) {
      source.enabled = Boolean(enabled);
      store.setSetting('source_' + sourceId + '_enabled', enabled ? '1' : '0');
    }
    return getSourceList();
  }

  async function fetchSingleSource(sourceDef, keywords) {
    const adapter = ADAPTERS[sourceDef.id];
    if (!adapter) {
      return { sourceId: sourceDef.id, status: 'no_adapter', items: 0, newCount: 0, error: '适配器不存在' };
    }
    let totalItems = 0;
    let totalNew = 0;
    let lastError = '';
    const startTime = Date.now();
    const adapterConfig = getSourceConfig(sourceDef.id);

    for (const keyword of keywords) {
      const kwStart = Date.now();
      try {
        const result = await adapter.search({ keyword, page: 1, pageSize: config.fetch.pageSize, config: adapterConfig });
        if (result.unreachable) {
          lastError = result.error || '该源当前不可达';
          store.logFetch({
            sourceId: sourceDef.id, keyword, status: 'unreachable',
            itemCount: 0, newCount: 0, error: lastError,
            durationMs: Date.now() - kwStart,
          });
          break;
        }
        let newInKw = 0;
        for (const rawItem of result.items) {
          try {
            const normalized = normalizeAnnouncement(rawItem, sourceDef.id);
            const { isNew } = store.upsertAnnouncement(normalized);
            if (isNew) newInKw += 1;
          } catch (normErr) {
            // 单条归一化失败不影响整批
          }
        }
        totalItems += result.items.length;
        totalNew += newInKw;
        store.logFetch({
          sourceId: sourceDef.id, keyword, status: 'ok',
          itemCount: result.items.length, newCount: newInKw,
          durationMs: Date.now() - kwStart,
        });
      } catch (error) {
        lastError = error && error.message ? error.message : String(error);
        store.logFetch({
          sourceId: sourceDef.id, keyword, status: 'error',
          itemCount: 0, newCount: 0, error: lastError,
          durationMs: Date.now() - kwStart,
        });
        // 某个关键词失败就停止这个源，避免连续被拦
        break;
      }
    }

    return {
      sourceId: sourceDef.id,
      status: lastError ? 'error' : 'ok',
      items: totalItems,
      newCount: totalNew,
      error: lastError,
      durationMs: Date.now() - startTime,
    };
  }

  async function fetchAll() {
    if (fetching) return { status: 'already_running', results: [] };
    fetching = true;
    sendStatus({ phase: 'fetching' });
    let result = null;

    try {
      const keywords = store.getEnabledKeywords();
      if (!keywords.length) {
        result = { status: 'no_keywords', results: [], totalNew: 0 };
        lastFetchResult = result;
        return result;
      }

      const enabledSources = config.sources.filter((source) => source.enabled && ADAPTERS[source.id]);
      const results = [];
      const sourceDelay = Math.max(0, Number(config.fetch.requestDelayMs) || 3000);

      // 逐源抓取，源间串行避免并发被封；源与源之间留随机延迟进一步降低反爬触发率。
      for (let i = 0; i < enabledSources.length; i += 1) {
        const sourceDef = enabledSources[i];
        if (i > 0) {
          await new Promise((resolve) => setTimeout(resolve, sourceDelay + Math.floor(Math.random() * 1500)));
        }
        try {
          const sourceResult = await fetchSingleSource(sourceDef, keywords.slice(0, 5));
          results.push(sourceResult);
        } catch (error) {
          results.push({
            sourceId: sourceDef.id,
            status: 'error',
            items: 0,
            newCount: 0,
            error: error?.message || String(error),
          });
        }
      }

      const totalNew = results.reduce((sum, item) => sum + (item.newCount || 0), 0);
      result = { status: 'done', results, totalNew, fetchedAt: new Date().toISOString() };
      lastFetchResult = result;
      store.setSetting('last_fetch_at', result.fetchedAt);
      return result;
    } catch (error) {
      result = {
        status: 'error',
        results: [],
        totalNew: 0,
        error: error?.message || String(error),
        fetchedAt: new Date().toISOString(),
      };
      lastFetchResult = result;
      return result;
    } finally {
      fetching = false;
      sendStatus({ phase: 'idle', result, unreadCount: store.getUnreadCount() });
    }
  }

  async function testConnection(sourceId) {
    const adapter = ADAPTERS[sourceId];
    if (!adapter) return { sourceId, ok: false, error: '适配器不存在' };
    const startTime = Date.now();
    try {
      const result = await adapter.search({ keyword: '招标', page: 1, pageSize: 5, config: getSourceConfig(sourceId) });
      const proxyInfo = { proxyEnabled: proxyClient.isProxyEnabled(), proxyUrl: proxyClient.getActiveProxyUrl() };
      if (result.unreachable) {
        // 真正连不上：携带代理状态，方便用户判断是否需要开代理
        return {
          sourceId, ok: false, latencyMs: Date.now() - startTime,
          error: result.error || '该源当前不可达',
          ...proxyInfo,
        };
      }
      if (!result.items.length) {
        // 连通成功但无数据：连接本身没问题，不应报失败
        return {
          sourceId, ok: true, latencyMs: Date.now() - startTime,
          message: '连接正常，但该关键词暂无匹配结果',
          ...proxyInfo,
        };
      }
      return {
        sourceId, ok: true,
        itemCount: result.items.length,
        latencyMs: Date.now() - startTime,
        message: '连接正常，返回 ' + result.items.length + ' 条数据',
        ...proxyInfo,
      };
    } catch (error) {
      const proxyInfo = { proxyEnabled: proxyClient.isProxyEnabled(), proxyUrl: proxyClient.getActiveProxyUrl() };
      return {
        sourceId, ok: false,
        latencyMs: Date.now() - startTime,
        error: error && error.message ? error.message : String(error),
        ...proxyInfo,
      };
    }
  }

  function startScheduler() {
    stopScheduler();
    const intervalMs = Math.max(5, config.fetch.intervalMinutes || 30) * 60 * 1000;
    fetchTimer = setInterval(() => {
      void fetchAll();
    }, intervalMs);
    fetchTimer.unref?.();
  }

  function stopScheduler() {
    if (fetchTimer) { clearInterval(fetchTimer); fetchTimer = null; }
  }

  function getStatus() {
    return {
      fetching,
      lastFetchResult,
      lastFetchAt: store.getSetting('last_fetch_at') || '',
      unreadCount: store.getUnreadCount(),
      keywordCount: store.getEnabledKeywords().length,
      enabledSourceCount: config.sources.filter((s) => s.enabled).length,
      proxyEnabled: proxyClient.isProxyEnabled(),
      proxyUrl: proxyClient.getActiveProxyUrl(),
    };
  }

  // 初始化：恢复源开关状态、灌入默认关键词
  function init() {
    for (const s of config.sources) {
      const saved = store.getSetting('source_' + s.id + '_enabled');
      if (saved !== null) s.enabled = saved === '1';
    }
    const existing = store.listKeywords();
    if (!existing.length) {
      for (const group of config.defaultKeywords) {
        for (const word of group.words) {
          store.addKeyword({ groupName: group.group, word, builtIn: 1 });
        }
      }
    }
    startScheduler();
  }

  return {
    init,
    fetchAll,
    testConnection,
    getStatus,
    getSourceList,
    setSourceEnabled,
    getSourceConfig,
    setSourceConfig,
    store,
    stopScheduler,
  };
}

module.exports = { createTenderRadarService };
