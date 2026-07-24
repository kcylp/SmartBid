import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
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

export function createDefaultBrand(): PlatformBrandConfig {
  return { ...DEFAULT_BRAND, modules: { ...DEFAULT_BRAND.modules } };
}

type BrandApi = {
  get: (companyId?: string) => Promise<PlatformBrandConfig>;
  update: (companyId: string | undefined, patch: Partial<PlatformBrandConfig>) => Promise<PlatformBrandConfig>;
  reset: (companyId?: string) => Promise<PlatformBrandConfig>;
  pickLogo: (companyId?: string) => Promise<{ canceled: boolean; path: string }>;
};

function getBrandApi(): BrandApi | null {
  const standardApi = window.smartbid?.brand;
  if (standardApi) return standardApi;

  const legacyApi = window.citichic?.tenant;
  if (!legacyApi) return null;
  return {
    get: (companyId) => legacyApi.getBrand(companyId),
    update: (companyId, patch) => {
      if (!companyId) {
        throw new Error('当前客户端不支持平台级品牌更新，请更新到最新版本');
      }
      return legacyApi.upsertBrand(companyId, patch);
    },
    reset: async () => {
      throw new Error('当前客户端不支持恢复品牌默认值，请更新到最新版本');
    },
    pickLogo: async () => {
      throw new Error('当前客户端不支持选择品牌 Logo，请更新到最新版本');
    },
  };
}

export interface BrandContextValue {
  brand: PlatformBrandConfig;
  companyId?: string;
  refreshBrand: (companyId?: string) => Promise<PlatformBrandConfig>;
  updateBrand: (companyId: string | undefined, patch: Partial<PlatformBrandConfig>) => Promise<PlatformBrandConfig>;
  resetBrand: (companyId?: string) => Promise<PlatformBrandConfig>;
}

const defaultContext: BrandContextValue = {
  brand: createDefaultBrand(),
  refreshBrand: async () => createDefaultBrand(),
  updateBrand: async (_companyId, patch) => ({ ...createDefaultBrand(), ...patch, modules: { ...DEFAULT_BRAND.modules, ...patch.modules } }),
  resetBrand: async () => createDefaultBrand(),
};

const BrandContext = createContext<BrandContextValue>(defaultContext);

/** 将 #RRGGBB 转为 "r, g, b" 字符串，供 rgba(var(--citichic-brand-primary-rgb), a) 使用。 */
function hexToRgbTriplet(hex: string): string | null {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return null;
  const value = match[1];
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

/** 把品牌色注入到 :root，未提供合法值时保留 tokens.css 的默认回退。 */
export function injectBrandCss(brand: PlatformBrandConfig) {
  const root = document.documentElement;
  const colors = [
    ['--citichic-brand-primary', '--citichic-brand-primary-rgb', brand.primary_color],
    ['--citichic-brand-secondary', '', brand.secondary_color],
    ['--citichic-brand-accent', '', brand.accent_color],
  ] as const;

  for (const [property, rgbProperty, value] of colors) {
    const rgb = hexToRgbTriplet(value || '');
    if (!rgb) continue;
    root.style.setProperty(property, value);
    if (rgbProperty) root.style.setProperty(rgbProperty, rgb);
  }
}

interface BrandProviderProps {
  children: ReactNode;
}

/** 当前会话的运行时品牌，并向旧消费者保留 useBrand() 返回品牌对象的语义。 */
export function BrandProvider({ children }: BrandProviderProps) {
  const { session } = useSession();
  const [brand, setBrand] = useState<PlatformBrandConfig>(() => createDefaultBrand());
  const companyId = session.companyId;

  const applyIfCurrentScope = useCallback((targetCompanyId: string | undefined, next: PlatformBrandConfig) => {
    if (targetCompanyId !== companyId) return;
    setBrand(next);
    injectBrandCss(next);
  }, [companyId]);

  const refreshBrand = useCallback(async (targetCompanyId = companyId) => {
    const api = getBrandApi();
    const resolved = api ? await api.get(targetCompanyId) : createDefaultBrand();
    applyIfCurrentScope(targetCompanyId, resolved);
    return resolved;
  }, [applyIfCurrentScope, companyId]);

  const updateBrand = useCallback(async (targetCompanyId: string | undefined, patch: Partial<PlatformBrandConfig>) => {
    const api = getBrandApi();
    if (!api) throw new Error('品牌配置服务不可用');
    const saved = await api.update(targetCompanyId, patch);
    applyIfCurrentScope(targetCompanyId, saved);
    return saved;
  }, [applyIfCurrentScope]);

  const resetBrand = useCallback(async (targetCompanyId = companyId) => {
    const api = getBrandApi();
    if (!api) throw new Error('品牌配置服务不可用');
    const reset = await api.reset(targetCompanyId);
    applyIfCurrentScope(targetCompanyId, reset);
    return reset;
  }, [applyIfCurrentScope, companyId]);

  useEffect(() => {
    let cancelled = false;
    const localDefault = createDefaultBrand();
    setBrand(localDefault);
    injectBrandCss(localDefault);

    void (async () => {
      try {
        const resolved = await getBrandApi()?.get(companyId) ?? localDefault;
        if (cancelled) return;
        setBrand(resolved);
        injectBrandCss(resolved);
      } catch (error) {
        console.warn('加载品牌配置失败，使用本地中性品牌', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const value = useMemo<BrandContextValue>(() => ({
    brand,
    companyId,
    refreshBrand,
    updateBrand,
    resetBrand,
  }), [brand, companyId, refreshBrand, resetBrand, updateBrand]);

  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
}

export function useBrandContext(): BrandContextValue {
  return useContext(BrandContext);
}

/** 读取当前品牌；IPC 不可用或加载失败时返回本地中性品牌。 */
export function useBrand(): PlatformBrandConfig {
  return useBrandContext().brand;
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
