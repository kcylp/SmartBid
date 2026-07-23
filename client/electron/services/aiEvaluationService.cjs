const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_CRITERIA = [
  '需求响应完整性',
  '技术方案可行性与先进性',
  '实施方案与进度安排',
  '项目团队与资源配置',
  '风险识别与应对措施',
  '文档规范与语言表达',
];

const SYSTEM_PROMPT = [
  '你是一位严格、公正的评标专家，正在对一份投标文件进行模拟评标打分。',
  '你必须严格按照评标维度逐项给出 0-100 的整数分数，并给出客观依据。',
  '只能返回一个合法 JSON 对象，禁止输出任何 Markdown 代码块、注释或额外解释文字。',
  '所有文字使用简体中文，语气专业、客观、直接。',
].join('\n');

function buildEvaluatePrompt(bidMarkdown, tenderMarkdown, criteria) {
  const tenderSection = (tenderMarkdown && tenderMarkdown.trim())
    ? `【招标要求与评分背景】\n${tenderMarkdown.trim().slice(0, 8000)}`
    : '【招标要求与评分背景】\n（未提供招标文件，请依据投标文件本身的合理性进行综合评估）';
  const bidSection = `【投标文件正文】\n${String(bidMarkdown || '').trim().slice(0, 24000) || '（空）'}`;
  const criteriaList = (criteria && criteria.length ? criteria : DEFAULT_CRITERIA)
    .map((name, index) => `${index + 1}. ${name}`)
    .join('\n');
  return [
    tenderSection,
    '',
    bidSection,
    '',
    '【评标任务】',
    '请按以下维度逐项打分（0-100 整数），并指出该维度的亮点和不足：',
    criteriaList,
    '',
    '【输出 JSON 结构（严格遵循，不要输出其他内容）】',
    '{',
    '  "totalScore": number,',
    '  "level": "优秀|良好|合格|需改进",',
    '  "summary": "对投标文件的整体评价，200 字以内",',
    '  "items": [',
    '    {',
    '      "name": "维度名称",',
    '      "score": number,',
    '      "reason": "该维度得分依据，120 字以内",',
    '      "highlights": ["亮点1", "亮点2"],',
    '      "gaps": ["不足1", "不足2"]',
    '    }',
    '  ],',
    '  "strengths": ["整体优势1", "整体优势2"],',
    '  "weaknesses": ["主要短板1", "主要短板2"],',
    '  "suggestions": ["改进建议1", "改进建议2"],',
    '  "riskItems": [',
    '    { "title": "风险点", "severity": "high|medium|low", "reason": "风险原因", "suggestion": "应对建议" }',
    '  ]',
    '}',
  ].join('\n');
}

function clampScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function scoreToLevel(score) {
  if (score >= 90) return '优秀';
  if (score >= 75) return '良好';
  if (score >= 60) return '合格';
  return '需改进';
}

function normalizeItem(raw, fallbackName, index) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || fallbackName || `维度${index + 1}`).trim();
  if (!name) return null;
  const score = clampScore(raw.score);
  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights.map((value) => String(value || '').trim()).filter(Boolean)
    : [];
  const gaps = Array.isArray(raw.gaps)
    ? raw.gaps.map((value) => String(value || '').trim()).filter(Boolean)
    : [];
  const defaultReason = score >= 85
    ? '该维度表现较好。'
    : score >= 60
      ? '该维度基本满足要求。'
      : '该维度存在明显不足。';
  return {
    name,
    score,
    reason: String(raw.reason || '').trim() || defaultReason,
    highlights,
    gaps,
  };
}

function normalizeEvaluationResult(raw, criteria) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const criteriaList = (criteria && criteria.length ? criteria : DEFAULT_CRITERIA);
  const items = Array.isArray(data.items)
    ? data.items.map((item, index) => normalizeItem(item, criteriaList[index], index)).filter(Boolean)
    : [];

  criteriaList.forEach((name) => {
    if (!items.some((item) => item.name === name)) {
      items.push({
        name,
        score: 0,
        reason: '模型未对该维度给出评分，请重新评标或人工复核。',
        highlights: [],
        gaps: [],
      });
    }
  });

  const computedTotal = items.length
    ? Math.round(items.reduce((sum, item) => sum + item.score, 0) / items.length)
    : 0;
  const totalScore = clampScore(data.totalScore || computedTotal);
  const level = String(data.level || scoreToLevel(totalScore)).trim();

  return {
    totalScore,
    level,
    summary: String(data.summary || '').trim() || '本次评标已完成，请查看各维度明细。',
    items,
    strengths: Array.isArray(data.strengths)
      ? data.strengths.map((value) => String(value || '').trim()).filter(Boolean)
      : [],
    weaknesses: Array.isArray(data.weaknesses)
      ? data.weaknesses.map((value) => String(value || '').trim()).filter(Boolean)
      : [],
    suggestions: Array.isArray(data.suggestions)
      ? data.suggestions.map((value) => String(value || '').trim()).filter(Boolean)
      : [],
    riskItems: Array.isArray(data.riskItems)
      ? data.riskItems.map((risk) => ({
          title: String(risk?.title || '').trim() || '风险点',
          severity: ['high', 'medium', 'low'].includes(risk?.severity) ? risk.severity : 'medium',
          reason: String(risk?.reason || '').trim(),
          suggestion: String(risk?.suggestion || '').trim(),
        })).filter((risk) => risk.title)
      : [],
    evaluatedAt: new Date().toISOString(),
  };
}

function createAiEvaluationService({ app, aiService, configStore }) {
  void app;
  void configStore;

  async function pickDocument() {
    const { dialog } = require('electron');
    const result = await dialog.showOpenDialog({
      title: '选择投标文件',
      properties: ['openFile'],
      filters: [{ name: '投标文件', extensions: ['md', 'markdown', 'txt', 'docx'] }],
    });
    if (result.canceled || !result.filePaths.length) {
      return { success: false, message: '已取消选择' };
    }
    return readDocumentFile(result.filePaths[0]);
  }

  async function readDocumentFile(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    let markdown = '';
    if (ext === '.docx') {
      const mammoth = require('mammoth');
      const extracted = await mammoth.extractRawText({ path: filePath });
      markdown = extracted.value || '';
    } else {
      markdown = fs.readFileSync(filePath, 'utf-8');
    }
    const trimmed = String(markdown || '');
    return {
      success: true,
      fileName: path.basename(filePath),
      markdown: trimmed,
      characterCount: trimmed.length,
    };
  }

  async function evaluate(payload = {}) {
    const bidMarkdown = String(payload.bidMarkdown || '').trim();
    if (!bidMarkdown) {
      throw new Error('请先上传或粘贴投标文件正文');
    }
    const tenderMarkdown = String(payload.tenderMarkdown || '').trim();
    const criteria = Array.isArray(payload.criteria) && payload.criteria.length
      ? payload.criteria.map((value) => String(value || '').trim()).filter(Boolean)
      : DEFAULT_CRITERIA;

    const result = await aiService.collectJsonResponse({
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildEvaluatePrompt(bidMarkdown, tenderMarkdown, criteria) },
      ],
      temperature: 0.2,
      logTitle: 'AI评标-评分',
      progressLabel: 'AI评标',
      failureMessage: 'AI 评标返回的评分结果无效，请重试',
    });

    return normalizeEvaluationResult(result, criteria);
  }

  return {
    pickDocument,
    evaluate,
    getDefaultCriteria: () => [...DEFAULT_CRITERIA],
  };
}

module.exports = { createAiEvaluationService };
