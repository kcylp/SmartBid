import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PlatformSession } from './types';

const TOKEN_STORAGE_KEY = 'citichic.tenantToken';

function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string) {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    /* 隐私模式或存储不可用时静默降级，本次会话仍可用 */
  }
}

function clearStoredToken() {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

interface SessionContextValue {
  /** 当前会话；SessionProvider 仅在 SessionGuard 校验通过后挂载，故始终非空 */
  session: PlatformSession;
  /** 记录会话（登录成功或启动校验通过后调用），同时持久化 token */
  adoptSession: (session: PlatformSession) => void;
  /** 清除当前会话并登出后端 */
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

interface SessionProviderProps {
  initialSession: PlatformSession;
  children: ReactNode;
}

export function SessionProvider({ initialSession, children }: SessionProviderProps) {
  const [session, setSession] = useState<PlatformSession>(initialSession);

  // 挂载即持久化初始 token：覆盖"登录获得新会话"路径（validateSession 路径的 token 已在本地，重写幂等），
  // 保证下次启动 SessionGuard 能凭 readStoredToken 走 7 天免登。
  useEffect(() => {
    writeStoredToken(initialSession.token);
  }, [initialSession.token]);

  // 登录或校验通过后，同步内存会话与本地 token
  const adoptSession = useCallback((next: PlatformSession) => {
    writeStoredToken(next.token);
    setSession(next);
  }, []);

  const logout = useCallback(async () => {
    const token = readStoredToken();
    try {
      if (token) {
        await window.citichic?.tenant.logout(token);
      }
    } catch (error) {
      console.warn('登出后端会话失败', error);
    } finally {
      clearStoredToken();
    }
  }, []);

  const value = useMemo<SessionContextValue>(() => ({ session, adoptSession, logout }), [session, adoptSession, logout]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession 必须在 SessionProvider 内部使用');
  }
  return ctx;
}

/** 启动时读取本地 token，供 SessionGuard 校验 */
export { readStoredToken, clearStoredToken };
