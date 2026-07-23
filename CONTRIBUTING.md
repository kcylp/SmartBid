# 贡献指南

欢迎通过 Issue 和 Pull Request 改进中信重工开诚智能投标专用。

## 提交问题

请说明操作系统、软件版本、复现步骤、实际结果和期望结果。截图和日志必须先移除 API Key、客户资料及招投标敏感信息。

## 本地开发

```powershell
git clone https://github.com/kcylp/CITICHIC-Bid-Client.git
cd CITICHIC-Bid-Client\client
npm ci
npm run dev
```

提交前至少运行：

```powershell
npm run verify:no-private-ai-config
npm run verify:branding
npm run build
```

涉及 Electron Main、IPC、Word 导出、自动更新或数据存储的修改，还应运行对应的 Node 测试和原生依赖冒烟测试。

## 提交要求

- 保持修改范围清晰，不提交无关生成文件。
- 不提交 API Key、Token、用户配置、客户资料或内部文档。
- 用户可见文案使用简体中文，并保持现有产品品牌一致。
- 新增行为应包含与风险相匹配的测试或验证说明。

参与贡献即表示同意按照本项目的 AGPL-3.0 许可证发布贡献内容。
