const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { createBrandService, PLATFORM_BRAND_ID } = require('./brandService.cjs');

const EXPECTED_DEFAULT = {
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

function createBrandDb() {
  const rows = new Map();
  return {
    rows,
    prepare(sql) {
      if (/SELECT \* FROM mt_brand_configs/.test(sql)) {
        return { get(companyId) { return rows.get(String(companyId)); } };
      }
      if (/INSERT INTO mt_brand_configs/.test(sql)) {
        return {
          run(values) {
            rows.set(String(values.company_id), {
              company_id: String(values.company_id),
              full_name: values.full_name,
              short_name: values.short_name,
              product_name: values.product_name,
              primary_color: values.primary_color,
              secondary_color: values.secondary_color,
              accent_color: values.accent_color,
              logo_path: values.logo_path,
              footer_text: values.footer_text,
              modules_json: values.modules_json,
              updated_at: values.updated_at,
            });
            return { changes: 1 };
          },
        };
      }
      if (/DELETE FROM mt_brand_configs/.test(sql)) {
        return { run(companyId) { return { changes: rows.delete(String(companyId)) ? 1 : 0 }; } };
      }
      throw new Error('Unexpected SQL: ' + sql);
    },
  };
}

test('brand service ships immutable neutral SmartBid defaults', () => {
  const service = createBrandService({ db: null });
  const first = service.getDefaultBrand();
  first.full_name = 'mutated';
  first.modules.dashboard = false;

  assert.deepEqual(service.getDefaultBrand(), EXPECTED_DEFAULT);
  assert.deepEqual(service.getBrand(), EXPECTED_DEFAULT);
});

test('platform brand persists and is inherited by companies without an override', () => {
  const db = createBrandDb();
  const service = createBrandService({ db });

  const updated = service.updateBrand(undefined, {
    full_name: '星海科技有限公司',
    short_name: '星海科技',
    product_name: '星海投标工作台',
    primary_color: '#123456',
  });

  assert.equal(db.rows.has(PLATFORM_BRAND_ID), true);
  assert.equal(updated.company_id, undefined);
  assert.equal(service.getDefaultBrand().full_name, '星海科技有限公司');
  assert.equal(service.getBrand('tenant-without-row').product_name, '星海投标工作台');
});

test('tenant reset removes only its override and falls back to platform brand', () => {
  const db = createBrandDb();
  const service = createBrandService({ db });
  service.updateBrand(undefined, { full_name: '平台品牌' });
  service.updateBrand('tenant-a', { full_name: '甲公司', accent_color: '#abcdef' });
  service.updateBrand('tenant-b', { full_name: '乙公司' });

  const reset = service.resetBrand('tenant-a');

  assert.equal(reset.full_name, '平台品牌');
  assert.equal(reset.accent_color, EXPECTED_DEFAULT.accent_color);
  assert.equal(service.getBrand('tenant-b').full_name, '乙公司');
  assert.equal(db.rows.has('tenant-a'), false);
});

test('platform reset restores factory defaults without deleting tenant overrides', () => {
  const db = createBrandDb();
  const service = createBrandService({ db });
  service.updateBrand(undefined, { full_name: '平台品牌' });
  service.updateBrand('tenant-a', { full_name: '甲公司' });

  assert.deepEqual(service.resetBrand(), EXPECTED_DEFAULT);
  assert.equal(service.getBrand('tenant-a').full_name, '甲公司');
  assert.equal(service.getBrand('tenant-b').full_name, EXPECTED_DEFAULT.full_name);
});

test('logo picker copies the selected image into the managed brand directory', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-brand-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'company-logo.png');
  fs.writeFileSync(source, Buffer.from([137, 80, 78, 71]));
  const db = createBrandDb();
  const service = createBrandService({
    db,
    app: { getPath(name) { assert.equal(name, 'userData'); return root; } },
    dialog: { async showOpenDialog(options) {
      assert.deepEqual(options.filters[0].extensions, ['png', 'jpg', 'jpeg', 'bmp']);
      return { canceled: false, filePaths: [source] };
    } },
  });

  const result = await service.pickLogo('tenant:a');

  assert.equal(result.canceled, false);
  assert.match(result.path, /branding[\\/]tenant-a[\\/]logo\.png$/);
  assert.deepEqual(fs.readFileSync(result.path), fs.readFileSync(source));
});
