const REFERENCE_ROLES = new Set(['reference-only', 'history', 'template', 'reference']);
const CURRENT_PROJECT_ROLES = new Set([
  'current-project',
  'current-project-source',
  'tender',
  'agreement',
  'product',
  'company',
  'quotation',
]);

function collectBodyText(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(collectBodyText).filter(Boolean).join('\n');
  if (!value || typeof value !== 'object') return '';

  const text = [];
  for (const key of ['title', 'content', 'body', 'draft', 'generated_body']) {
    if (typeof value[key] === 'string') text.push(value[key]);
  }
  if (Array.isArray(value.outline)) text.push(collectBodyText(value.outline));
  if (Array.isArray(value.children)) text.push(collectBodyText(value.children));
  return text.filter(Boolean).join('\n');
}

function normalizeComparable(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s,，。；;：:（）()\[\]{}'"“”‘’￥¥]/g, '');
}

function materialUsage(material) {
  const values = [material?.usage, material?.source_role, material?.material_role, material?.role]
    .map((value) => String(value || '').trim().toLowerCase())
    .filter(Boolean);
  if (values.some((value) => CURRENT_PROJECT_ROLES.has(value))) return 'current-project';
  if (values.some((value) => REFERENCE_ROLES.has(value))) return 'reference-only';
  return '';
}

function addFact(target, type, value) {
  const trimmed = String(value || '').trim().replace(/[，,。.;；]+$/g, '');
  const normalized = normalizeComparable(trimmed);
  if (!normalized) return;
  if (type === 'project_name' && normalized.length < 4) return;
  if (type === 'tender_number' && normalized.length < 5) return;
  target.push({ type, value: trimmed, normalized });
}

function addRegexFacts(target, type, text, regex, groupIndex = 0) {
  for (const match of String(text || '').matchAll(regex)) {
    addFact(target, type, match[groupIndex]);
  }
}

function extractFacts(material) {
  const facts = [];
  const content = String(material?.content || '');

  addFact(facts, 'project_name', material?.project_name || material?.projectName);
  addFact(facts, 'tender_number', material?.tender_number || material?.tenderNumber || material?.tender_no);
  addFact(facts, 'date', material?.date || material?.deadline || material?.closing_date);
  addFact(facts, 'amount', material?.amount || material?.budget || material?.price);

  addRegexFacts(facts, 'project_name', content, /(?:项目名称|工程名称|招标项目名称|Project(?:\s+Name)?)\s*[:：]\s*([^\r\n]{4,120})/giu, 1);
  addRegexFacts(facts, 'tender_number', content, /(?:招标编号|项目编号|采购编号|标段编号|Tender(?:\s+(?:No\.?|Number))?)\s*[:：]?\s*([A-Z0-9][A-Z0-9._/-]{4,})/giu, 1);
  addRegexFacts(facts, 'date', content, /\b(?:19|20)\d{2}[-/.](?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\d|3[01])\b/gu);
  addRegexFacts(facts, 'date', content, /(?:19|20)\d{2}年(?:0?[1-9]|1[0-2])月(?:0?[1-9]|[12]\d|3[01])日/gu);
  addRegexFacts(facts, 'amount', content, /(?:RMB|CNY|人民币|￥|¥)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:亿元|万元|元))?/giu);
  addRegexFacts(facts, 'amount', content, /\b\d[\d,]*(?:\.\d+)?\s*(?:亿元|万元|元)/gu);
  addRegexFacts(facts, 'organization', content, /(?:建设单位|招标人|采购人|项目单位|业主单位|投标人|供应商|单位名称|Company|Owner)\s*[:：]\s*([^\r\n]{2,120})/giu, 1);
  addRegexFacts(facts, 'address', content, /(?:项目地址|单位地址|注册地址|实施地点|交货地点|Address|Location)\s*[:：]\s*([^\r\n]{4,160})/giu, 1);
  addRegexFacts(facts, 'person', content, /(?:项目经理|项目负责人|技术负责人|联系人|法定代表人|授权代表|Project Manager|Contact)\s*[:：]\s*([^\r\n]{2,80})/giu, 1);
  addRegexFacts(facts, 'certificate_number', content, /(?:证书编号|证书号|资质编号|认证编号|Certificate(?:\s+(?:No\.?|Number))?)\s*[:：]?\s*([A-Z0-9][A-Z0-9._/-]{4,})/giu, 1);
  addRegexFacts(facts, 'model', content, /(?:设备型号|规格型号|产品型号|型号|Model)\s*[:：]\s*([A-Z0-9][A-Z0-9._/-]{2,})/giu, 1);
  addRegexFacts(facts, 'quantity', content, /(?:设备数量|供货数量|采购数量|数量|Quantity)\s*[:：]?\s*(\d+(?:\.\d+)?\s*(?:台|套|个|项|组|批|辆|部|只|件|米|吨|kg|pcs?))/giu, 1);
  addRegexFacts(facts, 'duration', content, /(?:工期|交货期|供货期|实施周期|建设周期|Delivery(?:\s+Period)?)\s*[:：]?\s*(\d+(?:\.\d+)?\s*(?:日历天|工作日|天|日|个月|月|周))/giu, 1);
  addRegexFacts(facts, 'warranty', content, /(?:质保期|保修期|质量保证期|Warranty(?:\s+Period)?)\s*[:：]?\s*(\d+(?:\.\d+)?\s*(?:日历天|工作日|天|日|年|个月|月|周))/giu, 1);
  addRegexFacts(facts, 'technical_parameter', content, /(?:额定功率|工作电压|额定电压|防护等级|带宽|传输速率|处理能力|Technical\s+Parameter)\s*[:：]?\s*([^\r\n]{2,80})/giu, 1);
  addRegexFacts(facts, 'commitment', content, /(?:服务承诺|质量承诺|工期承诺|售后承诺|承诺|Commitment)\s*[:：]\s*([^\r\n]{4,160})/giu, 1);

  const deduplicated = new Map();
  for (const fact of facts) deduplicated.set(fact.type + ':' + fact.normalized, fact);
  return [...deduplicated.values()];
}

function scanExportPreflight(payload = {}) {
  const body = collectBodyText(
    payload.body ?? payload.generated_body ?? payload.draft ?? payload.content ?? payload.outline ?? '',
  );
  const normalizedBody = normalizeComparable(body);
  const materials = Array.isArray(payload.materials) ? payload.materials : [];
  const currentFacts = new Set();

  for (const material of materials) {
    if (materialUsage(material) !== 'current-project') continue;
    for (const fact of extractFacts(material)) currentFacts.add(fact.type + ':' + fact.normalized);
  }

  const findings = [];
  const seen = new Set();
  for (const material of materials) {
    if (materialUsage(material) !== 'reference-only') continue;
    for (const fact of extractFacts(material)) {
      const factKey = fact.type + ':' + fact.normalized;
      const findingKey = String(material.id || '') + ':' + factKey;
      if (currentFacts.has(factKey) || seen.has(findingKey) || !normalizedBody.includes(fact.normalized)) continue;
      seen.add(findingKey);
      findings.push({
        type: fact.type,
        value: fact.value,
        material_id: String(material.id || ''),
        material_name: String(material.name || ''),
      });
    }
  }

  return { findings, blocking: findings.length > 0 };
}

module.exports = {
  scanExportPreflight,
};
