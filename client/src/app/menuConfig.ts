import type { AppMenuItem, SectionId } from '../shared/types/navigation';

export const appMenuItems: AppMenuItem[] = [
  {
    id: 'bid-generation',
    label: '标书生成',
    description: '技术方案与商务标编制',
    children: [
      {
        id: 'technical-plan',
        label: '生成技术方案',
        description: '根据招标文件重头编写一份标书',
        icon: 'document',
      },
      {
        id: 'existing-plan-expansion',
        label: '已有方案扩写',
        description: '上传本项目已经写好的技术方案，在保留真实参数和承诺的前提下优化扩充；其他项目标书请作为历史参考资料上传。',
        icon: 'expand',
      },
      {
        id: 'business-bid',
        label: '商务标',
        description: '整理商务响应、报价口径和合同偏离材料。',
        icon: 'briefcase',
      },
    ],
  },
  {
    id: 'template-settings',
    label: '模版设置',
    description: '标书导出模板与排版配置',
    children: [
      {
        id: 'my-templates',
        label: '我的模板',
        description: '管理已保存的标书导出模板',
        icon: 'document',
      },
      {
        id: 'new-template',
        label: '新建模板',
        description: '配置 Word 文档排版与编号格式',
        icon: 'export',
      },
    ],
  },
  {
    id: 'knowledge-base',
    label: '知识库',
    description: '素材、模板和案例资产',
    children: [
      {
        id: 'document-knowledge-base',
        label: '文档知识库',
        description: '管理文档资料、案例素材和可复用知识条目',
        icon: 'document',
      },
      {
        id: 'image-knowledge-base',
        label: '图片知识库',
        description: '管理图片素材、图示和视觉参考资料',
        icon: 'file',
      },
    ],
  },
  {
    id: 'bid-check',
    label: '标书检查',
    description: '查重、废标项与合规检查',
    children: [
      {
        id: 'duplicate-check',
        label: '标书查重',
        description: '相似度与重复表达检测',
        icon: 'compare',
      },
      {
        id: 'rejection-check',
        label: '废标项检查',
        description: '硬性条款与响应完整性',
        icon: 'shield',
      },
      {
        id: 'ai-evaluation',
        label: 'AI评标',
        description: '模拟AI评标，对标书进行打分，出具评标报告',
        icon: 'tool',
      },
    ],
  },
  {
    id: 'bid-opportunity',
    label: '投标机会',
    description: '机会发现与线索跟踪',
  },
];

const developerMenuItems: AppMenuItem[] = [
  {
    id: 'developer-test',
    label: '测试页',
    description: '开发者验证与问题复现',
    children: [
      {
        id: 'developer-json-test',
        label: 'Json请求测试',
        description: '复用项目真实目录生成链路，验证模型 JSON 响应和修复流程。',
        icon: 'code',
      },
      {
        id: 'developer-prompt-lab',
        label: 'Prompt调试台',
        description: '集中观察 Prompt 版本、变量注入和输出约束，便于后续调参。',
        icon: 'prompt',
      },
      {
        id: 'developer-parser-sandbox',
        label: '文件解析沙盘',
        description: '模拟本地解析、MinerU 解析和图片资产入库的调试入口。',
        icon: 'file',
      },
      {
        id: 'developer-export-preview',
        label: '导出链路预演',
        description: '预览 Word、Markdown、Mermaid 图片转换的导出检查路径。',
        icon: 'export',
      },
      {
        id: 'developer-expansion-replace-test',
        label: '扩写替换测试',
        description: '使用真实扩写 patch 应用逻辑，复现 replace 锚点未命中后的追加问题。',
        icon: 'tool',
      },
      {
        id: 'developer-opencode-agent-test',
        label: 'OpenCode Agent测试',
        description: '验证常驻 OpenCode Server、OpenCode AI proxy、agentService 的完整链路。',
        icon: 'tool',
      },
    ],
  },
];

/** 品牌模块开关：键为顶层菜单 id，false 表示该公司隐藏该模块。未配置视为开启。 */
export type BrandModules = Record<string, boolean>;

function filterByModules(items: AppMenuItem[], modules?: BrandModules): AppMenuItem[] {
  if (!modules) return items;
  return items.filter((item) => {
    // 开发者与设置入口始终保留，不受品牌模块控制
    if (item.id.startsWith('developer-') || item.id === 'settings') return true;
    return modules[item.id] !== false;
  });
}

export function getAppMenuItems(developerMode: boolean, modules?: BrandModules): AppMenuItem[] {
  const base = developerMode ? [...appMenuItems, ...developerMenuItems] : appMenuItems;
  return filterByModules(base, modules);
}

export function getSectionOrder(developerMode: boolean, modules?: BrandModules): SectionId[] {
  return getAppMenuItems(developerMode, modules).flatMap((item) => [item.id, ...(item.children?.map((child) => child.id) ?? [])]);
}

export function getAppMenuItemById(id: SectionId, developerMode: boolean, modules?: BrandModules): AppMenuItem | undefined {
  return getAppMenuItems(developerMode, modules).find((item) => item.id === id);
}

export function getParentMenuItemBySection(section: SectionId, developerMode: boolean, modules?: BrandModules): AppMenuItem | undefined {
  return getAppMenuItems(developerMode, modules).find((item) => item.id === section || item.children?.some((child) => child.id === section));
}

/** 判断某 section 当前是否可访问（顶层或其所属顶层组被品牌模块关闭时返回 false） */
export function isSectionEnabled(section: SectionId, developerMode: boolean, modules?: BrandModules): boolean {
  if (section.startsWith('developer-') || section === 'settings' || section === 'platform-admin') return true;
  return getAppMenuItems(developerMode, modules).some(
    (item) => item.id === section || item.children?.some((child) => child.id === section),
  );
}

/** 返回第一个可导航的顶层 section，用于默认页与模块关闭后的回退 */
export function getFirstEnabledSection(developerMode: boolean, modules?: BrandModules): SectionId {
  const items = getAppMenuItems(developerMode, modules);
  return (items[0]?.id ?? 'bid-generation') as SectionId;
}
