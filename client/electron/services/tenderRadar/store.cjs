'use strict';

function createTenderRadarStore({ db }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tender_announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id TEXT NOT NULL,
      source_notice_id TEXT,
      source_url TEXT NOT NULL,
      title TEXT NOT NULL,
      notice_type TEXT,
      notice_type_label TEXT,
      industry_category TEXT,
      industry_label TEXT,
      project_number TEXT,
      purchaser_name TEXT,
      agency_name TEXT,
      province TEXT,
      publish_time TEXT,
      bid_deadline TEXT,
      budget_amount REAL,
      raw_content TEXT,
      content_hash TEXT,
      project_fingerprint TEXT UNIQUE,
      attachments_json TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tender_publish ON tender_announcements(publish_time DESC);
    CREATE INDEX IF NOT EXISTS idx_tender_industry ON tender_announcements(industry_category);
    CREATE INDEX IF NOT EXISTS idx_tender_province ON tender_announcements(province);
    CREATE INDEX IF NOT EXISTS idx_tender_source ON tender_announcements(source_id);

    CREATE TABLE IF NOT EXISTS tender_keywords (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_name TEXT NOT NULL,
      word TEXT NOT NULL UNIQUE,
      enabled INTEGER NOT NULL DEFAULT 1,
      built_in INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tender_fetch_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id TEXT NOT NULL,
      keyword TEXT,
      status TEXT NOT NULL,
      item_count INTEGER NOT NULL DEFAULT 0,
      new_count INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      fetched_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tender_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  const upsertStmt = db.prepare(`
    INSERT INTO tender_announcements (
      source_id, source_notice_id, source_url, title, notice_type, notice_type_label,
      industry_category, industry_label, project_number, purchaser_name, agency_name,
      province, publish_time, bid_deadline, budget_amount, raw_content, content_hash,
      project_fingerprint, attachments_json, is_read, first_seen_at, last_seen_at
    ) VALUES (
      @source_id, @source_notice_id, @source_url, @title, @notice_type, @notice_type_label,
      @industry_category, @industry_label, @project_number, @purchaser_name, @agency_name,
      @province, @publish_time, @bid_deadline, @budget_amount, @raw_content, @content_hash,
      @project_fingerprint, @attachments_json, 0, @now, @now
    )
    ON CONFLICT(project_fingerprint) DO UPDATE SET
      last_seen_at = @now,
      content_hash = @content_hash,
      raw_content = @raw_content,
      attachments_json = @attachments_json
  `);

  const checkExisting = db.prepare('SELECT id, content_hash FROM tender_announcements WHERE project_fingerprint = ?');

  function upsertAnnouncement(item) {
    const now = new Date().toISOString();
    const existing = checkExisting.get(item.project_fingerprint);
    upsertStmt.run({ ...item, now });
    return { isNew: !existing, changed: existing ? existing.content_hash !== item.content_hash : false };
  }

  function queryAnnouncements({ industry, province, noticeType, sourceId, keyword, onlyUnread, limit = 200, offset = 0 } = {}) {
    const conditions = [];
    const filterParams = {};
    if (industry) { conditions.push('industry_category = @industry'); filterParams.industry = industry; }
    if (province) { conditions.push('province = @province'); filterParams.province = province; }
    if (noticeType) { conditions.push('notice_type = @noticeType'); filterParams.noticeType = noticeType; }
    if (sourceId) { conditions.push('source_id = @sourceId'); filterParams.sourceId = sourceId; }
    if (keyword) { conditions.push('(title LIKE @kw OR raw_content LIKE @kw)'); filterParams.kw = '%' + String(keyword).trim() + '%'; }
    if (onlyUnread) { conditions.push('is_read = 0'); }
    const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
    const safeLimit = Math.min(500, Math.max(1, Math.floor(Number(limit) || 200)));
    const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));
    const sql = 'SELECT * FROM tender_announcements' + where + ' ORDER BY publish_time DESC, id DESC LIMIT @limit OFFSET @offset';
    const countSql = 'SELECT COUNT(*) as total FROM tender_announcements' + where;
    const rows = db.prepare(sql).all({ ...filterParams, limit: safeLimit, offset: safeOffset });
    const total = db.prepare(countSql).get(filterParams).total;
    return { rows, total };
  }

  function getAnnouncement(id) {
    return db.prepare('SELECT * FROM tender_announcements WHERE id = ?').get(id);
  }

  function markRead(id) {
    const result = db.prepare('UPDATE tender_announcements SET is_read = 1 WHERE id = ?').run(id);
    return { success: result.changes > 0, changes: result.changes, unreadCount: getUnreadCount() };
  }

  function markAllRead() {
    const result = db.prepare('UPDATE tender_announcements SET is_read = 1 WHERE is_read = 0').run();
    return { success: true, changes: result.changes, unreadCount: 0 };
  }

  function getUnreadCount() {
    return db.prepare('SELECT COUNT(*) as c FROM tender_announcements WHERE is_read = 0').get().c;
  }

  function listKeywords() {
    return db.prepare('SELECT * FROM tender_keywords ORDER BY group_name, id').all();
  }

  function addKeyword({ groupName, word, builtIn = 0 }) {
    const normalizedWord = String(word || '').trim();
    if (!normalizedWord) return { success: false, message: '关键词不能为空' };
    const normalizedGroup = String(groupName || '自定义').trim() || '自定义';
    const result = db.prepare('INSERT OR IGNORE INTO tender_keywords (group_name, word, enabled, built_in, created_at) VALUES (?, ?, 1, ?, ?)')
      .run(normalizedGroup, normalizedWord, builtIn ? 1 : 0, new Date().toISOString());
    const keyword = db.prepare('SELECT * FROM tender_keywords WHERE word = ?').get(normalizedWord);
    return { success: result.changes > 0, keyword, message: result.changes > 0 ? '关键词已添加' : '关键词已存在' };
  }

  function removeKeyword(id) {
    const result = db.prepare('DELETE FROM tender_keywords WHERE id = ? AND built_in = 0').run(id);
    return { success: result.changes > 0, changes: result.changes };
  }

  function toggleKeyword(id, enabled) {
    const result = db.prepare('UPDATE tender_keywords SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, id);
    return { success: result.changes > 0, changes: result.changes };
  }

  function getEnabledKeywords() {
    return db.prepare('SELECT word FROM tender_keywords WHERE enabled = 1').all().map((r) => r.word);
  }

  function logFetch({ sourceId, keyword, status, itemCount, newCount, error, durationMs }) {
    db.prepare('INSERT INTO tender_fetch_logs (source_id, keyword, status, item_count, new_count, error, duration_ms, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(sourceId, keyword || '', status, itemCount || 0, newCount || 0, error || '', durationMs || 0, new Date().toISOString());
  }

  function getFetchLogs(limit = 50) {
    const safeLimit = Math.min(200, Math.max(1, Math.floor(Number(limit) || 50)));
    return db.prepare('SELECT * FROM tender_fetch_logs ORDER BY id DESC LIMIT ?').all(safeLimit);
  }

  function getSetting(key) {
    const row = db.prepare('SELECT value FROM tender_settings WHERE key = ?').get(key);
    return row ? row.value : null;
  }

  function setSetting(key, value) {
    db.prepare('INSERT INTO tender_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
  }

  return {
    upsertAnnouncement,
    queryAnnouncements,
    getAnnouncement,
    markRead,
    markAllRead,
    getUnreadCount,
    listKeywords,
    addKeyword,
    removeKeyword,
    toggleKeyword,
    getEnabledKeywords,
    logFetch,
    getFetchLogs,
    getSetting,
    setSetting,
  };
}

module.exports = { createTenderRadarStore };
