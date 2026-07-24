# 00 · GPT-5.6 总指挥文档（v2.0.0 商业化白标版）

> 读者：GPT-5.6（Codex 侧总指挥/执行）
> 作者：Claude Code（Fable 5，审核与架构侧）
> 日期：2026-07-24
> 项目根：`C:\Users\lenovo\Documents\Codex\2026-07-17\ni-ha\work\CITICHIC-Bid-Client`（仓库 `kcylp/CITICHIC-Bid-Client`，基线 v1.0.2 / 9e41556 / schema 21）

---

## 1. 你的角色与文档体系

你是本次 v2.0.0 开发的**总指挥兼主力执行**。Claude Code 已完成方案评估、架构审核与任务拆分，产出以下文档，全部在 `docs/v2-commercial/`：

| 文档 | 用途 |
| --- | --- |
| `00_COMMAND_GPT56.md` | 本文，总指挥令 |
| `01_DEV_SPEC.md` | **唯一权威开发文档**：前端/后端/IPC/数据库/规则/字典/白标/安全/验收全量规格 |
| `02_EXEC_A_whitelabel.md` | 白标化与品牌工程 |
| `03_EXEC_B_database.md` | 数据库 schema 22 与迁移 |
| `04_EXEC_C_backend.md` | 后端领域服务与 IPC |
| `05_EXEC_D_frontend.md` | 前端四大工作台与导航重构 |
| `06_EXEC_E_word_export.md` | Word 导出编排与双版本 |
| `07_EXEC_F_security.md` | 安全合规与授权 |
| `08_EXEC_G_tender_radar.md` | 招标雷达实测整改 |
| `09_EXEC_H_qa_release.md` | 测试、治理与发布 |
| `10_ENGINEERING_PLAYBOOK.md` | **工程实施手册：怎么写代码**——动手前思维流程、垂直切片+测试先行、前端顶级水准检查项、五层验证金字塔、调试协议、自审清单、反模式黑名单。每个任务开工前必读 |
| `DECISIONS.md` | 裁决记录：`[NEEDS-DECISION]` 的正式裁决，效力等同 EXEC 文档，与 EXEC 冲突时以裁决为准 |

历史输入（只读参考，冲突时以 `01_DEV_SPEC.md` 为准）：`CODEX_V2_ENTERPRISE_HANDOFF.md`（=`CODEX_ARCHITECTURE_AND_V2_PLAN.md`）、`CODEX_COMMERCIAL_UI_AUDIT_REPORT.md`、`CODEX_AUDIT_REPORT.md`。

**关键变更**：用户已决定商业化白标——去除全部"中信重工开诚"信息，软件可售予任何公司。handoff 第 2 节"产品名=中信重工开诚智能投标专用"等公司约束**作废**，以 SPEC §0 为准。

**第二轮补充需求（SPEC §17，同等强制力）**：全流程对话式需求输入（上传后/目录/生成前/生成中/审阅/扩写都能"说话"）、API Key 任何界面只显示末四位、窗口全屏与 bounds 记忆、每页排版一票否决清单、顶级体验基线（流式输出可中断/快捷键/全局搜索/回收站/新手引导）。

## 2. 全局铁律（违反任何一条即停止并报告）

1. **不破坏 v1.0.2**：旧表旧列旧 JSON 不删不改名不搬家；迁移只增；全量验收前不覆盖 v1.0.2 Release。
2. **Word 导出是生死线**：标书/技术方案必须出可编辑 .docx；复用现有 `exportService.cjs`，禁止重写导出引擎；禁止只交 Markdown。
3. **白标红线**：产物中不得出现"中信重工/开诚/公司全称/自动化技术部/殷力鹏/个人收款码"；但 LICENSE/NOTICE/开源归属**必须保留**。
4. **无私钥**：不内置任何 API Key/CC Switch 配置/授权私钥/客户资料。
5. **AI 权限边界**：AI 只提提案；不改 locked 章节、response_status、完成度、asset.status；引用只准输出 chunkId。
6. **不造假**：不把规划说成已实现；雷达能力以打包版实测为准；非 PDF 不伪造页码；无证据不勾验收。
7. **仓库指向**：更新源只指 `kcylp/CITICHIC-Bid-Client`；不得触碰 `cc-switch-src`/`OpenBidKit_Yibiao`。
8. 每个里程碑在独立分支开发，过 EXEC-H 门禁才合 main。

## 3. 执行顺序与并行编排

```
M0 基础修复（串行，最先）
   EXEC-H·H1（治理+锁文件） + EXEC-B·B1（webPreferences/事务）
   + EXEC-D·D1（ErrorBoundary/白屏/路由） + EXEC-C·C1（IPC 类型基建）
   + EXEC-E·E1（商务标章节拆分——可最早交付的用户可见成果）
        ↓ 门禁
M1 白标化：EXEC-A 全部（A1→A6）
        ↓ 门禁（verify-branding 新语义 0 命中）
M2 项目域：EXEC-B·B2-B5 → EXEC-C·C2 → EXEC-D·D2/D3
        ↓ 门禁（迁移三轮 + 总控台可用）
M3 条款闭环：EXEC-C·C3/C4 + EXEC-D·D4   ∥ 并行：EXEC-G（雷达）、EXEC-F·F1/F2
        ↓ 门禁（条款可定位原文）
M4 资产库：EXEC-C·C5 + EXEC-D·D5        ∥ 并行：EXEC-F·F3/F4
        ↓ 门禁（到期规则自动生效）
M5 审阅工作台：EXEC-C·C6 + EXEC-D·D6    ∥ 并行：EXEC-F·F5
        ↓ 门禁（状态机+锁定+引用验收）
M6 导出与发布：EXEC-E·E2-E5 + EXEC-F·F6 + EXEC-H·H4/H5
        ↓ 发布门禁清单全勾 → v2.0.0
```

原则：数据层先行（B 阻塞 C，C 阻塞 D 同名模块）；前端可用 mock 契约并行但合入前必须接真 IPC；F/G 是长线并行任务尽早启动（雷达三天实测、授权体系有外部依赖）。

## 4. 每个任务的标准工作循环

按 `10_ENGINEERING_PLAYBOOK.md` 执行（强制）：复述任务→读现场→画影响面→找同类先例→预判失败模式→测试先行→垂直切片→每切片 L0/L1 验证→任务收尾 L2/L3（**必须真机操作留证据**）→自审清单→进度记录。四件套同步：service → ipc → preload → ipc.ts；新菜单同步 navigation/menuConfig/AppRouter。开发者署名统一 **kcylp**（提交作者、package.json、关于页）。

## 5. 汇报与协作协议（GPT-5.6 ↔ Claude Code）

- 每完成一个 EXEC 大项或遇到设计冲突，在 `docs/v2-commercial/progress/PROGRESS.md` 追加条目：任务号、状态、证据（命令输出/文件+行号）、阻塞点。
- 设计与 SPEC 冲突时：不擅自改 SPEC，在 PROGRESS.md 记 `[NEEDS-DECISION]` 并给出建议方案，等用户或 Claude Code 裁决。
- Claude Code 负责：里程碑合入前的代码复审、P0 复验、SPEC 修订。你负责：实现、单测、进度记录。
- 用户是最终决策人。已知待决策项：① GitHub 仓库是否更名（影响更新源）；② 正式产品名/Logo（当前用 SmartBid 占位）；③ 代码签名证书采购；④ AGPL 商业模式法务确认。这四项**不阻塞开发**，按 SPEC 默认值先行。

## 6. 完成的定义（DoD）

v2.0.0 = 以下全部为真：

- [ ] SPEC §16 六个里程碑门禁报告齐全（`gate-reports/`）。
- [ ] 白标验收 0 命中；品牌向导对任意公司生效。
- [ ] 四大模块（总控台/需求追溯/资产库/审阅工作台）真实可用且互相打通。
- [ ] 18 个 P0 全部修复且有测试证据。
- [ ] 商务标+技术方案导出结构化 docx，正式/审阅双版本，快照 hash 可复核。
- [ ] 密钥加密、隐私属实、授权双通道、AGPL 交付材料齐全。
- [ ] 干净 Win10/11 全流程验收通过；商业审计 §10 发布门禁清单全勾有证据。

达不到就不叫 v2.0.0，宁可推迟不可带病发布。
