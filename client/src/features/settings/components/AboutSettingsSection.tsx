import MultiModelBadge from '../../../components/MultiModelBadge';
import { getBrandDisplay, useBrand } from '../../platform/brandContext';
import citicLogoUrl from '../../../../assets/citic-logo.png';
import citicHqUrl from '../../../../assets/citic-hq.jpg';

/**
 * 从 SettingsPage 抽取的「关于」标签页（B-2 拆分的第一步：先剥离最自包含的显示型 tab）。
 * 该标签页仅展示品牌、版本、更新、隐私与许可证信息，不读写 config，故只需传入更新相关的状态与回调。
 */
interface AboutSettingsSectionProps {
  appVersion: string;
  updateStatusText: string;
  updateStatus: string;
  updateBusy: boolean;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  onOpenLicenseActivation: () => void;
}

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

  return (
    <section className="settings-page-section about-section">
      <div className="settings-section-title">
        <span />
        <strong>关于</strong>
      </div>
      <div className="about-hero" style={{ backgroundImage: `linear-gradient(120deg, rgba(14,18,28,0.88) 0%, rgba(14,18,28,0.55) 55%, rgba(200,16,46,0.35) 100%), url(${citicHqUrl})` }}>
        <div className="about-hero-brand">
          <img className="about-hero-logo" src={citicLogoUrl} alt={display.fullName} />
          <div className="about-hero-copy">
            <span className="about-hero-eyebrow">{display.fullName}</span>
            <strong className="about-hero-title">{display.productName}</strong>
            <span className="about-hero-sub">{display.fullName} · 自动化技术部</span>
          </div>
        </div>
        <div className="about-hero-models">
          <MultiModelBadge variant="stacked" />
        </div>
        <div className="about-hero-meta">
          <span>定制开发：kcylp</span>
          <span>{display.fullName} 自动化技术部</span>
        </div>
      </div>

      <div className="about-overview">
        <article className="about-update-card">
          <div className="about-card-head">
            <span>自动更新</span>
            <strong>当前版本 {appVersion || '...'}</strong>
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
          <span>信息与授权</span>
          <ul className="about-links-list">
            <li className="about-links-item">
              <span className="about-links-label">定制版仓库</span>
              <a
                className="about-links-value is-link"
                href="https://github.com/kcylp/CITICHIC-Bid-Client"
                target="_blank"
                rel="noreferrer"
              >
                kcylp/CITICHIC-Bid-Client
              </a>
            </li>
            <li className="about-links-item">
              <span className="about-links-label">定制开发者</span>
              <span className="about-links-value">kcylp · {display.fullName} 自动化技术部</span>
            </li>
          </ul>
          <button type="button" className="about-links-activate" onClick={onOpenLicenseActivation}>
            授权管理
          </button>
        </article>
      </div>
      <div className="privacy-statement">
        <div className="privacy-statement-head">
          <span>Privacy</span>
          <strong>隐私声明</strong>
          <p>本产品数据全部存储在您的本地电脑，不会上传到任何第三方服务器。</p>
        </div>
        <div className="privacy-list">
          <article className="privacy-item">
            <span>01</span>
            <strong>业务数据全部留在本机</strong>
            <p>您配置的 API Key、导入的招标文件、解析后的文档内容、生成的方案正文、模板配置、采集到的招标公告数据，均保存在本机工作目录中，不会上传到我们的服务器。其中 API Key 使用系统级加密（Windows DPAPI）存储，仅本机可解密。</p>
          </article>
          <article className="privacy-item">
            <span>02</span>
            <strong>AI 处理仅发送给您配置的服务商</strong>
            <p>当您使用 AI 生成、解析、评标等功能时，应用会把完成任务所需的文件内容发送给您自行配置的模型端点（如 DeepSeek、OpenAI 等）。数据离开本机后由您选择的服务商处理，不经过我们的服务器，我们也不会留存任何请求内容或生成结果。</p>
          </article>
          <article className="privacy-item">
            <span>03</span>
            <strong>不连接原项目运营后台</strong>
            <p>应用不会向原项目的公告、资源、授权或统计后台上报页面访问和功能使用情况。只有检查本软件 GitHub 更新、获取公开招标信息，或调用您自行配置的模型与文档服务时，才会按对应功能发起网络请求。</p>
          </article>
          <article className="privacy-item">
            <span>04</span>
            <strong>您始终拥有数据控制权</strong>
            <p>您可以随时在设置中查看本地数据存储位置、清空项目数据，或关闭 AI 详细日志。卸载应用即可彻底删除本机上的全部业务数据。</p>
          </article>
        </div>
      </div>
      <div className="about-license-block">
        <div className="about-license-head">
          <span>License</span>
          <strong>开源许可证</strong>
        </div>
        <p>本软件基于 AGPL-3.0 开源协议发布，安装包内随附 LICENSE 与 NOTICE 文件。</p>
        <p className="about-license-source">
          源码获取：
          <a className="about-links-value is-link" href="https://github.com/kcylp/CITICHIC-Bid-Client" target="_blank" rel="noreferrer">
            github.com/kcylp/CITICHIC-Bid-Client
          </a>
        </p>
      </div>
      <p className="about-tribute">Copyright © 2026 {display.fullName} 自动化技术部 · 基于 AGPL-3.0 协议</p>
    </section>
  );
}

export default AboutSettingsSection;
