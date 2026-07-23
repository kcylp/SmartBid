const crypto = require('node:crypto');

function nowIso() {
  return new Date().toISOString();
}

function safeParseArray(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeParseObject(value) {
  try {
    const parsed = JSON.parse(value || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function createEntitlementService({ backend = 'local', db }) {
  function listFor(targetType, targetId) {
    return db.prepare('SELECT * FROM mt_entitlements WHERE target_type = ? AND target_id = ?')
      .all(String(targetType), String(targetId));
  }

  function getEffective({ userId, companyId }) {
    const rows = [];
    if (companyId) rows.push(...listFor('company', companyId));
    if (userId) rows.push(...listFor('user', userId));

    const features = new Set();
    const capacity = {};
    let expiresAt = null;

    for (const row of rows) {
      safeParseArray(row.features_json).forEach((feature) => features.add(feature));
      Object.assign(capacity, safeParseObject(row.capacity_json));
      if (row.expires_at) {
        const t = new Date(row.expires_at).getTime();
        if (Number.isFinite(t) && (expiresAt === null || t > expiresAt)) {
          expiresAt = t;
        }
      }
    }

    return {
      features: Array.from(features),
      capacity,
      expiresAt: expiresAt === null ? null : new Date(expiresAt).toISOString(),
      active: expiresAt === null || expiresAt > Date.now(),
    };
  }

  function check({ userId, companyId, feature }) {
    const entitlement = getEffective({ userId, companyId });
    if (!entitlement.active) {
      return { allowed: false, reason: '授权已过期', entitlement };
    }
    if (feature && !entitlement.features.includes(feature) && !entitlement.features.includes('*')) {
      return { allowed: false, reason: `未授权功能：${feature}`, entitlement };
    }
    return { allowed: true, entitlement };
  }

  function getById(id) {
    return db.prepare('SELECT * FROM mt_entitlements WHERE entitlement_id = ?').get(String(id)) || null;
  }

  function grant({ targetType, targetId, features, capacity, expiresAt }) {
    const id = `ent_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    db.prepare(
      `INSERT INTO mt_entitlements (entitlement_id, target_type, target_id, expires_at, features_json, capacity_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(targetType),
      String(targetId),
      expiresAt || null,
      JSON.stringify(Array.isArray(features) ? features : []),
      JSON.stringify(capacity && typeof capacity === 'object' ? capacity : {}),
      nowIso(),
      nowIso()
    );
    return getById(id);
  }

  function revoke(id) {
    db.prepare('DELETE FROM mt_entitlements WHERE entitlement_id = ?').run(String(id));
    return { success: true };
  }

  return { backend, listFor, getEffective, check, grant, revoke, getById };
}

module.exports = { createEntitlementService };
