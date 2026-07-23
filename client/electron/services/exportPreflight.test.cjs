const assert = require('node:assert/strict');
const test = require('node:test');

test('scanExportPreflight finds deterministic reference-only fact leakage', () => {
  const { scanExportPreflight } = require('./exportPreflight.cjs');
  const result = scanExportPreflight({
    body: 'The Shanyang Mine Upgrade (SY-2024-009) shall be delivered by 2024-06-30 for RMB 12,800,000.',
    materials: [{
      id: 'historical-1',
      role: 'reference-only',
      project_name: 'Shanyang Mine Upgrade',
      content: 'Project: Shanyang Mine Upgrade\nTender No: SY-2024-009\nDelivery date: 2024-06-30\nAmount: RMB 12,800,000',
    }],
  });

  assert.equal(result.blocking, true);
  assert.deepEqual(new Set(result.findings.map((finding) => finding.type)), new Set([
    'project_name',
    'tender_number',
    'date',
    'amount',
  ]));
  assert.ok(result.findings.every((finding) => finding.material_id === 'historical-1'));
});

test('scanExportPreflight excludes current-project materials from leakage findings', () => {
  const { scanExportPreflight } = require('./exportPreflight.cjs');
  const result = scanExportPreflight({
    body: 'Current Mine Project CM-2026-001 closes on 2026-08-18 with a budget of RMB 2,500,000.',
    materials: [{
      id: 'current-1',
      role: 'current-project',
      project_name: 'Current Mine Project',
      content: 'Tender No: CM-2026-001\nClosing date: 2026-08-18\nBudget: RMB 2,500,000',
    }],
  });

  assert.deepEqual(result, { findings: [], blocking: false });
});

test('scanExportPreflight does not block a fact confirmed by a current-project source', () => {
  const { scanExportPreflight } = require('./exportPreflight.cjs');
  const result = scanExportPreflight({
    body: 'The applicable tender number is SHARED-2026-01.',
    materials: [
      {
        id: 'historical-shared',
        role: 'reference-only',
        content: 'Tender No: SHARED-2026-01',
      },
      {
        id: 'current-shared',
        role: 'current-project',
        content: 'Tender No: SHARED-2026-01',
      },
    ],
  });

  assert.deepEqual(result, { findings: [], blocking: false });
});

test('scanExportPreflight ignores reference facts that are absent from the generated body', () => {
  const { scanExportPreflight } = require('./exportPreflight.cjs');
  const result = scanExportPreflight({
    body: 'The equipment shall satisfy the current tender requirements and applicable standards.',
    materials: [{
      id: 'historical-2',
      role: 'reference-only',
      project_name: 'Old Conveyor Project',
      content: 'Tender No: OLD-2022-88\nDate: 2022-03-15\nAmount: RMB 900,000',
    }],
  });

  assert.deepEqual(result, { findings: [], blocking: false });
});

test('scanExportPreflight blocks protected historical project facts beyond basic metadata', () => {
  const { scanExportPreflight } = require('./exportPreflight.cjs');
  const historicalContent = [
    '建设单位：旧矿业集团有限公司',
    '项目地址：山西省朔州市旧矿区 88 号',
    '项目经理：张三',
    '证书编号：CERT-OLD-889',
    '设备型号：KJ-998',
    '设备数量：24 台',
    '交货期：90 日历天',
    '质保期：36 个月',
    '额定功率：55 kW',
    '服务承诺：接到通知后 2 小时内到场',
  ].join('\n');
  const result = scanExportPreflight({
    body: historicalContent,
    materials: [{ id: 'historical-protected', name: '旧项目标书.docx', role: 'reference-only', content: historicalContent }],
  });

  assert.equal(result.blocking, true);
  assert.deepEqual(new Set(result.findings.map((finding) => finding.type)), new Set([
    'organization',
    'address',
    'person',
    'certificate_number',
    'model',
    'quantity',
    'duration',
    'warranty',
    'technical_parameter',
    'commitment',
  ]));
});

test('scanExportPreflight accepts protected facts confirmed by current-project materials', () => {
  const { scanExportPreflight } = require('./exportPreflight.cjs');
  const sharedFacts = [
    '项目经理：李四',
    '设备型号：KJ-2026',
    '设备数量：12 台',
    '质保期：24 个月',
  ].join('\n');
  const result = scanExportPreflight({
    body: sharedFacts,
    materials: [
      { id: 'historical', role: 'reference-only', content: sharedFacts },
      { id: 'current', role: 'current-project', content: sharedFacts },
    ],
  });

  assert.deepEqual(result, { findings: [], blocking: false });
});

