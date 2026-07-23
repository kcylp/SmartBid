function nowIso() {
  return new Date().toISOString();
}

const DEFAULT_BRAND = {
  full_name: '中信重工开诚智能装备有限公司',
  short_name: '中信重工',
  product_name: '中信重工开诚智能投标专用',
  primary_color: '#c8102e',
  secondary_color: '#1f2937',
  accent_color: '#2563eb',
  logo_path: '',
  footer_text: 'Copyright © 2026 中信重工开诚智能装备有限公司 自动化技术部 · 基于 AGPL-3.0 协议',
  modules: {},
};

function normalizeBrand(row) {
  if (!row) {
    return { ...DEFAULT_BRAND, modules: { ...DEFAULT_BRAND.modules } };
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
    full_name: row.full_name || DEFAULT_BRAND.full_name,
    short_name: row.short_name || DEFAULT_BRAND.short_name,
    product_name: row.product_name || DEFAULT_BRAND.product_name,
    primary_color: row.primary_color || DEFAULT_BRAND.primary_color,
    secondary_color: row.secondary_color || DEFAULT_BRAND.secondary_color,
    accent_color: row.accent_color || DEFAULT_BRAND.accent_color,
    logo_path: row.logo_path || '',
    footer_text: row.footer_text || DEFAULT_BRAND.footer_text,
    modules,
    updated_at: row.updated_at,
  };
}

function createBrandService({ backend = 'local', db }) {
  function getBrand(companyId) {
    if (!companyId) {
      return { ...DEFAULT_BRAND, modules: { ...DEFAULT_BRAND.modules } };
    }
    const row = db.prepare('SELECT * FROM mt_brand_configs WHERE company_id = ?').get(String(companyId));
    return normalizeBrand(row);
  }

  function upsertBrand(companyId, patch) {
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
    ).run({ company_id: String(companyId), ...next, updated_at: nowIso() });
    return getBrand(companyId);
  }

  function getDefaultBrand() {
    return { ...DEFAULT_BRAND, modules: { ...DEFAULT_BRAND.modules } };
  }

  return { backend, getBrand, upsertBrand, getDefaultBrand };
}

module.exports = { createBrandService };
