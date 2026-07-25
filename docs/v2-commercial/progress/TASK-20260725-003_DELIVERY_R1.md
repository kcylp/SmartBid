# 交付报告 · TASK-20260725-003 · r1

- 执行者：WORKER_AGENT（codex）
- 分支：`codex/v2-m2-project-domain`
- 冻结基线：`56517f19f2b191cd7d01a3281e86e4393963bab0`
- 功能实现 HEAD：`8faca4080fd175d2c990cc15b47bef7f9d2d334d`
- 最终冻结提交：由本报告与截图提交完成后写入 collab snapshot
- 日期：2026-07-25
- 最终原生模块状态：Electron 41.10.2 / Node 24.18.0 / ABI 145

## 实施提交

1. `458881d fix: clarify bid document entry labels`
2. `0aab8df feat: distinguish bid workflow icons`
3. `fb4e5f1 feat: confirm new bid document mode`
4. `6b48c4c feat: keep bid document mode visible`
5. `8faca40 test: guard bid document mode entry`

R-1 文案纠偏按要求独立提交；后续提交分别对应图标、入口确认、模式标识和回归测试。

## 验收标准逐条证据

### AC-01 入口文案纠偏

实现位置：

- `client/src/app/menuConfig.ts:7`
- `client/src/app/menuConfig.ts:10-12`
- `client/src/app/menuConfig.ts:22-24`

前后对照：

| 项目 | 修改前 | 修改后 |
|---|---|---|
| 分组说明 | `技术方案与商务标编制` | `按交付物选择：商务标书或技术方案` |
| 技术入口 | `生成技术方案` / `根据招标文件重头编写一份标书` | `技术方案编制` / 面向技术人员，输出技术路线、系统方案、实施与服务内容 |
| 商务入口 | `商务标` | `商务标书编制`，标签可直接检索“标书” |

回归断言：

```text
technical plan entry never describes its deliverable as a bid document
business bid entry exposes the searchable 标书 keyword in its label
```

### AC-02 R-1 独立提交

命令：

```powershell
git show --stat --oneline 458881d
```

结果：

```text
458881d fix: clarify bid document entry labels
 client/src/app/menuConfig.ts | 10 +++++-----
 1 file changed, 5 insertions(+), 5 deletions(-)
```

该提交只修改 `client/src/app/menuConfig.ts`。

### AC-03 三个入口图标和颜色两两不同

实现证据：

- `client/src/components/Sidebar.tsx:28-32`
  - `technical-plan` → `TechnicalPlanIcon`
  - `existing-plan-expansion` → `ExpansionIcon`
  - `business-bid` → `BriefcaseIcon`
- `client/src/styles/shared-components.css:425-440`
  - 商务标书：红色 `#9b263c`
  - 技术方案：青色 `#126070`
  - 已有方案扩写：蓝色 `#315c99`

测试 `sidebar assigns distinct icons to the three document workflow entries` 验证三个映射的组件名去重后数量为 3。

### AC-04 新建时出现真实类型确认

真实 Electron 截图：

`docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-04-new-document-mode-dialog.png`

截图显示“这次要编制哪一种文件？”选择框，并明确对照：

- 商务标书：报价、资质、承诺与商务响应
- 技术方案：技术路线、系统功能与实施方案

实现位置：

- `client/src/shared/ui/SecondaryMenuPage.tsx:140-196`
- `client/src/shared/services/documentModeEntry.mjs:1-14`

### AC-05 已有项目继续工作不重复弹窗

真实 Electron 截图：

`docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-05-existing-business-opens-without-dialog.png`

实测方法：

1. 使用隔离的 `SMARTBID_SMOKE_USER_DATA_DIR` 启动真实 Electron 应用。
2. 完成管理员初始化和登录。
3. 从新建确认框进入商务标书流程。
4. 填写长期要求：`现有商务项目：保持报价、资质与承诺章节结构，缺失信息标记待补充。`
5. 点击“保存长期要求”，确认出现“长期写作要求已保存”。
6. 返回“标书生成”，再次进入“商务标书编制”。
7. 应用直接打开商务工作台；页面中标题“这次要编制哪一种文件？”的数量为 0。

判定逻辑：

- `client/src/shared/services/documentModeEntry.mjs:38-47`
- `client/src/shared/services/documentModeEntry.mjs:78-84`
- `client/src/shared/ui/SecondaryMenuPage.tsx:55-69`

### AC-06 选择结果被真实工作流消费

实现位置：

- `client/src/shared/ui/SecondaryMenuPage.tsx:84-89`
- `client/src/shared/services/documentModeEntry.mjs:86-90`

选择 `business` 会导航到真实 `business-bid` 工作流；选择 `technical` 会导航到真实 `technical-plan`，从“已有方案扩写”入口选择技术类时保留 `existing-plan-expansion`。结果直接决定后续加载哪套资料结构、工作台和流程，不是问完即丢。

测试：

```text
document mode selection resolves to different real workflow routes
```

### AC-07 两条流程的模式徽标持续可见

商务标书真实截图：

`docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-07-business-workbench-badge.png`

技术方案真实截图：

`docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-07-technical-workbench-badge.png`

两张截图均在工作台顶部主视觉区显示“当前：商务标书”或“当前：技术方案”，并使用不同主题色。

实现位置：

- `client/src/features/bid-writing/components/DocumentWritingWorkbench.tsx:767-780`
- `client/src/styles/feature-bid-writing.css:14-27`
- `client/src/styles/feature-bid-writing.css:64-95`

### AC-08 技术方案折叠态仍有明确标识

真实 Electron 截图：

`docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-08-technical-collapsed-banner.png`

工作台折叠后，六步流程上方仍持续显示“当前文档：技术方案 / 生成技术方案”横幅。

实现位置：

- `client/src/features/technical-plan/pages/TechnicalPlanHome.tsx:1302-1314`
- `client/src/styles/feature-technical-plan.css:11-71`

### AC-09 `.is-business` / `.is-technical` 样式真实存在

实现位置：

- `client/src/styles/feature-bid-writing.css:14-27`
- `client/src/styles/feature-bid-writing.css:88-110`

样式分别控制顶部边线、标题栏背景、模式徽标和 kicker 颜色，已由两张 AC-07 真机截图验证渲染结果。

### AC-10 回归测试存在且通过

测试文件：

`client/scripts/document-mode-guardrails.test.cjs`

关键断言：

- T-1：`client/scripts/document-mode-guardrails.test.cjs:21-24`
- T-2：`client/scripts/document-mode-guardrails.test.cjs:26-29`
- T-3：`client/scripts/document-mode-guardrails.test.cjs:31-39`

该文件共新增 10 个真实断言，另覆盖空工作区弹窗、已有商务内容不弹、已有技术进度不弹、真实路由分流、图标去重、模式样式和折叠态横幅。

全量测试输出中上述 10 项均为 PASS。

### AC-11 Node 全量测试

命令：

```powershell
cd client
npm run test:node
```

结果：

```text
tests 199
pass 199
fail 0
cancelled 0
skipped 0
todo 0
```

命令按项目脚本先执行 `npm run rebuild:node`，再运行 `node --test`。结果高于任务书要求的 192。

### AC-12 Electron ABI 145

Node 测试结束后执行：

```powershell
cd client
npm run test:electron
```

结果：

```text
[native-smoke] electron=41.10.2 node=24.18.0 modules=145 platform=win32 arch=x64
[native-smoke] better-sqlite3 loaded and queried successfully.
```

报告完成时仓库处于 Electron ABI 145。

### AC-13 品牌、安全、类型与构建门禁

实际命令与结果：

| 命令 | 结果 |
|---|---|
| `npm run verify:branding` | PASS，无旧公司或个人收款品牌残留 |
| `npm run verify:no-private-ai-config` | PASS，无打包密钥、环境文件或 CC Switch 本机数据 |
| `npx tsc --noEmit` | PASS，退出码 0 |
| `npm run build` | PASS，Vite 转换 2354 modules，`built in 25.42s` |

Vite 仅报告大 chunk 性能建议，没有构建错误。

### AC-14 Git 范围、工作树与发布边界

功能实现阶段命令：

```powershell
git diff --check 56517f1..HEAD
git diff --stat 56517f1..HEAD
git log --oneline 56517f1..HEAD
git show --stat --oneline 458881d
git status --short
```

`git diff --check` 退出码 0。功能实现改动为下列 11 个源码/测试文件：

1. `client/scripts/document-mode-guardrails.test.cjs`
2. `client/src/app/menuConfig.ts`
3. `client/src/components/Sidebar.tsx`
4. `client/src/features/bid-writing/components/DocumentWritingWorkbench.tsx`
5. `client/src/features/technical-plan/pages/TechnicalPlanHome.tsx`
6. `client/src/shared/services/documentModeEntry.d.mts`
7. `client/src/shared/services/documentModeEntry.mjs`
8. `client/src/shared/ui/SecondaryMenuPage.tsx`
9. `client/src/styles/feature-bid-writing.css`
10. `client/src/styles/feature-technical-plan.css`
11. `client/src/styles/shared-components.css`

交付证据另新增：

12. `docs/v2-commercial/progress/TASK-20260725-003_DELIVERY_R1.md`
13. `docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-04-new-document-mode-dialog.png`
14. `docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-05-existing-business-opens-without-dialog.png`
15. `docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-07-business-workbench-badge.png`
16. `docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-07-technical-workbench-badge.png`
17. `docs/v2-commercial/progress/TASK-20260725-003-evidence/AC-08-technical-collapsed-banner.png`

范围核对：

- 未修改 `AppRouter`、`SectionId` 或 IPC/schema 冻结项。
- 未修改提示词、生成算法或无关业务逻辑。
- 未实施中途文档类型切换。
- 未实施 TASK-20260725-004 的窗口尺寸或显示缩放改动。
- 未安装新依赖。
- 未执行 `git push`。
- 未创建 tag。
- 未创建或修改 GitHub Release。

## 真机证据目录

```text
docs/v2-commercial/progress/TASK-20260725-003-evidence/
```

目录内 5 张 PNG 均已人工打开核对，内容与对应 AC 一致。

## 审计建议

请 AUDITOR_AGENT 独立复验：

1. 用空工作区进入三个文档入口，确认弹窗出现且选择结果进入对应真实流程。
2. 在商务和技术工作区各保存一项内容，再次进入时确认不弹窗。
3. 收起技术方案工作台，确认六步流程上方横幅仍可见。
4. 运行 `npm run test:node` 后务必再运行 `npm run test:electron`，最终恢复 ABI 145。
5. 用冻结提交执行 `git diff --stat 56517f1..<冻结提交>`，确认与本报告 17 项清单完全一致。
