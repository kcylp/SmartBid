# EXEC-C · 后端领域服务 Agent

> 角色：Electron 主进程/服务层工程师 | 里程碑：M2/M3/M4/M5 | 上游：`01_DEV_SPEC.md` §5/§6/§8/§10 + handoff §11/§12/§14 | 分支：`feat/v2-domain-services`
> 依赖：EXEC-B 的 schema 22 先合入

## 目标

落地 14 个新服务 + 4 个 IPC bridge 域，形成"项目→文档→条款→绑定→版本→AI→审阅→快照"领域层。

## 任务清单（按依赖序）

### C1 IPC 类型基建（M0 尾）
- 修 P0-2：`ipc.ts` 的 `TaskEvent.task: unknown` → `BackgroundTask` 判别联合（枚举全部真实任务 kind）。
- 修 P1-3：channel 名抽为 `src/shared/ipc/channels.ts` 常量，preload 与 `ipc/index.cjs` 共同引用。
- IPC 入参 schema 校验中间件（路径/URL/大小/枚举白名单）。

### C2 项目域（M2）
- `projectDomainService.cjs`：bid_projects CRUD、阶段流转（字典校验）、归档；**唯一写入方**。
- `projectLockService.cjs`（P0-4）：内存级 project 写锁，`acquire(projectId, module)` 冲突时返回持锁模块名给 UI 提示。
- `projectAggregationService.cjs`：只读聚合旧 JSON 工作区 + technicalPlanStore + 雷达 + 导出记录 → dashboard payload；**对旧 JSON 绝不写**。
- IPC 域 `window.citichic.projects`（9 通道，handoff §12），全 payload 带 project_id。
- `projects:import-from-tender-radar`：从公告建项目，保留 source_announcement_id + 原始链接。

### C3 文档与定位（M3）
- `projectDocumentService.cjs`：导入（复用现有解析管线）、`project+role+sha256` 去重、生成 `project_document_chunks`、构造 SourceLocator。
- `sourceLocatorService.cjs`：五型 locator 解析/格式化；非 PDF 绝不产出页码。
- locator 只能由本服务生成，导出与 AI 层只读。

### C4 条款抽取与追溯（M3）
- `requirementExtractionTask.cjs`：规则识别（目录/表格/编号/"必须|不得|★|▲"类关键词）→ AI 分类去重层级化 → 每条含 original_text + locator + extraction_run_id；后台任务事件带 project_id/task_id。
- `requirementTraceabilityService.cjs`：确认/合并/拆分/不适用；绑定 CRUD（requirement_bindings）；response_status 只接受用户操作或确定性规则变更，AI 无写权限。
- `reviewOrchestrator.cjs`：整合条款覆盖检查 + 现有废标检查 + AI 评标 → review_runs/review_findings；重跑保留历史 run。
- IPC 域 `requirements`（10 通道）。

### C5 企业资产（M4）
- `enterpriseAssetService.cjs`：资产/版本（version 不可覆盖）/事实 CRUD；**status 规则重算**（P0-10）：启动时 + 每 24h 定时按 valid_until 算 expiring(30d)/expired，任何 API 不接受直接写这两个值。
- `assetMatchingService.cjs`：确定性过滤（expired/restricted/不适用先出局）→ AI 排序+理由 → 用户接受写 asset_project_matches + binding。
- IPC 域 `assets`（8 通道）。

### C6 版本、AI 与审阅（M5）
- `documentVersionService.cjs`：document_versions/sections；章节状态机 draft→proposed→accepted→locked（SPEC §8.4）；非法迁移抛错；unlock 需操作者记录。
- `groundedAiService.cjs`：
  - 检索白名单 builder 内部拼装上下文（current-project + 允许资产 + reference-only 结构层），**拒绝调用方传 chunk**（V2-3）。
  - AI 引用只准输出 `{ chunkId }`，服务反查填 ai_citations（P0-9）。
  - locked 章节硬拒绝写入；所有操作落 ai_operations（模型/端点/prompt/输入输出 hash/决策状态）。
  - restricted 资产外发前抛需确认信号。
- IPC 域 `reviewWorkbench`（11 通道）。

### C7 配置与设置修复（随做）
- P0-3：删 `configStore.cjs` jinlong 占位 base_url（改空+UI 引导）。
- 商业审计 P1-1：新增 `settings:test-endpoint-ephemeral`，测试配置内存态直连不落盘不动当前端点。
- P0-13：per-provider 默认 context limit 写入 provider presets。
- P0-12：清理 longcat 孤儿配置（连同前端，与 EXEC-D 协同）。

## 禁止

- 把新逻辑塞进 `sqliteDatabase.cjs`/`exportService.cjs`。
- AI 直接改 response_status/completion/asset.status/locked 章节。
- 对旧 bidWritingWorkspace JSON 执行任何写操作。

## 验收

每服务带单元测试（含状态机非法迁移、锁冲突、去重、status 重算、白名单拒绝外部 chunk）；`node --check` 全过；四 bridge 域在 ipc.ts/preload/ipc 注册/服务四层一致；跨项目事件隔离测试通过。
