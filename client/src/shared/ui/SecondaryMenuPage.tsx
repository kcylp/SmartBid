import * as Dialog from '@radix-ui/react-dialog';
import { useState } from 'react';
import type { AppMenuItem, AppSubMenuItem, SectionId } from '../types/navigation';
import {
  DOCUMENT_MODE_OPTIONS,
  isDocumentModeEntry,
  resolveDocumentModeTarget,
  shouldConfirmDocumentModeEntry,
} from '../services/documentModeEntry.mjs';
import { useToast } from './ToastProvider';

interface SecondaryMenuPageProps {
  menuItem: AppMenuItem;
  onNavigate: (section: SectionId) => void;
}

function SecondaryMenuPage({ menuItem, onNavigate }: SecondaryMenuPageProps) {
  const children = menuItem.children ?? [];
  const { showToast } = useToast();
  const [pendingDocumentEntry, setPendingDocumentEntry] = useState<AppSubMenuItem | null>(null);
  const [checkingSection, setCheckingSection] = useState<SectionId | null>(null);

  const handleItemClick = async (item: AppSubMenuItem) => {
    if (item.disabled) {
      showToast('该功能即将推出，敬请期待', 'info', { duration: 4000 });
      return;
    }
    if (item.notice) {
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
      return;
    }

    if (!isDocumentModeEntry(item.id)) {
      onNavigate(item.id);
      return;
    }

    setCheckingSection(item.id);
    try {
      const bridge = window.citichic;
      if (!bridge) {
        onNavigate(item.id);
        return;
      }

      const needsConfirmation = item.id === 'business-bid'
        ? await bridge.bidWriting.listProjects().then((projectList) => (
          bridge.bidWriting.load('business', projectList.active_project_id || undefined)
        )).then((businessWorkspace) => (
          shouldConfirmDocumentModeEntry(item.id, { businessWorkspace })
        ))
        : await bridge.technicalPlan.loadState().then((technicalState) => (
          shouldConfirmDocumentModeEntry(item.id, { technicalState })
        ));

      if (needsConfirmation) {
        setPendingDocumentEntry(item);
      } else {
        onNavigate(item.id);
      }
    } catch (error) {
      showToast(
        error instanceof Error
          ? `未能检查现有进度：${error.message}`
          : '未能检查现有进度，将直接进入原工作区',
        'info',
        { duration: 5000 },
      );
      onNavigate(item.id);
    } finally {
      setCheckingSection(null);
    }
  };

  const chooseDocumentMode = (mode: 'business' | 'technical') => {
    if (!pendingDocumentEntry) return;
    const target = resolveDocumentModeTarget(mode, pendingDocumentEntry.id) as SectionId;
    setPendingDocumentEntry(null);
    onNavigate(target);
  };

  return (
    <>
      <div className="page-stack secondary-menu-page">
        <section className="panel secondary-menu-list-panel">
          <div className="secondary-menu-list-head">
            <div>
              <span>{menuItem.label}</span>
              <p>{menuItem.description}</p>
            </div>
          </div>

          {children.length ? (
            <div className="secondary-menu-list" aria-label={`${menuItem.label}二级菜单`}>
              {children.map((item) => {
                const checking = checkingSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`secondary-menu-row secondary-menu-row--${item.id} ${item.disabled ? 'is-disabled' : ''}`}
                    data-section-id={item.id}
                    onClick={() => { void handleItemClick(item); }}
                    disabled={item.disabled || Boolean(checkingSection)}
                    aria-disabled={item.disabled || Boolean(checkingSection)}
                    aria-busy={checking || undefined}
                  >
                    <span className="secondary-menu-row-icon" aria-hidden="true">
                      <SubMenuIcon item={item} />
                    </span>
                    <span className="secondary-menu-row-copy">
                      <strong>{item.label}</strong>
                      <small>{checking ? '正在检查已有项目进度...' : item.description}</small>
                    </span>
                    <span className="secondary-menu-row-arrow">
                      <ArrowIcon />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="secondary-menu-empty">
              <strong>暂无二级入口</strong>
              <span>当前一级菜单还没有配置可进入的子功能。</span>
            </div>
          )}
        </section>
      </div>

      <Dialog.Root
        open={Boolean(pendingDocumentEntry)}
        onOpenChange={(open) => {
          if (!open) setPendingDocumentEntry(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="app-dialog-overlay document-mode-dialog-overlay" />
          <Dialog.Content className="app-dialog document-mode-dialog">
            <div className="document-mode-dialog-heading">
              <span>新建前确认</span>
              <Dialog.Title>这次要编制哪一种文件？</Dialog.Title>
              <Dialog.Description>
                两条流程使用不同的资料结构和写作工作台。请按招标文件中的要求选择，已有项目再次进入不会重复询问。
              </Dialog.Description>
            </div>

            <div className="document-mode-options" aria-label="选择文档类型">
              <button
                type="button"
                className="document-mode-option is-business"
                onClick={() => chooseDocumentMode('business')}
              >
                <span className="document-mode-option-icon" aria-hidden="true">
                  <BusinessModeIcon />
                </span>
                <span className="document-mode-option-copy">
                  <strong>{DOCUMENT_MODE_OPTIONS.business.label}</strong>
                  <b>{DOCUMENT_MODE_OPTIONS.business.hint}</b>
                  <small>{DOCUMENT_MODE_OPTIONS.business.decisionHint}</small>
                </span>
                <ArrowIcon />
              </button>

              <button
                type="button"
                className="document-mode-option is-technical"
                onClick={() => chooseDocumentMode('technical')}
              >
                <span className="document-mode-option-icon" aria-hidden="true">
                  <TechnicalModeIcon />
                </span>
                <span className="document-mode-option-copy">
                  <strong>{DOCUMENT_MODE_OPTIONS.technical.label}</strong>
                  <b>{DOCUMENT_MODE_OPTIONS.technical.hint}</b>
                  <small>{DOCUMENT_MODE_OPTIONS.technical.decisionHint}</small>
                </span>
                <ArrowIcon />
              </button>
            </div>

            <Dialog.Close asChild>
              <button type="button" className="document-mode-dialog-cancel">暂不进入</button>
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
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

function SubMenuIcon({ item }: { item: AppSubMenuItem }) {
  switch (item.icon) {
    case 'document':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M7 3.8h6.6L17 7.2v13H7z" />
          <path d="M13.3 4v3.6h3.5" />
          <path d="M9.5 12h5" />
          <path d="M9.5 15.2h4" />
        </svg>
      );
    case 'expand':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M5.5 6.2h8.8v5.7H5.5z" />
          <path d="M9.2 15.3h9.3" />
          <path d="M9.2 18.4h6.5" />
          <path d="M16 5.5h2.5V8" />
          <path d="m13.8 10.2 4.4-4.4" />
          <path d="M5.5 15.3h1.2" />
          <path d="M5.5 18.4h1.2" />
        </svg>
      );
    case 'briefcase':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M5 8.2h14v10.3H5z" />
          <path d="M9 8.2V5.5h6v2.7" />
          <path d="M5 12.3h14" />
          <path d="M10.5 12.3v1.8h3v-1.8" />
        </svg>
      );
    case 'compare':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M7 5.8h7.5" />
          <path d="M7 9.1h5.4" />
          <path d="M5.5 15.3h7.5" />
          <path d="M5.5 18.6h5.4" />
          <path d="m16.5 13.6 2 2 2-2" />
          <path d="M18.5 15.6V5.2" />
          <path d="m7.5 8.7-2-2 2-2" />
          <path d="M5.5 6.7v10.5" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 3.8 18.2 6v5.2c0 4.1-2.45 7.25-6.2 8.75-3.75-1.5-6.2-4.65-6.2-8.75V6z" />
          <path d="m9 12 2 2 4-4.4" />
        </svg>
      );
    case 'code':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="m8 9-3 3 3 3" />
          <path d="m16 9 3 3-3 3" />
          <path d="m13.5 6-3 12" />
        </svg>
      );
    case 'prompt':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M5 6.5h14v10H9l-4 3z" />
          <path d="M8.5 10h7" />
          <path d="M8.5 13h4.5" />
        </svg>
      );
    case 'file':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M7 3.8h6.5L17 7.3v12.9H7z" />
          <path d="M13.2 4v3.6h3.5" />
          <path d="M9.5 12h5" />
          <path d="M9.5 15h3.5" />
        </svg>
      );
    case 'export':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 4v10" />
          <path d="m8.5 10.5 3.5 3.5 3.5-3.5" />
          <path d="M5.5 15v4h13v-4" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M6 5.5h12v13H6z" />
          <path d="M9 9h6" />
          <path d="M9 12h6" />
          <path d="M9 15h4" />
        </svg>
      );
  }
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M5 12h13" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function BusinessModeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M5 8.2h14v10.3H5z" />
      <path d="M9 8.2V5.5h6v2.7" />
      <path d="M5 12.3h14" />
      <path d="M10.5 12.3v1.8h3v-1.8" />
    </svg>
  );
}

function TechnicalModeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M6.5 4.2h11v15.6h-11z" />
      <path d="M9 8h6" />
      <path d="M9 11.4h3.2" />
      <path d="m13.2 15.6 1.7 1.7 3.2-3.7" />
    </svg>
  );
}

export default SecondaryMenuPage;
