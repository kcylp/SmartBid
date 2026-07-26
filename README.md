# 中信重工开诚智能投标专用

![中信重工开诚智能装备有限公司](client/assets/citic-logo-full.png)

面向 Windows 10/11 的智能投标桌面客户端，由中信重工开诚智能装备有限公司自动化技术部维护，开发者标识为 `kcylp`。

当前版本：`1.0.2`
版本日期：`2026-07-23`

## 主要能力

- 商务标与技术方案工作台，支持上传招标文件、历史标书、企业模板和参考资料。
- 基于新项目事实优先生成内容，历史标书仅用于借鉴结构、表格和表达方式。
- 商务标与技术方案可直接导出为 Word `.docx` 文件。
- 支持 OpenAI 兼容接口、Anthropic 兼容接口及自定义中转地址和模型名称。
- 支持 DeepSeek、Qwen、Kimi、MiniMax、OpenAI、Anthropic 等模型服务，API Key 由每位用户自行配置。
- 提供知识库、废标项检查、标书查重、模板管理和招标雷达等工作区能力。
- Windows 安装包和绿色 ZIP 版本通过 GitHub Releases 发布，客户端可联网检查更新。
- 支持在登录页本机重置管理员密码；重置只更新管理员密码并注销该管理员旧会话，不删除任何业务数据。

## 系统要求

- Windows 10 或 Windows 11，64 位系统
- 建议至少 8 GB 内存
- 使用 AI 功能时需要可访问所配置模型服务的网络环境

## 下载与更新

正式版本在本仓库的 **Releases** 页面发布：

`https://github.com/kcylp/SmartBid/releases`

发布资产包括：

- `CITICHIC-Bid-<version>-win-x64.exe`：Windows 安装版
- `CITICHIC-Bid-<version>-win-x64.zip`：Windows 绿色版
- `latest.yml` 与 `.blockmap`：客户端自动更新元数据

客户端不会内置任何个人 API Key。首次使用时，请在“设置 -> AI 模型”中添加自己的服务地址、密钥和模型。

## 本地开发

```powershell
git clone https://github.com/kcylp/SmartBid.git
cd SmartBid\client
npm ci
npm run dev
```

生产构建：

```powershell
cd client
npm run build
npm run verify:no-private-ai-config
npm run verify:branding
npm run dist:win
```

构建产物位于 `client/release/`。

## 发布新版本

1. 更新 `client/package.json` 中的版本号。
2. 完成构建、测试、品牌检查和隐私检查。
3. 提交并推送源码。
4. 创建并推送 `v*` 标签，例如 `vX.Y.Z`。
5. GitHub Actions 自动构建 Windows EXE/ZIP，并上传 Release 更新元数据。

不要把 API Key、用户配置、招投标原始文件、客户资料或内部文档提交到仓库。

## 许可证与致谢

本项目依据 [GNU Affero General Public License v3.0](LICENSE) 发布，版权与维护信息见 [NOTICE](NOTICE)。

特别致敬原项目开发者对开源标书工具所做的工作。

## OCR / Document Parsing

- Document-to-Markdown supports smart PDF parsing: selectable-text pages are parsed locally, while scanned pages can be routed to OCR on demand.
- OCR endpoints are configured separately under Settings -> Document Parsing, including service URL, API key, protocol, active vision model, and parse mode.
- The desktop client does not bundle private OCR credentials; OCR API keys remain independent from text-model credentials and must be supplied by each user.
