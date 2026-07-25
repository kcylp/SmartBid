import type { AppMenuItem, SectionId } from '../shared/types/navigation';

export const appMenuItems: AppMenuItem[] = [
  {
    id: 'bid-generation',
    label: '标书生成',
    description: '按交付物选择：商务标书或技术方案',
    children: [
      {
        id: 'technical-plan',
        label: '技术方案编制',
        description: '适合负责“怎么干”的技术人员：输出技术路线、系统方案、实施与服务内容；招标要求出现技术参数、功能、施工或实施方案时选这里。',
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
        label: '商务标书编制',
        description: '适合负责报价与资质响应的商务人员：输出报价、资质、承诺和合同偏离材料；招标要求出现报价、资格、授权、承诺或商务条款时选这里。',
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
        id: 'doc-to-md',
        label: '文档转 Markdown',
        description: '将 Word、PDF、PPT、Excel、HTML、Markdown 等资料转换为可复用 Markdown',
        icon: 'export',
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
