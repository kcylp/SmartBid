# Claude Code / 外部审核交接：当前代码、现有架构与 v2.0.0 企业级改造方案

更新时间：2026-07-24

这份文件是给 Claude Code、外部审核代理和竞品分析人员看的统一入口。它只记录当前 `v1.0.2` 代码事实和下一步 `v2.0.0` 的落地方案。本次只新增这份审核交接文档，没有改产品实现、没有重新打包、没有推送 GitHub。

## 1. 正确项目与审核基线

- 项目根目录：`C:\Users\lenovo\Documents\Codex\2026-07-17\ni-ha\work\CITICHIC-Bid-Client`
- 客户端源码：`C:\Users\lenovo\Documents\Codex\2026-07-17\ni-ha\work\CITICHIC-Bid-Client\client`
- GitHub 仓库：`https://github.com/kcylp/CITICHIC-Bid-Client`
- 当前分支：`main`
- 当前提交：`9e41556 release: v1.0.2 Word export and project isolation`
- 当前标签：`v1.0.2`
- 当前版本：`client/package.json = 1.0.2`

严禁把 `cc-switch-src`、`FB208/OpenBidKit_Yibiao` 或任何旧仓库当成本项目源码。后续更新源只能指向 `kcylp/CITICHIC-Bid-Client`。

本机已有 `v1.0.2` 发行资产：

- `client/release/CITICHIC-Bid-1.0.2-win-x64.exe`
- `client/release/CITICHIC-Bid-1.0.2-win-x64.zip`
- `client/release/CITICHIC-Bid-1.0.2-win-x64.exe.blockmap`
- `client/release/latest.yml`
- `client/release/win-unpacked/`

旧文件 `CLAUDE_CODE_REVIEW_HANDOFF.md` 是 2026-07-19 的历史审计，里面“不是 Git 仓库”“商务标和投标机会是纯 Demo”“暂不打包”等结论已经部分过时。审核时必须以当前 Git 提交和源码为准。

## 2. 产品与商业约束

- 产品名：中信重工开诚智能投标专用
- 公司全称：中信重工开诚智能装备有限公司
- 部门：自动化技术部
- 开发者标识：`kcylp`
- 不显示“殷力鹏”作为作者。
- 界面只保留“致敬原开源开发者”的简短致谢；`LICENSE`、`NOTICE` 和法律要求的开源归属不得删除。
- 目标平台：Windows 10/11 x64，不做 macOS。
- 不得内置个人 API Key、CC Switch 配置、本机凭据、客户资料、招标文件或历史标书。
- 其他用户必须在本机自行配置 API 地址、密钥和模型。
- 未来作为商业软件销售前必须单独做许可证合规审查。当前仓库是 AGPL-3.0，收费不等于违规，但分发修改版和网络交互场景可能触发源代码提供义务。改名、换 Logo、改作者标识不能消除许可证义务。

## 3. 当前 v1.0.2 架构

```text
React + TypeScript Renderer
        |
        | window.citichic typed bridge
        v
Electron preload.cjs
        |
        | ipcRenderer.invoke / events
        v
electron/ipc/*.cjs
        |
        v
electron/services/*.cjs
        |
        +-- SQLite workspace database
        +-- JSON workspace/config files
        +-- local parsed Markdown/assets
        +-- user configured AI HTTP APIs
        +-- isolated OpenCode runtime/tools
        +-- GitHub Releases updater
```

关键入口：

- Renderer：`client/src/main.tsx`
- App Provider：`client/src/app/AppProviders.tsx`
- App Shell：`client/src/app/App.tsx`
- 路由：`client/src/app/AppRouter.tsx`
- 菜单：`client/src/app/menuConfig.ts`
- Electron Main：`client/electron/main.cjs`
- Preload：`client/electron/preload.cjs`
- IPC 注册：`client/electron/ipc/index.cjs`
- IPC 类型：`client/src/shared/types/ipc.ts`

Renderer 不应直接访问 Node、`fs`、`path` 或 `ipcRenderer`。新增能力必须同步 service、IPC、preload 和 `ipc.ts`，通过 `window.citichic` 暴露。

当前前端功能目录：`technical-plan`、`business-bid`、`bid-writing`、`bid-opportunity`、`knowledge-base`、`image-knowledge-base`、`duplicate-check`、`rejection-check`、`ai-evaluation`、`export-format`、`settings`、`platform`、`developer`。

新增正式菜单必须同步修改：

- `client/src/shared/types/navigation.ts`
- `client/src/app/menuConfig.ts`
- `client/src/app/AppRouter.tsx`
- 如需要全局工具条，再改 `client/src/app/toolbarConfig.tsx`

## 4. 当前数据存储

### 4.1 SQLite

- 入口：`client/electron/services/sqliteDatabase.cjs`
- 当前 `schemaVersion = 21`
- 当前可提取到 51 张表。

主要表组：

- 技术方案：`technical_plan_meta`、`technical_plan_tasks`、`technical_plan_bid_items`、`technical_plan_reference_docs`、`technical_plan_outline_nodes`、`technical_plan_content_sections`、`technical_plan_content_plans`、`technical_plan_global_fact_groups`
- 知识库：`knowledge_folders`、`knowledge_documents`、`knowledge_blocks`、`knowledge_items`、匹配批次与报告表
- 查重：`duplicate_check_*`
- 废标检查：`rejection_check_*`
- 导出模板：`export_templates`
- 图片库：`image_library_items`
- AI 评标：`ai_evaluation_meta`
- 本机多租户/用户：`mt_companies`、`mt_departments`、`mt_users`、`mt_sessions`、`mt_entitlements`、`mt_brand_configs`、`platform_admins`

技术方案表已经使用 `project_id` 隔离。其他模块不都拥有统一项目外键。当前系统缺少跨模块权威项目主表。

招标雷达由 `client/electron/services/tenderRadar/store.cjs` 管理自己的公告、关键词和采集日志表，审核时不能只看 `sqliteDatabase.cjs`。

### 4.2 JSON 工作区

- 服务：`client/electron/services/bidWritingWorkspace.cjs`
- 当前 `SCHEMA_VERSION = 2`
- 支持 `technical`、`business` 两类工作区。
- 保存项目列表、活动项目、资料、长期指令、分析、对话、草稿和导出历史。
- 旧全局工作区迁移到 `legacy-project`，默认新项目为 `default-project`。

v2.0.0 不得删除或覆盖该 JSON 文件。新架构先登记和适配，确认迁移可靠后再决定是否转为只读兼容层。

### 4.3 配置和密钥

- 配置服务：`client/electron/services/configStore.cjs`
- 配置文件：Electron `userData/user_config.json`
- 隐私检查：`client/scripts/verify-no-private-ai-config.cjs`

API Key 由用户输入并存于本机配置，不应写入源码、测试、构建证明、发行包或 Renderer `localStorage`。

## 5. 当前真实能力边界

| 模块 | 当前状态 | 审核结论 |
| --- | --- | --- |
| 商务标书写作 | 基础可用 | 可上传当前资料、历史标书/模板，保存提示词、对话、草稿并导出 DOCX；缺少条款级追溯和章节版本审阅。 |
| 正式技术方案 | 当前最完整 | 已有导入、分析、目录、章节生成、编辑、项目隔离和 DOCX 导出；缺少统一总控台和有出处审阅。 |
| Word 导出 | 已有正式能力 | 可编辑 DOCX、原子写入、OOXML 校验、SHA-256、历史事实预检；v2 需增加冻结快照和审阅版。 |
| 多模型配置 | 基础可用 | 支持多端点、多模型、OpenAI Chat、OpenAI Responses、Anthropic Messages、自定义中转；需做重启和 Anthropic 兼容实测。 |
| 招标雷达 | 已接入但必须实测 | 前端已调用 IPC，三个国家级源默认启用；官方接口易变，必须真实测试连接、扫描和原始链接。 |
| AI 评标 | 薄实现 | 不能替代条款矩阵、证据绑定、遗漏闭环和可审计评分。 |
| 废标检查 | 专项可用 | 可作为 review finding 的输入，不应单独承担全项目需求追溯。 |
| 知识库/图片库 | 基础资料库 | 尚未形成结构化企业资质、版本、到期日、事实和项目推荐。 |
| 登录与管理员重置 | 已实现 | 本机重置管理员密码并保留业务数据，需继续回归会话失效边界。 |
| 自动更新 | 基础链路已实现 | 指向 `kcylp/CITICHIC-Bid-Client`；商业发布仍缺代码签名。 |

## 6. 当前关键缺口

1. 没有统一 `bid_projects` 项目主数据。商务工作区、技术方案、检查模块、招标雷达和导出记录仍是各自聚合。
2. 没有条款级需求追溯。系统不能稳定回答“哪条要求、哪章响应、哪份证据支撑、是否过期、是否进入最终导出”。
3. 知识库不是企业资产库。缺少证书、专利、检测报告、人员证书、项目案例的结构化元数据和有效期治理。
4. AI 内容没有完整出处链。当前没有统一保存模型、端点、提示词、资料版本、引用片段、输出差异、接受/拒绝/锁定和操作者。
5. Word 导出没有不可变文档快照。当前导出使用调用时 payload，v2 必须先冻结版本再生成 Word。
6. 招标雷达仍有外部接口风险。代码存在不等于官方源稳定可用，必须运行时复验。
7. 文档约束不一致。`AGENTS.md` 要求读取 `client/开发说明.md`，但该文件当前不存在，应补充或修正。

## 7. v2.0.0 总体目标

版本定义建议：`v2.0.0 企业级投标工作台`。

用户要求一个大版本完成四个模块：

1. 投标项目总控台
2. 需求追溯与智能评标闭环
3. 企业资质与案例资产库
4. 有出处的 AI 问答、改写与章节审阅

对外只发布完整大版本。内部开发仍按可验证的垂直切片推进。全量迁移、回归、Word 和 UI 验收完成前，`v1.0.2` 保持稳定，不覆盖现有正式产物。

## 8. v2.0.0 目标架构

```text
Project Control Center
        |
        v
ProjectDomainService + ProjectAggregationService
        |
        +-- Legacy bidWritingWorkspace adapter
        +-- TechnicalPlanStore adapter
        +-- TenderRadar adapter
        +-- RejectionCheck / AI Evaluation adapters
        +-- Export history adapter
        |
        v
Unified project domain tables
        |
        +-- project documents + source locators
        +-- tender requirements + bindings
        +-- enterprise assets + versions + facts
        +-- document/section snapshots
        +-- AI operations + citations + decisions
        +-- review findings + export snapshots
```

设计原则：

- 新增统一领域层，不重写整个客户端。
- 旧数据原位保留，通过适配器聚合。
- 所有新表、后台任务、AI 请求、事件和导出必须携带 `project_id`。
- 所有迁移先备份、事务执行、失败回滚。
- AI 只提出内容提案，不直接覆盖已确认正文。
- 完成度使用确定性规则计算，AI 只解释结果。
- 历史标书只借鉴结构、写法和通用方法，不能继承旧项目事实。
- 正式交付始终是可编辑 `.docx`。

## 9. 新增数据模型

下一次数据库迁移建议从 `schemaVersion 21` 升到 `22`。迁移只能新增表、索引和兼容字段，不删除旧表。

### 9.1 `bid_projects`

权威项目主表。

- `project_id TEXT PRIMARY KEY`
- `project_code TEXT`
- `project_name TEXT NOT NULL`
- `tender_number TEXT`
- `customer_name TEXT`
- `owner_user_id TEXT`
- `deadline_at TEXT`
- `stage TEXT NOT NULL`：`discovery|decision|preparing|review|submitted|won|lost|archived`
- `bid_decision TEXT NOT NULL`：`undecided|go|no-go|conditional`
- `progress_percent INTEGER NOT NULL DEFAULT 0`
- `risk_level TEXT NOT NULL DEFAULT 'unknown'`
- `source_kind TEXT`：`manual|tender-radar|legacy`
- `source_announcement_id TEXT`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`
- `archived_at TEXT`

索引：`deadline_at`、`stage`、`owner_user_id`、`risk_level`。`progress_percent` 限制在 0 到 100。

### 9.2 `project_documents`

统一登记招标文件、技术协议、当前模板、历史标书、公司资料和补充资料。

- `document_id TEXT PRIMARY KEY`
- `project_id TEXT NOT NULL`
- `document_role TEXT NOT NULL`
- `source_scope TEXT NOT NULL`：`current-project|reference-only|enterprise-asset`
- `file_name TEXT NOT NULL`
- `original_path TEXT`
- `stored_path TEXT`
- `mime_type TEXT`
- `sha256 TEXT NOT NULL`
- `parser_provider TEXT`
- `parse_status TEXT NOT NULL`
- `markdown_path TEXT`
- `content_chars INTEGER NOT NULL DEFAULT 0`
- `locator_kind TEXT NOT NULL`：`pdf|docx|xlsx|text|unknown`
- `locator_manifest_json TEXT NOT NULL DEFAULT '{}'`
- `imported_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

唯一约束：同一项目、角色、SHA-256 不重复导入。索引：`project_id`、`document_role`、`sha256`。

### 9.3 `project_document_chunks`

保存可引用文本块和位置。

- `chunk_id TEXT PRIMARY KEY`
- `document_id TEXT NOT NULL`
- `project_id TEXT NOT NULL`
- `sequence_no INTEGER NOT NULL`
- `heading_path TEXT`
- `content TEXT NOT NULL`
- `content_hash TEXT NOT NULL`
- `locator_json TEXT NOT NULL`
- `token_estimate INTEGER NOT NULL DEFAULT 0`

唯一约束：`document_id + sequence_no`。索引：`project_id`、`document_id`、`content_hash`。

### 9.4 `tender_requirements`

每一条技术、商务、资格、评分和废标要求都是独立记录。

- `requirement_id TEXT PRIMARY KEY`
- `project_id TEXT NOT NULL`
- `parent_requirement_id TEXT`
- `requirement_code TEXT`
- `category TEXT NOT NULL`：`technical|commercial|qualification|scoring|rejection|delivery|other`
- `title TEXT NOT NULL`
- `original_text TEXT NOT NULL`
- `normalized_text TEXT NOT NULL`
- `mandatory_level TEXT NOT NULL`：`mandatory|scored|informational`
- `score_value REAL`
- `response_status TEXT NOT NULL`：`unreviewed|planned|drafted|supported|weak|missing|not-applicable`
- `risk_level TEXT NOT NULL`
- `source_document_id TEXT NOT NULL`
- `source_locator_json TEXT NOT NULL`
- `extraction_run_id TEXT NOT NULL`
- `human_confirmed INTEGER NOT NULL DEFAULT 0`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

索引：`project_id + category`、`project_id + mandatory_level + response_status`、`source_document_id`。

### 9.5 `requirement_bindings`

连接条款、标书章节和证据。

- `binding_id TEXT PRIMARY KEY`
- `project_id TEXT NOT NULL`
- `requirement_id TEXT NOT NULL`
- `binding_type TEXT NOT NULL`：`section|document|asset|fact`
- `target_id TEXT NOT NULL`
- `coverage_status TEXT NOT NULL`：`planned|partial|covered|rejected`
- `evidence_note TEXT`
- `created_by TEXT`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

唯一约束：`requirement_id + binding_type + target_id`。索引：`project_id`、`requirement_id`、`target_id`。

### 9.6 `enterprise_assets`

企业资质、人员证书、专利、检测报告、产品资料和项目案例的主记录。

- `asset_id TEXT PRIMARY KEY`
- `asset_type TEXT NOT NULL`：`qualification|certificate|patent|test-report|personnel|product|case|contract|acceptance|other`
- `asset_name TEXT NOT NULL`
- `asset_code TEXT`
- `owner_company TEXT NOT NULL`
- `status TEXT NOT NULL`：`active|expiring|expired|restricted|archived`
- `valid_from TEXT`
- `valid_until TEXT`
- `confidentiality TEXT NOT NULL`：`public|internal|restricted`
- `usage_scope TEXT`
- `tags_json TEXT NOT NULL DEFAULT '[]'`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

索引：`asset_type`、`status`、`valid_until`、`asset_code`。

### 9.7 `enterprise_asset_versions`

- `asset_version_id TEXT PRIMARY KEY`
- `asset_id TEXT NOT NULL`
- `version_no INTEGER NOT NULL`
- `document_id TEXT`
- `file_name TEXT`
- `stored_path TEXT`
- `sha256 TEXT NOT NULL`
- `effective_at TEXT`
- `expires_at TEXT`
- `approved_by TEXT`
- `approved_at TEXT`
- `created_at TEXT NOT NULL`

唯一约束：`asset_id + version_no`。历史版本不可覆盖。

### 9.8 `enterprise_asset_facts`

保存可被 AI 引用的经过确认的企业事实。

- `fact_id TEXT PRIMARY KEY`
- `asset_id TEXT NOT NULL`
- `asset_version_id TEXT`
- `fact_key TEXT NOT NULL`
- `fact_value TEXT NOT NULL`
- `unit TEXT`
- `source_locator_json TEXT NOT NULL`
- `human_confirmed INTEGER NOT NULL DEFAULT 0`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

### 9.9 `asset_project_matches`

- `match_id TEXT PRIMARY KEY`
- `project_id TEXT NOT NULL`
- `requirement_id TEXT`
- `asset_id TEXT NOT NULL`
- `match_score REAL NOT NULL`
- `match_reason TEXT NOT NULL`
- `eligibility_status TEXT NOT NULL`：`eligible|expired|restricted|uncertain`
- `accepted INTEGER NOT NULL DEFAULT 0`
- `created_at TEXT NOT NULL`

索引：`project_id + requirement_id`、`asset_id`、`eligibility_status`。

### 9.10 `document_versions` 与 `document_sections`

`document_versions`：

- `version_id TEXT PRIMARY KEY`
- `project_id TEXT NOT NULL`
- `document_kind TEXT NOT NULL`：`business|technical`
- `version_no INTEGER NOT NULL`
- `status TEXT NOT NULL`：`draft|review|approved|frozen|exported`
- `base_version_id TEXT`
- `created_by TEXT`
- `created_at TEXT NOT NULL`
- `frozen_at TEXT`
- `content_hash TEXT NOT NULL`

`document_sections`：

- `section_id TEXT PRIMARY KEY`
- `version_id TEXT NOT NULL`
- `project_id TEXT NOT NULL`
- `parent_section_id TEXT`
- `section_key TEXT NOT NULL`
- `title TEXT NOT NULL`
- `order_index INTEGER NOT NULL`
- `content_markdown TEXT NOT NULL`
- `content_hash TEXT NOT NULL`
- `review_status TEXT NOT NULL`：`draft|proposed|accepted|locked|rejected`
- `locked_by TEXT`
- `locked_at TEXT`

唯一约束：`project_id + document_kind + version_no`，以及 `version_id + section_key`。

### 9.11 `ai_operations` 与 `ai_citations`

`ai_operations` 保存每次问答、生成、改写和评审：

- `operation_id TEXT PRIMARY KEY`
- `project_id TEXT NOT NULL`
- `operation_type TEXT NOT NULL`
- `target_section_id TEXT`
- `provider TEXT NOT NULL`
- `protocol TEXT NOT NULL`
- `endpoint_id TEXT`
- `model_name TEXT NOT NULL`
- `prompt_template_id TEXT`
- `prompt_text TEXT NOT NULL`
- `input_snapshot_hash TEXT NOT NULL`
- `output_text TEXT NOT NULL`
- `output_hash TEXT NOT NULL`
- `decision_status TEXT NOT NULL`：`pending|accepted|rejected|superseded`
- `created_by TEXT`
- `created_at TEXT NOT NULL`
- `decided_at TEXT`

`ai_citations`：

- `citation_id TEXT PRIMARY KEY`
- `operation_id TEXT NOT NULL`
- `project_id TEXT NOT NULL`
- `source_type TEXT NOT NULL`：`project-document|enterprise-asset|historical-reference|requirement`
- `source_id TEXT NOT NULL`
- `chunk_id TEXT`
- `locator_json TEXT NOT NULL`
- `quoted_text TEXT NOT NULL`
- `quoted_hash TEXT NOT NULL`
- `usage_kind TEXT NOT NULL`：`fact|requirement|structure|style|evidence`

### 9.12 `review_runs` 与 `review_findings`

`review_runs` 保存评标和完整性检查的一次运行。`review_findings` 保存阻断风险、严重风险和建议。

Finding 至少包含：`finding_id`、`review_run_id`、`project_id`、`requirement_id`、`section_id`、`finding_type`、`severity`、`message`、`evidence_json`、`status`、`resolution_note`、`resolved_by`、`created_at`、`resolved_at`。

`severity` 使用：`blocking|high|medium|low`。`status` 使用：`open|resolved|accepted-risk|false-positive`。

### 9.13 `export_snapshots` 与 `export_records`

`export_snapshots` 在 Word 生成前冻结完整内容：

- `snapshot_id TEXT PRIMARY KEY`
- `project_id TEXT NOT NULL`
- `document_version_id TEXT NOT NULL`
- `document_kind TEXT NOT NULL`
- `edition TEXT NOT NULL`：`formal|internal-review`
- `snapshot_json_path TEXT NOT NULL`
- `snapshot_hash TEXT NOT NULL`
- `blocking_finding_count INTEGER NOT NULL`
- `override_reason TEXT`
- `created_by TEXT`
- `created_at TEXT NOT NULL`

`export_records` 保存：输出路径、文件名、模板、Word 哈希、文件大小、OOXML 校验结果、快照 ID、导出时间和操作者。

## 10. 来源定位契约

新增统一 `SourceLocator`，不能给非 PDF 文件伪造页码。

```ts
type SourceLocator =
  | { kind: 'pdf'; page: number; block?: number; bbox?: [number, number, number, number] }
  | { kind: 'docx'; headingPath: string[]; paragraph: number; table?: number; row?: number; column?: number }
  | { kind: 'xlsx'; sheet: string; range: string }
  | { kind: 'text'; lineStart: number; lineEnd: number }
  | { kind: 'unknown'; note: string };
```

PDF 引用显示页码；DOCX 引用显示标题路径、段落或表格位置；Excel 显示工作表和单元格区域。AI 输出和审阅版 Word 必须引用真实 `SourceLocator`。

## 11. 新增服务与职责

建议在 `client/electron/services` 新增：

- `projectDomainService.cjs`：项目 CRUD、阶段、负责人、截止时间和投标决策。
- `projectAggregationService.cjs`：聚合旧 JSON 工作区、技术方案、检查、雷达和导出状态。
- `projectDocumentService.cjs`：统一导入、去重、版本和资料角色。
- `sourceLocatorService.cjs`：解析位置和引用格式。
- `requirementExtractionTask.cjs`：抽取、去重和层级化条款。
- `requirementTraceabilityService.cjs`：条款响应状态和绑定。
- `enterpriseAssetService.cjs`：企业资产、版本、到期日、权限和事实。
- `assetMatchingService.cjs`：按条款推荐资产，先做确定性过滤，再用 AI 排序和解释。
- `documentVersionService.cjs`：商务/技术文档版本和章节状态。
- `groundedAiService.cjs`：带引用的问答、生成、改写和差异提案。
- `reviewOrchestrator.cjs`：合并需求追溯、废标检查、AI 评标和证据检查。
- `documentSnapshotService.cjs`：冻结不可变导出版本。
- `wordExportOrchestrator.cjs`：预检、阻断、快照、调用现有 `exportService`、校验和记录。

不建议把这些职责继续塞进 `sqliteDatabase.cjs`、`exportService.cjs` 或 `TechnicalPlanHome.tsx`。大文件只保留底层能力和页面编排，新业务规则放在独立服务。

## 12. IPC、preload 与类型契约

建议新增四个 bridge 域：

- `window.citichic.projects`
- `window.citichic.requirements`
- `window.citichic.assets`
- `window.citichic.reviewWorkbench`

最低 IPC 能力：

### Projects

- `projects:list`
- `projects:get-dashboard`
- `projects:create`
- `projects:update`
- `projects:archive`
- `projects:set-active`
- `projects:import-from-tender-radar`
- `projects:list-documents`
- `projects:upload-documents`

### Requirements

- `requirements:extract`
- `requirements:list`
- `requirements:get`
- `requirements:update-status`
- `requirements:confirm`
- `requirements:bind`
- `requirements:unbind`
- `requirements:run-review`
- `requirements:list-findings`
- `requirements:resolve-finding`

### Assets

- `assets:list`
- `assets:create`
- `assets:update`
- `assets:add-version`
- `assets:archive`
- `assets:list-expiring`
- `assets:match-project`
- `assets:accept-match`

### Review workbench

- `review-workbench:get-document`
- `review-workbench:create-version`
- `review-workbench:save-section`
- `review-workbench:ask`
- `review-workbench:rewrite`
- `review-workbench:accept-proposal`
- `review-workbench:reject-proposal`
- `review-workbench:lock-section`
- `review-workbench:unlock-section`
- `review-workbench:list-citations`
- `review-workbench:export-word`

所有 payload 和事件必须包含 `project_id`。后台任务事件还要包含 `task_id`、`operation_id` 和目标版本，Renderer 收到其他项目的事件时必须丢弃。

## 13. 前端信息架构与 UI

### 13.1 投标项目总控台

新增 `client/src/features/project-control/`。

首屏是工作台，不做营销 Hero。页面采用高密度、安静、工业化的企业软件风格：

- 顶部：项目搜索、状态筛选、负责人筛选、新建项目。
- 左侧主区：项目表格或紧凑卡片列表。
- 右侧：选中项目的风险、截止时间、待补资料和最近活动。
- 每个项目显示：招标编号、客户、截止时间、负责人、阶段、投标决策、确定性完成度、强制条款风险、待补资料、资质到期、商务/技术版本和最近导出。

完成度由规则计算：资料完整度、条款确认率、强制条款覆盖率、章节完成率、证据覆盖率和导出预检状态。AI 不能直接修改分数。

### 13.2 需求追溯矩阵

新增 `client/src/features/requirements-matrix/`。

布局：

- 左侧：类别、强制性、状态、风险筛选。
- 中间：条款表格，支持定位原文。
- 右侧：当前条款的响应章节、证据、资质、评审意见和处理记录。

核心操作：确认抽取、合并/拆分、标记不适用、绑定章节、绑定证据、查看来源、解决 finding。

### 13.3 企业资产库

新增 `client/src/features/enterprise-assets/`。

布局：

- 左侧资产类型与标签。
- 中间资产列表，突出状态、有效期和适用范围。
- 右侧详情含版本、文件、结构化事实、使用限制和项目匹配记录。

过期、即将到期和受限资产必须有明确状态，不依赖颜色作为唯一提示。

### 13.4 有出处的审阅工作台

新增 `client/src/features/review-workbench/`，并与商务标、技术方案现有入口融合。

三栏布局：

- 左：章节树和条款覆盖状态。
- 中：正文编辑、AI 差异提案、接受/拒绝/锁定。
- 右：出处、证据、条款和对话。

AI 回复和生成内容显示引用来源。用户点击引用可以定位到 PDF 页、DOCX 段落或 Excel 单元格。AI 改写先展示 diff，只有用户接受后才进入当前版本。

### 13.5 视觉约束

- 使用公司 Logo 和现有品牌资产，不拼贴第三方模型商标作为主品牌。
- DeepSeek、Qwen、Kimi、MiniMax、OpenAI、Anthropic 等只在模型选择和状态区域出现。
- 主色采用公司品牌红、深灰、白和少量功能色；避免整页单一蓝紫渐变。
- 页面以清晰表格、分栏、状态标签、时间轴和工具条为主，不使用大面积装饰卡片。
- 所有长文本、编号、文件名和按钮必须在 Windows 常用缩放比例下不溢出。

## 14. 四个模块的完整业务流程

### 14.1 创建或导入项目

1. 用户手工创建项目，或从招标雷达公告创建项目。
2. `bid_projects` 生成权威 `project_id`。
3. 聚合服务用同一 ID 初始化商务工作区和技术方案。
4. 用户上传招标文件、技术协议和补充资料。
5. 系统保存原文件哈希、解析结果和 `SourceLocator`。

### 14.2 抽取需求和评标规则

1. 规则解析先识别目录、表格、编号和明确关键词。
2. AI 在结构化候选上做分类、去重和层级整理。
3. 每条条款保留原文和位置。
4. 用户确认、合并或拆分。
5. 强制条款、评分项和废标项进入追溯矩阵。

### 14.3 匹配企业资产

1. 先过滤过期、受限和不适用资产。
2. 按产品、行业、地区、资质类型和要求关键词进行确定性匹配。
3. AI 对候选排序并给出原因。
4. 用户接受后写入 `requirement_bindings`。

### 14.4 写作与审阅

1. 用户选择章节和目标条款。
2. 系统只检索当前项目资料、允许使用的企业资产和 `reference-only` 历史资料。
3. AI 输出内容提案和引用，不覆盖正文。
4. 用户接受、拒绝、再次改写或锁定。
5. 接受后的章节形成新版本，原版本保留。

### 14.5 智能评标闭环

1. 评审服务逐条检查要求是否有章节响应。
2. 检查章节是否有证据和可用资质。
3. 检查承诺、参数、日期、人员和证书是否互相冲突。
4. 合并现有废标检查和 AI 评标结果。
5. 生成 finding，用户逐条解决或接受风险。
6. 重新评审时保留历史运行和差异。

### 14.6 Word 导出

1. 运行确定性预检。
2. 未解决的强制条款默认阻止正式版导出。
3. 管理员可填写明确理由强制放行，操作写入审计。
4. 冻结 `document_version` 为不可变 `export_snapshot`。
5. `wordExportOrchestrator` 调用现有 `exportService`。
6. 校验 OOXML、计算 SHA-256、记录快照和输出。

输出两种 DOCX：

- 正式投标版：不显示内部提示词、AI 操作或内部出处标记，只保留用户批准的正文和正式附件。
- 内部审阅版：附条款响应矩阵、风险清单、证据索引和出处定位。

## 15. 兼容迁移与回滚

### 15.1 首次升级

1. 关闭后台任务并刷新当前存储。
2. 复制 SQLite、`bidWritingWorkspace` JSON、技术方案 JSON/资源目录和配置清单到带时间戳的备份目录。
3. 在单个 SQLite 事务中创建 schema 22 新表和索引。
4. 扫描旧项目 ID，只把元数据登记到 `bid_projects`。
5. 不移动、不删除旧工作区和原始文件。
6. 运行一致性检查后提交事务。
7. 迁移失败则回滚数据库并继续用 v1.0.2 数据。

### 15.2 旧项目登记规则

- 保留现有 `project_id`，不重新编号。
- `legacy-project` 显示为“历史工作区”，不自动混入当前项目。
- 无法判断截止时间、客户或负责人时保持为空，不让 AI 编造。
- 招标雷达创建的项目保留公告来源 ID 和原始链接。

### 15.3 双读策略

过渡期以 `bid_projects` 为项目索引，聚合服务从旧工作区读取正文和流程状态。新模块数据写入新表。只有当迁移测试证明所有旧项目可恢复时，才能把旧 JSON 改为只读或完整迁移。

## 16. 安全、隐私和数据边界

- 不提交 API Key、客户资料、招标文件、历史标书、证书扫描件和本机用户数据库。
- AI 调用前明确展示使用哪个端点和模型。
- 发送给模型的上下文按项目和资料权限筛选。
- `reference-only` 历史资料只允许结构、风格和通用方法用途。
- 企业资产的 `restricted` 记录不得自动发送给外部模型，除非用户明确批准。
- 审计日志保存模型名和端点 ID，不保存无需长期保留的明文 API Key。
- 本机管理员密码重置只更新密码哈希并使对应旧会话失效，不删除业务数据。

## 17. 实施顺序

虽然对外一次发布 v2.0.0，内部按以下顺序实施：

1. 补齐开发说明、数据备份和 schema 22 迁移测试。
2. 建立 `bid_projects`、项目适配器和总控台。
3. 建立统一项目文档、SourceLocator 和条款抽取。
4. 完成需求矩阵、绑定和 finding 闭环。
5. 完成企业资产、版本、事实、到期提醒和项目匹配。
6. 完成文档版本、AI 操作审计、引用和三栏审阅工作台。
7. 增加冻结快照和 Word 导出编排器。
8. 对所有旧模块做项目隔离回归和 UI 一致性优化。
9. 完成 Windows 10/11 x64 安装版、绿色版、自动更新和升级回滚验收。

每一步都必须在当前 `main` 的独立分支或 worktree 中开发，保持写入范围清楚。完成全量验收前不得替换 v1.0.2 Release。

## 18. 测试与验收标准

### 18.1 数据与迁移

- v1.0.2 有数据升级到 schema 22 后，所有项目、草稿、资料、技术章节、模板和导出记录仍可访问。
- 迁移重复执行不产生重复项目或重复资料。
- 迁移中断可回滚。
- 项目 A 的任务、事件、资料、引用和导出不能出现在项目 B。

### 18.2 条款与资产

- 每条抽取要求可回到原文件准确位置。
- 强制要求状态由用户确认或确定性规则改变，AI 不得静默改状态。
- 过期或受限资产不会被自动推荐为可直接使用。
- 同一资产的新版本不覆盖历史版本。

### 18.3 AI

- OpenAI Chat、OpenAI Responses、Anthropic Messages 各完成一次真实兼容请求验收。
- 一个中转地址下可切换多个模型。
- 重启后活动端点、活动模型和协议保持一致。
- AI 输出保存引用，接受/拒绝/锁定均有审计记录。
- 旧项目名称、编号、金额、日期、人员、证书号和参数不能泄漏到新项目。

### 18.4 Word

- 商务标和技术方案均导出可编辑 `.docx`。
- 正式版不含内部 AI 提示、引用面板和风险说明。
- 审阅版含条款矩阵、finding 和证据索引。
- 导出内容与冻结快照哈希一致。
- OOXML 必要文件存在，Word/WPS 可打开，目录可更新，表格和图片不破坏文档。
- 未解决强制条款默认阻止正式导出。
- 管理员覆盖必须保存理由、操作者、时间和快照。

### 18.5 UI

- Windows 10/11、100%、125%、150% 缩放下无重叠和不可达按钮。
- 1366x768、1920x1080 和常见高分屏可完成核心流程。
- 每个异步操作有加载、成功、失败和可恢复状态。
- 项目总控台可在一屏看到截止时间、负责人、完成度、风险、待补资料和导出版本。

### 18.6 发布

- `cd client && npm ci`
- `cd client && npm run build`
- 所有 `.cjs` 文件通过 `node --check`
- 普通 Node 单元测试和 Electron 原生 SQLite 测试通过
- `cd client && npm run verify:no-private-ai-config`
- `cd client && npm run verify:branding`
- `cd client && npm audit` 记录结果
- 生成 Windows NSIS EXE 和 x64 ZIP
- `cd client && npm run verify:windows-release`
- 干净 Windows 10/11 虚拟机安装、绿色版启动、登录、配置模型、创建项目、导出 Word、检查更新

## 19. Claude Code 审核任务

Claude Code 应按以下顺序审核，不要直接修改或推送：

1. `cd C:\Users\lenovo\Documents\Codex\2026-07-17\ni-ha\work\CITICHIC-Bid-Client`
2. 读取 `AGENTS.md`、本文、`README.md`、`CHANGELOG.md`、`docs/superpowers/specs/2026-07-23-word-export-project-safety-design.md`。
3. 运行 `git status --short --branch`、`git log -5 --oneline --decorate`、`git remote -v`。
4. 核对本文列出的当前能力是否有 service、IPC、preload、类型、页面和测试证据。
5. 重点查找任何跨项目串写、旧项目事实泄漏、未冻结导出、虚假引用和受限资产外发风险。
6. 审查新增 schema 是否缺少外键、唯一约束、索引、迁移顺序和回滚。
7. 审查总控台完成度规则是否确定性、可解释且不会被 AI 随意修改。
8. 审查需求矩阵是否能从条款追到章节、证据、资质和最终导出快照。
9. 审查正式 Word 与内部审阅 Word 的边界。
10. 审查 API 配置是否达到多端点、多模型、OpenAI/Anthropic/自定义兼容体验，并确认无私有 Key。
11. 重新实测三个国家级招标源，不得只看适配器代码。
12. 给出按 P0/P1/P2 排序的审核结果、文件和行号、复现步骤、影响和建议。

Claude Code 应明确回答：

- 该 v2 架构能否在不破坏 v1.0.2 的前提下落地？
- 新表和旧工作区的权威数据边界是否清楚？
- 是否存在两个项目 ID 体系继续分裂的风险？
- SourceLocator 是否足以支持 PDF、DOCX 和 Excel 的真实引用？
- 条款、章节、证据和导出快照是否能形成闭环？
- 企业资产权限和到期逻辑是否足够商业使用？
- AI 差异提案和锁定机制是否会丢失用户修改？
- Word 导出是否仍能沿用现有成熟实现，而不是重新手写一套？
- 该版本是否存在无法一次性交付的隐藏依赖或不可控风险？

## 20. 明确禁止事项

- 不得修改或审核 `cc-switch-src` 作为本项目代码。
- 不得把规划表述为已实现。
- 不得删旧数据后“重新初始化”。
- 不得把用户 API Key 写入源码、默认配置、测试或安装包。
- 不得恢复 `OpenBidKit_Yibiao` 名称或旧 GitHub 更新源。
- 不得让 AI 直接覆盖已锁定章节。
- 不得给 DOCX、Excel 伪造 PDF 页码。
- 不得在未解决强制条款时无审计地导出正式版。
- 不得只生成 Markdown 作为最终标书交付。
- 不得在未完成迁移、回归和 Windows 验收时发布 v2.0.0。

## 21. 当前结论

`v1.0.2` 已经建立了可用的 Windows 桌面基础、多模型配置、项目隔离、商务/技术资料工作区和正式 DOCX 导出。它还不是完整的企业投标项目管理系统。

v2.0.0 应保留现有技术方案、Word 导出、模型协议和本地桌面发布链路，在其上新增统一项目领域、条款追溯、企业资产、引用审计和不可变导出快照。该路线比重写客户端风险低，也能把四个模块连接为一个真实业务闭环。
