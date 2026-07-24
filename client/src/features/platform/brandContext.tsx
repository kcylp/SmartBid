import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PlatformBrandConfig } from './types';
import { useSession } from './sessionContext';

export const DEFAULT_BRAND: PlatformBrandConfig = {
  full_name: 'SmartBid Workbench',
  short_name: 'smartbid',
  product_name: '智能投标工作台',
  primary_color: '#1f2937',
  secondary_color: '#475569',
  accent_color: '#2563eb',
  logo_path: '',
  footer_text: 'Powered by SmartBid Workbench · 基于 AGPL-3.0 协议',
  modules: {},
};

function createDefaultBrand(): PlatformBrandConfig {
  return { ...DEFAULT_BRAND, modules: { ...DEFAULT_BRAND.modules } };
}

const BrandContext = createContext<PlatformBrandConfig | null>(createDefaultBrand());

/** 将 #RRGGBB 转为 "r, g, b" 字符串，供 rgba(var(--citichic-brand-primary-rgb), a) 使用 */
function hexToRgbTriplet(hex: string): string | null {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return null;
  const value = match[1];
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

/** 把品牌色注入到 :root，未提供合法值时保留 tokens.css 的默认回退 */
function injectBrandCss(brand: PlatformBrandConfig) {
  const root = document.documentElement;
  if (brand.primary_color) {
    root.style.setProperty('--citichic-brand-primary', brand.primary_color);
    const rgb = hexToRgbTriplet(brand.primary_color);
    if (rgb) root.style.setProperty('--citichic-brand-primary-rgb', rgb);
  }
  if (brand.secondary_color) {
    root.style.setProperty('--citichic-brand-secondary', brand.secondary_color);
  }
  if (brand.accent_color) {
    root.style.setProperty('--citichic-brand-accent', brand.accent_color);
  }
}

interface BrandProviderProps {
  children: ReactNode;
}

/**
 * 品牌上下文：登录后按当前会话所属公司拉取品牌配置，
 * 注入 CSS 变量（品牌主色 / 辅色 / 强调色）并暴露给 Sidebar、关于页等消费。
 * 超管会话没有 companyId，回落到默认品牌（getDefaultBrand 语义等同 getBrand(undefined)）。
 */
export function BrandProvider({ children }: BrandProviderProps) {
  const { session } = useSession();
  const [brand, setBrand] = useState<PlatformBrandConfig>(() => createDefaultBrand());

  const companyId = session.companyId;

  useEffect(() => {
    let cancelled = false;
    const tenant = window.citichic?.tenant;
    const localDefault = createDefaultBrand();
    setBrand(localDefault);
    injectBrandCss(localDefault);

    if (!tenant) {
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      let resolved: PlatformBrandConfig;
      try {
        resolved = await tenant.getBrand(companyId);
      } catch (error) {
        console.warn('加载租户品牌配置失败，尝试平台默认品牌', error);
        try {
          resolved = await tenant.getDefaultBrand();
        } catch (fallbackError) {
          console.warn('加载平台默认品牌失败，使用本地中性品牌', fallbackError);
          resolved = localDefault;
        }
      }
      if (cancelled) return;
      setBrand(resolved);
      injectBrandCss(resolved);
    })();

    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const value = useMemo(() => brand, [brand]);
  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
}

/** 读取当前品牌；IPC 不可用或加载失败时返回本地中性品牌。 */
export function useBrand(): PlatformBrandConfig | null {
  return useContext(BrandContext);
}

/** 给定品牌返回展示用全称、简称、产品名和页脚，未加载时回退到 SmartBid。 */
export function getBrandDisplay(brand: PlatformBrandConfig | null) {
  return {
    fullName: brand?.full_name || DEFAULT_BRAND.full_name,
    shortName: brand?.short_name || DEFAULT_BRAND.short_name,
    productName: brand?.product_name || DEFAULT_BRAND.product_name,
    footerText: brand?.footer_text || DEFAULT_BRAND.footer_text,
  };
}
