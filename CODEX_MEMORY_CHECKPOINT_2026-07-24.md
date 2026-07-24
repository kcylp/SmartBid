# Codex 下班交接记忆：中信重工开诚智能投标专用

保存时间：2026-07-24

继续工作时先读本文件，再读 `CODEX_V2_ENTERPRISE_HANDOFF.md`。

## 正确项目

- 根目录：`C:\Users\lenovo\Documents\Codex\2026-07-17\ni-ha\work\CITICHIC-Bid-Client`
- 客户端：`C:\Users\lenovo\Documents\Codex\2026-07-17\ni-ha\work\CITICHIC-Bid-Client\client`
- 正确仓库：`https://github.com/kcylp/CITICHIC-Bid-Client`
- 不得把 `cc-switch-src`、`FB208/OpenBidKit_Yibiao` 或 `OpenBidKit_Yibiao` 当成本项目。

## 产品约束

- 产品名：中信重工开诚智能投标专用
- 公司：中信重工开诚智能装备有限公司
- 部门：自动化技术部
- 开发者标识：`kcylp`，不显示“殷力鹏”作为作者。
- 界面仅保留“致敬原开源开发者”；`LICENSE` 和 `NOTICE` 等法定归属不得删除。
- 只做 Windows 10/11 x64，不做 macOS。
- 不得内置用户 API Key、CC Switch 配置、本机凭据、客户资料、招标文件或历史标书。
- API 配置体验目标接近 CCSwitch：自定义中转地址、密钥、模型列表和模型选择，支持 OpenAI 兼容接口，并考虑 DeepSeek、Qwen、Kimi、MiniMax、Anthropic。

## 当前基线

- 当前版本：`v1.0.2`
- 当前提交：`9e41556 release: v1.0.2 Word export and project isolation`
- 现有产物：`client/release/CITICHIC-Bid-1.0.2-win-x64.exe`、同名 ZIP、blockmap、`latest.yml` 和 `win-unpacked/`。
- 本轮末尾只新增/完善 V2 审核交接文档，没有重新打包。

## 重要文档

- `CODEX_V2_ENTERPRISE_HANDOFF.md`：最新主交接文档，给 Claude Code / 外部审核使用。
- `CODEX_COMMERCIAL_UI_AUDIT_REPORT.md`：商业软件 UI 审核。
- `CODEX_AUDIT_REPORT.md`：早期代码审核。
- `CLAUDE_CODE_REVIEW_HANDOFF.md`：历史文件，部分结论已过时。

之前提到的 `CODEX_ARCHITECTURE_AND_V2_PLAN.md` 实际不存在；正确的新文档是 `CODEX_V2_ENTERPRISE_HANDOFF.md`。

## V2 核心诉求

1. 投标项目总控台：招标文件、截止时间、负责人、完成度、风险、待补资料、生成版本和导出记录。
2. 需求追溯与智能评标闭环：逐条技术/商务要求绑定章节、证明材料、资质和响应状态，识别遗漏、弱响应及无证据项。
3. 企业资质与案例资产库：证书、专利、报告、人员证书和案例结构化，到期提醒并按项目推荐。
4. 有出处的 AI 问答与逐段改写：显示招标文件页码、资质和历史模板来源，支持接受、改写、锁定、退回。

功能底线：

- 标书和技术方案必须导出 Word，不能只给 Markdown。
- 可以上传历史项目标书作为模板，读取新项目要求，复用并改写成适配新项目的商务和技术内容。
- AI 内容需可追溯、有证据来源，适合真实企业投标。

## 下次继续顺序

1. 先完整核对 `CODEX_V2_ENTERPRISE_HANDOFF.md`。
2. 检查 `git status --short`；当前该交接文档和本记忆文件均可能尚未跟踪。
3. 用户若要求继续给 Claude Code 审核，先完善交接材料，不直接大改源码。
4. 用户若确认开始实现，按数据模型/SQLite 迁移、service、IPC、preload、类型、前端、Word 导出、测试、打包逐层推进。
5. 实现前先回归现有 Word 导出、项目隔离、API 配置、招标雷达、管理员密码重置和自动更新，避免破坏 v1.0.2。

## Git 与隐私

- 不删除或覆盖现有未跟踪文档。
- 是否推送 GitHub 以用户下一次最新明确指令为准。
- 不提交个人 API Key、收款码原图、公司私密材料、客户文档、招标原文或历史标书。

一句话：正确项目是 `CITICHIC-Bid-Client`。下次先读最新交接文档，再确认是继续审核还是正式实施 V2。