# Claude Code 审核入口：中信重工开诚智能投标专用

请先确认当前打开的项目根目录是：

`C:\Users\lenovo\Documents\Codex\2026-07-17\ni-ha\work\CITICHIC-Bid-Client`

## 原始代码在哪里

- 完整 Git 仓库：当前目录
- 客户端完整源码：`client\`
- 前端入口：`client\src\main.tsx`
- 应用入口：`client\src\app\App.tsx`
- Electron 主进程：`client\electron\main.cjs`
- IPC：`client\electron\ipc\`
- 服务层：`client\electron\services\`
- GitHub 仓库：`https://github.com/kcylp/CITICHIC-Bid-Client`
- 当前审核基线：`v1.0.2` / commit `9e41556`

## 下一代架构在哪里

请完整阅读：

- `CODEX_ARCHITECTURE_AND_V2_PLAN.md`

它与下面这份真实原始交接文档内容一致：

- `CODEX_V2_ENTERPRISE_HANDOFF.md`

文档包含当前代码事实、现有架构、数据库与 IPC 边界、Word 导出要求、四个 V2 企业级模块、迁移策略、验收标准、风险和分阶段实施路线。

## 其他审核材料

- `CODEX_COMMERCIAL_UI_AUDIT_REPORT.md`
- `CODEX_AUDIT_REPORT.md`
- `CLAUDE_CODE_REVIEW_HANDOFF.md`（历史文档，部分结论已经过时）
- `CODEX_MEMORY_CHECKPOINT_2026-07-24.md`

## 审核提醒

不要打开或审核 `cc-switch-src`、`OpenBidKit_Yibiao`、`FB208/OpenBidKit_Yibiao`。它们不是当前投标软件源码。