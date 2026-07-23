import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { PlatformSession } from './types';
import { SessionProvider, readStoredToken } from './sessionContext';
import { BrandProvider } from './brandContext';
import LoginPage from './pages/LoginPage';
import InitWizardPage from './pages/InitWizardPage';

type GuardMode = 'loading' | 'init' | 'login' | 'app';

interface SessionGuardProps {
  children: ReactNode;
}

function Splash() {
  return (
    <div className="auth-screen auth-screen--splash" role="status" aria-live="polite">
      <div className="auth-aurora" aria-hidden="true" />
      <div className="auth-splash-card">
        <span className="auth-splash-spinner" aria-hidden="true" />
        <p>正在准备工作台…</p>
      </div>
    </div>
  );
}

/**
 * 启动守卫：在数据库就绪后执行多租户引导。
 * 1. 检查是否已存在超级管理员 → 否则进入首启初始化向导
 * 2. 读取本地 token 校验会话 → 有效则进入应用，否则进入登录页
 */
export default function SessionGuard({ children }: SessionGuardProps) {
  const [mode, setMode] = useState<GuardMode>('loading');
  const [session, setSession] = useState<PlatformSession | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const tenant = window.citichic?.tenant;
        if (!tenant) {
          throw new Error('平台运行时不可用');
        }

        const hasAdmin = await tenant.hasAdmin();
        if (cancelled) return;
        if (!hasAdmin) {
          setMode('init');
          return;
        }

        const token = readStoredToken();
        if (!token) {
          setMode('login');
          return;
        }

        const validated = await tenant.validateSession(token);
        if (cancelled) return;
        if (validated) {
          setSession(validated);
          setMode('app');
        } else {
          setMode('login');
        }
      } catch (error) {
        console.error('启动会话校验失败', error);
        if (!cancelled) setMode('login');
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleInitCompleted = useCallback(() => {
    setMode('login');
  }, []);

  const handleAuthenticated = useCallback((next: PlatformSession) => {
    setSession(next);
    setMode('app');
  }, []);

  if (mode === 'loading') {
    return <Splash />;
  }
  if (mode === 'init') {
    return <InitWizardPage onCompleted={handleInitCompleted} />;
  }
  if (mode === 'login' || !session) {
    return <LoginPage onAuthenticated={handleAuthenticated} />;
  }

  return (
    <SessionProvider initialSession={session}>
      <BrandProvider>{children}</BrandProvider>
    </SessionProvider>
  );
}
