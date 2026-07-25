import * as Dialog from '@radix-ui/react-dialog';
import * as Tooltip from '@radix-ui/react-tooltip';
import { useEffect, useState, type ComponentType, type ReactElement, type SVGProps } from 'react';
import { getAppMenuItems, getParentMenuItemBySection } from '../app/menuConfig';
import type { AppMenuItem, SectionId } from '../shared/types/navigation';
import { useToast } from '../shared/ui';
import MultiModelBadge from './MultiModelBadge';
import { useBrand, getBrandDisplay } from '../features/platform/brandContext';
import { getBrandInitials, toBrandLogoUrl } from '../features/platform/brandLogo';
import { useSession } from '../features/platform/sessionContext';

interface SidebarProps {
  activeSection: SectionId;
  developerMode: boolean;
  onSectionChange: (section: SectionId) => void;
}

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'citichic.sidebar.collapsed';

function readInitialCollapsedState() {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

const navigationIcons: Record<SectionId, ComponentType<SVGProps<SVGSVGElement>>> = {
  'bid-generation': BidGenerationIcon,
  'technical-plan': TechnicalPlanIcon,
  'existing-plan-expansion': ExpansionIcon,
  'business-bid': BriefcaseIcon,
  'knowledge-base': ArchiveIcon,
  'document-knowledge-base': ArchiveIcon,
  'image-knowledge-base': ArchiveIcon,
  'doc-to-md': DocumentIcon,
  resources: ResourcesIcon,
  'bid-check': BidCheckIcon,
  'duplicate-check': CompareIcon,
  'rejection-check': ShieldIcon,
  'ai-evaluation': BidCheckIcon,
  'template-settings': DocumentIcon,
  'my-templates': DocumentIcon,
  'new-template': DocumentIcon,
  'bid-opportunity': RadarIcon,
  'developer-test': FlaskIcon,
  'developer-json-test': FlaskIcon,
  'developer-expansion-replace-test': FlaskIcon,
  'developer-opencode-agent-test': FlaskIcon,
  settings: GearIcon,
  'platform-admin': AdminConsoleIcon,
};


function Sidebar({ activeSection, developerMode, onSectionChange }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(readInitialCollapsedState);
  const [showSupport, setShowSupport] = useState(false);
  const { showToast } = useToast();
  const brand = useBrand();
  const { session, logout } = useSession();
  const modules = brand?.modules;
  const display = getBrandDisplay(brand);
  const brandMarkSrc = toBrandLogoUrl(brand.logo_path);
  const brandInitials = getBrandInitials(display.shortName);
  const menuItems = getAppMenuItems(developerMode, modules);
  const activeParent = getParentMenuItemBySection(activeSection, developerMode, modules);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(collapsed));
    } catch {
      // Storage can be unavailable in hardened browser contexts.
    }
  }, [collapsed]);

  const roleLabel = session.subjectType === 'admin'
    ? '超管'
    : session.subjectType === 'company-admin' ? '司管' : '用户';

  const handleLogout = async () => {
    await logout();
    // 退出后重载窗口，SessionGuard 会重新走登录流程
    window.location.reload();
  };

  const handleMenuItemClick = (item: AppMenuItem) => {
    if (!item.notice) {
      onSectionChange(item.id);
      return;
    }

    showToast(item.notice.message, 'info', {
      duration: 7000,
      actions: item.notice.externalUrl ? [
        {
          label: item.notice.actionLabel || '打开链接',
          variant: 'primary',
          onClick: () => openExternalUrl(item.notice?.externalUrl || ''),
        },
      ] : undefined,
    });
  };

  return (
    <>
    <aside className={`sidebar ${collapsed ? 'is-collapsed' : ''}`}>
      <div className="sidebar-surface" />

      <div className="brand-block">
        <div className={`brand-mark ${brandMarkSrc ? '' : 'brand-mark--fallback'}`} aria-hidden="true">
          {brandMarkSrc ? <img src={brandMarkSrc} alt="" /> : <span>{brandInitials}</span>}
        </div>
        <div className="brand-copy">
          <span>{display.fullName}</span>
          <strong>投标专用</strong>
        </div>
      </div>

      {!collapsed && (
        <div className="sidebar-models">
          <MultiModelBadge variant="inline" />
        </div>
      )}

      <button
        type="button"
        className="collapse-button"
        onClick={() => setCollapsed((value) => !value)}
        aria-label={collapsed ? '展开菜单' : '收起菜单'}
      >
        <ChevronIcon className={collapsed ? 'rotate-180' : ''} />
      </button>

      <nav className="sidebar-nav" aria-label="主菜单">
        {menuItems.map((item) => {
          const Icon = navigationIcons[item.id];
          const isActive = item.id === activeSection || activeParent?.id === item.id;
          const button = (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${isActive ? 'is-active' : ''}`}
              onClick={() => handleMenuItemClick(item)}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="nav-icon" aria-hidden="true">
                <Icon />
              </span>
              <span className="nav-copy">
                <strong>{item.label}</strong>
                <small>{item.description}</small>
              </span>
            </button>
          );

          return collapsed ? wrapTooltip(item.label, button) : button;
        })}
        {session.subjectType === 'admin' && (() => {
          const isActive = activeSection === 'platform-admin';
          const button = (
            <button
              key="platform-admin"
              type="button"
              className={`nav-item ${isActive ? 'is-active' : ''}`}
              onClick={() => onSectionChange('platform-admin')}
              aria-current={isActive ? 'page' : undefined}
              aria-label="平台管理"
            >
              <span className="nav-icon" aria-hidden="true">
                <AdminConsoleIcon />
              </span>
              <span className="nav-copy">
                <strong>平台管理</strong>
                <small>公司 · 用户 · 授权 · 品牌</small>
              </span>
            </button>
          );
          return collapsed ? wrapTooltip('平台管理', button) : button;
        })()}
      </nav>

      <div className="sidebar-footer">
        {!collapsed && (
          <div className="platform-identity">
            <strong>{session.displayName}</strong>
            <span className="platform-identity-role">{roleLabel}</span>
            <button type="button" className="platform-identity-logout" onClick={() => { void handleLogout(); }}>退出</button>
          </div>
        )}
        {collapsed && (
          <div className="sidebar-models collapsed">
            <MultiModelBadge variant="inline" />
          </div>
        )}
        {collapsed ? wrapTooltip('服务与支持', renderSupportButton({ onShowSupport: () => setShowSupport(true) })) : renderSupportButton({ onShowSupport: () => setShowSupport(true) })}
        {collapsed ? wrapTooltip('设置', renderSettingsButton(activeSection, onSectionChange)) : renderSettingsButton(activeSection, onSectionChange)}
      </div>
      </aside>
      <SupportModal
        visible={showSupport}
        onClose={() => setShowSupport(false)}
        display={display}
        brandMarkSrc={brandMarkSrc}
        brandInitials={brandInitials}
      />
    </>
  );
}

async function openExternalUrl(url: string) {
  if (!url) return;

  if (window.citichic?.openExternal) {
    await window.citichic.openExternal(url);
    return;
  }

  window.open(url, '_blank', 'noopener,noreferrer');
}

function renderSettingsButton(activeSection: SectionId, onSectionChange: (section: SectionId) => void) {
  const isActive = activeSection === 'settings';

  return (
    <button
      type="button"
      className={`settings-trigger ${isActive ? 'is-active' : ''}`}
      onClick={() => onSectionChange('settings')}
      aria-current={isActive ? 'page' : undefined}
      aria-label="设置"
    >
      <span className="nav-icon" aria-hidden="true">
        <GearIcon />
      </span>
      <span className="settings-copy">
        <strong>设置</strong>
        <small>模型与解析配置</small>
      </span>
    </button>
  );
}

function renderSupportButton({ onShowSupport }: { onShowSupport: () => void }) {
  return (
    <button
      type="button"
      className="settings-trigger"
      onClick={onShowSupport}
      aria-label="服务与支持"
    >
      <span className="nav-icon" aria-hidden="true">
        <SupportIcon />
      </span>
      <span className="settings-copy">
        <strong>服务与支持</strong>
        <small>部署与使用说明</small>
      </span>
    </button>
  );
}

interface SupportModalProps {
  visible: boolean;
  onClose: () => void;
  display: { fullName: string; shortName: string; productName: string; footerText: string };
  brandMarkSrc: string;
  brandInitials: string;
}

function SupportModal({ visible, onClose, display, brandMarkSrc, brandInitials }: SupportModalProps) {
  const [version, setVersion] = useState('');

  useEffect(() => {
    if (!visible) return;
    let mounted = true;
    void window.citichic?.getVersion().then((value) => {
      if (mounted) setVersion(value || '');
    }).catch(() => {
      if (mounted) setVersion('');
    });
    return () => { mounted = false; };
  }, [visible]);

  return (
    <Dialog.Root open={visible} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="support-modal-overlay" />
        <Dialog.Content className="support-modal">
          <div className="support-modal-brandline" aria-hidden="true" />
          <Dialog.Close asChild>
            <button type="button" className="support-modal-close" aria-label="关闭服务与支持窗口">×</button>
          </Dialog.Close>

          <div className="support-modal-header">
            <div className={`support-modal-logo ${brandMarkSrc ? '' : 'support-modal-logo--fallback'}`} aria-hidden="true">
              {brandMarkSrc ? <img src={brandMarkSrc} alt="" /> : <span>{brandInitials}</span>}
            </div>
            <div>
              <span>{display.fullName}</span>
              <Dialog.Title>服务与支持</Dialog.Title>
            </div>
          </div>

          <Dialog.Description className="support-modal-desc">
            {display.productName} 的本机部署、授权、模板与模型接口由使用单位自行管理。
          </Dialog.Description>

          <div className="support-modal-product">
            <strong>{display.productName}</strong>
            <span>版本 {version || '版本信息暂不可用'}</span>
          </div>

          <div className="support-guidance-list">
            <article>
              <strong>本机数据</strong>
              <p>项目、标书、模板和知识库默认保存在当前电脑，请由单位管理员安排备份。</p>
            </article>
            <article>
              <strong>模型接口</strong>
              <p>API 地址、密钥和模型由使用者在设置中自行配置，软件不内置私人密钥。</p>
            </article>
            <article>
              <strong>账号与授权</strong>
              <p>账号、授权、模板或模型配置问题，请联系本单位的软件部署管理员。</p>
            </article>
          </div>

          <div className="support-modal-footer">
            <span>{display.shortName}</span>
            <strong>{display.footerText}</strong>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SupportIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3" />
      <path d="M6 6l3.9 3.9M18 6l-3.9 3.9M6 18l3.9-3.9M18 18l-3.9-3.9" />
    </svg>
  );
}

function wrapTooltip(label: string, child: ReactElement) {
  return (
    <Tooltip.Root key={label}>
      <Tooltip.Trigger asChild>{child}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tooltip-content" side="right" align="center" sideOffset={12}>
          {label}
          <Tooltip.Arrow className="tooltip-arrow" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function BidGenerationIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M6 5.2h7.2l4.8 4.8v8.8H6z" />
      <path d="M13 5.5V10h4.5" />
      <path d="M8.8 13.2h6.4" />
      <path d="M8.8 16.3h4.5" />
      <path d="M4.5 7.2v13h12" />
    </svg>
  );
}

function DocumentIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M7 3.75h6.7L18 8.05v12.2H7z" />
      <path d="M13.5 4v4.35h4.25" />
      <path d="M9.5 12.2h5" />
      <path d="M9.5 15.7h4" />
    </svg>
  );
}

function TechnicalPlanIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M6.5 4.2h11v15.6h-11z" />
      <path d="M9 8h6" />
      <path d="M9 11.4h3.2" />
      <path d="m13.2 15.6 1.7 1.7 3.2-3.7" />
    </svg>
  );
}

function ExpansionIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M5.2 6.2h8.7v5.7H5.2z" />
      <path d="M8.9 15.3h9.8" />
      <path d="M8.9 18.5h6.5" />
      <path d="M16 5.3h2.7V8" />
      <path d="m13.7 10.3 4.7-4.7" />
      <path d="M5.2 15.3h1.3" />
      <path d="M5.2 18.5h1.3" />
    </svg>
  );
}

function BriefcaseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M5 8h14v11.5H5z" />
      <path d="M9 8V5.5h6V8" />
      <path d="M5 12.5h14" />
      <path d="M10.5 12.5v2h3v-2" />
    </svg>
  );
}

function ArchiveIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M5 7.5h14v12H5z" />
      <path d="M4 4.5h16v3H4z" />
      <path d="M9 11.2h6" />
    </svg>
  );
}

function ResourcesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M4.8 6.4h4v12.2h-4z" />
      <path d="M10.1 4.8h4.2v13.8h-4.2z" />
      <path d="m15.4 7.1 3.4-.9 2.7 10.8-3.4.85z" />
      <path d="M4 19.3h16.8" />
    </svg>
  );
}

function BidCheckIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M7 4.2h10v15.6H7z" />
      <path d="M9.5 8h5" />
      <path d="m9.5 12.3 1.5 1.5 3.7-4" />
      <path d="M9.5 17h5" />
      <path d="M5 6.2v15h10" />
    </svg>
  );
}

function CompareIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M7 5.5h7.5" />
      <path d="M7 9h5.5" />
      <path d="M5 15.5h7.5" />
      <path d="M5 19h5.5" />
      <path d="M16.5 13.5l2 2 2-2" />
      <path d="M18.5 15.5V5" />
      <path d="M7.5 8.5l-2-2 2-2" />
      <path d="M5.5 6.5V17" />
    </svg>
  );
}

function ShieldIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M12 3.5 18.5 6v5.4c0 4.25-2.55 7.55-6.5 9.1-3.95-1.55-6.5-4.85-6.5-9.1V6z" />
      <path d="m9 12.2 2 2 4-4.5" />
    </svg>
  );
}

function RadarIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17Z" />
      <path d="M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z" />
      <path d="M12 12 18 6" />
      <path d="M12 12h.01" />
    </svg>
  );
}

function FlaskIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M9 3.8h6" />
      <path d="M10.5 3.8v5.4l-4.2 7.4c-.85 1.5.24 3.4 1.96 3.4h7.48c1.72 0 2.81-1.9 1.96-3.4l-4.2-7.4V3.8" />
      <path d="M8.5 15.8h7" />
      <path d="M10 12.5h4" />
    </svg>
  );
}

function GearIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z" />
      <path d="m19.1 13.5.1-1.5-.1-1.5 2-1.5-2-3.4-2.45.95a8.2 8.2 0 0 0-2.55-1.45L13.75 2h-3.5L9.9 5.1a8.2 8.2 0 0 0-2.55 1.45L4.9 5.6l-2 3.4 2 1.5L4.8 12l.1 1.5-2 1.5 2 3.4 2.45-.95A8.2 8.2 0 0 0 9.9 18.9l.35 3.1h3.5l.35-3.1a8.2 8.2 0 0 0 2.55-1.45l2.45.95 2-3.4z" />
    </svg>
  );
}

function AdminConsoleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M12 3.2 18.8 6v5.2c0 4.4-2.7 7.9-6.8 9.4-4.1-1.5-6.8-5-6.8-9.4V6z" />
      <path d="M12 8.4v3.2" />
      <path d="M12 15.2h.01" />
    </svg>
  );
}

function ChevronIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <path d="m14 7-5 5 5 5" />
    </svg>
  );
}

export default Sidebar;
