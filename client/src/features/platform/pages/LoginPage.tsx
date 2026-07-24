import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_BRAND, getBrandDisplay } from '../brandContext';
import { getBrandInitials, toBrandLogoUrl } from '../brandLogo';
import type { PlatformSession } from '../types';

interface LoginPageProps {
  onAuthenticated: (session: PlatformSession) => void;
}

type AuthMode = 'login' | 'reset';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;

function LoginPage({ onAuthenticated }: LoginPageProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [resetUsername, setResetUsername] = useState('administrator');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [brand, setBrand] = useState(DEFAULT_BRAND);
  const brandDisplay = getBrandDisplay(brand);
  const brandMarkSrc = toBrandLogoUrl(brand.logo_path);
  const brandInitials = getBrandInitials(brandDisplay.shortName);

  useEffect(() => {
    let cancelled = false;
    const getDefaultBrand = window.citichic?.tenant.getDefaultBrand;
    if (!getDefaultBrand) return;

    void getDefaultBrand()
      .then((resolved) => {
        if (!cancelled) setBrand(resolved);
      })
      .catch((error) => {
        console.warn('登录页加载默认品牌失败，使用本地中性品牌', error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const switchMode = (nextMode: AuthMode) => {
    if (submitting) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    if (nextMode === 'reset') {
      setResetUsername(username.trim() || 'administrator');
      setNewPassword('');
      setConfirmPassword('');
      setConfirmation('');
    }
    setMode(nextMode);
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setSuccessMessage(null);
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

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(`新密码至少 ${MIN_PASSWORD_LENGTH} 位`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('两次输入的密码不一致');
      return;
    }
    if (confirmation.trim().toUpperCase() !== 'RESET') {
      setErrorMessage('确认词必须填写 RESET');
      return;
    }

    setSubmitting(true);
    try {
      const result = await window.citichic!.tenant.resetAdminPassword({
        username: resetUsername.trim(),
        password: newPassword,
        confirmPassword,
        confirmation,
      });
      setUsername(result.username);
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setConfirmation('');
      setMode('login');
      setSuccessMessage('本机管理员密码已重置，请使用新密码登录。所有业务资料均已保留。');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '密码重置失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  const resetReady = Boolean(
    resetUsername.trim()
    && newPassword.length >= MIN_PASSWORD_LENGTH
    && confirmPassword
    && confirmation.trim()
  );

  return (
    <div className="auth-screen" role="main">
      <div className="auth-aurora" aria-hidden="true" />
      <div className="auth-aurora auth-aurora--accent" aria-hidden="true" />

      <form
        className={`auth-card${mode === 'reset' ? ' auth-card--reset' : ''}`}
        onSubmit={mode === 'login' ? handleLogin : handleReset}
      >
        <div className="auth-brand">
          {brandMarkSrc ? (
            <img src={brandMarkSrc} alt={brandDisplay.fullName + ' Logo'} className="auth-brand-mark" />
          ) : (
            <div className="auth-brand-mark auth-brand-mark--fallback" aria-hidden="true">{brandInitials}</div>
          )}
          <div className="auth-brand-copy">
            <span>{brandDisplay.fullName}</span>
            <strong>{brandDisplay.productName}</strong>
          </div>
        </div>

        <div className="auth-card-body">
          <h1 className="auth-title">{mode === 'login' ? '欢迎回来' : '重置本机管理员密码'}</h1>
          <p className="auth-subtitle">
            {mode === 'login' ? '请使用平台账号登录工作台' : '仅更新本机管理员密码，不删除标书、模板、知识库或招标雷达数据。'}
          </p>

          {mode === 'login' ? (
            <>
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
            </>
          ) : (
            <>
              <div className="auth-reset-notice" role="note">
                此操作会使该管理员在本机的旧登录会话失效，但不会清空或重建数据库。
              </div>

              <label className="auth-field">
                <span>管理员用户名</span>
                <input
                  type="text"
                  value={resetUsername}
                  onChange={(event) => setResetUsername(event.target.value)}
                  placeholder="例如 administrator"
                  autoComplete="username"
                  autoFocus
                  disabled={submitting}
                />
              </label>

              <label className="auth-field">
                <span>新密码</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder={`至少 ${MIN_PASSWORD_LENGTH} 位`}
                  autoComplete="new-password"
                  disabled={submitting}
                />
              </label>

              <label className="auth-field">
                <span>确认新密码</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="再次输入新密码"
                  autoComplete="new-password"
                  disabled={submitting}
                />
              </label>

              <label className="auth-field">
                <span>安全确认词</span>
                <input
                  type="text"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  placeholder="输入 RESET"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={submitting}
                />
                <small className="auth-field-hint">请输入 RESET 以确认仅重置本机管理员密码。</small>
              </label>
            </>
          )}

          {errorMessage && (
            <div className="auth-error" role="alert">
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div className="auth-success" role="status">
              {successMessage}
            </div>
          )}

          {mode === 'login' ? (
            <>
              <button type="submit" className="auth-submit" disabled={submitting || !username.trim() || !password}>
                {submitting ? '登录中…' : '登 录'}
              </button>
              <button type="button" className="auth-link-button" onClick={() => switchMode('reset')} disabled={submitting}>
                忘记管理员密码？在本机重置
              </button>
              <p className="auth-hint">会话有效期 7 天，期间免重复登录。</p>
            </>
          ) : (
            <div className="auth-reset-actions">
              <button type="submit" className="auth-submit" disabled={submitting || !resetReady}>
                {submitting ? '重置中…' : '重置管理员密码'}
              </button>
              <button type="button" className="auth-secondary-button" onClick={() => switchMode('login')} disabled={submitting}>
                返回登录
              </button>
            </div>
          )}
        </div>

        <footer className="auth-footer">
          <span>{brandDisplay.footerText}</span>
          <span>开发者：kcylp</span>
        </footer>
      </form>
    </div>
  );
}

export default LoginPage;
