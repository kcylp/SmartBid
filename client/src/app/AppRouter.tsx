import { lazy, Suspense, useEffect, useState } from 'react';
import type { SectionId } from '../shared/types/navigation';
import { getAppMenuItemById, isSectionEnabled } from './menuConfig';
import { useBrand } from '../features/platform/brandContext';
import DeveloperDemoPage, { isDeveloperDemoSection } from '../features/developer/pages/DeveloperDemoPage';
import SecondaryMenuPage from '../shared/ui/SecondaryMenuPage';

// 路由级页面按需加载，避免首屏打包成单一巨型 index chunk（B-1 代码分割）。
// SecondaryMenuPage 体积极小且用于父级菜单渲染，DeveloperDemoPage 需要命名导出 isDeveloperDemoSection，二者保持同步加载。
const BidOpportunityPage = lazy(() => import('../features/bid-opportunity/pages/BidOpportunityPage'));
const BusinessBidPage = lazy(() => import('../features/business-bid/pages/BusinessBidPage'));
const ContentExpansionReplaceTestPage = lazy(() => import('../features/developer/pages/ContentExpansionReplaceTestPage'));
const OpenCodeAgentTestPage = lazy(() => import('../features/developer/pages/OpenCodeAgentTestPage'));
const DeveloperTestPage = lazy(() => import('../features/developer/pages/DeveloperTestPage'));
const ExportFormatPage = lazy(() => import('../features/export-format/pages/ExportFormatPage'));
const MyTemplatesPage = lazy(() => import('../features/export-format/pages/MyTemplatesPage'));
const DuplicateCheckPage = lazy(() => import('../features/duplicate-check/pages/DuplicateCheckPage'));
const KnowledgeBasePage = lazy(() => import('../features/knowledge-base/pages/KnowledgeBasePage'));
const ImageKnowledgeBasePage = lazy(() => import('../features/image-knowledge-base/pages/ImageKnowledgeBasePage'));
const AiEvaluationPage = lazy(() => import('../features/ai-evaluation/pages/AiEvaluationPage'));
const RejectionCheckPage = lazy(() => import('../features/rejection-check/pages/RejectionCheckPage'));
const SettingsPage = lazy(() => import('../features/settings/pages/SettingsPage'));
const PlatformAdminPage = lazy(() => import('../features/platform/pages/PlatformAdminPage'));
const TechnicalPlanHome = lazy(() => import('../features/technical-plan/pages/TechnicalPlanHome'));

interface AppRouterProps {
  activeSection: SectionId;
  developerMode: boolean;
  onDeveloperModeChange: (developerMode: boolean) => void;
  onSectionChange: (section: SectionId) => void;
  registerLeaveGuard?: (guard: ((nextSection?: string) => Promise<boolean>) | null) => void;
}

function AppRouter({ activeSection, developerMode, onDeveloperModeChange, onSectionChange, registerLeaveGuard }: AppRouterProps) {
  const brand = useBrand();
  const modules = brand?.modules;
  const activeMenuItem = getAppMenuItemById(activeSection, developerMode, modules);
  const sectionEnabled = isSectionEnabled(activeSection, developerMode, modules);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);

  useEffect(() => {
    if (activeSection !== 'my-templates') {
      setEditingTemplateId(null);
    }
  }, [activeSection]);

  if (!sectionEnabled) {
    return (
      <div className="page-stack">
        <section className="panel">
          <div className="secondary-menu-empty">
            <strong>模块未授权</strong>
            <span>当前账号未开放该功能，请联系平台管理员。</span>
          </div>
        </section>
      </div>
    );
  }

  if (activeMenuItem?.children?.length) {
    return <SecondaryMenuPage menuItem={activeMenuItem} onNavigate={onSectionChange} />;
  }

  if (isDeveloperDemoSection(activeSection)) {
    return <DeveloperDemoPage sectionId={activeSection} />;
  }

  const renderPage = () => {
    switch (activeSection) {
      case 'technical-plan':
        return <TechnicalPlanHome workflowKind="technical-plan" registerLeaveGuard={registerLeaveGuard} onSectionChange={onSectionChange} />;
      case 'existing-plan-expansion':
        return <TechnicalPlanHome workflowKind="existing-plan-expansion" registerLeaveGuard={registerLeaveGuard} onSectionChange={onSectionChange} />;
      case 'business-bid':
        return <BusinessBidPage />;
      case 'document-knowledge-base':
        return <KnowledgeBasePage />;
      case 'duplicate-check':
        return <DuplicateCheckPage />;
      case 'rejection-check':
        return <RejectionCheckPage />;
      case 'image-knowledge-base':
        return <ImageKnowledgeBasePage />;
      case 'ai-evaluation':
        return <AiEvaluationPage />;
      case 'my-templates':
        return editingTemplateId
          ? <ExportFormatPage mode="edit" templateId={editingTemplateId} onBack={() => setEditingTemplateId(null)} />
          : <MyTemplatesPage onCreateTemplate={() => onSectionChange('new-template')} onEditTemplate={setEditingTemplateId} />;
      case 'new-template':
        return <ExportFormatPage mode="create" />;
      case 'export-format':
        return <ExportFormatPage mode="create" />;
      case 'bid-opportunity':
        return <BidOpportunityPage />;
      case 'developer-test':
        return null;
      case 'developer-json-test':
        return <DeveloperTestPage />;
      case 'developer-expansion-replace-test':
        return <ContentExpansionReplaceTestPage />;
      case 'developer-opencode-agent-test':
        return <OpenCodeAgentTestPage />;
      case 'settings':
        return <SettingsPage onDeveloperModeChange={onDeveloperModeChange} />;
      case 'platform-admin':
        return <PlatformAdminPage />;
      default:
        return (
          <div className="page-stack">
            <section className="panel">
              <div className="secondary-menu-empty">
                <strong>功能尚未开放</strong>
                <span>该模块正在开发中，敬请期待。</span>
              </div>
            </section>
          </div>
        );
    }
  };

  return (
    <Suspense fallback={<PageFallback />}>
      {renderPage()}
    </Suspense>
  );
}

function PageFallback() {
  return (
    <div className="page-stack">
      <section className="panel">
        <div className="secondary-menu-empty">
          <strong>加载中…</strong>
          <span>正在准备页面。</span>
        </div>
      </section>
    </div>
  );
}

export default AppRouter;
