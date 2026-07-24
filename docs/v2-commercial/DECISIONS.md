# DECISIONS · 裁决记录（Claude Code 复审）

> 用途：GPT-5.6 提出的 `[NEEDS-DECISION]` 在此裁决后生效，效力等同对应 EXEC 文档。按时间倒序追加。

## D-2026-07-24-01 · M0 开工前六项（GPT-5.6 提出，Claude Code 裁决：全部批准，含两条修正）

| # | 问题 | 裁决 |
| --- | --- | --- |
| 1 | 基线实际 3 个失败测试（非文档写的 1 个）：authService 日期写死 2026-07-23 ×1 + better-sqlite3 Node/Electron ABI 冲突 ×2 | **批准 ABI 切换脚本方案**，并要求：① 做成 npm scripts（如 `rebuild:node` / `rebuild:electron`，或 `pretest` 钩子自动切换）；② 每份门禁报告必须注明本轮 Node 测试与 Electron smoke 各自在哪个 ABI 状态下跑的。**修正**：authService 日期测试禁止只把日期改成今天——改为相对日期/注入时钟的写法，根治而不是续命。EXEC-H·H1 中"1 个失败测试"表述以本条为准更正为 3 个。 |
| 2 | `src/shared/ipc/channels.ts` 方案不可行（主进程 .cjs 不过 Vite，无法 require .ts） | **批准 JSON 单一真相源**：`client/shared/ipc-channels.json`；Renderer 用 TS 包装导出类型化常量，主进程/preload 直接 require；**必须附一致性测试**（断言 ipc/index.cjs 注册的与 preload 暴露的与 JSON 里的完全一致，多、漏、错拼都失败）。SPEC §6.2 与 EXEC-C·C1 以本条为准。 |
| 3 | AGENTS.md"层级互信不校验"与 SPEC"IPC 入参校验"冲突 | **SPEC 为准，采纳边界校验折中**：校验只发生在不可信数据进入处（用户输入、文件路径、URL、外部/AI 返回数据进 IPC 的边界）；service 间内部调用不重复校验。同步修正 AGENTS.md 该段表述。 |
| 4 | AGENTS.md 被 .gitignore；findings.md/task_plan.md 是巨大历史文件 | **批准**：AGENTS.md 移出 .gitignore 纳入版本管理；findings.md/task_plan.md 继续忽略；新建受控 `docs/v2-commercial/HISTORICAL_NOTES.md` 统一说明旧仓库名/旧审计只是历史记录。EXEC-H·H1 的 P0-17/P2-12/P2-13 按此执行。 |
| 5 | toolbarConfig.tsx 创建还是删引用 | **删除 AGENTS.md 中的引用，不创建空壳文件**（现有 FloatingToolbar 模式保留，不造第二套配置源）。P0-16 按此关闭。 |
| 6 | 分支：每 EXEC 一分支 vs 每里程碑一分支 | **批准里程碑分支**：M0 用 `codex/v2-m0-foundation` 一个分支（M0 各任务本就互相咬合）。M1 起同理 `codex/v2-m<N>-<主题>`。EXEC 文档里的 feature 分支名视为主题标签，不再单开分支。 |

裁决人：Claude Code（Fable 5）· 2026-07-24
生效：GPT-5.6 可据此从 H1 开始动工；完成 M0 交门禁报告，不得进入 M1。
