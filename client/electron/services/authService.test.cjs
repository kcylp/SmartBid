const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');

const { createAuthService } = require('./authService.cjs');
const { hashPassword, verifyPassword } = require('../utils/passwordHash.cjs');

function createTestDatabase() {
  const db = new DatabaseSync(':memory:');
  db.transaction = (operation) => () => {
    db.exec('BEGIN');
    try {
      operation();
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  db.exec(`
    CREATE TABLE platform_admins (
      admin_id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE mt_sessions (
      token TEXT PRIMARY KEY,
      subject_type TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE business_data (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL
    );
  `);
  return db;
}

function seedDatabase(db) {
  db.prepare(
    'INSERT INTO platform_admins (admin_id, username, password_hash, display_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('admin-1', 'administrator', hashPassword('old-password'), 'admin', '2026-07-23T00:00:00.000Z', '2026-07-23T00:00:00.000Z');
  db.prepare(
    'INSERT INTO mt_sessions (token, subject_type, subject_id, display_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('admin-session-1', 'admin', 'admin-1', 'admin', '2099-01-01T00:00:00.000Z', '2026-07-23T00:00:00.000Z');
  db.prepare(
    'INSERT INTO mt_sessions (token, subject_type, subject_id, display_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('other-session-1', 'user', 'user-1', 'other-user', '2099-01-01T00:00:00.000Z', '2026-07-23T00:00:00.000Z');
  db.prepare('INSERT INTO business_data (id, title) VALUES (?, ?)').run('bid-1', 'existing bid data');
}

test('resetAdminPassword changes only the target admin password and sessions', () => {
  const db = createTestDatabase();
  seedDatabase(db);
  const fixedNow = new Date('2030-02-03T04:05:06.000Z');
  const service = createAuthService({ db, clock: () => fixedNow });

  const result = service.resetAdminPassword({
    username: ' administrator ',
    password: 'new-password',
    confirmPassword: 'new-password',
    confirmation: 'RESET',
  });

  assert.deepEqual(result, { success: true, username: 'administrator' });
  const admin = db.prepare('SELECT password_hash, updated_at FROM platform_admins WHERE admin_id = ?').get('admin-1');
  assert.equal(verifyPassword('new-password', admin.password_hash), true);
  assert.equal(verifyPassword('old-password', admin.password_hash), false);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM mt_sessions WHERE subject_type = ? AND subject_id = ?').get('admin', 'admin-1').count, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM mt_sessions WHERE token = ?').get('other-session-1').count, 1);
  const businessData = db.prepare('SELECT id, title FROM business_data').get();
  assert.equal(businessData.id, 'bid-1');
  assert.equal(businessData.title, 'existing bid data');
  assert.equal(admin.updated_at, fixedNow.toISOString());
  db.close();
});

test('resetAdminPassword rejects an unknown administrator', () => {
  const db = createTestDatabase();
  seedDatabase(db);
  const service = createAuthService({ db });

  assert.throws(
    () => service.resetAdminPassword({ username: 'missing', password: 'new-password', confirmPassword: 'new-password', confirmation: 'RESET' }),
    /\u672a\u627e\u5230\u7ba1\u7406\u5458\u8d26\u53f7/
  );
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM mt_sessions').get().count, 2);
  db.close();
});

test('resetAdminPassword validates password and explicit confirmation', () => {
  const cases = [
    [{ username: 'administrator', password: 'short', confirmPassword: 'short', confirmation: 'RESET' }, /\u5bc6\u7801\u81f3\u5c11 8 \u4f4d/],
    [{ username: 'administrator', password: 'new-password', confirmPassword: 'new-password', confirmation: 'NO' }, /\u786e\u8ba4\u8bcd\u5fc5\u987b\u586b\u5199 RESET/],
    [{ username: '', password: 'new-password', confirmPassword: 'new-password', confirmation: 'RESET' }, /\u8bf7\u8f93\u5165\u7ba1\u7406\u5458\u7528\u6237\u540d/],
  ];

  for (const [payload, expectedError] of cases) {
    const db = createTestDatabase();
    seedDatabase(db);
    const service = createAuthService({ db });
    assert.throws(() => service.resetAdminPassword(payload), expectedError);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM mt_sessions').get().count, 2);
    db.close();
  }
});

test('resetAdminPassword requires matching password confirmation', () => {
  const db = createTestDatabase();
  seedDatabase(db);
  const service = createAuthService({ db });

  assert.throws(
    () => service.resetAdminPassword({ username: 'administrator', password: 'new-password', confirmPassword: 'different', confirmation: 'RESET' }),
    /\u4e24\u6b21\u8f93\u5165\u7684\u5bc6\u7801\u4e0d\u4e00\u81f4/
  );
  db.close();
});

test('validateSession deletes a session just beyond the expiry boundary', () => {
  const db = createTestDatabase();
  const fixedNow = new Date('2030-02-03T04:05:06.000Z');
  db.prepare(
    'INSERT INTO mt_sessions (token, subject_type, subject_id, display_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('expired-session', 'admin', 'admin-1', 'admin', new Date(fixedNow.getTime() - 1).toISOString(), '2030-02-03T00:00:00.000Z');
  const service = createAuthService({ db, clock: () => fixedNow });

  assert.equal(service.validateSession('expired-session'), null);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM mt_sessions WHERE token = ?').get('expired-session').count, 0);
  db.close();
});

test('validateSession accepts a session just inside the expiry boundary', () => {
  const db = createTestDatabase();
  const fixedNow = new Date('2030-02-03T04:05:06.000Z');
  const expiresAt = new Date(fixedNow.getTime() + 1).toISOString();
  db.prepare(
    'INSERT INTO mt_sessions (token, subject_type, subject_id, display_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('active-session', 'admin', 'admin-1', 'admin', expiresAt, '2030-02-03T00:00:00.000Z');
  const service = createAuthService({ db, clock: () => fixedNow });

  assert.deepEqual(service.validateSession('active-session'), {
    token: 'active-session',
    subjectType: 'admin',
    subjectId: 'admin-1',
    displayName: 'admin',
    role: 'admin',
  });
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM mt_sessions WHERE token = ?').get('active-session').count, 1);
  db.close();
});
