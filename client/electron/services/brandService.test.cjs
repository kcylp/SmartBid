const assert = require('node:assert/strict');
const test = require('node:test');

const { createBrandService } = require('./brandService.cjs');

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

test('brand service ships a neutral SmartBid default', () => {
  const service = createBrandService({ db: null });

  assert.deepEqual(service.getDefaultBrand(), EXPECTED_DEFAULT);
  assert.deepEqual(service.getBrand(), EXPECTED_DEFAULT);
});

test('brand default snapshots cannot mutate subsequent reads', () => {
  const service = createBrandService({ db: null });
  const first = service.getDefaultBrand();

  first.full_name = 'mutated';
  first.modules.dashboard = false;

  assert.deepEqual(service.getDefaultBrand(), EXPECTED_DEFAULT);
});
