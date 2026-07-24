import MultiModelBadge from '../../../components/MultiModelBadge';
import { getBrandDisplay, useBrand } from '../../platform/brandContext';
import { getBrandInitials, toBrandLogoUrl } from '../../platform/brandLogo';

interface AboutSettingsSectionProps {
  appVersion: string;
  updateStatusText: string;
  updateStatus: string;
  updateBusy: boolean;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  onOpenLicenseActivation: () => void;
}

const SOURCE_REPOSITORY = 'https://github.com/kcylp/CITICHIC-Bid-Client';

function AboutSettingsSection({
  appVersion,
  updateStatusText,
  updateStatus,
  updateBusy,
  onCheckUpdate,
  onInstallUpdate,
  onOpenLicenseActivation,
}: AboutSettingsSectionProps) {
  const brand = useBrand();
  const display = getBrandDisplay(brand);
  const brandMarkSrc = toBrandLogoUrl(brand.logo_path);
  const brandInitials = getBrandInitials(display.shortName);
  const versionText = appVersion || '版本信息暂不可用';

  return (
    <section className="settings-page-section about-section">
      <div className="settings-section-title">
        <span />
        <strong>关于</strong>
      </div>

      <header className="about-identity">
        <div className={`about-identity-mark ${brandMarkSrc ? '' : 'about-identity-mark--fallback'}`} aria-hidden="true">
          {brandMarkSrc ? <img src={brandMarkSrc} alt="" /> : <span>{brandInitials}</span>}
        </div>
        <div className="about-identity-copy">
          <span>{display.fullName}</span>
          <strong>{display.productName}</strong>
          <small>{display.shortName}</small>
        </div>
        <div className="about-identity-models">
          <MultiModelBadge variant="inline" />
        </div>
      </header>

      <div className="about-overview">
        <article className="about-update-card">
          <div className="about-card-head">
            <span>版本信息</span>
            <strong>当前版本 {versionText}</strong>
          </div>
          <p>{updateStatusText}</p>
          <button
            type="button"
            className="update-button"
            disabled={updateBusy}
            onClick={() => {
              if (updateStatus === 'downloaded') {
                onInstallUpdate();
                return;
              }
              onCheckUpdate();
            }}
          >
            {updateStatus === 'downloaded' ? '安装并重启' : updateBusy ? '检查中...' : '检查更新'}
          </button>
        </article>

        <article className="about-info-card about-links-card">
          <span>授权与发布</span>
          <ul className="about-links-list">
            <li className="about-links-item">
              <span className="about-links-label">公开源代码与更新仓库</span>
              <a className="about-links-value is-link" href={SOURCE_REPOSITORY} target="_blank" rel="noreferrer">
                kcylp/CITICHIC-Bid-Client
              </a>
            </li>
            <li className="about-links-item">
              <span className="about-links-label">软件许可证</span>
              <span className="about-links-value">AGPL-3.0 · LICENSE · NOTICE</span>
            </li>
            <li className="about-links-item">
              <span className="about-links-label">第三方软件归属</span>
              <span className="about-links-value">以 NOTICE 及安装包随附声明为准</span>
            </li>
          </ul>
          <button type="button" className="about-links-activate" onClick={onOpenLicenseActivation}>
            授权管理
          </button>
        </article>
      </div>

      <section className="about-compliance" aria-labelledby="about-compliance-title">
        <div className="about-compliance-head">
          <span>合规信息</span>
          <strong id="about-compliance-title">开源许可与源码获取</strong>
        </div>
        <div className="about-compliance-grid">
          <article>
            <strong>LICENSE</strong>
            <p>本软件按 AGPL-3.0 发布，完整许可证文件随源代码和商业安装包提供。</p>
          </article>
          <article>
            <strong>NOTICE</strong>
            <p>原项目归属、第三方组件及必要声明以 NOTICE 文件中的记录为准。</p>
          </article>
          <article>
            <strong>源码获取</strong>
            <p>公开源码、版本记录与更新发布统一通过当前 GitHub 仓库提供。</p>
          </article>
        </div>
      </section>

      <section className="privacy-statement" aria-labelledby="about-privacy-title">
        <div className="privacy-statement-head">
          <span>隐私</span>
          <strong id="about-privacy-title">本机数据与联网边界</strong>
          <p>业务资料默认保存在本机；只有用户主动使用联网功能时，数据才会发送到对应的公开信息源、更新仓库或用户自行配置的模型服务商。</p>
        </div>
        <div className="privacy-list">
          <article className="privacy-item">
            <span>01</span>
            <strong>业务资料默认留在本机</strong>
            <p>项目、标书、模板、知识库和招标信息保存在本机工作目录，请由使用单位自行备份。</p>
          </article>
          <article className="privacy-item">
            <span>02</span>
            <strong>模型接口由用户配置</strong>
            <p>API 地址、密钥和模型由用户自行添加；AI 任务所需内容会直接发送给所选服务商处理。</p>
          </article>
          <article className="privacy-item">
            <span>03</span>
            <strong>联网动作可识别</strong>
            <p>检查更新、采集公开招标信息和调用模型接口时会联网，软件不内置私人 API 密钥。</p>
          </article>
          <article className="privacy-item">
            <span>04</span>
            <strong>数据由使用单位管理</strong>
            <p>账号、授权、备份、清理和数据留存策略由本机用户及部署单位管理员负责。</p>
          </article>
        </div>
      </section>

      <footer className="about-tribute">
        <strong>致敬原开源开发者</strong>
        <span>{display.footerText}</span>
      </footer>
    </section>
  );
}

export default AboutSettingsSection;
