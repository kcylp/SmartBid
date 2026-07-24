const fs = require('node:fs');
const path = require('node:path');

function nowIso() {
  return new Date().toISOString();
}

const PLATFORM_BRAND_ID = '__smartbid_platform__';

const DEFAULT_BRAND = {
  full_name: 'SmartBid Workbench',
  short_name: 'smartbid',
  product_name: '智能投标工作台',
  primary_color: '#1f2937',
  secondary_color: '#475569',
  accent_color: '#2563eb',
  logo_path: '',
  footer_text: 'Powered by SmartBid Workbench · 基于 AGPL-3.0 协议',
  modules: {},
};

function cloneDefaultBrand() {
  return { ...DEFAULT_BRAND, modules: { ...DEFAULT_BRAND.modules } };
}

function normalizeBrand(row, fallback = DEFAULT_BRAND) {
  if (!row) {
    return { ...fallback, modules: { ...(fallback.modules || {}) } };
  }
  let modules = {};
  try {
    const parsed = JSON.parse(row.modules_json || '{}');
    if (parsed && typeof parsed === 'object') modules = parsed;
  } catch {
    modules = {};
  }
  return {
    company_id: row.company_id,
    full_name: row.full_name || fallback.full_name,
    short_name: row.short_name || fallback.short_name,
    product_name: row.product_name || fallback.product_name,
    primary_color: row.primary_color || fallback.primary_color,
    secondary_color: row.secondary_color || fallback.secondary_color,
    accent_color: row.accent_color || fallback.accent_color,
    logo_path: row.logo_path || '',
    footer_text: row.footer_text || fallback.footer_text,
    modules,
    updated_at: row.updated_at,
  };
}

function createBrandService({ backend = 'local', db, app, dialog } = {}) {
  function readBrandRow(companyId) {
    if (!db) return null;
    return db.prepare('SELECT * FROM mt_brand_configs WHERE company_id = ?').get(String(companyId));
  }

  function getPlatformBrand() {
    const { company_id: _storageId, ...brand } = normalizeBrand(readBrandRow(PLATFORM_BRAND_ID), cloneDefaultBrand());
    return brand;
  }

  function getBrand(companyId) {
    if (!companyId) return getPlatformBrand();
    const platformBrand = getPlatformBrand();
    return normalizeBrand(readBrandRow(companyId), platformBrand);
  }

  function upsertBrand(companyId, patch = {}) {
    if (!db) throw new Error('品牌数据库尚未就绪');
    const storageId = companyId ? String(companyId) : PLATFORM_BRAND_ID;
    const current = getBrand(companyId);
    const nextModules = patch.modules !== undefined
      ? { ...current.modules, ...patch.modules }
      : current.modules;
    const next = {
      full_name: patch.full_name !== undefined ? patch.full_name : current.full_name,
      short_name: patch.short_name !== undefined ? patch.short_name : current.short_name,
      product_name: patch.product_name !== undefined ? patch.product_name : current.product_name,
      primary_color: patch.primary_color !== undefined ? patch.primary_color : current.primary_color,
      secondary_color: patch.secondary_color !== undefined ? patch.secondary_color : current.secondary_color,
      accent_color: patch.accent_color !== undefined ? patch.accent_color : current.accent_color,
      logo_path: patch.logo_path !== undefined ? patch.logo_path : current.logo_path,
      footer_text: patch.footer_text !== undefined ? patch.footer_text : current.footer_text,
      modules_json: JSON.stringify(nextModules),
    };
    db.prepare(
      `INSERT INTO mt_brand_configs (company_id, full_name, short_name, product_name, primary_color, secondary_color, accent_color, logo_path, footer_text, modules_json, updated_at)
       VALUES (@company_id, @full_name, @short_name, @product_name, @primary_color, @secondary_color, @accent_color, @logo_path, @footer_text, @modules_json, @updated_at)
       ON CONFLICT(company_id) DO UPDATE SET
         full_name=@full_name, short_name=@short_name, product_name=@product_name,
         primary_color=@primary_color, secondary_color=@secondary_color, accent_color=@accent_color,
         logo_path=@logo_path, footer_text=@footer_text, modules_json=@modules_json, updated_at=@updated_at`
    ).run({ company_id: storageId, ...next, updated_at: nowIso() });
    return getBrand(companyId);
  }

  function updateBrand(companyId, patch) {
    return upsertBrand(companyId, patch || {});
  }

  function resetBrand(companyId) {
    if (!db) return companyId ? getBrand(companyId) : cloneDefaultBrand();
    const storageId = companyId ? String(companyId) : PLATFORM_BRAND_ID;
    db.prepare('DELETE FROM mt_brand_configs WHERE company_id = ?').run(storageId);
    return companyId ? getBrand(companyId) : cloneDefaultBrand();
  }

  function sanitizeScope(companyId) {
    const raw = companyId ? String(companyId) : 'platform';
    return raw.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'platform';
  }

  async function pickLogo(companyId) {
    if (!app || !dialog) throw new Error('当前环境不支持选择品牌 Logo');
    const result = await dialog.showOpenDialog({
      title: '选择品牌 Logo',
      properties: ['openFile'],
      filters: [{ name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'bmp'] }],
    });
    if (result.canceled || !result.filePaths?.[0]) return { canceled: true, path: '' };

    const sourcePath = result.filePaths[0];
    const extension = path.extname(sourcePath).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.bmp'].includes(extension)) {
      throw new Error('仅支持 PNG、JPG、JPEG 或 BMP 格式的 Logo');
    }
    const targetDir = path.join(app.getPath('userData'), 'branding', sanitizeScope(companyId));
    fs.mkdirSync(targetDir, { recursive: true });
    const targetPath = path.join(targetDir, `logo${extension}`);
    if (path.resolve(sourcePath) !== path.resolve(targetPath)) fs.copyFileSync(sourcePath, targetPath);
    return { canceled: false, path: targetPath };
  }

  function getDefaultBrand() {
    return getPlatformBrand();
  }

  return { backend, getBrand, updateBrand, resetBrand, pickLogo, upsertBrand, getDefaultBrand };
}

module.exports = { createBrandService, PLATFORM_BRAND_ID };
