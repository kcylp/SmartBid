const assert = require('node:assert/strict');
const Module = require('node:module');
const os = require('node:os');
const test = require('node:test');
const AdmZip = require('adm-zip');

const servicePath = require.resolve('./exportService.cjs');

function loadService() {
  delete require.cache[servicePath];
  const originalLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'electron') {
      return {
        app: { getPath: () => os.tmpdir() },
        dialog: { showSaveDialog: async () => ({ canceled: true }) },
        nativeImage: { createFromPath: () => ({ isEmpty: () => true }) },
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return require(servicePath);
  } finally {
    Module._load = originalLoad;
  }
}

function documentXml(buffer) {
  return new AdmZip(buffer).readAsText('word/document.xml');
}

test('nested business outline keeps parent and child body content with real Word heading levels', async () => {
  const { buildDocxBuffer } = loadService();
  const buffer = await buildDocxBuffer({
    project_name: '商务标层级测试',
    include_toc: true,
    outline: [{
      id: '1',
      title: '商务响应',
      content: '父章节正文必须保留。',
      children: [{
        id: '1.1',
        title: '报价说明',
        content: '子章节正文必须保留。',
      }],
    }],
  });
  const xml = documentXml(buffer);

  assert.match(xml, /商务响应/);
  assert.match(xml, /父章节正文必须保留/);
  assert.match(xml, /报价说明/);
  assert.match(xml, /子章节正文必须保留/);
  assert.match(xml, /w:pStyle w:val="Heading1"/);
  assert.match(xml, /w:pStyle w:val="Heading2"/);
  assert.match(xml, /TOC [^<]*\\o/);
});


test('chapter-frame templates also keep parent content before nested sections', async () => {
  const { buildDocxBuffer } = loadService();
  const buffer = await buildDocxBuffer({
    project_name: '章节边框模板测试',
    export_format: {
      heading_border: {
        enabled: true,
        min_heading_left_enabled: false,
        border_color: '#2174fd',
        level_cell_colors: ['#eef5ff', '#f3f7ff'],
      },
    },
    outline: [{
      id: '1',
      title: '投标函',
      content: '边框模板父章节正文。',
      children: [{
        id: '1.1',
        title: '承诺事项',
        content: '边框模板子章节正文。',
      }],
    }],
  });
  const xml = documentXml(buffer);

  assert.match(xml, /投标函/);
  assert.match(xml, /边框模板父章节正文/);
  assert.match(xml, /承诺事项/);
  assert.match(xml, /边框模板子章节正文/);
  assert.match(xml, /w:tbl/);
});

test('business preamble is rendered before the first heading in regular and chapter-frame layouts', async () => {
  const { buildDocxBuffer } = loadService();
  const basePayload = {
    project_name: '商务引言顺序测试',
    preamble: '商务引言必须位于第一章之前。',
    outline: [{ id: '1', title: '商务响应', content: '章节正文。' }],
  };
  const regularXml = documentXml(await buildDocxBuffer(basePayload));
  const framedXml = documentXml(await buildDocxBuffer({
    ...basePayload,
    export_format: {
      heading_border: { enabled: true, min_heading_left_enabled: false, border_color: '#2174fd' },
    },
  }));

  for (const xml of [regularXml, framedXml]) {
    const preambleIndex = xml.indexOf('商务引言必须位于第一章之前。');
    const headingIndex = xml.indexOf('商务响应');
    assert.notEqual(preambleIndex, -1);
    assert.notEqual(headingIndex, -1);
    assert.ok(preambleIndex < headingIndex, 'preamble must precede the first business heading');
  }
});
