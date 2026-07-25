const STRUCTURE_WARNING = '建议为草稿添加章节标题';
const CHINESE_NUMERAL = '一二三四五六七八九十百零〇两';
function trimContent(lines) {
    return lines.join('\n').trim();
}
function addHeading(roots, stack, match) {
    while (stack.length && stack[stack.length - 1].level >= match.level) {
        stack.pop();
    }
    const node = {
        level: match.level,
        title: match.title,
        contentLines: [],
        children: [],
    };
    const parent = stack[stack.length - 1];
    if (parent)
        parent.children.push(node);
    else
        roots.push(node);
    stack.push(node);
    return node;
}
function finalizeHeadings(nodes, prefix = []) {
    return nodes.map((node, index) => {
        const position = [...prefix, index + 1];
        const children = finalizeHeadings(node.children, position);
        return {
            id: position.join('.'),
            title: node.title,
            description: '',
            content: trimContent(node.contentLines),
            ...(children.length ? { children } : {}),
        };
    });
}
function markdownHeading(line) {
    const match = line.match(/^\s{0,3}(#{1,6})[\t ]+(.+?)(?:[\t ]+#+[\t ]*)?$/);
    if (!match)
        return null;
    const title = match[2].trim();
    return title ? { level: match[1].length, title } : null;
}
function fenceMarker(line) {
    const match = line.match(/^\s*((?:~{3,}|\x60{3,}))/);
    return match?.[1] || null;
}
function closesFence(line, marker) {
    const markerPattern = marker[0] === '~' ? '~' : '\\x60';
    return new RegExp('^\\s*' + markerPattern + '{' + marker.length + ',}\\s*$').test(line);
}
function parseMarkdown(draft) {
    const roots = [];
    const stack = [];
    const preamble = [];
    let current;
    let activeFence = null;
    for (const line of draft.split(/\r?\n/)) {
        if (activeFence) {
            (current?.contentLines || preamble).push(line);
            if (closesFence(line, activeFence))
                activeFence = null;
            continue;
        }
        const openingFence = fenceMarker(line);
        if (openingFence) {
            activeFence = openingFence;
            (current?.contentLines || preamble).push(line);
            continue;
        }
        const match = markdownHeading(line);
        if (match) {
            current = addHeading(roots, stack, match);
            continue;
        }
        (current?.contentLines || preamble).push(line);
    }
    if (!roots.length)
        return null;
    const introductoryContent = trimContent(preamble);
    return {
        outline: finalizeHeadings(roots),
        ...(introductoryContent ? { preamble: introductoryContent } : {}),
    };
}
function isLikelyArabicNumberHeading(title) {
    const normalized = title.trim();
    if (!normalized || normalized.length > 40)
        return false;
    if (/[。！？；：，,!?;:]$/.test(normalized))
        return false;
    if (/\d+(?:\.\d+)?\s*(?:个日历日|天|日|个月|月|年|小时|分钟|秒|元|万元|亿元|%|％|台|套|项|人|个|米|公里|吨|公斤|次|页|份|家|组|批|周)(?=$|[\s，,。；;])/u.test(normalized))
        return false;
    return true;
}
function chineseHeading(line) {
    let match = line.match(new RegExp('^\\s*([' + CHINESE_NUMERAL + ']+)[、.．]\\s*(.+?)\\s*$'));
    if (match)
        return { level: 1, title: match[2].trim() };
    match = line.match(new RegExp('^\\s*[（(]([' + CHINESE_NUMERAL + ']+)[）)]\\s*(.+?)\\s*$'));
    if (match) {
        const title = match[2].trim();
        if (isLikelyArabicNumberHeading(title))
            return { level: 2, title };
    }
    match = line.match(/^\s*(\d+)[.．、]\s*(.+?)\s*$/);
    if (match) {
        const title = match[2].trim();
        if (isLikelyArabicNumberHeading(title))
            return { level: 3, title };
    }
    match = line.match(/^\s*[（(](\d+)[）)]\s*(.+?)\s*$/);
    if (match) {
        const title = match[2].trim();
        if (isLikelyArabicNumberHeading(title))
            return { level: 4, title };
    }
    return null;
}
function structuralChineseMatches(lines) {
    const matches = [];
    let activeFence = null;
    for (const line of lines) {
        if (activeFence) {
            matches.push(null);
            if (closesFence(line, activeFence))
                activeFence = null;
            continue;
        }
        const openingFence = fenceMarker(line);
        if (openingFence) {
            activeFence = openingFence;
            matches.push(null);
            continue;
        }
        matches.push(chineseHeading(line));
    }
    return matches;
}
function parseChineseNumbering(draft) {
    const lines = draft.split(/\r?\n/);
    const matches = structuralChineseMatches(lines);
    if (matches.filter((match) => match?.level === 1).length < 2)
        return null;
    const roots = [];
    const stack = [];
    const preamble = [];
    let current;
    let started = false;
    lines.forEach((line, index) => {
        const match = matches[index];
        if (match && (started || match.level === 1)) {
            started = true;
            current = addHeading(roots, stack, match);
            return;
        }
        (current?.contentLines || preamble).push(line);
    });
    if (!roots.length)
        return null;
    const introductoryContent = trimContent(preamble);
    return {
        outline: finalizeHeadings(roots),
        ...(introductoryContent ? { preamble: introductoryContent } : {}),
    };
}
export function buildBusinessDraftOutline(draft, fallbackTitle) {
    const content = String(draft || '').trim();
    const markdownOutline = parseMarkdown(content);
    if (markdownOutline)
        return { ...markdownOutline, strategy: 'markdown' };
    const chineseOutline = parseChineseNumbering(content);
    if (chineseOutline)
        return { ...chineseOutline, strategy: 'chinese-numbering' };
    return {
        outline: [{
                id: '1',
                title: String(fallbackTitle || '').trim() || '商务标',
                description: '',
                content,
            }],
        strategy: 'single',
        warning: STRUCTURE_WARNING,
    };
}
