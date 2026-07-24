# v2.0.0 商业化白标版 · 总开发文档（DEV SPEC）

> 版本：v1.0（2026-07-24）
> 作者：Claude Code（Fable 5）
> 上游输入：`CODEX_V2_ENTERPRISE_HANDOFF.md`（= `CODEX_ARCHITECTURE_AND_V2_PLAN.md`，SHA256 一致）、`CODEX_COMMERCIAL_UI_AUDIT_REPORT.md`、`CODEX_AUDIT_REPORT.md`、v1.0.2 五维深度审计（18 P0）
> 下游读者：GPT-5.6（Codex 执行）、各执行 Agent、后续维护者
> 配套文档：`00_COMMAND_GPT56.md`（指挥）+ `02~09_EXEC_*.md`（执行）

---

## 0. 最高优先级变更声明（覆盖旧约束）

用户 2026-07-24 最新指令，**优先级高于 `CODEX_V2_ENTERPRISE_HANDOFF.md` 第 2 节的产品约束**：

1. **去除"中信重工开诚"全部信息**：产品名、公司全称、部门、页脚、关于页、构建标识、导出文档封面/页眉页脚、代码注释、校验脚本中，不得再出现"中信重工""开诚""中信重工开诚智能装备有限公司""自动化技术部"。
2. **白标化**：软件可销售给任何公司。品牌（公司名、产品名、Logo、主色、页脚）全部走运行时品牌配置（现有 `brandService` + `mt_brand_configs`），出厂默认值为中性品牌。
3. **Word 导出是生死线**：标书和技术方案必须导出可编辑 `.docx` 并可下载/另存，不允许只输出 Markdown。
4. 其余 handoff 约束继续有效：不内置 API Key、不指向旧仓库 `OpenBidKit_Yibiao`、保留 LICENSE/NOTICE、只做 Windows 10/11 x64。

### 0.1 新产品标识（出厂默认，可被客户品牌配置覆盖）

| 项 | 值 |
| --- | --- |
| 中文产品名 | 智能投标工作台 |
| 英文产品名 / 代号 | SmartBid Workbench / `smartbid` |
| package.json name | `smartbid-client` |
| appId | `com.smartbid.workbench` |
| productName（构建） | `SmartBid` |
| artifactName | `SmartBid-${version}-win-x64.${ext}` |
| 默认页脚 | `Powered by SmartBid Workbench · 基于 AGPL-3.0 协议` |
| 默认主色 | `#1f2937`（中性深灰）+ 功能色；不再默认中信红 `#c8102e`（红色改为品牌配置项） |
| copyright | `Copyright © 2026 kcylp` |
| author / 开发者署名 | `kcylp`（package.json author、关于页开发者标识、Git 提交作者；不出现"殷力鹏"） |

> 决策点（用户后续确认，不阻塞开发）：GitHub 仓库是否从 `kcylp/CITICHIC-Bid-Client` 迁移/更名（如 `kcylp/SmartBid-Client`）。更名前自动更新源暂指向现仓库；更名后需同步 `package.json build.publish` 与 `updateService.cjs`。

---

## 1. 现状基线（审计事实，不重复展开）

- 基线：`v1.0.2` / commit `9e41556` / SQLite `schemaVersion=21`（51 表）/ 客户端源码 `client/`。
- 已具备：技术方案 6 步工作流 + 完整 Word 导出（exportService.cjs 2403 行：封面/目录/章节/Mermaid/表格/原子写入/OOXML 校验/SHA-256）、商务标基础工作流 + Word 导出（但无章节结构）、多模型配置（OpenAI Chat / OpenAI Responses / Anthropic Messages / 自定义中转）、多租户基础（mt_* 8 表）、招标雷达骨架、知识库/查重/废标检查。
- 已知 18 个 P0 bug（详见第 14 节）与 v2 设计漏洞 V2-1~V2-8（已并入本 SPEC 相应章节，作为强制修正）。
- 商业化阻断项（Codex 商业审计 P0）：AGPL 交付物义务、API Key 明文、隐私声明失实、授权系统形同虚设、招标雷达未实测、白屏入口、无代码签名。

---

## 2. 产品定位

**面向任何企业销售的本地化 AI 投标工作台**（Windows 桌面，数据本机存储，模型 API 由客户自配）。

v2.0.0 四大新模块（继承 handoff）+ 一大改造：

| # | 模块 | 一句话 |
| --- | --- | --- |
| M-A | 白标商业化改造 | 去公司化，品牌全配置化，商业发行合规 |
| M-B | 投标项目总控台 | 统一 `bid_projects` 主数据 + 工作台首页 |
| M-C | 需求追溯与智能评标闭环 | 条款→章节→证据→finding→导出快照 |
| M-D | 企业资质与案例资产库 | 结构化资产 + 版本 + 到期 + 项目匹配 |
| M-E | 有出处的 AI 问答与逐段改写 | 引用真实 chunk、diff 提案、接受/锁定 |

---

## 3. 白标化规范（M-A，新增，handoff 未覆盖）

### 3.1 品牌触点盘点（2026-07-24 实测）

- `client/src/**`：608 处 / 68 文件（含 `brandContext.tsx`、`Sidebar.tsx`、`SettingsPage.tsx`、大量 CSS 类名前缀 `citichic-*`、`window.citichic` bridge 名）。
- `client/electron/**`：129 处 / 39 文件（`brandService.cjs` 默认值、`main.cjs`、`paths.cjs` userData 目录名、`exportService.cjs` 封面/页脚、`productIdentity.test.cjs`、`opencode*` 环境标识）。
- `client/package.json`：name/description/author/appId/productName/copyright/artifactName/publish。
- `client/scripts/verify-branding.cjs`：当前断言"CITICHIC 身份干净"，需**反转语义**。

### 3.2 改造分层（必须按层执行，避免一次全局替换炸掉功能）

| 层 | 内容 | 策略 |
| --- | --- | --- |
| L1 展示层 | UI 可见文案、关于页、页脚、登录页、导出封面/页眉页脚默认值 | 全部改为读 `brandContext`/`brandService`，默认值 = 0.1 节中性品牌 |
| L2 构建层 | package.json、artifactName、appId、icon、NSIS 文案、build-attestation | 直接替换为 SmartBid 标识 |
| L3 代码标识层 | `window.citichic` bridge、`citichic-*` CSS 前缀、IPC channel 前缀、userData 目录名 | **v2 暂不强改**（风险大）；bridge 增加别名 `window.smartbid = window.citichic`，新代码一律用新名；userData 目录改名需带迁移（检测旧目录→迁移→留提示文件），放 M-A 二期 |
| L4 校验层 | `verify-branding.cjs` 重写：断言产物中**不出现**"中信重工/开诚/CITICHIC 公司信息/殷力鹏/个人收款码"；断言 LICENSE/NOTICE 存在 | 进入 `prebuild`，红线脚本 |

### 3.3 品牌运行时配置（复用现有设施）

- `brandService.cjs` `DEFAULT_BRAND` → 0.1 节中性默认值。
- 首次启动向导（InitWizardPage 已存在）增加"企业品牌设置"步：公司全称、简称、产品显示名、Logo 上传、主色、页脚。写入 `mt_brand_configs`。
- Word 导出封面/页眉页脚从品牌配置取值，禁止硬编码公司名（修 P2-10 logo 硬编码路径）。
- `NOTICE`/关于页保留"致敬原开源开发者"与 AGPL 归属，**不删除**（法律义务）。

---

## 4. 前端设计

### 4.1 一级信息架构（采纳商业审计 §8）

1. 工作台（项目总控台，替代现营销式首页）
2. 投标机会（招标雷达）
3. 投标项目（项目驾驶舱 / 需求追溯矩阵）
4. 标书编制（技术方案 / 商务标 / 已有方案扩写）
5. 审查与交付（废标检查 / 查重 / 评标闭环 / 发布门禁）
6. 企业资产（模板 / 知识库 / 图片库 / 资质案例资产库）
7. 系统设置（模型端点 / 品牌 / 数据与隐私 / 授权 / 更新 / 关于）

未完成功能不得占一级入口；`AppRouter` default 返回可恢复错误页（修 P0-6/P2-5）。

### 4.2 新增 feature 模块

| 目录 | 页面 | 要点 |
| --- | --- | --- |
| `features/project-control/` | ProjectControlPage | 高密度表格工作台：搜索/筛选/新建；列=编号、客户、截止倒计时、负责人、阶段、决策、完成度、强制条款风险、待补资料、最近导出；右侧详情栏 |
| `features/requirements-matrix/` | RequirementsMatrixPage | 三栏：筛选 / 条款表格（可定位原文）/ 绑定与 finding 面板 |
| `features/enterprise-assets/` | EnterpriseAssetsPage | 三栏：类型标签树 / 资产表（状态、有效期）/ 详情（版本、事实、匹配记录）；到期状态不能只靠颜色 |
| `features/review-workbench/` | ReviewWorkbenchPage | 三栏：章节树+覆盖状态 / 正文+AI diff 提案（接受/拒绝/锁定）/ 出处引用面板（点击定位 PDF 页/DOCX 段落/Excel 单元格） |

新增菜单四件套同步：`navigation.ts` + `menuConfig.ts` + `AppRouter.tsx` + （需要时）`toolbarConfig.tsx`（该文件当前不存在，创建或删引用，修 P0-16）。

### 4.3 全局工程要求

- `AppRouter.renderPage` 外层加 ErrorBoundary（修 P0-18）；`token-stats` 窗口包 `AppProviders`（修 P0-5）。
- 所有异步操作四态：loading / success / error / recoverable。
- Renderer 不触 Node API；一切走 `window.citichic`（别名 `window.smartbid`）。
- 视觉：圆角 ≤8px、1px 中性边框、去大面积渐变发光；信息密度对标飞书审批；1280×720 / 1440×900 / 1920×1080、100%/125%/150% 缩放不溢出。
- 收到非当前 `project_id` 的任务事件必须丢弃。

## 5. 后端服务设计（`client/electron/services/`）

新增 13 个服务（职责按 handoff §11，以下为强制修正点）：

| 服务 | 修正/要点 |
| --- | --- |
| `projectDomainService.cjs` | `bid_projects` 唯一权威（**采 V2-1 修正**：一开始就是实体表+单写路径，不做"视图/实体"双方案）|
| `projectAggregationService.cjs` | 只读聚合旧 JSON 工作区/技术方案/雷达/导出状态；**旧 JSON 只读不写**（V2-5）|
| `projectDocumentService.cjs` | 导入去重（project+role+sha256 唯一）、生成 chunks 与 SourceLocator |
| `sourceLocatorService.cjs` | locator 解析与展示格式化；非 PDF 严禁伪造页码 |
| `requirementExtractionTask.cjs` | 规则先行（目录/表格/编号/关键词）→ AI 分类去重层级化；每条带原文+locator+extraction_run_id |
| `requirementTraceabilityService.cjs` | 响应状态与绑定；状态变更只允许用户或确定性规则 |
| `enterpriseAssetService.cjs` | 资产/版本/事实；**status 由规则计算**（P0-10：启动时+每日定时任务按 valid_until 重算 expiring/expired，禁止 AI/自由写） |
| `assetMatchingService.cjs` | 确定性过滤（过期/受限先出局）→ AI 排序解释；接受才写 binding |
| `documentVersionService.cjs` | 版本+章节；`base_version_id` 除首版外 NOT NULL（V2-2）；章节状态机见 §9.4 |
| `groundedAiService.cjs` | 检索白名单 builder 内部拼装，**不接受调用方传 chunk**（V2-3）；AI 引用只准输出 `chunkId`，locator 由服务反查（P0-9） |
| `reviewOrchestrator.cjs` | 合并需求追溯+废标检查+AI 评标 → review_runs/findings |
| `documentSnapshotService.cjs` | 冻结不可变快照（JSON 落盘+hash） |
| `wordExportOrchestrator.cjs` | 预检→门禁→快照→调用现有 `exportService`→OOXML 校验→export_records；**复用现有导出，不重写** |
| `projectLockService.cjs`（追加，P0-4） | project 级写锁：同一时刻单模块写同一项目；获取失败给可读提示 |

现有服务修改点：`configStore.cjs`（safeStorage 密钥加密迁移，见 §12.1；删 `jinlong` 占位 URL，修 P0-3）、`licenseService.cjs`（真实授权，见 §12.3）、`exportService.cjs`（品牌从配置取；商务标章节拆分见 §11.3）、`tenderRadar/`（实测整改，见 EXEC-G）。

## 6. IPC 接口规范

四个新 bridge 域，全量通道见 handoff §12（projects 9 条 / requirements 10 条 / assets 8 条 / review-workbench 11 条），此处为强制契约：

1. 每个请求/响应/事件 payload 必带 `project_id`；后台任务事件另带 `task_id`、`operation_id`、目标版本号。
2. 所有 channel 名、payload、response 类型集中定义在 `src/shared/types/ipc.ts`，preload 从共享常量导入 channel 名，消灭字符串字面量漂移（修 P1-3）。
3. `TaskEvent.task: unknown` 改为 `BackgroundTask` 判别联合（修 P0-2）。
4. 新增 `brand:get / brand:update / brand:reset`（白标）与 `settings:test-endpoint-ephemeral`（临时测试不落盘，修商业审计 P1-1）。
5. IPC 入参做 schema 校验（路径、URL、大小、枚举），非法直接拒绝。

## 7. 数据库设计（schema 21 → 22）

新表 DDL 以 handoff §9 为准（bid_projects、project_documents、project_document_chunks、tender_requirements、requirement_bindings、enterprise_assets、enterprise_asset_versions、enterprise_asset_facts、asset_project_matches、document_versions、document_sections、ai_operations、ai_citations、review_runs、review_findings、export_snapshots、export_records，共 17 张），**外加以下强制修正**：

1. 迁移只增不删；单事务执行；执行前自动备份 SQLite + JSON 工作区到带时间戳目录；失败回滚（修 P1-7：迁移引入事务批处理）。
2. `ai_citations`：AI 侧只写 `chunk_id`，`locator_json`/`quoted_text` 由服务端从 chunks 反查填充（P0-9）。
3. `enterprise_assets.status`：应用层规则计算 + 每日重算任务；SQLite 不用 GENERATED 列（表达式含 date('now') 不确定性函数，SQLite 不允许），用 trigger 或服务层守卫双保险。
4. `document_versions.base_version_id`：除 version_no=1 外 NOT NULL 约束（应用层校验 + CHECK）。
5. 所有新表带 `project_id` 索引；外键逻辑关系在服务层强校验（better-sqlite3 需 PRAGMA foreign_keys=ON，迁移时统一开启并验证）。
6. 写路径唯一：新功能全部写新表；旧 JSON（bidWritingWorkspace）转只读适配（V2-5），保留原文件不动。

## 8. 规则引擎（确定性，AI 只解释不改数）

### 8.1 项目完成度（0-100，权重和=100）

| 维度 | 权重 | 计算 |
| --- | --- | --- |
| 资料完整度 | 15 | 必备 document_role 已上传数/应传数 |
| 条款确认率 | 15 | human_confirmed 条款/抽取总数 |
| 强制条款覆盖率 | 25 | mandatory 且 response_status ∈ {supported} / mandatory 总数 |
| 章节完成率 | 20 | review_status ∈ {accepted,locked} 章节/总章节 |
| 证据覆盖率 | 15 | 有 binding 且 coverage_status=covered 的强制条款占比 |
| 导出预检 | 10 | 最近一次 preflight 通过=10，有 blocking=0 |

### 8.2 导出门禁

- 正式版：存在未解决 `blocking` finding 或 mandatory 条款 response_status ∈ {missing,unreviewed} → **默认阻断**；管理员覆盖必须填理由，写入 export_snapshots.override_reason + 审计。
- 审阅版：不阻断，但必须附条款矩阵、finding 清单、证据索引。

### 8.3 资产到期规则

`valid_until < today → expired`；`valid_until < today+30d → expiring`；expired/restricted 资产：不进自动推荐、引用时强提示需用户显式确认。

### 8.4 章节状态机（V2-4）

```
draft → proposed(AI提案) → accepted → locked
  ↑          ↓rejected        ↓          ↓unlock(需权限+审计)
  └──────────┴────────────────┴──────────┘
```
- locked 章节：AI 不可写（groundedAiService 硬校验），用户 unlock 需记录操作者+时间。
- accepted 产生新 section 版本，旧版本保留。

### 8.5 引用与数据隔离规则

- AI 输出引用只能是已存在的 `chunk_id`；无引用支撑的关键事实（业绩/参数/证书/日期/数量）标记为"无依据断言"进 finding。
- `reference-only` 历史资料仅供结构/风格/方法；旧项目名称、编号、金额、日期、人员、证书号不得进入新项目正文（preflight 13 类事实检测已有，扩展至商务标且不可被"禁用历史资料"绕过，修 P2-9）。
- `restricted` 资产内容外发模型前必须用户逐次批准。

## 9. 字典总表（全局唯一取值来源，前后端共享 `src/shared/types/dictionaries.ts`）

| 字典 | 取值 |
| --- | --- |
| project.stage | discovery / decision / preparing / review / submitted / won / lost / archived |
| project.bid_decision | undecided / go / no-go / conditional |
| risk_level | unknown / low / medium / high / blocking |
| document_role | tender-file / tech-agreement / template / historical-bid / company-profile / supplement / other |
| source_scope | current-project / reference-only / enterprise-asset |
| locator.kind | pdf / docx / xlsx / text / unknown |
| requirement.category | technical / commercial / qualification / scoring / rejection / delivery / other |
| requirement.mandatory_level | mandatory / scored / informational |
| requirement.response_status | unreviewed / planned / drafted / supported / weak / missing / not-applicable |
| binding.type | section / document / asset / fact |
| binding.coverage_status | planned / partial / covered / rejected |
| asset.type | qualification / certificate / patent / test-report / personnel / product / case / contract / acceptance / other |
| asset.status | active / expiring / expired / restricted / archived |
| asset.confidentiality | public / internal / restricted |
| version.status | draft / review / approved / frozen / exported |
| section.review_status | draft / proposed / accepted / locked / rejected |
| ai_operation.type | qa / generate / rewrite / review / extract / match |
| ai_operation.decision_status | pending / accepted / rejected / superseded |
| citation.source_type | project-document / enterprise-asset / historical-reference / requirement |
| citation.usage_kind | fact / requirement / structure / style / evidence |
| finding.severity | blocking / high / medium / low |
| finding.status | open / resolved / accepted-risk / false-positive |
| export.edition | formal / internal-review |
| project.source_kind | manual / tender-radar / legacy |

## 10. SourceLocator 契约

同 handoff §10（pdf/docx/xlsx/text/unknown 五型）。附加：locator 只由 `projectDocumentService` 解析生成，AI 与 Renderer 均无权构造；展示层格式：PDF→"第 N 页"、DOCX→"标题路径 > 第 N 段"、XLSX→"Sheet!A1:B5"。

## 11. Word 导出（生死线）

1. 复用 `exportService.cjs` 全部能力，新增编排层 `wordExportOrchestrator`（预检→门禁→冻结快照→生成→校验→记录）。
2. 两种产物：正式版（无 AI 痕迹）/ 审阅版（附条款矩阵、finding、证据索引、出处定位）。
3. **修 P0-14**：商务标导出前按 markdown heading 把草稿拆为多级 outline，Word 里必须有章节标题结构。
4. 快照一致性：导出 docx 内容 hash 必须与 export_snapshots.snapshot_hash 对应，可复核。
5. 封面/页眉页脚公司信息从品牌配置读取（白标）。
6. 验收：Word/WPS 双开、目录可更新、表格图片不破坏、`include_ai_disclaimer` 死代码清理（P2-8）。

## 12. 安全与商业合规

### 12.1 API Key（商业审计 P0-2）
配置文件只存密钥引用+末四位；实际 secret 用 Electron `safeStorage`（DPAPI）加密存储；启动时检测旧明文→迁移→迁移成功后从 JSON 抹除；失败不删原配置。导出配置/复制端点不带密钥；Renderer 只收"已配置/末四位"；日志/诊断/构建产物禁出现 secret。

### 12.2 隐私声明（P0-3）
按真实数据生命周期重写：存储位置、内容、保留、删除方式、AI 日志范围（默认关详细日志，开启需确认+自动到期）、数据离机去向（客户自配的模型服务商）。UI 提供"查看数据位置/清空项目数据/脱敏诊断包"。

### 12.3 授权体系（P0-4，商业化必须）
两通道：内部版（本地永久，不展示授权 UI）；商业版（公司签名授权载荷：客户、产品、版本权益、席位、设备指纹、维护期、签名；离线激活+宽限期+吊销名单；客户端只含公钥）。篡改 JSON/改系统时间/跨设备复制不得静默变永久。

### 12.4 AGPL（P0-1，法务红线）
EXE/ZIP/关于页附完整 LICENSE、NOTICE、第三方许可证、对应源码获取说明。白标≠可以删除开源归属。正式销售前法务确认商业模式（可收费提供部署/维护/定制/支持）。

### 12.5 Electron 加固（商业审计 P1-2）
确认 `webPreferences`（contextIsolation:true / nodeIntegration:false / 尽量 sandbox:true，开不了逐项记录原因，修 P0-1）；CSP；session permission 默认拒绝；外链 allowlist；`localImageRenderService` 的 `webSecurity:false` 渲染器隔离并限生命周期。

### 12.6 发布链路
仅 Windows x64 NSIS+ZIP；清理 release workflow 的 macOS job 与旧 `YIBIAO_*` 变量；Authenticode 代码签名（商业版必须，V2-6）；更新安装前强制校验签名+SHA-256；商业包移除个人收款码（P1-4→改为服务与支持入口）。

## 13. 迁移与回滚

按 handoff §15 执行，追加：迁移幂等（重跑不产生重复项目/资料）；`legacy-project` 显示为"历史工作区"；无法判断的字段留空不让 AI 编造；迁移测试用带真实数据的 v1.0.2 userData 副本做三轮：升级→回滚→再升级。

## 14. P0 修复清单（v2 开工前置，编号沿用审计）

**开工前必修 6 项**：P0-1 webPreferences 确认、P0-5 token-stats Providers、P0-6/P0-7 路由白屏与孤儿菜单、P0-18 ErrorBoundary、P0-15/16 AGENTS.md 失效引用（改指向本 SPEC 与 `00_COMMAND_GPT56.md`）。

**随对应模块修**：P0-2（BackgroundTask 联合类型，随 IPC）、P0-3（jinlong 占位 URL，随设置页）、P0-4（写锁，随 projectLockService）、P0-8（重复路由清理）、P0-9（chunkId 引用，随 groundedAiService）、P0-10（资产 status 规则，随资产库）、P0-11（normalizeUpdateChannel 假函数：删下拉或真支持）、P0-12（longcat 孤儿配置清理）、P0-13（per-provider context limit）、P0-14（商务标章节拆分，随导出）、P0-17（仓库名统一，随白标）。

P1（9 项）/P2（14 项）清单见审计记忆文档，随模块顺带修，不单独立项。

## 15. 测试与验收

按 handoff §18 全套（数据迁移/条款资产/AI/Word/UI/发布六类），追加白标验收：

- 全量 UI、导出 docx、安装包元数据、注册表卸载信息中搜索"中信重工|开诚|CITICHIC 公司名|殷力鹏"= 0 命中（`verify-branding.cjs` 自动化）。
- 品牌向导配置"某某科技有限公司"后：侧栏、关于页、导出封面/页脚全部生效。
- 三协议真实请求验收、招标雷达三源打包版连续 3 天实测、干净 Win10/11 安装→配置→建项目→导出 Word→更新全流程。

## 16. 里程碑（内部切片，对外只发 v2.0.0）

| 里程碑 | 内容 | 出口门禁 |
| --- | --- | --- |
| M0 | P0 前置修复 + AGENTS.md 修正 + 开发说明补齐 | tsc/build/node --check/现有测试全绿 |
| M1 | 白标化 L1/L2/L4 + 品牌向导 + 新 verify-branding | 白标验收脚本 0 命中 |
| M2 | schema 22 迁移 + 备份回滚 + bid_projects + 聚合适配 + 总控台 | 迁移三轮测试过；旧数据可见可用 |
| M3 | 项目文档/chunks/SourceLocator + 条款抽取 + 需求矩阵 + finding 闭环 | 每条条款可定位原文 |
| M4 | 企业资产库全套 + 匹配 | 到期规则自动生效 |
| M5 | 文档版本 + groundedAI + 审阅工作台 + AI 审计引用 | 状态机与锁定验收 |
| M6 | 快照 + 导出编排 + 正式/审阅双版 + 安全合规（密钥/隐私/授权/签名）+ 全量回归打包 | 第 15 节全部验收 + 发布门禁清单全勾 |

---

## 17. 补充需求（用户 2026-07-24 第二轮，与前文同等强制力）

### 17.1 全流程对话式需求输入（贯穿所有生成场景）

原则：**凡是 AI 生成内容的地方，用户都必须有"说话"的入口**，且所说的话全程生效、可回看、可修改。

| 场景 | 要求 |
| --- | --- |
| 上传招标文件后（技术方案/商务标） | 需求描述输入区常驻（已有 STEP01 textarea 基础），支持多条累积、示例引导、加载历史要求 |
| 目录确认 | 顶部"要求回顾"卡片，可随时编辑，编辑后影响后续生成 |
| 正文生成前 | Prompt 预览弹窗：展示将发给 AI 的完整指令（要求+招标信息+目录+引用），用户可改后再生成 |
| 生成过程中 | 底部"追加要求"输入栏，追加立即影响后续章节 |
| 审阅工作台（M5） | 每章节可对话问答/改写（review-workbench:ask/rewrite），带引用回答 |
| 扩写改写（STEP06） | 每章节独立"再扩写/这段不够好+说明原因"操作 |

所有用户要求持久化（随项目存储），写入 ai_operations.prompt_text 审计链。

### 17.2 API Key 展示红线（重申并升级为验收项）

- 任何界面、日志、导出、诊断包**不得出现完整 SK**；设置页只显示"已配置 + 末四位"（如 `sk-****abcd`）。
- 取消"显示完整 key"按钮；粘贴输入框输入时即时掩码。
- 自动化验收：UI 巡检脚本对所有设置页截图/DOM 断言无完整 key 字样。

### 17.3 窗口管理与全屏（新增，此前遗漏）

- 支持窗口最大化、还原、F11 全屏切换、记住上次窗口大小与位置（`userData` 存 bounds，多显示器越界时回落主屏）。
- 全屏/最大化下所有页面布局自适应铺满：不允许内容固定窄列居中、两侧大片空白；表格/编辑器区随窗口扩展。
- 最小窗口尺寸 1280×720，小于则出滚动不出重叠。

### 17.4 全页面排版验收（每页一票否决制）

每个可见页面逐一过以下清单（进入 EXEC-H 巡检，截图归档）：

1. 无大面积无意义空白；信息密度对标飞书/钉钉审批。
2. 首屏能看到该页核心信息与主操作，无需滚动找按钮。
3. 无浮动条遮挡内容；长文本/文件名/编号截断有 tooltip。
4. 1280×720 / 1440×900 / 1920×1080 / 2560×1440 × 100%/125%/150% 缩放全组合无溢出重叠。
5. 加载/空态/错误态均有设计（空态给"下一步做什么"，不留白屏）。

### 17.5 顶级同类软件对标基线

对标对象：国内"中科招标类"投标全流程套件 + Cursor/Notion AI 级交互 + CC Switch 级配置体验。v2.0.0 必须达到：

- **响应即时感**：所有点击 100ms 内有反馈；生成类操作流式输出+可中断；长任务后台执行+进度+完成通知，不锁死界面。
- **快捷键体系**：Ctrl+S 保存、Ctrl+F 页内搜索、Ctrl+N 新建项目、F11 全屏；快捷键面板（Ctrl+/）。
- **全局搜索**：顶栏一处搜索项目/文档/条款/资产（本地 SQLite FTS 即可，不引外部服务）。
- **操作可撤销**：编辑器 undo/redo；危险操作二次确认+可恢复（软删除+回收站，30 天）。
- **零白屏零死路**：任何路由、任何异常都有可恢复页面（ErrorBoundary 兜底）。
- **新手引导**：首启向导（品牌+模型配置+创建第一个项目）；每模块空态带 3 步引导。
