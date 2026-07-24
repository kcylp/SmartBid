const crypto = require('node:crypto');
const { verifyPassword, hashPassword } = require('../utils/passwordHash.cjs');

function generateId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function createAuthService({ backend = 'local', db, clock = () => new Date() }) {
  const nowIso = () => clock().toISOString();
  const nowMs = () => clock().getTime();
  function issueSession({ subjectType, subjectId, displayName, ttlMs, extra }) {
    const token = generateToken();
    const expiresAt = new Date(nowMs() + (Number(ttlMs) || SESSION_DEFAULT_TTL_MS)).toISOString();
    db.prepare(
      'INSERT INTO mt_sessions (token, subject_type, subject_id, display_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(token, subjectType, subjectId, displayName, expiresAt, nowIso());
    return {
      token,
      subjectType,
      subjectId,
      displayName,
      expiresAt,
      ...(extra || {}),
    };
  }

  function login({ username, password, ttlMs }) {
    const name = String(username || '').trim();
    if (!name) throw new Error('请输入用户名');

    const admin = db.prepare('SELECT * FROM platform_admins WHERE username = ?').get(name);
    if (admin) {
      if (!verifyPassword(password, admin.password_hash)) {
        throw new Error('用户名或密码错误');
      }
      return issueSession({
        subjectType: 'admin',
        subjectId: admin.admin_id,
        displayName: admin.display_name || admin.username,
        ttlMs,
        extra: { role: 'admin' },
      });
    }

    const user = db.prepare(
      `SELECT u.*, c.full_name AS company_name, c.short_name AS company_short_name, c.status AS company_status
       FROM mt_users u JOIN mt_companies c ON c.company_id = u.company_id WHERE u.username = ?`
    ).get(name);
    if (!user) throw new Error('用户名或密码错误');
    if (!verifyPassword(password, user.password_hash)) throw new Error('用户名或密码错误');
    if (user.status !== 'active') throw new Error('该账号已被停用，请联系管理员');
    if (user.company_status !== 'active') throw new Error('该公司已被停用');

    return issueSession({
      subjectType: user.role === 'company-admin' ? 'company-admin' : 'user',
      subjectId: user.user_id,
      displayName: user.display_name || user.username,
      ttlMs,
      extra: {
        role: user.role,
        companyId: user.company_id,
        companyName: user.company_name,
        companyShortName: user.company_short_name,
        departmentId: user.department_id,
      },
    });
  }

  function validateSession(token) {
    if (!token) return null;
    const row = db.prepare('SELECT * FROM mt_sessions WHERE token = ?').get(String(token));
    if (!row) return null;
    if (new Date(row.expires_at).getTime() < nowMs()) {
      db.prepare('DELETE FROM mt_sessions WHERE token = ?').run(row.token);
      return null;
    }
    const result = {
      token: row.token,
      subjectType: row.subject_type,
      subjectId: row.subject_id,
      displayName: row.display_name,
    };
    if (row.subject_type === 'user' || row.subject_type === 'company-admin') {
      const user = db.prepare(
        `SELECT u.user_id, u.company_id, u.department_id, u.username, u.display_name, u.role, u.status,
                c.full_name AS company_name, c.short_name AS company_short_name, c.status AS company_status
         FROM mt_users u JOIN mt_companies c ON c.company_id = u.company_id WHERE u.user_id = ?`
      ).get(row.subject_id);
      if (!user || user.status !== 'active' || user.company_status !== 'active') {
        db.prepare('DELETE FROM mt_sessions WHERE token = ?').run(row.token);
        return null;
      }
      result.role = user.role;
      result.companyId = user.company_id;
      result.companyName = user.company_name;
      result.companyShortName = user.company_short_name;
      result.departmentId = user.department_id;
    } else if (row.subject_type === 'admin') {
      result.role = 'admin';
    }
    return result;
  }

  function logout(token) {
    if (token) {
      db.prepare('DELETE FROM mt_sessions WHERE token = ?').run(String(token));
    }
    return { success: true };
  }

  function hasAdmin() {
    const row = db.prepare('SELECT COUNT(*) AS n FROM platform_admins').get();
    return Boolean(row && row.n > 0);
  }

  function ensureDefaultAdmin({ username, password, displayName }) {
    if (hasAdmin()) return { created: false };
    const finalUsername = String(username || 'administrator').trim();
    if (!password) throw new Error('请设置超级管理员密码');
    const id = generateId('admin');
    db.prepare(
      'INSERT INTO platform_admins (admin_id, username, password_hash, display_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, finalUsername, hashPassword(password), String(displayName || '超级管理员'), nowIso(), nowIso());
    return { created: true, adminId: id, username: finalUsername };
  }

  function resetAdminPassword({ username, password, confirmPassword, confirmation } = {}) {
    const name = String(username || '').trim();
    if (!name) throw new Error('\u8bf7\u8f93\u5165\u7ba1\u7406\u5458\u7528\u6237\u540d');

    const nextPassword = String(password ?? '');
    if (nextPassword.length < 8) throw new Error('\u5bc6\u7801\u81f3\u5c11 8 \u4f4d');
    if (nextPassword !== String(confirmPassword ?? '')) {
      throw new Error('\u4e24\u6b21\u8f93\u5165\u7684\u5bc6\u7801\u4e0d\u4e00\u81f4');
    }
    if (String(confirmation || '').trim().toUpperCase() !== 'RESET') {
      throw new Error('\u786e\u8ba4\u8bcd\u5fc5\u987b\u586b\u5199 RESET');
    }

    const admin = db.prepare('SELECT admin_id, username FROM platform_admins WHERE username = ?').get(name);
    if (!admin) throw new Error('\u672a\u627e\u5230\u7ba1\u7406\u5458\u8d26\u53f7');

    const updatedAt = nowIso();
    const reset = db.transaction(() => {
      db.prepare('UPDATE platform_admins SET password_hash = ?, updated_at = ? WHERE admin_id = ?')
        .run(hashPassword(nextPassword), updatedAt, admin.admin_id);
      db.prepare("DELETE FROM mt_sessions WHERE subject_type = 'admin' AND subject_id = ?")
        .run(admin.admin_id);
    });
    reset();

    return { success: true, username: admin.username };
  }

  return { backend, login, logout, validateSession, ensureDefaultAdmin, hasAdmin, resetAdminPassword };
}

module.exports = { createAuthService };
