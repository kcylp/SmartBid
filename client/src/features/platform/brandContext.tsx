import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PlatformBrandConfig } from './types';
import { useSession } from './sessionContext';

const BrandContext = createContext<PlatformBrandConfig | null>(null);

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
  const [brand, setBrand] = useState<PlatformBrandConfig | null>(null);

  const companyId = session.companyId;

  useEffect(() => {
    let cancelled = false;
    const tenant = window.citichic?.tenant;
    if (!tenant) return;

    tenant
      .getBrand(companyId)
      .then((resolved) => {
        if (cancelled) return;
        setBrand(resolved);
        injectBrandCss(resolved);
      })
      .catch((error) => {
        console.warn('加载品牌配置失败，沿用默认品牌', error);
      });

    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const value = useMemo(() => brand, [brand]);
  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
}

/** 读取当前品牌；加载完成前为 null，调用方应提供回退文案（默认中信重工） */
export function useBrand(): PlatformBrandConfig | null {
  return useContext(BrandContext);
}

/** 给定品牌返回展示用全称/简称/产品名，未加载时回退到中信重工默认 */
export function getBrandDisplay(brand: PlatformBrandConfig | null) {
  return {
    fullName: brand?.full_name || '中信重工开诚智能装备有限公司',
    shortName: brand?.short_name || '中信重工',
    productName: brand?.product_name || '投标专用客户端',
    footerText: brand?.footer_text || 'Copyright © 2026 中信重工开诚智能装备有限公司 自动化技术部',
  };
}
