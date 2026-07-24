# M1 独立复审报告（Claude Code）

> 复审人：Claude Code（Fable 5）
> 日期：2026-07-24
> 对象：分支 `codex/v2-m1-whitelabel` 全部 26 个提交（2cb1894..3270491，工作树干净）
> 方法：4 个并行子代理深读 A1-A6 / M 项 / L 项与打包冒烟 / 兼容越界 + 本机独立复跑全部关键验证
> **结论：M1 通过（PASS），批准进入 M2。1 个必须在 M2 初修复的新发现问题（NEW-1），4 个中低项转 M2 随做。**

## 1. 本机独立验证记录（复审方自跑）

| 验证 | 结果 |
| --- | --- |
| 白标残留 grep（中信重工/开诚/殷力鹏，src+electron 全量非测试） | **0 命中**（NOTICE 法定归属除外，合法保留） |
| `npm run verify:branding`（新反向语义） | 通过 |
| `npm run verify:no-private-ai-config` | 通过 |
| `release/win-unpacked/SmartBid.exe` 存在，旧名 exe 无残留 | 通过（11:24 构建） |
| IPC 通道 180/180 唯一（新增 brand:get/update/reset/pick-logo 四条） | 通过 |
| `npm run smoke:packaged`（**真实启动 SmartBid.exe**） | 通过：`180 IPC channels; main window ready at file:///.../app.asar/dist/index.html` |
| Word 证据 `M1-technical-brand-smoke.docx` | hash 与门禁报告一致（0ba984d9…）；OOXML 实测：Northstar 租户封面/页眉/PAGE 域/TOC 域/media logo 全部存在，**旧公司名 0 残留** |
| `npm run test:node` 全量 | **179/179 通过** |
| schema 冻结 | `schemaVersion = 21` 未动；M1 期间 sqliteDatabase.cjs 零提交 |
| 冻结项 | `window.citichic` 保留（preload:312），`window.smartbid` 为同一 bridge 对象别名（:313） |
| 最终 native 状态 | `smoke:electron-native` → electron=41.10.2 / node=24.18.0 / **modules=145**，Electron ABI 145 确认 |

## 2. A1-A6 白标化专项结论 — 全部通过

- **A1**：name/appId/productName/copyright（`Copyright © 2026 kcylp`，author=kcylp 保留）/artifactName 全符合 SPEC §0.1；publish 未动仍指 kcylp/CITICHIC-Bid-Client（符合裁决）；build-attestation 去公司化且保留 `CITICHIC_*` 环境变量 legacy 回退，CI 平滑。
- **A2**：DEFAULT_BRAND 全中性；读取路径"租户行→平台行→出厂默认"逐字段回落，**无启动写回，存量租户品牌不会被覆盖**。
- **A3**：UI 层残留 0；exportService `applyBrandToExportPayload` 按 company_id 注入封面/logo/页脚（用户自设页脚不覆盖）；brandService 缺失时原样返回 payload 不炸（我核了实现，optional chaining 兜底）；logo 缺失显式 warning 有测试。
- **A4**：brand 四通道 service/ipc/preload/类型四层一致，有契约测试双锁；首启向导内嵌完整品牌面板（先落盘品牌再建管理员，防丢）；设置页复用同一面板；改品牌即时生效（React context + CSS 变量注入，无需重启）。
- **A5**：verify-branding 反转为"8 个禁止词 0 出现 + 收款码文件名模式拦截 + LICENSE/NOTICE 必须在 extraResources + 身份字段全等断言"，命中输出文件:行:列并 exit 1，挂在 prebuild 与 dist 链。
- **A6**：四个旧公司图片文件（citic-hq/citic-logo×2/wechat-qr）已删；"支持我们"→"服务与支持"且旧词进禁止词表防回归；关于页保留"致敬原开源开发者"+AGPL 合规区；NOTICE 法定归属有测试锁定不许删。
- **e95bde5**：空公司名不再回落旧身份——任何路径最终要么显示品牌全称要么整行省略，我核实 exportService 无其他旧公司名回落点。

## 3. M0 遗留项闭环判定

**M 项（8 项复审）**：6 项真闭环——M-2（引言在 TOC 后第一章前，双模板 OOXML 断言）、M-3（open-file 限授权目录+.docx，UNC/越界拒绝，getStandardExportRoots 实现干净）、M-7（失败回滚后同连接重试成功 + 真实空库 0→21 全量路径）、M-8（重试重建 lazy 实例，真解决缓存 rejected promise）、M-10（真实注册处理器执行测试替代文本断言）、M-11（100MiB 覆盖完整 payload）。2 项部分闭环：
- **M-1 部分**：`1.` 编号分支已加启发式，但 `（1）` 括号编号分支（businessDraftOutline.mjs:109-111）未套用同一启发式，括号编号的事实行仍会被误升为标题（中）。
- **M-4 部分**：新裸通道/重复注册检测仍为纯静态扫描，未做运行时注册表验证（中低，静态已能挡住主要漂移）。

**L 项（8 项）**：全部闭环。L-4 的 .mjs 化消除了 Node 版本依赖；L-6 删 603 行 CSS 前做了消费者契约核查；L-7 的 blocker 字段已在 PROGRESS.md（"Current blocker: none"）。

**打包启动冒烟（原低级观察项）**：已按要求升级为真实启动——spawn SmartBid.exe、隔离 userData（临时目录，不污染真实数据）、主进程 did-finish-load 后原子写 ready 证据文件、断言窗口标题含 SmartBid + file:// URL、超时 taskkill 进程树、清理带 20 次重试。**这是真探针，不是弱检查。** 我独立复跑通过。

## 4. 新发现问题

### NEW-1（中，M2 初必修）：发布资产校验脚本仍期待旧产物名
`client/scripts/verify-windows-release-assets.cjs:139` 硬编码 `artifactBase = 'CITICHIC-Bid-' + version + '-win-x64'`，而 electron-builder 现在产出 `SmartBid-*`。一旦跑 `npm run dist` + `verify:windows-release`（发布门禁必经），校验必失败。68cf3d7 只改了测试夹具里的 exe 名，漏了主脚本的 artifactBase（及其测试 :28 同款）。M1 未构建安装包所以没暴露。**修复：artifactBase 从 package.json build.artifactName 推导，禁止再硬编码。**

### 其余转 M2 随做（不阻塞）
| # | 严重度 | 问题 |
| --- | --- | --- |
| N-2 | 中 | M-1 括号编号分支补启发式（businessDraftOutline.mjs:109-111） |
| N-3 | 中 | verify-branding 不扫图片内容/一般图片文件名（citic-logo.png 再次误入不报错） |
| N-4 | 中低 | M-4 重复注册检测仍纯静态 |
| N-5 | 低 | 建表 DDL primary_color 默认仍 `#c8102e`（不生效，纯痕迹）；关于页 LICENSE/NOTICE 无点击查看文件入口；opencode provider 内部名 `Citichic AI`；.md 与最终 asar 不在品牌扫描范围 |

## 5. 是否批准进入 M2

**批准（PASS）。** 理由：白标化六任务全部实做到位且有测试锁定；用户三条红线全部满足（UI/导出/包内 0 公司残留、Word 生死线有真实 OOXML 证据、kcylp 署名保留）；M0 遗留 19 项中 17 项真闭环、2 项部分闭环已降级登记；本轮 26 个提交按任务切分，流程要求已兑现；打包启动冒烟升级到真实 exe 启动级别；全部门禁我独立复跑无一失败。NEW-1 是潜伏在发布链的真问题但不影响 M2 开发，列为 M2 第一批任务。

### 给 Codex 的 M2 携带清单
1. **第一批**：修 NEW-1（artifactBase 从 build.artifactName 推导）+ N-2 括号编号启发式。
2. M2 主体按 `03_EXEC_B_database.md`（schema 22 + 备份回滚 + bid_projects）→ `04_EXEC_C_backend.md` C2（项目域）→ `05_EXEC_D_frontend.md` D2/D3（导航重构+总控台）推进，分支 `codex/v2-m2-project-domain`。
3. N-3/N-4/N-5 登记进 M2 工作清单随做。
4. 涉库改动多，每个迁移提交必须附带三轮测试（升级→回滚→再升级）证据；最终 native 状态保持 Electron ABI 145。
