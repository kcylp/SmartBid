const fs = require('node:fs/promises');
const fssync = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const AdmZip = require('adm-zip');
const cheerio = require('cheerio');
const TurndownService = require('turndown');
const turndownPluginGfm = require('turndown-plugin-gfm');
const { createRequire } = require('node:module');
const { OCR_PROTOCOL_ADAPTERS, sendForOcr } = require('./ocrProtocolAdapters.cjs');

// pdfjs-dist ships its own nested copy of @napi-rs/canvas, which differs from the
// project's top-level copy. page.render() feeds pdfjs-created globals
// (DOMMatrix/Path2D/ImageData) into the canvas context; when that context comes
// from a different native addon version, the mismatched native modules crash the
// Electron process during render with no JS stack. Resolve @napi-rs/canvas from
// pdfjs-dist's own dependency context so both halves share one native instance.
// This also survives future npm dedupe because it keys off pdfjs-dist itself.
function loadPdfRenderCanvas() {
  const pdfjsRequire = createRequire(require.resolve('pdfjs-dist/package.json'));
  const canvasPackagePath = pdfjsRequire.resolve('@napi-rs/canvas/package.json');
  const canvasRequire = createRequire(canvasPackagePath);
  return {
    createCanvas: canvasRequire('.').createCanvas,
    packagePath: canvasPackagePath,
    version: canvasRequire('./package.json').version,
  };
}

const pdfRenderCanvas = loadPdfRenderCanvas();
const { createCanvas } = pdfRenderCanvas;

function getPdfRenderCanvasInfo() {
  return { packagePath: pdfRenderCanvas.packagePath, version: pdfRenderCanvas.version };
}

const DOC_TO_MD_ROOT = path.join('workspace', 'doc-to-md');
const SUPPORTED_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.docx', '.pdf', '.doc', '.wps', '.xls', '.xlsx', '.html', '.htm', '.pptx']);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp']);
const { gfm } = turndownPluginGfm;

function createDocumentConversionService({
  app,
  dialog,
  configStore,
  fetchImpl,
  ocrAdapters = OCR_PROTOCOL_ADAPTERS,
  sendForOcrImpl = sendForOcr,
} = {}) {
  if (!app?.getPath) {
    throw new Error('documentConversionService requires Electron app.getPath');
  }

  const rootDir = path.join(app.getPath('userData'), DOC_TO_MD_ROOT);
  const indexPath = path.join(rootDir, 'index.json');

  async function ensureRoot() {
    await fs.mkdir(rootDir, { recursive: true });
  }

  async function readIndex() {
    await ensureRoot();
    try {
      const raw = await fs.readFile(indexPath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed.records) ? parsed : { version: 1, records: [] };
    } catch (error) {
      if (error?.code === 'ENOENT') return { version: 1, records: [] };
      throw error;
    }
  }

  async function writeIndex(index) {
    await ensureRoot();
    const normalized = {
      version: 1,
      records: Array.isArray(index.records) ? index.records : [],
    };
    const tmpPath = `${indexPath}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(normalized, null, 2), 'utf8');
    await fs.rename(tmpPath, indexPath);
    return normalized;
  }

  async function list(filter = {}) {
    const index = await readIndex();
    const tag = String(filter?.tag || '').trim();
    const records = tag ? index.records.filter((record) => (record.tags || []).includes(tag)) : index.records;
    return {
      records: records.map(publicRecord),
      tags: collectTags(index.records),
      root_dir: rootDir,
    };
  }

  async function convert(payload = {}) {
    const paths = await resolveInputPaths(payload);
    if (paths.canceled) return { canceled: true, records: [] };

    const records = [];
    for (const filePath of paths.filePaths) {
      records.push(await convertOne(filePath, payload));
    }
    return {
      canceled: false,
      record: records[0] || null,
      records,
    };
  }

  async function resolveInputPaths(payload) {
    const rawPaths = [];
    if (payload?.filePath) rawPaths.push(payload.filePath);
    if (Array.isArray(payload?.filePaths)) rawPaths.push(...payload.filePaths);
    const filePaths = rawPaths.map((value) => path.resolve(String(value || ''))).filter(Boolean);
    if (filePaths.length > 0) return { canceled: false, filePaths };

    if (!dialog?.showOpenDialog) {
      throw new Error('未提供文件路径，且当前环境不可打开文件选择器');
    }

    const result = await dialog.showOpenDialog({
      title: '选择要转换为 Markdown 的文档',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '支持的文档', extensions: ['txt', 'md', 'markdown', 'docx', 'pdf', 'doc', 'wps', 'xls', 'xlsx', 'html', 'htm', 'pptx'] }],
    });
    return { canceled: Boolean(result.canceled), filePaths: result.filePaths || [] };
  }

  async function convertOne(inputPath, payload = {}) {
    const filePath = path.resolve(inputPath);
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) throw new Error('请选择有效文件');

    const ext = path.extname(filePath).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext)) {
      throw new Error(`暂不支持 ${ext || '未知'} 格式`);
    }

    const now = new Date().toISOString();
    const id = createRecordId(filePath, now);
    const recordDir = path.join(rootDir, id);
    const imagesDir = path.join(recordDir, 'images');
    await fs.mkdir(imagesDir, { recursive: true });

    const warnings = [];
    const imageResolver = createRelativeImageResolver(imagesDir);
    let markdown;
    if (ext === '.pdf') {
      markdown = await convertPdfWithOcr(filePath, {
        configStore,
        fetchImpl,
        ocrAdapters,
        sendForOcrImpl,
        warnings,
      });
    } else {
      markdown = await convertFileToMarkdown(filePath, {
        imageResolver,
        warnings,
        preserveImages: payload?.preserveImages !== false,
      });
    }

    if (payload?.ocr?.requested) {
      markdown = await appendOcrMarkdown(markdown, filePath, payload.ocr, {
        configStore,
        fetchImpl,
        ocrAdapters,
        sendForOcrImpl,
      });
    }

    markdown = normalizeMarkdown(markdown);
    const markdownPath = path.join(recordDir, `${safeBaseName(path.basename(filePath, ext)) || 'document'}.md`);
    await fs.writeFile(markdownPath, markdown, 'utf8');

    const record = {
      id,
      source_name: path.basename(filePath),
      source_path: filePath,
      extension: ext,
      size_bytes: stats.size,
      modified_at: stats.mtime.toISOString(),
      markdown_path: markdownPath,
      images_dir: imagesDir,
      tags: normalizeTags(payload?.tags),
      metadata: {
        format: ext.replace(/^\./, '') || 'unknown',
        image_count: await countFiles(imagesDir),
      },
      warnings,
      created_at: now,
      updated_at: now,
    };

    const index = await readIndex();
    index.records = [record, ...index.records.filter((item) => item.id !== id)];
    await writeIndex(index);
    return { ...publicRecord(record), markdown };
  }

  async function save(payload = {}) {
    if (payload?.action === 'update-tags') {
      return updateTags(payload.id, payload.tags);
    }

    const ids = normalizeIds(payload.ids || payload.id || payload.recordIds);
    if (ids.length === 0) throw new Error('请选择要导出的转换记录');

    const index = await readIndex();
    const records = ids.map((id) => index.records.find((record) => record.id === id)).filter(Boolean);
    if (records.length !== ids.length) throw new Error('部分转换记录不存在，无法导出');

    if (payload.format === 'zip' || records.length > 1) {
      return exportZip(records, payload);
    }
    return exportMarkdown(records[0], payload);
  }

  async function read(id) {
    const recordId = String(id || '').trim();
    if (!recordId) throw new Error('缺少转换记录 ID');
    const index = await readIndex();
    const record = index.records.find((item) => item.id === recordId);
    if (!record) throw new Error('转换记录不存在');
    const markdown = await fs.readFile(record.markdown_path, 'utf8');
    return { ...publicRecord(record), markdown };
  }

  async function exportMarkdown(record, payload = {}) {
    let targetPath = payload.targetPath ? path.resolve(String(payload.targetPath)) : '';
    if (!targetPath) {
      if (!dialog?.showSaveDialog) throw new Error('未提供导出路径，且当前环境不可打开保存对话框');
      const result = await dialog.showSaveDialog({
        title: '导出 Markdown',
        defaultPath: `${safeBaseName(path.basename(record.source_name, record.extension)) || 'document'}.md`,
        filters: [{ name: 'Markdown', extensions: ['md'] }],
      });
      if (result.canceled || !result.filePath) return { canceled: true };
      targetPath = result.filePath;
    }

    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.copyFile(record.markdown_path, targetPath);
    const targetImagesDir = path.join(path.dirname(targetPath), 'images');
    if (await pathExists(record.images_dir)) {
      await copyDir(record.images_dir, targetImagesDir);
    }
    return { canceled: false, success: true, path: targetPath, images_dir: await pathExists(record.images_dir) ? targetImagesDir : '' };
  }

  async function exportZip(records, payload = {}) {
    let targetPath = payload.targetPath ? path.resolve(String(payload.targetPath)) : '';
    if (!targetPath) {
      if (!dialog?.showSaveDialog) throw new Error('未提供导出路径，且当前环境不可打开保存对话框');
      const result = await dialog.showSaveDialog({
        title: '批量导出 Markdown ZIP',
        defaultPath: 'doc-to-md-export.zip',
        filters: [{ name: 'ZIP', extensions: ['zip'] }],
      });
      if (result.canceled || !result.filePath) return { canceled: true };
      targetPath = result.filePath;
    }

    const zip = new AdmZip();
    for (const record of records) {
      const base = safeBaseName(path.basename(record.source_name, record.extension)) || record.id;
      zip.addLocalFile(record.markdown_path, base, `${base}.md`);
      if (await pathExists(record.images_dir)) {
        zip.addLocalFolder(record.images_dir, path.posix.join(base, 'images'));
      }
    }
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    zip.writeZip(targetPath);
    return { canceled: false, success: true, path: targetPath, count: records.length };
  }

  async function updateTags(id, tags) {
    const index = await readIndex();
    const record = index.records.find((item) => item.id === id);
    if (!record) throw new Error('转换记录不存在，无法更新标签');
    record.tags = normalizeTags(tags);
    record.updated_at = new Date().toISOString();
    await writeIndex(index);
    return publicRecord(record);
  }

  async function deleteConversion(idOrIds) {
    const ids = [...new Set((Array.isArray(idOrIds) ? idOrIds : [idOrIds])
      .map((id) => String(id || '').trim())
      .filter(Boolean))];
    const index = await readIndex();
    const idSet = new Set(ids);
    const records = index.records.filter((item) => idSet.has(item.id));
    for (const record of records) {
      if (typeof record.markdown_path !== 'string' || !record.markdown_path.trim()) {
        console.warn(`[doc-to-md] Skipping cleanup for conversion ${record.id}: invalid markdown_path`);
        continue;
      }
      const resolvedRoot = path.resolve(rootDir);
      const resolvedDir = path.resolve(path.dirname(record.markdown_path));
      const relativeDir = path.relative(resolvedRoot, resolvedDir);
      const isInsideRoot = relativeDir === '' || (!relativeDir.startsWith(`..${path.sep}`) && relativeDir !== '..' && !path.isAbsolute(relativeDir));
      if (!isInsideRoot) {
        console.warn(`[doc-to-md] Skipping cleanup for conversion ${record.id}: markdown_path is outside rootDir`);
        continue;
      }
      await fs.rm(resolvedDir, { recursive: true, force: true });
    }
    index.records = index.records.filter((item) => !idSet.has(item.id));
    await writeIndex(index);
    return {
      success: true,
      ...(Array.isArray(idOrIds) ? {} : { id: ids[0] || '' }),
      ids,
      count: records.length,
    };
  }

  return {
    convert,
    list,
    read,
    save,
    delete: deleteConversion,
    deleteConversion,
    updateTags,
    getRootDir: () => rootDir,
  };
}

async function convertFileToMarkdown(filePath, options = {}) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.txt') return normalizeMarkdown(await fs.readFile(filePath, 'utf8'));
  if (ext === '.html' || ext === '.htm') return convertHtmlFile(filePath, options);
  if (ext === '.pptx') return convertPptxFile(filePath, options);

  const { convertPathToMarkdown } = await import('./doc2markdown/convert.mjs');
  return convertPathToMarkdown(filePath, {
    includeImages: options.preserveImages !== false,
    imageResolver: options.imageResolver,
  });
}

async function convertPdfWithOcr(filePath, dependencies = {}) {
  const document = await loadPdfDocument(filePath);
  try {
    const textLayerInfo = await inspectPdfDocument(document);
    const config = getOcrRuntimeConfig(dependencies.configStore);
    const parseMode = config.parseMode;
    const pagesNeedingOcr = textLayerInfo.pages.filter((page) => !page.hasText);

    if (parseMode === 'local-only') {
      if (!textLayerInfo.hasTextLayer) {
        throw new Error('该 PDF 未检测到文字层。请在"文档解析配置"中配置 OCR 服务后重试。');
      }
      if (pagesNeedingOcr.length > 0) {
        dependencies.warnings?.push('部分页面未检测到文字层，仅本地模式已跳过这些页面。');
      }
      return buildPdfMarkdown(filePath, textLayerInfo.pages);
    }

    if (parseMode === 'force-ocr') {
      const endpoint = getActiveOcrEndpoint(config);
      if (!endpoint) {
        throw new Error('强制 OCR 模式需要配置 OCR 服务。请前往"文档解析配置"添加。');
      }
      const ocrPages = await ocrConvertPages(document, textLayerInfo.pages, endpoint, dependencies);
      return buildPdfMarkdown(filePath, textLayerInfo.pages, ocrPages, { includeTextPages: false });
    }

    if (pagesNeedingOcr.length === 0) {
      return buildPdfMarkdown(filePath, textLayerInfo.pages);
    }

    const endpoint = getActiveOcrEndpoint(config);
    if (!endpoint) {
      if (!textLayerInfo.hasTextLayer) {
        throw new Error('尚未配置 OCR 服务。扫描 PDF 需要 OCR 才能识别文字。[添加配置]');
      }
      dependencies.warnings?.push('部分页面未检测到文字层，但尚未配置 OCR 服务，已跳过这些页面。');
      return buildPdfMarkdown(filePath, textLayerInfo.pages);
    }

    const ocrPages = await ocrConvertPages(document, pagesNeedingOcr, endpoint, dependencies);
    return buildPdfMarkdown(filePath, textLayerInfo.pages, ocrPages);
  } finally {
    await document.destroy();
  }
}

async function loadPdfDocument(filePath) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const buffer = await fs.readFile(filePath);
  const loadingTask = getDocument({ data: new Uint8Array(buffer), disableWorker: true, verbosity: 0 });
  return loadingTask.promise;
}

async function inspectPdfDocument(document) {
  const pages = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    try {
      const content = await page.getTextContent();
      const text = compactPdfText(content);
      const textLength = text.length;
      pages.push({
        page: pageNumber,
        hasText: textLength > 10,
        textLength,
        text,
      });
    } finally {
      page.cleanup?.();
    }
  }
  return {
    hasTextLayer: pages.some((page) => page.hasText),
    pages,
  };
}

function compactPdfText(content) {
  return (content?.items || [])
    .map((item) => String(item?.str || '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildPdfMarkdown(filePath, pages, ocrPages = new Map(), options = {}) {
  const includeTextPages = options.includeTextPages !== false;
  const parts = [`# ${cleanHeading(path.basename(filePath))}`];
  for (const page of pages) {
    const ocrText = String(ocrPages.get(page.page) || '').trim();
    if (ocrText) {
      parts.push(`## 第 ${page.page} 页（OCR）\n\n${ocrText}`);
    } else if (includeTextPages && page.hasText && page.text) {
      parts.push(`## 第 ${page.page} 页\n\n${page.text}`);
    }
  }
  if (parts.length === 1) {
    parts.push('> 未提取到可用文本内容。');
  }
  return normalizeMarkdown(parts.join('\n\n'));
}

function getOcrRuntimeConfig(configStore) {
  const config = configStore?.load ? configStore.load() : {};
  const parseMode = normalizeParseMode(config?.ocr_parse_mode);
  const endpoints = Array.isArray(config?.ocr_model_endpoints) ? config.ocr_model_endpoints : [];
  const activeEndpointId = String(config?.active_ocr_model_endpoint_id || '').trim();
  return { parseMode, endpoints, activeEndpointId };
}

function normalizeParseMode(value) {
  const mode = String(value || 'auto').trim();
  return ['auto', 'force-ocr', 'local-only'].includes(mode) ? mode : 'auto';
}

function getActiveOcrEndpoint(config) {
  if (!config?.activeEndpointId) return null;
  const endpoint = (config.endpoints || []).find((item) => item?.id === config.activeEndpointId);
  if (!endpoint || endpoint.enabled === false) return null;
  return endpoint;
}

async function ocrConvertPages(document, pages, endpoint, dependencies = {}) {
  const adapter = dependencies.ocrAdapters?.[endpoint.protocol];
  if (!adapter) throw new Error('OCR 服务连接失败：接口协议不受支持。请检查配置。');

  const baseUrl = String(endpoint.base_url || '').trim();
  const apiKey = String(endpoint.api_key || '').trim();
  const model = String(endpoint.active_model_id || '').trim();
  if (!baseUrl || !apiKey || !model) {
    throw new Error('OCR 服务连接失败：配置缺少服务地址、API Key 或模型名称。请检查配置。');
  }

  const results = new Map();
  for (const pageInfo of pages) {
    const page = await document.getPage(pageInfo.page);
    try {
      const imageBuffer = await renderPdfPageToPng(page);
      const prompt = buildPageOcrPrompt(endpoint, pageInfo.page);
      const request = { baseUrl, apiKey, model, imageBuffer, mimeType: 'image/png', prompt };
      if (dependencies.fetchImpl) request.fetchImpl = dependencies.fetchImpl;
      const result = await callOcr(dependencies.sendForOcrImpl, adapter, request);
      results.set(pageInfo.page, String(result.text || '').trim());
    } finally {
      page.cleanup?.();
    }
  }
  return results;
}

async function renderPdfPageToPng(page) {
  const viewport = page.getViewport({ scale: 2 });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const canvasContext = canvas.getContext('2d');
  await page.render({ canvasContext, viewport, canvas }).promise;
  return canvas.toBuffer('image/png');
}

function buildPageOcrPrompt(endpoint, pageNumber) {
  const basePrompt = String(endpoint.default_prompt || '请识别图片或扫描页中的全部可见文字，保留标题、段落、表格结构和关键版式信息，并输出为结构清晰的 Markdown。').trim();
  return `${basePrompt}\n\n请识别第 ${pageNumber} 页，并仅返回该页的 Markdown 内容。`;
}

async function callOcr(sendForOcrImpl, adapter, request) {
  let result;
  try {
    result = await sendForOcrImpl(adapter, request);
  } catch (error) {
    throw new Error(`OCR 服务连接失败：${mapOcrError(error)}。请检查配置。`);
  }
  if (!result?.success) {
    throw new Error(`OCR 服务连接失败：${mapOcrError(result?.error || 'OCR 服务调用失败')}。请检查配置。`);
  }
  const text = String(result.text || '').trim();
  if (!text) throw new Error('OCR 服务连接失败：服务未返回可用内容。请检查配置。');
  return { ...result, text };
}

function mapOcrError(error) {
  const message = error instanceof Error ? error.message : String(error || '');
  const normalized = message.toLowerCase();
  if (/timeout|timed out|超时/.test(normalized)) return '请求超时';
  if (/auth|unauthorized|forbidden|api key|401|403|认证/.test(normalized)) return '认证失败';
  if (/network|fetch failed|econnreset|enotfound|econnrefused|socket|网络/.test(normalized)) return '网络请求失败';
  if (/not found|404|model|endpoint|接口|模型/.test(normalized)) return '接口地址或模型不存在';
  return message.trim() || '未知错误';
}

async function convertHtmlFile(filePath, options = {}) {
  const raw = await fs.readFile(filePath, 'utf8');
  const $ = cheerio.load(raw, { decodeEntities: false });
  const warnings = options.warnings || [];

  const imageTasks = [];
  $('img').each((_, element) => {
    const image = $(element);
    const src = String(image.attr('src') || '').trim();
    if (!src) return;
    imageTasks.push(resolveHtmlImage(src, path.dirname(filePath), options.imageResolver).then((nextSrc) => {
      if (nextSrc) image.attr('src', nextSrc);
      if (!nextSrc && /^https?:\/\//i.test(src)) warnings.push(`远程图片未下载，保留原始链接：${src}`);
    }));
  });
  await Promise.all(imageTasks);

  const turndown = new TurndownService({ bulletListMarker: '-', codeBlockStyle: 'fenced', headingStyle: 'atx' });
  turndown.use(gfm);
  return normalizeMarkdown(turndown.turndown($.root().html() || raw));
}

async function resolveHtmlImage(src, baseDir, imageResolver) {
  if (!imageResolver) return src;
  const data = parseDataUrl(src);
  if (data) return imageResolver({ buffer: data.buffer, mime: data.mime, sourceName: 'html-image' });
  if (/^https?:\/\//i.test(src)) return src;
  const localPath = path.resolve(baseDir, src.replace(/^file:\/\//i, ''));
  if (!(await pathExists(localPath))) return src;
  const buffer = await fs.readFile(localPath);
  return imageResolver({ buffer, mime: mimeFromPath(localPath), sourceName: localPath });
}

async function convertPptxFile(filePath, options = {}) {
  const zip = new AdmZip(filePath);
  const entries = zip.getEntries();
  const entryByName = new Map(entries.map((entry) => [normalizeZipPath(entry.entryName), entry]));
  const slideEntries = entries
    .filter((entry) => /^ppt\/slides\/slide\d+\.xml$/i.test(normalizeZipPath(entry.entryName)))
    .sort((left, right) => slideNumber(left.entryName) - slideNumber(right.entryName));

  if (slideEntries.length === 0) throw new Error('PPTX 中未找到幻灯片内容');

  const parts = [`# ${cleanHeading(path.basename(filePath))}`];
  let extractedImages = 0;
  for (const [slideIndex, slideEntry] of slideEntries.entries()) {
    const slideName = normalizeZipPath(slideEntry.entryName);
    const xml = slideEntry.getData().toString('utf8');
    const $ = cheerio.load(xml, { xmlMode: true });
    const paragraphs = extractPptxParagraphs($);
    const title = paragraphs[0] || `幻灯片 ${slideIndex + 1}`;
    parts.push(`## ${cleanHeading(title)}`);
    const body = paragraphs.slice(1).filter(Boolean);
    if (body.length > 0) parts.push(body.map((line) => `- ${escapeMarkdownText(line)}`).join('\n'));

    const rels = readPptxRelationships(entryByName, slideName);
    const imageLines = [];
    const seenRels = new Set();
    $('*').each((_, element) => {
      const tagName = String(element.tagName || '').toLowerCase();
      if (!tagName.endsWith(':blip') && tagName !== 'blip') return;
      const relId = $(element).attr('r:embed') || $(element).attr('embed');
      if (!relId || seenRels.has(relId)) return;
      seenRels.add(relId);
      const mediaPath = rels.get(relId);
      const mediaEntry = mediaPath ? entryByName.get(mediaPath) : null;
      if (!mediaEntry) return;
      extractedImages += 1;
      imageLines.push(savePptxImage(mediaEntry, options.imageResolver, `pptx-slide-${slideIndex + 1}-image-${extractedImages}`));
    });
    const resolvedImageLines = (await Promise.all(imageLines)).filter(Boolean);
    if (resolvedImageLines.length > 0) parts.push(resolvedImageLines.map((src, index) => `![幻灯片 ${slideIndex + 1} 图片 ${index + 1}](${src})`).join('\n'));
  }
  return normalizeMarkdown(parts.join('\n\n'));
}

function extractPptxParagraphs($) {
  const paragraphs = [];
  $('a\\:p, p').each((_, paragraph) => {
    const texts = [];
    $(paragraph).find('a\\:t, t').each((__, textNode) => {
      const text = $(textNode).text().replace(/\s+/g, ' ').trim();
      if (text) texts.push(text);
    });
    const value = texts.join('').replace(/\s+/g, ' ').trim();
    if (value) paragraphs.push(value);
  });
  if (paragraphs.length > 0) return paragraphs;

  $('*').each((_, node) => {
    const tagName = String(node.tagName || '').toLowerCase();
    if (tagName.endsWith(':t') || tagName === 't') {
      const value = $(node).text().replace(/\s+/g, ' ').trim();
      if (value) paragraphs.push(value);
    }
  });
  return paragraphs;
}

function readPptxRelationships(entryByName, slideName) {
  const relsName = normalizeZipPath(path.posix.join(path.posix.dirname(slideName), '_rels', `${path.posix.basename(slideName)}.rels`));
  const relsEntry = entryByName.get(relsName);
  const rels = new Map();
  if (!relsEntry) return rels;

  const $ = cheerio.load(relsEntry.getData().toString('utf8'), { xmlMode: true });
  $('Relationship').each((_, node) => {
    const id = $(node).attr('Id') || $(node).attr('id');
    const target = $(node).attr('Target') || $(node).attr('target');
    if (!id || !target) return;
    rels.set(id, normalizeZipPath(path.posix.normalize(path.posix.join(path.posix.dirname(slideName), target))));
  });
  return rels;
}

async function savePptxImage(entry, imageResolver, sourceName) {
  if (!imageResolver) return '';
  const buffer = entry.getData();
  return imageResolver({ buffer, mime: mimeFromPath(entry.entryName), sourceName: sourceName || entry.entryName });
}

async function appendOcrMarkdown(markdown, filePath, ocr, dependencies = {}) {
  if (!ocr?.confirmed) {
    throw new Error('OCR 会把文件内容发送至外部服务，请确认合规告知后再继续');
  }
  if (!dependencies.configStore?.load) throw new Error('OCR 配置中心不可用');

  const endpointId = String(ocr.endpoint_id || '').trim();
  if (!endpointId) throw new Error('请选择 OCR 配置端点');
  const config = dependencies.configStore.load();
  const endpoints = Array.isArray(config?.ocr_model_endpoints) ? config.ocr_model_endpoints : [];
  const endpoint = endpoints.find((item) => item?.id === endpointId);
  if (!endpoint) throw new Error('所选 OCR 配置端点不存在');
  if (endpoint.enabled === false) throw new Error('所选 OCR 配置端点已禁用');

  const adapter = dependencies.ocrAdapters?.[endpoint.protocol];
  if (!adapter) throw new Error('所选 OCR 配置端点协议不受支持');
  const baseUrl = String(endpoint.base_url || '').trim();
  const apiKey = String(endpoint.api_key || '').trim();
  const model = String(endpoint.active_model_id || '').trim();
  if (!baseUrl || !apiKey || !model) throw new Error('OCR 配置端点缺少服务地址、API Key 或模型名称');

  const buffer = await fs.readFile(filePath);
  const mime = mimeFromPath(filePath);
  const prompt = String(ocr.prompt || endpoint.default_prompt || '请对该文件进行 OCR，保留全部可见文字、表格信息和列表结构，输出 Markdown。').trim();
  const request = { baseUrl, apiKey, model, imageBuffer: buffer, mimeType: mime, prompt };
  if (dependencies.fetchImpl) request.fetchImpl = dependencies.fetchImpl;
  const result = await dependencies.sendForOcrImpl(adapter, request);
  if (!result?.success) throw new Error(String(result?.error || 'OCR 服务调用失败'));
  const text = String(result.text || '').trim();
  if (!text) throw new Error('OCR 服务未返回可用 Markdown 内容');
  return normalizeMarkdown(`${markdown}\n\n## OCR 增强结果\n\n${text}`);
}

async function detectTextLayer(filePath) {
  if (path.extname(String(filePath || '')).toLowerCase() !== '.pdf') {
    return { hasTextLayer: false, pages: [] };
  }

  const document = await loadPdfDocument(filePath);
  try {
    const inspected = await inspectPdfDocument(document);
    return {
      hasTextLayer: inspected.hasTextLayer,
      pages: inspected.pages.map((page) => ({
        page: page.page,
        hasText: page.hasText,
        textLength: page.textLength,
      })),
    };
  } finally {
    await document.destroy();
  }
}

function normalizeOcrEndpoint(value) {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  if (/\/chat\/completions$/i.test(raw)) return raw;
  if (/\/v1$/i.test(raw)) return `${raw}/chat/completions`;
  return `${raw}/v1/chat/completions`;
}

function createRelativeImageResolver(imagesDir) {
  let index = 0;
  return async ({ buffer, mime, sourceName }) => {
    const data = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
    if (data.length === 0) return '';
    index += 1;
    const ext = imageExtension(mime, sourceName);
    const fileName = `image-${String(index).padStart(4, '0')}${ext}`;
    await fs.mkdir(imagesDir, { recursive: true });
    await fs.writeFile(path.join(imagesDir, fileName), data);
    return `images/${fileName}`;
  };
}

function parseDataUrl(value) {
  const match = /^data:([^;,]+);base64,(.+)$/i.exec(String(value || ''));
  if (!match) return null;
  return { mime: match[1], buffer: Buffer.from(match[2], 'base64') };
}

function imageExtension(mime, sourceName) {
  const normalizedMime = String(mime || '').toLowerCase();
  if (normalizedMime.includes('jpeg') || normalizedMime.includes('jpg')) return '.jpg';
  if (normalizedMime.includes('png')) return '.png';
  if (normalizedMime.includes('gif')) return '.gif';
  if (normalizedMime.includes('bmp')) return '.bmp';
  if (normalizedMime.includes('webp')) return '.webp';
  const ext = path.extname(String(sourceName || '')).toLowerCase();
  if (IMAGE_EXTENSIONS.has(ext)) return ext === '.jpeg' ? '.jpg' : ext;
  return '.png';
}

function mimeFromPath(value) {
  const ext = path.extname(String(value || '')).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.bmp') return 'image/bmp';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.pdf') return 'application/pdf';
  return 'application/octet-stream';
}

function slideNumber(value) {
  const match = /slide(\d+)\.xml$/i.exec(String(value || ''));
  return match ? Number(match[1]) : 0;
}

function normalizeZipPath(value) {
  return String(value || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

function createRecordId(filePath, now) {
  return crypto.createHash('sha1').update(`${filePath}\n${now}\n${crypto.randomUUID()}`).digest('hex').slice(0, 20);
}

function safeBaseName(value) {
  return String(value || 'document').replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_').replace(/\s+/g, '_').slice(0, 80);
}

function cleanHeading(value) {
  return String(value || '未命名').replace(/[\r\n#]+/g, ' ').replace(/\s+/g, ' ').trim() || '未命名';
}

function escapeMarkdownText(value) {
  return String(value || '').replace(/\|/g, '\\|').trim();
}

function normalizeMarkdown(value) {
  return String(value || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trimEnd() + '\n';
}

function normalizeTags(tags) {
  const values = Array.isArray(tags) ? tags : String(tags || '').split(/[，,;；\s]+/);
  return [...new Set(values.map((tag) => String(tag || '').trim()).filter(Boolean))].slice(0, 20);
}

function normalizeIds(value) {
  const values = Array.isArray(value) ? value : [value];
  return values.map((id) => String(id || '').trim()).filter(Boolean);
}

function collectTags(records) {
  return [...new Set((records || []).flatMap((record) => record.tags || []))].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
}

function publicRecord(record) {
  return {
    id: record.id,
    source_name: record.source_name,
    source_path: record.source_path,
    extension: record.extension,
    size_bytes: record.size_bytes,
    modified_at: record.modified_at,
    markdown_path: record.markdown_path,
    images_dir: record.images_dir,
    tags: record.tags || [],
    metadata: record.metadata || {},
    warnings: record.warnings || [],
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

async function countFiles(dir) {
  try {
    return (await fs.readdir(dir)).length;
  } catch {
    return 0;
  }
}

async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function copyDir(source, target) {
  await fs.mkdir(target, { recursive: true });
  const entries = await fs.readdir(source, { withFileTypes: true });
  for (const entry of entries) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) await copyDir(from, to);
    else if (entry.isFile()) await fs.copyFile(from, to);
  }
}

module.exports = {
  createDocumentConversionService,
  getPdfRenderCanvasInfo,
  convertFileToMarkdown,
  detectTextLayer,
  normalizeOcrEndpoint,
  SUPPORTED_EXTENSIONS,
};
