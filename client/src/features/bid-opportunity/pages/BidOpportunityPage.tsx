import * as Dialog from '@radix-ui/react-dialog';
import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '../../../shared/ui';
import type {
  TenderRadarSource,
  TenderRadarStatus,
  TenderRadarKeyword,
  TenderRadarQueryResult,
} from '../types';

interface SourceTestState {
  [sourceId: string]: 'ok' | 'error' | 'testing' | undefined;
}

function BidOpportunityPage() {
  const { prompt } = useConfirm();
  const [sources, setSources] = useState<TenderRadarSource[]>([]);
  const [status, setStatus] = useState<TenderRadarStatus | null>(null);
  const [keywords, setKeywords] = useState<TenderRadarKeyword[]>([]);
  const [queryResult, setQueryResult] = useState<TenderRadarQueryResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [sourceTest, setSourceTest] = useState<SourceTestState>({});
  const [error, setError] = useState<string | null>(null);
  const [configSource, setConfigSource] = useState<TenderRadarSource | null>(null);
  const [configAppId, setConfigAppId] = useState('');
  const [configAppSecret, setConfigAppSecret] = useState('');

  const bridge = typeof window !== 'undefined' ? window.citichic : undefined;

  const loadStatus = useCallback(async () => {
    if (!bridge?.tenderRadar) return;
    try {
      const [src, stat, kw] = await Promise.all([
        bridge.tenderRadar.getSources(),
        bridge.tenderRadar.getStatus(),
        bridge.tenderRadar.listKeywords(),
      ]);
      setSources(src);
      setStatus(stat);
      setKeywords(kw);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载状态失败');
    }
  }, [bridge]);

  const loadAnnouncements = useCallback(async () => {
    if (!bridge?.tenderRadar) return;
    try {
      const result = await bridge.tenderRadar.query({ limit: 60 });
      setQueryResult(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载公告失败');
    }
  }, [bridge]);

  useEffect(() => {
    Promise.all([loadStatus(), loadAnnouncements()]).finally(() => setLoading(false));
  }, [loadStatus, loadAnnouncements]);

  useEffect(() => {
    if (!bridge?.tenderRadar?.onStatus) return;
    const unsubscribe = bridge.tenderRadar.onStatus((event) => {
      if (event.phase === 'fetching') setFetching(true);
      else {
        setFetching(false);
        loadStatus();
        loadAnnouncements();
      }
    });
    return unsubscribe;
  }, [bridge, loadStatus, loadAnnouncements]);

  const handleFetch = async () => {
    if (!bridge?.tenderRadar) return;
    setFetching(true);
    setError(null);
    try {
      await bridge.tenderRadar.fetchAll();
      await loadStatus();
      await loadAnnouncements();
    } catch (e) {
      setError(e instanceof Error ? e.message : '采集失败');
    } finally {
      setFetching(false);
    }
  };

  const handleTestConnection = async (sourceId: string) => {
    if (!bridge?.tenderRadar) return;
    setSourceTest((prev) => ({ ...prev, [sourceId]: 'testing' }));
    try {
      const result = await bridge.tenderRadar.testConnection(sourceId);
      setSourceTest((prev) => ({ ...prev, [sourceId]: result.ok ? 'ok' : 'error' }));
      if (!result.ok) setError(result.error || result.message || '连接失败');
    } catch (e) {
      setSourceTest((prev) => ({ ...prev, [sourceId]: 'error' }));
      setError(e instanceof Error ? e.message : '测试连接失败');
    }
  };

  const handleToggleSource = async (source: TenderRadarSource, enabled: boolean) => {
    if (!bridge?.tenderRadar) return;
    if (enabled && (source as { requiresToken?: boolean }).requiresToken) {
      openConfig(source);
      return;
    }
    try {
      await bridge.tenderRadar.setSourceEnabled(source.id, enabled);
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : '切换源失败');
    }
  };

  const openConfig = async (source: TenderRadarSource) => {
    setConfigSource(source);
    setConfigAppId('');
    setConfigAppSecret('');
    if (bridge?.tenderRadar?.getSourceConfig) {
      try {
        const cfg = await bridge.tenderRadar.getSourceConfig(source.id);
        if (cfg) {
          setConfigAppId(cfg.appId || '');
          setConfigAppSecret(cfg.appSecret || '');
        }
      } catch { /* 忽略读取失败 */ }
    }
  };

  const handleSaveConfig = async () => {
    if (!configSource || !bridge?.tenderRadar?.setSourceConfig) return;
    try {
      await bridge.tenderRadar.setSourceConfig(configSource.id, {
        appId: configAppId.trim(),
        appSecret: configAppSecret.trim(),
      });
      if (configAppId.trim() && configAppSecret.trim()) {
        await bridge.tenderRadar.setSourceEnabled(configSource.id, true);
      }
      await loadStatus();
      setConfigSource(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存配置失败');
    }
  };

  const handleToggleKeyword = async (id: number, enabled: boolean) => {
    if (!bridge?.tenderRadar) return;
    try {
      await bridge.tenderRadar.toggleKeyword(id, enabled);
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : '切换关键词失败');
    }
  };

  const handleAddKeyword = async () => {
    if (!bridge?.tenderRadar) return;
    const word = await prompt({ message: '请输入要监控的招标关键词（如：煤矿设备、矿山设备）', placeholder: '煤矿设备、矿山设备' });
    if (!word?.trim()) return;
    try {
      await bridge.tenderRadar.addKeyword({ groupName: '自定义', word: word.trim() });
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : '添加关键词失败');
    }
  };

  const handleRemoveKeyword = async (id: number) => {
    if (!bridge?.tenderRadar) return;
    try {
      await bridge.tenderRadar.removeKeyword(id);
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除关键词失败');
    }
  };

  const handleMarkAllRead = async () => {
    if (!bridge?.tenderRadar) return;
    try {
      await bridge.tenderRadar.markAllRead();
      await loadStatus();
      await loadAnnouncements();
    } catch (e) {
      setError(e instanceof Error ? e.message : '标记已读失败');
    }
  };

  const enabledKeywords = keywords.filter((k) => k.enabled);
  const unreadCount = status?.unreadCount || 0;
  const requiresToken = configSource ? (configSource as { requiresToken?: boolean }).requiresToken : false;

  return (
    <div className="bid-opportunity-page">
      <header className="opportunity-page-header">
        <div className="opportunity-page-header-copy">
          <span className="section-kicker">投标机会</span>
          <h2>招标雷达</h2>
          <p>聚合国家级公开招标平台，按煤矿 / 非煤矿山设备关键词监控最新招标公告。</p>
        </div>
        <div className="opportunity-page-header-actions">
          {unreadCount > 0 && (
            <button type="button" className="secondary-action" onClick={handleMarkAllRead}>
              全部已读（{unreadCount}）
            </button>
          )}
          <button
            type="button"
            className="primary-action"
            onClick={handleFetch}
            disabled={fetching || enabledKeywords.length === 0}
          >
            {fetching ? '采集中…' : '立即采集'}
          </button>
        </div>
      </header>

      {error && (
        <div className="opportunity-error-banner" role="alert">
          <strong>提示</strong>
          <span>{error}</span>
          <button type="button" aria-label="关闭" onClick={() => setError(null)}>×</button>
        </div>
      )}

      <div className="opportunity-layout">
        <aside className="opportunity-sidebar">
          <section className="opportunity-card">
            <div className="opportunity-card-head">
              <h3>数据源</h3>
            </div>
            <div className="opportunity-card-body">
              {sources.map((source) => {
                const testState = sourceTest[source.id];
                const needsToken = (source as { requiresToken?: boolean }).requiresToken;
                return (
                  <div key={source.id} className="opportunity-source-item">
                    <label className="opportunity-source-toggle">
                      <input
                        type="checkbox"
                        checked={source.enabled}
                        onChange={(e) => handleToggleSource(source, e.target.checked)}
                      />
                      <span className="opportunity-source-name">{source.shortName || source.name}</span>
                    </label>
                    <div className="opportunity-source-side">
                      <span
                        className={`opportunity-source-status ${testState === 'ok' ? 'is-ok' : ''} ${testState === 'error' ? 'is-error' : ''}`}
                        title={testState === 'ok' ? '连接正常' : testState === 'error' ? '连接失败' : '未测试'}
                      />
                      {needsToken ? (
                        <button type="button" className="opportunity-link-action" onClick={() => openConfig(source)}>配置</button>
                      ) : (
                        <button
                          type="button"
                          className="opportunity-link-action"
                          onClick={() => handleTestConnection(source.id)}
                          disabled={testState === 'testing'}
                        >
                          {testState === 'testing' ? '测试中' : '测试'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="opportunity-card">
            <div className="opportunity-card-head">
              <h3>监控关键词</h3>
              <button type="button" className="head-action" onClick={handleAddKeyword}>+ 添加</button>
            </div>
            <div className="opportunity-card-body">
              {keywords.map((kw) => (
                <div key={kw.id} className="opportunity-keyword-item">
                  <label className="opportunity-keyword-toggle">
                    <input
                      type="checkbox"
                      checked={Boolean(kw.enabled)}
                      onChange={(e) => handleToggleKeyword(kw.id, e.target.checked)}
                    />
                    <span className={`opportunity-keyword-word ${kw.enabled ? '' : 'is-off'}`}>{kw.word}</span>
                  </label>
                  <button
                    type="button"
                    className="opportunity-keyword-remove"
                    onClick={() => handleRemoveKeyword(kw.id)}
                    aria-label="删除关键词"
                  >
                    ×
                  </button>
                </div>
              ))}
              {keywords.length === 0 && (
                <p className="opportunity-empty-hint">暂无关键词，点击右上角"添加"创建</p>
              )}
            </div>
          </section>

          {status && (
            <section className="opportunity-card">
              <div className="opportunity-card-head"><h3>采集状态</h3></div>
              <div className="opportunity-status-grid">
                <div className="opportunity-status-cell">
                  <span>未读</span>
                  <strong>{status.unreadCount}</strong>
                </div>
                <div className="opportunity-status-cell">
                  <span>关键词</span>
                  <strong>{status.keywordCount}</strong>
                </div>
                <div className="opportunity-status-cell">
                  <span>启用源</span>
                  <strong>{status.enabledSourceCount}</strong>
                </div>
              </div>
              {status.lastFetchAt && (
                <p className="opportunity-last-fetch">
                  上次采集 {new Date(status.lastFetchAt).toLocaleString('zh-CN')}
                </p>
              )}
            </section>
          )}
        </aside>

        <main className="opportunity-main">
          <div className="opportunity-main-head">
            <h3>招标公告</h3>
            {queryResult && <span className="announcement-count">共 {queryResult.total} 条</span>}
          </div>

          <div className="opportunity-announcement-scroll">
            {loading ? (
              <div className="opportunity-loading-state"><p>加载中…</p></div>
            ) : !queryResult || queryResult.rows.length === 0 ? (
              <div className="opportunity-empty-state">
                <strong>暂无公告数据</strong>
                <p>确认已添加关键词并启用数据源后，点击右上角"立即采集"。</p>
              </div>
            ) : (
              <div className="opportunity-announcement-list">
                {queryResult.rows.map((item) => (
                  <article key={item.id} className={`opportunity-announcement-card ${item.is_read ? '' : 'is-unread'}`}>
                    <div className="opportunity-announcement-body">
                      <h4 className="opportunity-announcement-title">
                        <a href={item.source_url} target="_blank" rel="noopener noreferrer">{item.title}</a>
                      </h4>
                      <div className="opportunity-announcement-meta">
                        {item.notice_type_label && <span className="opportunity-meta-tag is-type">{item.notice_type_label}</span>}
                        {item.industry_label && <span className="opportunity-meta-tag">{item.industry_label}</span>}
                        {item.province && <span className="opportunity-meta-tag">{item.province}</span>}
                        {item.publish_time && <span className="opportunity-meta-time">{item.publish_time}</span>}
                      </div>
                      {item.purchaser_name && (
                        <p className="opportunity-announcement-purchaser">采购人：{item.purchaser_name}</p>
                      )}
                    </div>
                    <div className="opportunity-announcement-side">
                      <span className="opportunity-source-badge">
                        {sources.find((s) => s.id === item.source_id)?.shortName || item.source_id}
                      </span>
                      {!item.is_read && <span className="opportunity-unread-dot" aria-label="未读" />}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      <Dialog.Root open={Boolean(configSource)} onOpenChange={(open) => { if (!open) setConfigSource(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="content-regenerate-modal" />
          <Dialog.Content className="opportunity-config-dialog" style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 100 }}>
            <h3>配置{configSource?.shortName || configSource?.name}接入</h3>
            {requiresToken && (
              <p>该数据源需要提供 appId 与 appSecret。请在思通数据官方公众号申请免费账号后填写，填写完成将自动启用该数据源。</p>
            )}
            <div className="opportunity-config-field">
              <span>appId</span>
              <input value={configAppId} onChange={(e) => setConfigAppId(e.target.value)} placeholder="请输入 appId" autoComplete="off" />
            </div>
            <div className="opportunity-config-field">
              <span>appSecret</span>
              <input type="password" value={configAppSecret} onChange={(e) => setConfigAppSecret(e.target.value)} placeholder="请输入 appSecret" autoComplete="off" />
            </div>
            <div className="opportunity-config-actions">
              <button type="button" className="secondary-action" onClick={() => setConfigSource(null)}>取消</button>
              <button type="button" className="primary-action" onClick={handleSaveConfig} disabled={!configAppId.trim() || !configAppSecret.trim()}>保存并启用</button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

export default BidOpportunityPage;
