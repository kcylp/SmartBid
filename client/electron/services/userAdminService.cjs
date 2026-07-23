const crypto = require('node:crypto');
const { hashPassword } = require('../utils/passwordHash.cjs');

function nowIso() {
  return new Date().toISOString();
}

function generateId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

const USER_COLUMNS = 'user_id, company_id, department_id, username, display_name, role, status, created_at, updated_at';

function createUserAdminService({ backend = 'local', db }) {
  function listCompanies() {
    return db.prepare('SELECT * FROM mt_companies ORDER BY created_at DESC').all();
  }

  function getCompany(id) {
    return db.prepare('SELECT * FROM mt_companies WHERE company_id = ?').get(String(id)) || null;
  }

  function createCompany({ full_name, short_name, user_capacity }) {
    if (!String(full_name || '').trim()) throw new Error('请填写公司全称');
    const id = generateId('co');
    const capacity = Math.max(100, Number(user_capacity) || 100);
    db.prepare(
      `INSERT INTO mt_companies (company_id, full_name, short_name, status, user_capacity, created_at, updated_at)
       VALUES (?, ?, ?, 'active', ?, ?, ?)`
    ).run(id, String(full_name).trim(), String(short_name || '').trim(), capacity, nowIso(), nowIso());
    return getCompany(id);
  }

  function updateCompany(id, patch) {
    const current = getCompany(id);
    if (!current) throw new Error('公司不存在');
    const capacity = patch.user_capacity !== undefined
      ? Math.max(100, Number(patch.user_capacity) || 100)
      : current.user_capacity;
    db.prepare(
      'UPDATE mt_companies SET full_name=?, short_name=?, status=?, user_capacity=?, updated_at=? WHERE company_id=?'
    ).run(
      patch.full_name !== undefined ? String(patch.full_name) : current.full_name,
      patch.short_name !== undefined ? String(patch.short_name) : current.short_name,
      patch.status !== undefined ? String(patch.status) : current.status,
      capacity,
      nowIso(),
      id
    );
    return getCompany(id);
  }

  function deleteCompany(id) {
    db.prepare('DELETE FROM mt_users WHERE company_id = ?').run(String(id));
    db.prepare('DELETE FROM mt_departments WHERE company_id = ?').run(String(id));
    db.prepare('DELETE FROM mt_brand_configs WHERE company_id = ?').run(String(id));
    db.prepare('DELETE FROM mt_companies WHERE company_id = ?').run(String(id));
    return { success: true };
  }

  function listDepartments(companyId) {
    return db.prepare('SELECT * FROM mt_departments WHERE company_id = ? ORDER BY created_at DESC')
      .all(String(companyId));
  }

  function createDepartment({ company_id, name }) {
    if (!company_id) throw new Error('缺少公司');
    if (!String(name || '').trim()) throw new Error('请填写部门名称');
    const id = generateId('dept');
    db.prepare(
      'INSERT INTO mt_departments (department_id, company_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, String(company_id), String(name).trim(), nowIso(), nowIso());
    return db.prepare('SELECT * FROM mt_departments WHERE department_id = ?').get(id);
  }

  function deleteDepartment(id) {
    db.prepare('UPDATE mt_users SET department_id = NULL WHERE department_id = ?').run(String(id));
    db.prepare('DELETE FROM mt_departments WHERE department_id = ?').run(String(id));
    return { success: true };
  }

  function listUsers(companyId) {
    if (companyId) {
      return db.prepare(`SELECT ${USER_COLUMNS} FROM mt_users WHERE company_id = ? ORDER BY created_at DESC`)
        .all(String(companyId));
    }
    return db.prepare(`SELECT ${USER_COLUMNS} FROM mt_users ORDER BY created_at DESC`).all();
  }

  function createUser({ company_id, department_id, username, password, display_name, role }) {
    const company = getCompany(company_id);
    if (!company) throw new Error('公司不存在');
    const usernameValue = String(username || '').trim();
    if (!usernameValue) throw new Error('请填写用户名');
    if (!password) throw new Error('请设置初始密码');

    const countRow = db.prepare('SELECT COUNT(*) AS n FROM mt_users WHERE company_id = ?').get(String(company_id));
    const count = Number(countRow?.n || 0);
    const capacity = Number(company.user_capacity) || 100;
    if (count >= capacity) {
      throw new Error(`已达该公司用户容量上限（${capacity} 人），可在公司设置中调高容量`);
    }

    const exists = db.prepare('SELECT user_id FROM mt_users WHERE username = ?').get(usernameValue);
    if (exists) throw new Error('用户名已存在');

    const id = generateId('user');
    db.prepare(
      `INSERT INTO mt_users (user_id, company_id, department_id, username, password_hash, display_name, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
    ).run(
      id,
      String(company_id),
      department_id || null,
      usernameValue,
      hashPassword(password),
      String(display_name || ''),
      String(role || 'user'),
      nowIso(),
      nowIso()
    );
    return db.prepare(`SELECT ${USER_COLUMNS} FROM mt_users WHERE user_id = ?`).get(id);
  }

  function updateUser(id, patch) {
    const current = db.prepare('SELECT * FROM mt_users WHERE user_id = ?').get(String(id));
    if (!current) throw new Error('用户不存在');
    if (patch.password) {
      db.prepare('UPDATE mt_users SET password_hash=?, updated_at=? WHERE user_id=?')
        .run(hashPassword(patch.password), nowIso(), id);
    }
    db.prepare(
      'UPDATE mt_users SET display_name=?, role=?, status=?, department_id=?, updated_at=? WHERE user_id=?'
    ).run(
      patch.display_name !== undefined ? String(patch.display_name) : current.display_name,
      patch.role !== undefined ? String(patch.role) : current.role,
      patch.status !== undefined ? String(patch.status) : current.status,
      patch.department_id !== undefined ? (patch.department_id || null) : current.department_id,
      nowIso(),
      id
    );
    return db.prepare(`SELECT ${USER_COLUMNS} FROM mt_users WHERE user_id = ?`).get(id);
  }

  function deleteUser(id) {
    db.prepare(`DELETE FROM mt_sessions WHERE subject_type IN ('user','company-admin') AND subject_id = ?`).run(String(id));
    db.prepare('DELETE FROM mt_users WHERE user_id = ?').run(String(id));
    return { success: true };
  }

  return {
    backend,
    listCompanies, getCompany, createCompany, updateCompany, deleteCompany,
    listDepartments, createDepartment, deleteDepartment,
    listUsers, createUser, updateUser, deleteUser,
  };
}

module.exports = { createUserAdminService };
