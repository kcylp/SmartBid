import { useEffect, useMemo, useState } from 'react';
import { useToast } from '../../../shared/ui';
import { createDefaultBrand, getBrandDisplay, useBrandContext } from '../brandContext';
import { getBrandInitials, toBrandLogoUrl } from '../brandLogo';
import type { PlatformBrandConfig } from '../types';

const MODULE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'bid-generation', label: '标书生成' },
  { id: 'template-settings', label: '模板设置' },
  { id: 'knowledge-base', label: '知识库' },
  { id: 'bid-check', label: '标书检查' },
  { id: 'bid-opportunity', label: '投标机会' },
];

const COLOR_FIELDS = [
  ['primary_color', '主色'],
  ['secondary_color', '辅色'],
  ['accent_color', '强调色'],
] as const;

interface BrandSettingsPanelProps {
  companyId?: string;
  scopeLabel?: string;
  showModules?: boolean;
  value?: PlatformBrandConfig;
  onChange?: (brand: PlatformBrandConfig) => void;
  disabled?: boolean;
  compact?: boolean;
}

function isHexColor(value: string) {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function createPatch(brand: PlatformBrandConfig): Partial<PlatformBrandConfig> {
  return {
    full_name: brand.full_name.trim(),
    short_name: brand.short_name.trim(),
    product_name: brand.product_name.trim(),
    primary_color: brand.primary_color.trim(),
    secondary_color: brand.secondary_color.trim(),
    accent_color: brand.accent_color.trim(),
    logo_path: brand.logo_path.trim(),
    footer_text: brand.footer_text.trim(),
    modules: { ...brand.modules },
  };
}

function BrandSettingsPanel({
  companyId,
  scopeLabel,
  showModules = true,
  value,
  onChange,
  disabled = false,
  compact = false,
}: BrandSettingsPanelProps) {
  const { showToast } = useToast();
  const brandManager = useBrandContext();
  const controlled = value !== undefined && onChange !== undefined;
  const targetCompanyId = companyId ?? brandManager.companyId;
  const [localBrand, setLocalBrand] = useState<PlatformBrandConfig>(() => createDefaultBrand());
  const [loading, setLoading] = useState(!controlled);
  const [busy, setBusy] = useState(false);
  const brand = value ?? localBrand;
  const display = getBrandDisplay(brand);

  useEffect(() => {
    if (controlled) return;
    let cancelled = false;
    setLoading(true);
    void brandManager.refreshBrand(targetCompanyId)
      .then((resolved) => {
        if (!cancelled) setLocalBrand(resolved);
      })
      .catch((error) => {
        if (!cancelled) showToast(error instanceof Error ? error.message : '加载品牌配置失败', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [brandManager.refreshBrand, controlled, showToast, targetCompanyId]);

  const commit = (next: PlatformBrandConfig) => {
    if (controlled) {
      onChange(next);
      return;
    }
    setLocalBrand(next);
  };

  const setField = <K extends keyof PlatformBrandConfig>(key: K, nextValue: PlatformBrandConfig[K]) => {
    commit({ ...brand, [key]: nextValue });
  };

  const toggleModule = (id: string, enabled: boolean) => {
    commit({ ...brand, modules: { ...brand.modules, [id]: enabled } });
  };

  const validate = () => {
    if (!brand.full_name.trim() || !brand.short_name.trim() || !brand.product_name.trim()) {
      showToast('请完整填写公司全称、简称和产品名称', 'error');
      return false;
    }
    if (!COLOR_FIELDS.every(([key]) => isHexColor(brand[key]))) {
      showToast('品牌色必须使用 #RRGGBB 格式', 'error');
      return false;
    }
    return true;
  };

  const save = async () => {
    if (!validate()) return;
    setBusy(true);
    try {
      const saved = await brandManager.updateBrand(targetCompanyId, createPatch(brand));
      setLocalBrand(saved);
      showToast('品牌配置已保存，并已在当前界面生效', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '保存品牌配置失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const resetBrand = async () => {
    setBusy(true);
    try {
      const reset = await brandManager.resetBrand(targetCompanyId);
      setLocalBrand(reset);
      showToast(targetCompanyId ? '已恢复为平台品牌' : '已恢复 SmartBid 出厂品牌', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '恢复默认品牌失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const pickLogo = async () => {
    const api = window.smartbid?.brand;
    if (!api) {
      showToast('品牌 Logo 选择服务不可用', 'error');
      return;
    }
    setBusy(true);
    try {
      const result = await api.pickLogo(targetCompanyId);
      if (!result.canceled && result.path) setField('logo_path', result.path);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '选择 Logo 失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const initials = useMemo(() => getBrandInitials(display.shortName), [display.shortName]);
  const brandMarkSrc = useMemo(() => toBrandLogoUrl(brand.logo_path), [brand.logo_path]);
  const isDisabled = disabled || busy;

  if (loading) return <div className="platform-admin-empty">正在加载品牌配置...</div>;

  return (
    <div className={`brand-settings-panel ${compact ? 'brand-settings-panel--compact' : ''}`}>
      {scopeLabel && (
        <div className="brand-settings-scope">
          <span>编辑范围</span>
          <strong>{scopeLabel}</strong>
        </div>
      )}

      <section className="brand-settings-section" aria-labelledby="brand-basic-heading">
        <div className="brand-settings-heading">
          <div>
            <h3 id="brand-basic-heading">品牌信息</h3>
            <p>用于侧边栏、登录页、关于页及 Word 导出封面与页脚。</p>
          </div>
        </div>
        <div className="platform-form-grid">
          <label className="platform-field platform-field--full">
            <span>公司全称</span>
            <input value={brand.full_name} disabled={isDisabled} onChange={(event) => setField('full_name', event.target.value)} />
          </label>
          <label className="platform-field">
            <span>公司简称</span>
            <input value={brand.short_name} disabled={isDisabled} onChange={(event) => setField('short_name', event.target.value)} />
          </label>
          <label className="platform-field">
            <span>产品名称</span>
            <input value={brand.product_name} disabled={isDisabled} onChange={(event) => setField('product_name', event.target.value)} />
          </label>
          <label className="platform-field platform-field--full">
            <span>页脚文案</span>
            <input value={brand.footer_text} disabled={isDisabled} onChange={(event) => setField('footer_text', event.target.value)} />
          </label>
        </div>
      </section>

      <section className="brand-settings-section" aria-labelledby="brand-logo-heading">
        <div className="brand-settings-heading">
          <div>
            <h3 id="brand-logo-heading">Logo 与配色</h3>
            <p>支持 PNG、JPG、JPEG 和 BMP，文件会复制到本机受控品牌目录。</p>
          </div>
        </div>
        <div className="brand-logo-layout">
          <div className="brand-logo-preview" aria-label="Logo 预览">
            {brandMarkSrc ? <img src={brandMarkSrc} alt={display.fullName + ' Logo'} /> : <span>{initials}</span>}
          </div>
          <div className="brand-logo-control">
            <button type="button" className="platform-admin-row-btn" disabled={isDisabled} onClick={() => { void pickLogo(); }}>
              选择 Logo
            </button>
            <span title={brand.logo_path}>{brand.logo_path || '未设置 Logo，将显示简称字标'}</span>
          </div>
        </div>
        <div className="platform-form-grid brand-color-grid">
          {COLOR_FIELDS.map(([key, label]) => (
            <label key={key} className="platform-field">
              <span>{label}</span>
              <div className="platform-color-row">
                <input type="color" value={isHexColor(brand[key]) ? brand[key] : '#1f2937'} disabled={isDisabled} onChange={(event) => setField(key, event.target.value)} />
                <input value={brand[key]} disabled={isDisabled} spellCheck={false} onChange={(event) => setField(key, event.target.value)} />
              </div>
            </label>
          ))}
        </div>
      </section>

      <section className="brand-settings-section brand-preview-section" aria-labelledby="brand-preview-heading">
        <div className="brand-settings-heading">
          <div>
            <h3 id="brand-preview-heading">品牌预览</h3>
            <p>保存后侧边栏、关于页和新生成的 Word 文档立即读取此配置。</p>
          </div>
        </div>
        <div className="brand-preview" style={{ borderColor: brand.primary_color }}>
          <div className="brand-preview-mark" style={{ backgroundColor: brand.primary_color }}>
            {brandMarkSrc ? <img src={brandMarkSrc} alt="" /> : <span>{initials}</span>}
          </div>
          <div className="brand-preview-copy">
            <strong>{display.productName}</strong>
            <span>{display.fullName}</span>
            <small>{display.footerText}</small>
          </div>
          <i style={{ backgroundColor: brand.accent_color }} aria-hidden="true" />
        </div>
      </section>

      {showModules && (
        <section className="brand-settings-section" aria-labelledby="brand-modules-heading">
          <div className="brand-settings-heading">
            <div>
              <h3 id="brand-modules-heading">功能模块</h3>
              <p>关闭后，该公司用户的侧边栏将隐藏对应入口；未配置的模块默认开启。</p>
            </div>
          </div>
          <div className="platform-modules-grid">
            {MODULE_OPTIONS.map((option) => (
              <label key={option.id} className="platform-module-toggle">
                <input
                  type="checkbox"
                  checked={brand.modules[option.id] !== false}
                  disabled={isDisabled}
                  onChange={(event) => toggleModule(option.id, event.target.checked)}
                />
                {option.label}
              </label>
            ))}
          </div>
        </section>
      )}

      {!controlled && (
        <div className="platform-form-actions brand-settings-actions">
          <button type="button" className="platform-admin-row-btn" disabled={isDisabled} onClick={() => { void resetBrand(); }}>
            恢复默认
          </button>
          <button type="button" className="platform-admin-row-btn platform-admin-row-btn--primary" disabled={isDisabled} onClick={() => { void save(); }}>
            {busy ? '保存中...' : '保存品牌配置'}
          </button>
        </div>
      )}
    </div>
  );
}

export default BrandSettingsPanel;
