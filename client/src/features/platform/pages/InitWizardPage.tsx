import { useMemo, useState, type FormEvent } from 'react';
import BrandSettingsPanel from '../components/BrandSettingsPanel';
import { createDefaultBrand, getBrandDisplay } from '../brandContext';
import type { PlatformBrandConfig } from '../types';

interface InitWizardPageProps {
  /** 超管创建成功后回调，由守卫切换到登录态。 */
  onCompleted: () => void;
}

const MIN_PASSWORD_LENGTH = 8;

function deriveStrengthLabel(score: number): { label: string; tone: 'weak' | 'fair' | 'strong' } {
  if (score <= 1) return { label: '弱', tone: 'weak' };
  if (score <= 3) return { label: '中', tone: 'fair' };
  return { label: '强', tone: 'strong' };
}

function scorePassword(password: string): number {
  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (password.length >= 14) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(score, 5);
}

function InitWizardPage({ onCompleted }: InitWizardPageProps) {
  const [brandDraft, setBrandDraft] = useState<PlatformBrandConfig>(() => createDefaultBrand());
  const brandDisplay = getBrandDisplay(brandDraft);
  const [username, setUsername] = useState('administrator');
  const [displayName, setDisplayName] = useState('超级管理员');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const passwordScore = useMemo(() => scorePassword(password), [password]);
  const strength = deriveStrengthLabel(passwordScore);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const mismatch = confirmPassword.length > 0 && password !== confirmPassword;
  const hasBrandIdentity = Boolean(brandDraft.full_name.trim() && brandDraft.short_name.trim() && brandDraft.product_name.trim());
  const canSubmit = hasBrandIdentity && username.trim().length > 0 && password.length >= MIN_PASSWORD_LENGTH && passwordsMatch && !submitting;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setErrorMessage(null);
    setSubmitting(true);
    try {
      if (!window.smartbid?.brand) throw new Error('品牌配置服务不可用');

      // 品牌先落盘，避免管理员创建成功后向导消失而品牌保存失败。
      await window.smartbid.brand.update(undefined, brandDraft);
      const result = await window.citichic!.tenant.ensureDefaultAdmin({
        username: username.trim(),
        password,
        displayName: displayName.trim() || undefined,
      });
      if (!result.created) {
        // 并发初始化已由其他实例完成，品牌配置仍已保存，可直接进入登录页。
        onCompleted();
        return;
      }
      onCompleted();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '初始化失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen" role="main">
      <div className="auth-aurora" aria-hidden="true" />
      <div className="auth-aurora auth-aurora--accent" aria-hidden="true" />

      <form className="auth-card auth-card--wide auth-card--wizard" onSubmit={handleSubmit}>
        <div className="auth-brand">
          <div className="auth-brand-mark auth-brand-mark--fallback" aria-hidden="true">
            {brandDisplay.shortName.slice(0, 2).toUpperCase() || 'SB'}
          </div>
          <div className="auth-brand-copy">
            <span>{brandDisplay.fullName}</span>
            <strong>{brandDisplay.productName}</strong>
          </div>
        </div>

        <div className="auth-card-body auth-wizard-body">
          <div className="auth-wizard-badge">首次部署初始化</div>
          <h1 className="auth-title">配置企业品牌与管理员</h1>
          <p className="auth-subtitle">
            品牌将用于界面和 Word 导出；管理员密码经 scrypt 哈希后仅存储于本机，不会上传任何服务器。
          </p>

          <div className="auth-wizard-section">
            <div className="auth-wizard-section-heading">
              <span>01</span>
              <div>
                <strong>企业品牌</strong>
                <small>稍后可在设置和平台管理中继续修改。</small>
              </div>
            </div>
            <BrandSettingsPanel
              value={brandDraft}
              onChange={setBrandDraft}
              showModules={false}
              disabled={submitting}
              compact
            />
          </div>

          <div className="auth-wizard-section">
            <div className="auth-wizard-section-heading">
              <span>02</span>
              <div>
                <strong>超级管理员</strong>
                <small>用于管理公司、部门、用户、授权与品牌配置。</small>
              </div>
            </div>

            <div className="auth-field-row">
              <label className="auth-field">
                <span>管理员用户名</span>
                <input type="text" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" disabled={submitting} />
              </label>
              <label className="auth-field">
                <span>显示名称</span>
                <input type="text" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="如：超级管理员" disabled={submitting} />
              </label>
            </div>

            <label className="auth-field">
              <span>登录密码</span>
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" disabled={submitting} />
              {password.length > 0 && (
                <div className={`auth-strength auth-strength--${strength.tone}`}>
                  <span className="auth-strength-bar" data-score={passwordScore} />
                  <em>密码强度：{strength.label}</em>
                </div>
              )}
            </label>

            <label className="auth-field">
              <span>确认密码</span>
              <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" disabled={submitting} />
              {mismatch && <div className="auth-field-hint auth-field-hint--error">两次输入的密码不一致</div>}
            </label>
          </div>

          {errorMessage && <div className="auth-error" role="alert">{errorMessage}</div>}

          <button type="submit" className="auth-submit" disabled={!canSubmit}>
            {submitting ? '正在初始化...' : '完成初始化'}
          </button>
          <p className="auth-hint">密码至少 {MIN_PASSWORD_LENGTH} 位，建议混合大小写字母、数字与符号。</p>
        </div>

        <footer className="auth-footer">
          <span>{brandDisplay.footerText}</span>
          <span>开发者：kcylp</span>
        </footer>
      </form>
    </div>
  );
}

export default InitWizardPage;
