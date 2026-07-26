import { Suspense, useEffect, useState } from 'react';
import type { SectionId } from '../shared/types/navigation';
import { getAppMenuItemById, isSectionEnabled } from './menuConfig';
import { useBrand } from '../features/platform/brandContext';
import SecondaryMenuPage from '../shared/ui/SecondaryMenuPage';
import RouteErrorBoundary from '../shared/ui/RouteErrorBoundary';
import { createRetryableLazyRoute } from './retryableLazyRoute.mjs';

// 路由级页面按需加载，避免首屏打包成单一巨型 index chunk（B-1 代码分割）。
// SecondaryMenuPage 体积极小且用于父级菜单渲染，保持同步加载。
const BidOpportunityRoute = createRetryableLazyRoute(() => import('../features/bid-opportunity/pages/BidOpportunityPage'));
const BusinessBidRoute = createRetryableLazyRoute(() => import('../features/business-bid/pages/BusinessBidPage'));
const ContentExpansionReplaceTestRoute = createRetryableLazyRoute(() => import('../features/developer/pages/ContentExpansionReplaceTestPage'));
const OpenCodeAgentTestRoute = createRetryableLazyRoute(() => import('../features/developer/pages/OpenCodeAgentTestPage'));
const DeveloperTestRoute = createRetryableLazyRoute(() => import('../features/developer/pages/DeveloperTestPage'));
const ExportFormatRoute = createRetryableLazyRoute(() => import('../features/export-format/pages/ExportFormatPage'));
const MyTemplatesRoute = createRetryableLazyRoute(() => import('../features/export-format/pages/MyTemplatesPage'));
const DuplicateCheckRoute = createRetryableLazyRoute(() => import('../features/duplicate-check/pages/DuplicateCheckPage'));
const KnowledgeBaseRoute = createRetryableLazyRoute(() => import('../features/knowledge-base/pages/KnowledgeBasePage'));
const ImageKnowledgeBaseRoute = createRetryableLazyRoute(() => import('../features/image-knowledge-base/pages/ImageKnowledgeBasePage'));
const DocToMdRoute = createRetryableLazyRoute(() => import('../features/doc-to-md/pages/DocToMdPage'));
const AiEvaluationRoute = createRetryableLazyRoute(() => import('../features/ai-evaluation/pages/AiEvaluationPage'));
const RejectionCheckRoute = createRetryableLazyRoute(() => import('../features/rejection-check/pages/RejectionCheckPage'));
const SettingsRoute = createRetryableLazyRoute(() => import('../features/settings/pages/SettingsPage'));
const PlatformAdminRoute = createRetryableLazyRoute(() => import('../features/platform/pages/PlatformAdminPage'));
const TechnicalPlanHomeRoute = createRetryableLazyRoute(() => import('../features/technical-plan/pages/TechnicalPlanHome'));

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
  const [routeLoadAttempt, setRouteLoadAttempt] = useState(0);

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

  const renderPage = () => {
    switch (activeSection) {
      case 'technical-plan': {
        const Page = TechnicalPlanHomeRoute.getComponent(routeLoadAttempt);
        return <Page workflowKind="technical-plan" registerLeaveGuard={registerLeaveGuard} onSectionChange={onSectionChange} />;
      }
      case 'existing-plan-expansion': {
        const Page = TechnicalPlanHomeRoute.getComponent(routeLoadAttempt);
        return <Page workflowKind="existing-plan-expansion" registerLeaveGuard={registerLeaveGuard} onSectionChange={onSectionChange} />;
      }
      case 'business-bid': {
        const Page = BusinessBidRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'document-knowledge-base': {
        const Page = KnowledgeBaseRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'duplicate-check': {
        const Page = DuplicateCheckRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'rejection-check': {
        const Page = RejectionCheckRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'image-knowledge-base': {
        const Page = ImageKnowledgeBaseRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'doc-to-md': {
        const Page = DocToMdRoute.getComponent(routeLoadAttempt);
        return (
          <Page
            onOpenOcrConfig={() => {
              window.localStorage.setItem('citichic:settings-tab', 'ocr-model');
              onSectionChange('settings');
            }}
          />
        );
      }
      case 'ai-evaluation': {
        const Page = AiEvaluationRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'my-templates': {
        if (editingTemplateId) {
          const Page = ExportFormatRoute.getComponent(routeLoadAttempt);
          return <Page mode="edit" templateId={editingTemplateId} onBack={() => setEditingTemplateId(null)} />;
        }
        const Page = MyTemplatesRoute.getComponent(routeLoadAttempt);
        return <Page onCreateTemplate={() => onSectionChange('new-template')} onEditTemplate={setEditingTemplateId} />;
      }
      case 'new-template': {
        const Page = ExportFormatRoute.getComponent(routeLoadAttempt);
        return <Page mode="create" />;
      }
      case 'bid-opportunity': {
        const Page = BidOpportunityRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'developer-json-test': {
        const Page = DeveloperTestRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'developer-expansion-replace-test': {
        const Page = ContentExpansionReplaceTestRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'developer-opencode-agent-test': {
        const Page = OpenCodeAgentTestRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      case 'settings': {
        const Page = SettingsRoute.getComponent(routeLoadAttempt);
        return <Page onDeveloperModeChange={onDeveloperModeChange} />;
      }
      case 'platform-admin': {
        const Page = PlatformAdminRoute.getComponent(routeLoadAttempt);
        return <Page />;
      }
      default:
        return (
          <div className="page-stack">
            <section className="panel">
              <div className="secondary-menu-empty">
                <strong>页面不存在</strong>
                <span>当前入口无可用页面，可能已被移除或尚未启用。</span>
                <button type="button" className="primary-action" onClick={() => onSectionChange('bid-generation')}>返回标书生成</button>
              </div>
            </section>
          </div>
        );
    }
  };

  return (
    <RouteErrorBoundary
      resetKey={activeSection}
      onRetry={() => setRouteLoadAttempt((attempt) => attempt + 1)}
      onRecover={() => onSectionChange('bid-generation')}
    >
      <Suspense fallback={<PageFallback />}>
        {renderPage()}
      </Suspense>
    </RouteErrorBoundary>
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
