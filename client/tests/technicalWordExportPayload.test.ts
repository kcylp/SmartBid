import assert from 'node:assert/strict';
import test from 'node:test';

import { buildTechnicalWordExportPayload } from '../src/features/technical-plan/services/technicalWordExportPayload.ts';

test('builds the formal technical Word payload with project metadata, cover, TOC and materials', () => {
  const payload = buildTechnicalWordExportPayload({
    requestId: 'export-1',
    projectId: 'project-17',
    projectName: '矿山机器人升级项目',
    documentTitle: '技术投标文件',
    tenderNumber: 'KC-2026-017',
    bidder: '中信重工开诚智能装备有限公司',
    documentDate: '2026-07-17',
    confidentiality: '内部资料',
    includeToc: true,
    outline: [{ id: 'chapter-1', title: '总体方案', content: '正文' }],
    exportFormat: { template_name: '正式模板' },
    materials: [{ id: 'tender-1', name: '招标文件', role: 'tender', content: '项目名称：矿山机器人升级项目' }],
    preflightOverride: true,
  });

  assert.deepEqual(payload, {
    requestId: 'export-1',
    project_id: 'project-17',
    document_kind: 'technical',
    project_name: '矿山机器人升级项目',
    document_title: '技术投标文件',
    cover: {
      title: '技术投标文件',
      project_name: '矿山机器人升级项目',
      tender_number: 'KC-2026-017',
      bidder: '中信重工开诚智能装备有限公司',
      date: '2026-07-17',
      confidentiality: '内部资料',
    },
    include_toc: true,
    include_ai_disclaimer: false,
    outline: [{ id: 'chapter-1', title: '总体方案', content: '正文' }],
    export_format: { template_name: '正式模板' },
    materials: [{ id: 'tender-1', name: '招标文件', role: 'tender', content: '项目名称：矿山机器人升级项目' }],
    preflight_override: true,
  });
});

test('trims cover values and does not enable preflight override by default', () => {
  const payload = buildTechnicalWordExportPayload({
    requestId: 'export-2',
    projectId: ' project-18 ',
    companyId: ' tenant-acme ',
    projectName: ' 当前项目 ',
    documentTitle: ' 技术方案 ',
    tenderNumber: ' ',
    bidder: ' 投标人 ',
    documentDate: '2026-07-23',
    confidentiality: ' ',
    includeToc: false,
    outline: [],
    exportFormat: null,
    materials: [],
  });

  assert.equal(payload.project_id, 'project-18');
  assert.equal(payload.company_id, 'tenant-acme');
  assert.equal(payload.project_name, '当前项目');
  assert.equal(payload.cover.tender_number, '');
  assert.equal(payload.cover.confidentiality, '');
  assert.equal(payload.include_toc, false);
  assert.equal(payload.preflight_override, false);
});
