import { useState, type FormEvent } from 'react';
import type { PlatformSession } from '../types';
import logoUrl from '../../../../assets/citic-logo.png';

interface LoginPageProps {
  onAuthenticated: (session: PlatformSession) => void;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function LoginPage({ onAuthenticated }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const session = await window.citichic!.tenant.login({ username: username.trim(), password, ttlMs: SESSION_TTL_MS });
      onAuthenticated(session);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '登录失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen" role="main">
      <div className="auth-aurora" aria-hidden="true" />
      <div className="auth-aurora auth-aurora--accent" aria-hidden="true" />

      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-brand">
          <img src={logoUrl} alt="" className="auth-brand-mark" />
          <div className="auth-brand-copy">
            <span>中信重工开诚智能装备有限公司</span>
            <strong>投标专用客户端</strong>
          </div>
        </div>

        <div className="auth-card-body">
          <h1 className="auth-title">欢迎回来</h1>
          <p className="auth-subtitle">请使用平台账号登录工作台</p>

          <label className="auth-field">
            <span>用户名</span>
            <input
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="输入用户名"
              autoComplete="username"
              autoFocus
              disabled={submitting}
            />
          </label>

          <label className="auth-field">
            <span>密码</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="输入登录密码"
              autoComplete="current-password"
              disabled={submitting}
            />
          </label>

          {errorMessage && (
            <div className="auth-error" role="alert">
              {errorMessage}
            </div>
          )}

          <button type="submit" className="auth-submit" disabled={submitting || !username.trim() || !password}>
            {submitting ? '登录中…' : '登 录'}
          </button>

          <p className="auth-hint">会话有效期 7 天，期间免重复登录。</p>
        </div>

        <footer className="auth-footer">
          <span>Copyright © 2026 中信重工开诚智能装备有限公司 自动化技术部</span>
          <span>定制开发：kcylp · 基于 AGPL-3.0 协议</span>
        </footer>
      </form>
    </div>
  );
}

export default LoginPage;
