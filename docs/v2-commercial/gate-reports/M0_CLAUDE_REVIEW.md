# M0 独立复审报告（Claude Code）

> 复审人：Claude Code（Fable 5）
> 日期：2026-07-24
> 对象：分支 `codex/v2-m0-foundation` 工作区全部未提交改动（41 个修改/删除文件 + 19 个新增项）
> 方法：5 个并行子代理深读五专项真实代码与 git diff + 本机独立复跑测试与构建（未修改任何代码）
> ~~**结论：M0 返修后批准（CONDITIONAL PASS）。**~~
> **最终结论（2026-07-24 返修复验后）：M0 正式批准（PASS），可进入 M1。复验记录见文末第 9 节。**

## 0. 本机独立验证记录（复审方自跑，非引用 Codex 报告）

| 验证 | 结果 |
| --- | --- |
| 生产 .cjs `node --check` | 102/102 通过 |
| `npm run build`（tsc + vite） | 通过（13.76s，既有 chunk>500kB 警告） |
| IPC 一致性 + 校验器 + 前端契约测试 | 9/9 通过 |
| E1 outline + OOXML + 边界 wiring + authService | 15/15 通过 |
| B1 迁移事务测试（`rebuild:node` 后跑，跑完已 `rebuild:electron` 切回） | 2/2 通过 |
| 裸 IPC 字符串残留 grep（生产代码） | 0 命中；176 通道字节级比对无一改名 |
| 当前 native ABI 状态 | Electron ABI 145（已恢复） |

## 1. 阻断级问题（必须修复后复验）

### BLOCK-1 打包配置漏 `shared/**`，正式出包后启动即崩
- **证据**：`client/package.json` `build.files` 仅含 `dist/**`、`electron/**`、`assets/**`、`package.json`；而 `preload.cjs:1` 与 `ipc/index.cjs:1` 等 26 个主进程文件 `require('../shared/ipc-channels.json')` / `require('../../shared/ipc-channels.json')`。
- **后果**：electron-builder 出包（asar）内不存在 `shared/` 目录，主进程 require 链第一步抛 `Cannot find module`，**安装版/绿色版启动即白屏崩溃**。开发态（`npm run dev`）完全不暴露，M0 全部 130 个测试也对此无感知——一致性测试读的是源码树里的 JSON。
- **修复**：`build.files` 增加 `"shared/**/*"`；同时在 EXEC-H 门禁中增加一条**打包产物冒烟**（`dist:win` 后启动 win-unpacked 版或至少断言 asar 内含 `shared/ipc-channels.json`），防止同类问题再次逃逸。

## 2. 高风险问题（进入 M1 前必须修复）

### HIGH-1 `tenderRadar/service.cjs` 静默失去严格模式
require 语句被插到 `'use strict';` 之前（service.cjs:1-2），指令序言失效，整个文件退出严格模式（未声明变量赋值不再抛错）。一行修复：把 `'use strict'` 挪回文件首行。建议顺手 grep 全部被机械替换的 .cjs 是否有同类插入位置错误。

### HIGH-2 `app:open-external` 契约变更未配套前端
旧行为：非法 URL 返回 `{success:false, message}`；新行为：直接 throw → renderer invoke 变 rejected promise（ipc/index.cjs diff）。若现有调用方按 `result.success` 判断而未 try/catch，将产生未处理异常。修复二选一：恢复错误对象返回，或核查全部调用点补 catch，并写明契约。

### HIGH-3 技术方案导出（v1.0.2 核心资产）零回归测试保障
E1 修改的两个递归函数（`addChapterFrameRows`/`addOutlineItems`，exportService.cjs:1955/1986）正是技术方案导出的正文渲染函数，语义变化为"非叶节点 content 从静默丢弃变为输出"。正常数据下无影响（技术方案只往叶子写 content），但现有 exportService.test.cjs 全部为单章平铺 outline，**测不到嵌套递归**。核心资产的回归保障目前只靠"diff 小且对称"这一人工事实。修复：补一个技术方案多级嵌套 outline 的 OOXML 快照测试（父空 content 不产生空段、层级/编号不变）。

## 3. 中低风险问题（M1 期间修复，不阻塞返修复验）

| # | 严重度 | 问题 | 位置 |
| --- | --- | --- | --- |
| M-1 | 中 | 中文编号回退启用后，正文普通编号列表（"1. 工期 90 天"）整行被提升为标题，无长度/句式启发约束 | businessDraftOutline.ts:119-131 |
| M-2 | 中 | 标题前引言被归属到第一章标题之下，而非文档开头 | businessDraftOutline.ts:30-34 |
| M-3 | 中 | `export:open-file` 的 assertSafePath 未配 allowedRoots，任意绝对路径含 UNC 放行 | exportIpc.cjs / ipcValidation.cjs:8 |
| M-4 | 中 | 一致性测试盲区：两侧一致使用 JSON 外新裸通道可绕过；运行时重复 handle 不可检出 | consistency.test.cjs:38,71-74 |
| M-5 | 中 | `electron-rebuild` 非直接 devDependency，靠 electron-builder 传递依赖存活 | client/package.json |
| M-6 | 中 | authService 注入时钟已建，但 validateSession 过期/未过期两侧边界零测试（门禁报告"两侧被测到"表述与事实不符） | authService.test.cjs |
| M-7 | 中 | B1 缺"回滚后重试可完整迁移成功"的可恢复性测试；ensureHealth 全用空桩，真实 0→21 全量路径无覆盖 | sqliteMigrationBatch.test.cjs |
| M-8 | 中 | ErrorBoundary 重试对 React.lazy chunk 加载失败无效（lazy 缓存 rejected promise） | RouteErrorBoundary.tsx:34-39 |
| M-9 | 中 | 41 文件五任务混在同一工作树无任务级提交，单任务无法独立验收/回退 | 全局 |
| M-10 | 中低 | ipcBoundaryWiring 对接线是源码文本断言，非真实 ipcMain 验证 | ipcBoundaryWiring.test.cjs |
| M-11 | 中低 | 100MiB 限制只作用于 payload.outline，其余字段不设限 | exportIpc.cjs |
| L-1~L-8 | 低 | 错误页直出英文 error.message；版本降级永久"…"；channels.ts 无调用方空壳；.mjs import .ts 依赖 Node≥22.6；契约测试全为源码正则；feature-developer.css 死样式；PROGRESS.md 缺"阻塞点"字段；AGENTS.md:61 旧信任措辞残留 | 详见各专项 |

## 4. 测试遗漏汇总

1. **打包产物冒烟缺失**（BLOCK-1 因此逃逸）——最重要的一条。
2. 技术方案嵌套导出回归测试（HIGH-3）。
3. validateSession 过期边界（M-6）。
4. 迁移可恢复性 + 真实 ensureHealth + 0→21 全量路径（M-7）。
5. 章节边框模板叶子双栏路径（min_heading_left_enabled=true）无覆盖。
6. Sidebar 版本读取无契约覆盖。

## 5. Word 导出专项结论

**功能属实，质量合格，附带条件。** `buildBusinessDraftOutline` 解析 H1-H6 嵌套/跳级归一化正确，fence 内伪标题过滤符合 CommonMark，父正文保留且顺序为"标题→父正文→子章节"；普通模板与章节边框模板两条递归对称修改，无第三条遗漏路径；UI 真实把多级 outline 传入 payload，无结构时提示存在；测试**真实生成 docx 并解 OOXML 验证了 Heading1/Heading2/TOC 域/父正文/子正文**（非仅对象断言）。条件：HIGH-3 技术方案回归测试必须补；M-1 中文回退误判需在 M1 加启发式（如行长阈值/句末标点排除）；M-2 引言归属建议改为文档级前置正文。

## 6. SQLite 迁移专项结论

**通过。** 单事务边界属实：全部待执行迁移 + 前后 ensureHealth + `user_version` 更新在同一个 `db.transaction` 内（sqliteDatabase.cjs:1521-1554），事务内无 VACUUM/ATTACH/写 PRAGMA（`user_version` 本身可回滚），21 个迁移内部无嵌套事务；故障注入测试为真材实料（断言早期已成功迁移的表也被回滚、user_version 不变、基线数据未污染），本机独立复跑 2/2 通过；**21→21 存量库路径与旧代码逐字符一致，零变化**；schema 仍为 21，未越界建新表。遗留：M-7 的测试补强放 M1。

## 7. IPC 三方一致性专项结论

**代码本体通过，打包配置阻断。** 176 通道字节级比对无一改名，生产代码裸字符串 0 残留；一致性测试虽为静态 grep，但对漏注册、错拼、invoke/handle 与 send/on 双向混配、Main→Renderer send 方向均有实效检出；校验器（URL 协议白名单/绝对路径/null 字节/Buffer.byteLength 计 100MiB/document_kind 枚举）有真实单测且确实接在三处边界；BackgroundTask 8 类联合与 taskService 运行时定义逐一吻合。但 BLOCK-1（build.files 漏 shared/）使该方案在打包形态下直接致命，必须先修。

## 8. 是否批准进入下一阶段

**不批准直接进入 M1。判定：返修后批准（CONDITIONAL PASS）。**

理由：M0 五任务的实现质量总体是高的——迁移事务、IPC 统一、前端韧性、商务标章节结构都经受住了逐行复审，门禁报告与代码事实基本相符（仅"authService 两侧边界已测"一处表述夸大）。但 BLOCK-1 是"正式出包必崩"级缺陷，且它恰好暴露了当前门禁的结构性盲区（没有打包冒烟）。

### 返修清单（Codex 执行，完成后我复验）

1. **BLOCK-1**：`build.files` 加 `shared/**/*` + 在门禁中增加打包产物冒烟检查。
2. **HIGH-1**：修复 tenderRadar `'use strict'` 位置，并 grep 全部替换文件确认无同类问题。
3. **HIGH-2**：统一 `app:open-external` 错误契约（返回对象或全调用点 catch）。
4. **HIGH-3**：补技术方案嵌套 outline 的 OOXML 回归测试。
5. **建议随手**：M-6 补 validateSession 两侧边界测试（一并修正门禁报告表述）；M-5 把 `@electron/rebuild` 加为直接 devDependency。

返修完成、上述 5 项证据齐全并经复验后，M0 通过，可进入 M1。中低风险项（M-1~M-11、L-1~L-8）登记入 M1 工作清单随做，不重复阻塞。

### 对流程的一条改进要求（写给 Codex，进入 M1 后生效）

按任务切分提交（每任务一组提交），不要再把五个任务堆在同一个未提交工作树——本轮复审中"改动归属"花费了不必要的核查成本，且单任务无法独立回退。

---

## 9. 返修复验记录（2026-07-24，Claude Code 独立复验）

对第 8 节 5 项返修逐项独立验证（全部本机自跑，非引用 Codex 报告）：

| # | 返修项 | 复验方法 | 结果 |
| --- | --- | --- | --- |
| 1 | BLOCK-1 build.files + 打包冒烟 | 读 package.json 确认 `"shared/**/*"` 已入 build.files；检查真实 `release/win-unpacked/resources/app.asar`（260MB，本日 06:56 构建）内含 `shared/ipc-channels.json` 与通道值；亲自运行 `npm run smoke:packaged` → `Packaged artifact smoke passed: 176 IPC channels`，退出码 0。`test:packaged` 脚本链（build → electron-builder --win dir → smoke）已入 package.json | ✅ 通过 |
| 2 | HIGH-1 use strict 指令序言 | 自写脚本扫描全部 102 个生产 .cjs：tenderRadar/service.cjs 与 tenderRadarIpc.cjs 的 `'use strict'` 已回到首行；全库唯一"命中"是 opencodeToolEnvironment.cjs:918——那是生成子进程脚本的模板字符串内容，非本文件指令，误报排除 | ✅ 通过 |
| 3 | HIGH-2 open-external 对象契约 | 读 diff + ipcValidation.cjs：新增 `validateArgsAsResult` 包装器，校验失败与 `shell.openExternal` 抛错统一返回 `{success:false, message}`，Renderer 不再收 rejected promise；实现含 onError 钩子保留诊断 | ✅ 通过 |
| 4 | HIGH-3 技术方案嵌套 OOXML 回归测试 | 读测试源码：真实调用 buildDocxBuffer 生成 docx、解析 document.xml，断言空父章节不产生空正文段（子段紧邻父标题）、Heading1/Heading2 样式、"1 / 1.1"编号、子正文存在——正是复审要求锁住的语义；亲自运行 exportService.test.cjs 7/7 通过 | ✅ 通过 |
| 5 | M-6 validateSession 边界 + M-5 electron-rebuild | 测试用注入时钟 fixedNow(2030-02-03)，过期侧 `fixedNow-1ms` 断言删除返回 null、有效侧 `fixedNow+1ms` 断言完整会话对象——两侧 1ms 边界属实；`@electron/rebuild ^4.2.0` 已为直接 devDependency。authService 6/6 通过 | ✅ 通过 |

附加独立验证：返修相关非 SQLite 测试合集 27/27 通过；复验尾声运行 `npm run smoke:electron-native` → `electron=41.10.2 node=24.18.0 modules=145`，better-sqlite3 在 Electron 下加载查询成功，**最终 native 状态为 Electron ABI 145 确认无误**（注：本机复验发现 electron-rebuild 4.x 完成后 Node 侧仍可加载该模块，判定 ABI 状态应以 Electron 冒烟为权威依据，仅凭"Node 能否加载"判断会误报，已记录）。

新发现问题：无阻断、无高危。一个观察项（低）：`smoke:packaged` 只校验 asar 内 JSON 存在与 176 通道，尚未真实启动打包版应用主进程；建议 M1 门禁把冒烟升级为"启动 win-unpacked exe 至主窗口 ready"级别。

**最终判定：5/5 返修全部闭环，证据真实。M0 正式通过（PASS），批准进入 M1。** 第 3 节中低风险清单（M-1~M-11、L-1~L-8 中未随返修消化的项）转入 M1 工作清单随做。
