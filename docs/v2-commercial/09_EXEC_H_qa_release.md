# EXEC-H · 测试、文档与发布 Agent（QA/RelEng）

> 角色：质量与发布工程师 | 里程碑：M0 起贯穿全程，M6 收口 | 上游：`01_DEV_SPEC.md` §13/§14/§15/§16 + handoff §18 + 商业审计 §10 发布门禁 | 分支：随各 feature 分支验收 + `release/v2.0.0`

## 目标

每个里程碑出口门禁的执行者；v2.0.0 最终打包验收与发布材料。

## 任务清单

### H1 工程治理修复（M0）
- P0-15/P0-16：修 `AGENTS.md`——补写 `client/开发说明.md`（架构图+四件套同步规则+构建命令+本 v2 文档索引），引用改指向 `docs/v2-commercial/01_DEV_SPEC.md` 与 `00_COMMAND_GPT56.md`；`toolbarConfig.tsx` 创建或删引用（与 EXEC-D 对齐）。
- P0-17：统一仓库引用；`findings.md`/`task_plan.md` 旧名称加历史注释（P2-12/P2-13 顺修）。
- 锁文件治理：仓库以 `npm ci` 为准，处理 pnpm-lock 与 npm lock 并存问题（保留 package-lock.json，删或 gitignore pnpm-lock.yaml，重装 node_modules 修复 Electron 安装不完整导致的 1 个失败测试）。

### H2 里程碑门禁执行（M1-M6 每次合入前）
标准门禁命令序列：
```
cd client
npm ci
npm run build                # tsc + vite
Get-ChildItem electron -Recurse -Filter *.cjs | % { node --check $_.FullName }
node --test（Node 单测）+ npm run smoke:electron-native
npm run verify:no-private-ai-config
npm run verify:branding      # 新语义（EXEC-A 交付后）
npm audit（记录）
```
另加：全菜单自动巡检（每个可见入口非空、无白屏）、跨项目隔离回归、迁移三轮回归（涉库变更时）。

### H3 集成测试场景库（M3 起补齐）
1. 新建项目→上传招标文件→抽取条款→确认→绑定章节/证据→评审→解决 finding→冻结→导出正式版+审阅版→hash 核对。
2. 项目 A/B 双开：任务事件、资料、引用、导出互不串。
3. 旧 v1.0.2 数据升级：旧项目可见可用、legacy 工作区只读、幂等重迁移。
4. 三协议（OpenAI Chat/Responses/Anthropic）各一次真实请求 + 重启后端点/模型/协议保持。
5. 锁定章节 AI 拒写、restricted 资产外发需批准、旧项目事实不泄漏到新项目。

### H4 发布验收（M6）
- 打包 NSIS EXE + ZIP；`npm run verify:windows-release`。
- 干净 Win10 与 Win11 虚拟机各一轮：安装/绿色版启动→品牌向导→登录→配置模型→建项目→全流程→导出 Word→检查更新→卸载。
- 三分辨率×三缩放 UI 巡检截图归档；**外加 SPEC §17.4 每页排版一票否决清单（含 2560×1440、全屏/最大化布局铺满、无完整 API Key 字样断言）**。
- 商业审计 §10 发布门禁清单逐项打勾并留证据；任何一项无证据即不发布。
- 发布材料：CHANGELOG、发布清单（文件+hash）、升级说明、回滚说明。

### H5 文档收口
- README、CHANGELOG、`client/开发说明.md` 与实际能力一致；删除/标注过时文档；不得把规划表述为已实现。

## 验收（自身）

每里程碑门禁报告归档 `docs/v2-commercial/gate-reports/M<N>.md`（命令输出+结论+遗留项）；最终发布门禁清单全勾。
