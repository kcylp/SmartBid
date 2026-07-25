# 交付报告 · TASK-20260725-004 · r1

- 执行者：WORKER_AGENT（codex）
- 分支：`codex/v2-m2-project-domain`
- 任务设计基线：`56517f19f2b191cd7d01a3281e86e4393963bab0`
- 实际执行基线：`57717f8`（TASK-20260725-003 已完成并合入当前分支后开始本任务）
- 功能实现 HEAD：`8aeb9fd`
- 最终证据提交：由本报告与截图提交后写入 collab snapshot
- 日期：2026-07-25
- 最终原生模块状态：Electron 41.10.2 / Node 24.18.0 / ABI 145

## 实施提交

1. `d5c92e8 fix: keep application dialogs reachable`
2. `b4d71b1 fix: let writing inputs adapt to available height`
3. `b887735 fix: fit desktop workbench to short displays`
4. `47e307d fix: allocate writing space by content`
5. `56ecddd fix: keep technical writing controls reachable`
6. `8aeb9fd fix: adapt writing header to workspace width`

每项行为按任务拆分提交；本报告、截图和审计交接另作证据提交。

## 改动文件

相对实际执行基线 `57717f8`，功能提交只修改以下 9 个文件：

```text
client/electron/main.cjs
client/electron/windowSizing.cjs
client/scripts/responsive-dialog-contracts.test.cjs
client/scripts/window-sizing.test.cjs
client/src/features/bid-writing/components/DocumentWritingWorkbench.tsx
client/src/features/technical-plan/pages/ContentEditPage.tsx
client/src/styles/feature-bid-writing.css
client/src/styles/feature-technical-plan.css
client/src/styles/shared-dialog.css
```

未修改 `tokens.css`，未修改业务规则、AI 提示词、生成算法、schema、IPC ABI 或依赖清单。

## 验收标准逐条证据

### AC-01 `.app-dialog` 高度与滚动约束

- `client/src/styles/shared-dialog.css:243-259`
  - 弹窗改为纵向 flex 容器。
  - `max-height: min(90vh, calc(100vh - 2rem))`。
  - 外层 `overflow: hidden`。
- `client/src/styles/shared-dialog.css:269-278`
  - message 使用 `min-height: 0`、`flex: 1 1 auto`、`overflow: auto`。
- `client/src/styles/shared-dialog.css:301-305`
  - actions 使用 `flex: 0 0 auto`，长内容时按钮不被挤出。
- 回归测试：`client/scripts/responsive-dialog-contracts.test.cjs:23-34`。
- 独立提交：`d5c92e8`。

### AC-02 超长确认弹窗

- 两档证据：`10-long-confirm-dialog.png`。
- 1280×720 外框下正文区域可滚动，“取消/确认”按钮始终可见。
- 1366×768 外框下同样成立。
- 使用真实 `ConfirmDialogProvider.tsx:104` 的 `.app-dialog` 生产结构和生产 CSS。

### AC-03 R-1 独立提交

```text
d5c92e8 fix: keep application dialogs reachable
 client/scripts/responsive-dialog-contracts.test.cjs | 30 ++++++++++++++++++++++
 client/src/styles/shared-dialog.css                 |  9 +++++++
 2 files changed, 39 insertions(+)
```

该提交只包含统一弹窗可达性修复及对应回归断言。

### AC-04 提示词输入框不再硬顶

- `client/src/styles/feature-bid-writing.css:560-565`：长期写作要求保留可用初始高度，不再包含 `max-height: 180px`。
- `client/src/styles/feature-bid-writing.css:723-737`：任务输入框不再包含 `max-height: 160px`。
- 截图：`01-writing-prompt-resized.png`，显示输入框可纵向扩展且未遮挡后续操作。
- 回归测试：`client/scripts/responsive-dialog-contracts.test.cjs:36-47`。

### AC-05 四处 textarea 的 rows 兜底

- `client/src/features/bid-writing/components/DocumentWritingWorkbench.tsx:875-877`：长期要求 `rows={6}`。
- `client/src/features/bid-writing/components/DocumentWritingWorkbench.tsx:949-952`：对话输入 `rows={5}`。
- `client/src/features/bid-writing/components/DocumentWritingWorkbench.tsx:975-978`：草稿 `rows={16}`。
- `client/src/features/technical-plan/pages/ContentEditPage.tsx:1513-1515`：重新生成要求 `rows={8}`。

### AC-06 HTML 图片类型弹窗不裁切

- `client/src/styles/feature-technical-plan.css:1877-1885`
  - 宽度保持视口约束。
  - textarea 使用 `height: clamp(8rem, 38vh, 16.25rem)`。
  - `min-height: 0` 恢复父弹窗收缩契约。
- 截图：`14-html-image-types-card.png`。
- 回归测试：`client/scripts/responsive-dialog-contracts.test.cjs:49-56`。

### AC-07 Windows 显示缩放

根因不是字体缩放本身，而是 BrowserWindow 的首选尺寸和最小尺寸没有夹在 Electron 返回的 DIP 工作区内；在 150% 缩放下，物理 1920×1080 的有效工作区接近 1280×720，旧的 `minHeight: 720` 可能大于扣除任务栏后的可用高度。

修复：

- `client/electron/windowSizing.cjs:1-14`：将首选宽高和最小宽高分别限制在 `screen.getPrimaryDisplay().workAreaSize` 内。
- `client/electron/main.cjs:320-334`：创建窗口前读取 Electron DIP 工作区并使用计算结果。
- 不设置 `zoomFactor`、`setZoomLevel` 或 `setZoomFactor`，不缩小用户内容。
- 回归测试：`client/scripts/window-sizing.test.cjs:10-34`。
- 实测使用 DPR 1.5，详见“取证环境”。

### AC-08 按高度的媒体查询

- `client/src/styles/feature-bid-writing.css:1237-1269`：增加 `@media (max-height: 46rem)`，降低短视口工作台高度地板并允许 body 滚动。
- `client/src/styles/feature-technical-plan.css:3952-3973`：短视口下技术工作台纵向滚动、step body 自动高度、工具栏回归正常文档流。
- 未通过缩小字号达标；测试明确断言短视口规则不含 `font-size`。

### AC-09 内容生成配置长列表可滚动

- `client/src/styles/feature-technical-plan.css:2310-2318`：`.content-generation-config-list` 具备 `min-height: 0`、`overflow: auto` 和稳定滚动条槽。
- 截图：`13-content-generation-config-list.png`。
- 回归测试：`client/scripts/responsive-dialog-contracts.test.cjs:85-91`。

### AC-10 “资料分析”空间分配失衡

根因：`.bid-writing-main` 使用固定比例/固定高度分配分析区和编辑区，空分析内容仍占据大块空间，真正写作区被压缩。

修复：

- `client/src/styles/feature-bid-writing.css:571-588`
  - main 改为 `grid-template-rows: auto minmax(17.5rem, 1fr)`。
  - 分析区按内容占用，并用 `max-height: clamp(9rem, 26vh, 15rem)` 限制长内容。
- `client/src/styles/feature-bid-writing.css:592-600`
  - 长分析内容在自己的区域滚动。
- 改后截图：`02-material-analysis-empty.png`。
- 长内容契约测试：`client/scripts/responsive-dialog-contracts.test.cjs:73-83`。

### AC-11 全量弹窗/面板清单

仓库共有 35 个 `Dialog.Content` 调用点，均有两档证据。结论列中的“通过”表示内容、滚动区和操作按钮在该档可达。

| # | 弹窗/面板 | file:line | 证据编号 | 1280×720 | 1366×768 |
|---:|---|---|---:|---|---|
| 1 | GPU 加速提示 | `client/src/app/GpuHardwareAccelerationPrompt.tsx:59` | 16 | 通过 | 通过 |
| 2 | 授权状态提示 | `client/src/app/LicenseStatusPrompt.tsx:69` | 17 | 通过 | 通过 |
| 3 | 必需在线服务提示 | `client/src/app/RequiredOnlineServicesPrompt.tsx:34` | 18 | 通过 | 通过 |
| 4 | 支持与关于 | `client/src/components/Sidebar.tsx:288` | 03 | 通过 | 通过 |
| 5 | 招标来源配置 | `client/src/features/bid-opportunity/pages/BidOpportunityPage.tsx:379` | 07 | 通过 | 通过 |
| 6 | 商务 Word 导出进度 | `client/src/features/export-format/pages/ExportFormatPage.tsx:1354` | 24 | 通过 | 通过 |
| 7 | 模板全屏预览 | `client/src/features/export-format/pages/ExportFormatPage.tsx:1389` | 09 | 通过 | 通过 |
| 8 | 删除模板确认 | `client/src/features/export-format/pages/MyTemplatesPage.tsx:136` | 25 | 通过 | 通过 |
| 9 | 图片知识库预览 | `client/src/features/image-knowledge-base/pages/ImageKnowledgeBasePage.tsx:217` | 26 | 通过 | 通过 |
| 10 | 图片知识库编辑 | `client/src/features/image-knowledge-base/pages/ImageKnowledgeBasePage.tsx:286` | 27 | 通过 | 通过 |
| 11 | 知识库迁移 | `client/src/features/knowledge-base/pages/KnowledgeBasePage.tsx:1159` | 22 | 通过 | 通过 |
| 12 | 知识来源查看 | `client/src/features/knowledge-base/pages/KnowledgeBasePage.tsx:1437` | 23 | 通过 | 通过 |
| 13 | 废标检查配置 | `client/src/features/rejection-check/pages/RejectionCheckPage.tsx:1939` | 32 | 通过 | 通过 |
| 14 | 标书章节选择 | `client/src/features/technical-plan/components/BidSectionSelectorDialog.tsx:32` | 33 | 通过 | 通过 |
| 15 | 招标解析配置 | `client/src/features/technical-plan/pages/BidAnalysisPage.tsx:691` | 28 | 通过 | 通过 |
| 16 | 分节模式警告 | `client/src/features/technical-plan/pages/BidAnalysisPage.tsx:824` | 29 | 通过 | 通过 |
| 17 | 内容生成配置 | `client/src/features/technical-plan/pages/ContentEditPage.tsx:1215` | 13 | 通过 | 通过 |
| 18 | HTML 图片类型 | `client/src/features/technical-plan/pages/ContentEditPage.tsx:1449` | 14 | 通过 | 通过 |
| 19 | 最低字数选择 | `client/src/features/technical-plan/pages/ContentEditPage.tsx:1476` | 30 | 通过 | 通过 |
| 20 | 小节重新生成 | `client/src/features/technical-plan/pages/ContentEditPage.tsx:1507` | 31 | 通过 | 通过 |
| 21 | 图片预览 | `client/src/features/technical-plan/pages/ContentEditPage.tsx:1529` | 15 | 通过 | 通过 |
| 22 | 目录生成配置 | `client/src/features/technical-plan/pages/OutlineEditPage.tsx:1114` | 34 | 通过 | 通过 |
| 23 | 离开目录排序 | `client/src/features/technical-plan/pages/TechnicalPlanHome.tsx:1431` | 35 | 通过 | 通过 |
| 24 | 切换工作流 | `client/src/features/technical-plan/pages/TechnicalPlanHome.tsx:1453` | 36 | 通过 | 通过 |
| 25 | 技术导出模板选择 | `client/src/features/technical-plan/pages/TechnicalPlanHome.tsx:1480` | 37 | 通过 | 通过 |
| 26 | 技术 Word 导出进度 | `client/src/features/technical-plan/pages/TechnicalPlanHome.tsx:1615` | 38 | 通过 | 通过 |
| 27 | AI HTTP 错误 | `client/src/shared/ui/AiHttpErrorDialogProvider.tsx:63` | 19 | 通过 | 通过 |
| 28 | 通用确认 | `client/src/shared/ui/ConfirmDialogProvider.tsx:104` | 10 | 通过 | 通过 |
| 29 | 通用输入 | `client/src/shared/ui/ConfirmDialogProvider.tsx:130` | 06 | 通过 | 通过 |
| 30 | 详细帮助 | `client/src/shared/ui/DetailHelpLink.tsx:18` | 05 | 通过 | 通过 |
| 31 | 文档解析提示 | `client/src/shared/ui/DocumentParseNoticeProvider.tsx:39` | 05 | 通过 | 通过 |
| 32 | Markdown 编辑器全屏 | `client/src/shared/ui/MarkdownEditor.tsx:94` | 20 | 通过 | 通过 |
| 33 | Markdown 全屏查看 | `client/src/shared/ui/MarkdownFullscreenViewer.tsx:50` | 21 | 通过 | 通过 |
| 34 | 离线授权激活 | `client/src/shared/ui/OfflineLicenseActivationDialog.tsx:104` | 04 | 通过 | 通过 |
| 35 | 新建文档类型确认 | `client/src/shared/ui/SecondaryMenuPage.tsx:148` | 08 | 通过 | 通过 |

补充工作台/面板证据：

- `00-home.png`：应用主界面。
- `01-writing-prompt-resized.png`：写作输入框纵向扩展。
- `02-material-analysis-empty.png`：资料分析空间分配。
- `11-technical-writing-requirements.png`：技术要求区域与工具栏。
- `12-editable-draft-panel.png`：可编辑草稿。

### AC-12 T-1/T-2 回归测试

- T-1：`client/scripts/responsive-dialog-contracts.test.cjs:23-34`。
- T-2：`client/scripts/responsive-dialog-contracts.test.cjs:36-47`。
- 本任务实际新增 11 个窗口尺寸/样式契约测试，其中响应式 8 个、窗口 DIP 尺寸 3 个。
- `npm run test:node`：210/210 通过。

### AC-13 Node 全量测试

ABI 状态：执行前运行 `npm run rebuild:node`，此阶段为 Node ABI。

```text
npm run test:node
tests 210
pass 210
fail 0
duration_ms 10748.8354
```

基线要求不少于 191，实际为 210。

### AC-14 Electron ABI 145

Node 测试后执行：

```text
npm run rebuild:electron
npm run test:electron
[native-smoke] electron=41.10.2 node=24.18.0 modules=145 platform=win32 arch=x64
[native-smoke] better-sqlite3 loaded and queried successfully.
```

最终原生模块状态已恢复为 Electron ABI 145。

### AC-15 品牌、密钥、类型和构建门禁

```text
npm run verify:branding
Branding verification passed: SmartBid commercial package contains no legacy company or personal payment branding.

npm run verify:no-private-ai-config
Private AI configuration check passed: no bundled keys, environment files or CC Switch local data found.

npx tsc --noEmit
PASS

npm run build
2354 modules transformed
built in 24.86s
```

Vite 仅报告已有的“大于 500 kB chunk”优化提示，不是构建失败。

### AC-16 无新增裸固定尺寸

本任务新增适配规则使用 `min()`、`clamp()`、`vh`、`rem`、容器查询和工作区夹取；未为修复新增弹窗/工作台裸 `NNNpx` 定高。保留的既有 px 声明不属于本任务新增尺寸。

对应回归断言：

- `client/scripts/responsive-dialog-contracts.test.cjs:58-70`
- `client/scripts/responsive-dialog-contracts.test.cjs:108-118`
- `client/scripts/window-sizing.test.cjs:10-34`

### AC-17 改动清单与仓库状态

```text
git diff --name-only 57717f8..8aeb9fd
client/electron/main.cjs
client/electron/windowSizing.cjs
client/scripts/responsive-dialog-contracts.test.cjs
client/scripts/window-sizing.test.cjs
client/src/features/bid-writing/components/DocumentWritingWorkbench.tsx
client/src/features/technical-plan/pages/ContentEditPage.tsx
client/src/styles/feature-bid-writing.css
client/src/styles/feature-technical-plan.css
client/src/styles/shared-dialog.css

git diff --check 57717f8..8aeb9fd
PASS
```

证据目录、报告和交接文件在最终证据提交中申报。未推送 origin、未新增 tag、未创建或修改 Release、未打包、未安装依赖。

## 取证环境与方法

- 真实 Electron 主窗口。
- 1280 档：外框 1280×720，renderer 约 1266×684 CSS px。
- 1366 档：外框 1366×768，renderer 约 1352×731 CSS px。
- `devicePixelRatio = 1.5`。
- 截图通过 Electron DevTools Protocol screencast 捕获 renderer，不是浏览器静态页面截图。
- 因 DPR 1.5，PNG 物理尺寸分别为：
  - 1280 档：1899×1026。
  - 1366 档：2028×1097。

证据限制与诚实披露：

- `00-15` 为真实应用流程/实际页面状态。
- `16-38` 为在真实 Electron renderer 中使用生产 DOM 契约、生产类名和生产 CSS 构造的受控状态夹具，用于覆盖启动条件、事件触发或需要大量业务数据才能出现的弹窗。
- `LicenseStatusPrompt.shouldShowPrompt()` 当前恒为 false，因此 17 是受控状态证据。
- GPU、必需在线服务属于启动条件弹窗；AI HTTP 错误和 Office 解析提示属于事件触发弹窗。
- 通用 confirm/prompt/Markdown 证据验证共享壳层，不代表每一种动态文案都单独截图。

## 截图尺寸与 SHA-256

路径前缀：

- A：`docs/v2-commercial/progress/TASK-20260725-004-evidence/1280x720/`
- B：`docs/v2-commercial/progress/TASK-20260725-004-evidence/1366x768/`

| 文件 | A 尺寸 | A SHA-256 | B 尺寸 | B SHA-256 |
|---|---|---|---|---|
| `00-home.png` | 1899×1026 | `fcddc897a6afe5b77416d46392e4489c7af3b1f84c8557d8865245c64f20120c` | 2028×1097 | `1c31e2f41afc4dbc2788976888a65be080eff62a722835b460d17db70a2fddf8` |
| `01-writing-prompt-resized.png` | 1899×1026 | `02b0c372e9f291f8b21c4688b230ad13d3c91cd574f2c318cf9f065ced94ea6d` | 2028×1097 | `3953dea8b6cb1dc4327bbe0419cadbd7f20d6a98ac5acda30eff6716c159576a` |
| `02-material-analysis-empty.png` | 1899×1026 | `6d235a39865e8460995fe2cee0966b29e2dc34b558864b46793ce5171887a153` | 2028×1097 | `691759189d58fbf64339470f0f2a2e383172d2dcb3f43af4b8bd3c348fde4465` |
| `03-support-dialog.png` | 1899×1026 | `31e12ed923666710d760541dc991d6f50cb3567b8a8b6533e26f6e8a61f0d916` | 2028×1097 | `a1ed725869a2f46dee7057a1b0e067904265e0dba027b61849fea8aafcb81caa` |
| `04-offline-license-dialog.png` | 1899×1026 | `d5fc1a8611aa13196b6810e04dbe7fcacebdc2ee667e6f2b2ad6f3efaa0a4dbb` | 2028×1097 | `60675ecac22ac3ccb7cdf24e69e3a8c3f3beaec8236f6307fdc7d9bd3fe1d11c` |
| `05-parser-help-dialog.png` | 1899×1026 | `fa2d79adbfafae387719dc5fb825b9353761c24fb3f499a591848453ba3c62c5` | 2028×1097 | `3d9bc51cd2312810bfb1e590f211bea1950a3a906ecd6a4a1afb807b58558d09` |
| `06-generic-prompt-dialog.png` | 1899×1026 | `d96a7012a6075a454f4c446b4248959235829f1399d0241a778a3f90ff4c1cc9` | 2028×1097 | `9481fa264b78408bc4ea90270b64fb2314540821d08751070b25945f08d9ad3c` |
| `07-bid-source-config-dialog.png` | 1899×1026 | `5ef851d7c717670d39d1de4980d56b9b0963f8a7a1c4e7a7a26fed58a28b4f60` | 2028×1097 | `c779f7c6f41353976dbac31f91fab2f69dcf7df18ae49f2232b3b1b3b0cc75f5` |
| `08-document-mode-dialog.png` | 1899×1026 | `d82b48d1db4f003148fb7bd841bb00f172c81e8a79dd11a281b5943854031f80` | 2028×1097 | `bc5d99ffab9477cc46d1586b6f5e6d25c8b8545467d830566b952605fb753814` |
| `09-template-fullscreen-preview.png` | 1899×1026 | `caab15a38c19bb99c863801244e590ee0d949b6e9fc9b732fb231fce27748587` | 2028×1097 | `84b5a06cacbfc31e745244a4adc49033517842564c7aa29b2ea755e8576997e1` |
| `10-long-confirm-dialog.png` | 1899×1026 | `434e45c1b8fe379d3d240d57653419389c15c39aaef047817ee2fb349f372535` | 2028×1097 | `f217742407974e9fa176ade84fdf324ad5e5cc58c3fa92cb0e38cc427ca91fa0` |
| `11-technical-writing-requirements.png` | 1899×1026 | `067b092be1ad44159aeb6cf85f051ff6c1eac127dbb3ba3067fed2dc0003df1e` | 2028×1097 | `1535479faf48076db0b6c08ed984df2243d32f11e49c795dc83875fed7dbe5c3` |
| `12-editable-draft-panel.png` | 1899×1026 | `a577b3b773499cfdc34b58d77a018b82471b97ef5751a4848c2b5d66e800a64e` | 2028×1097 | `6aa19f0454c240b92480c64a3e4654f809c02d114d6ef20d8edd5a285712d4af` |
| `13-content-generation-config-list.png` | 1899×1026 | `ef4f3a2237855bc595decccc42605bee5dd30de2926cf375806e71c8ecca0bd6` | 2028×1097 | `67640a1649be84ef05da77a4f9ef33a3d3dc4b1fcdc8bea543762f5dd3a07d5c` |
| `14-html-image-types-card.png` | 1899×1026 | `7093da7c43fee70b986185ce2679fc34c2ff24555e2f5f1fe9fbb39351cd6bc3` | 2028×1097 | `f607e69441e1c11752a3c6aa6e4cef6227e1959c19927bcb0cef423737638c81` |
| `15-image-preview-card.png` | 1899×1026 | `9bfb43278accd3540a40e2b5787cdc9805703c196f3369e8892225b3e97b7e78` | 2028×1097 | `b1788bbc5ef29095a2ac5a327e6c56a3a91707331ad8101a091d4e9213c265e7` |
| `16-gpu-acceleration-card.png` | 1899×1026 | `c51fd50b19f2fd48c4d00dac8ad5332acb117e782166d01cabfcd7ed2a626035` | 2028×1097 | `c4ec1a8a4a2ae923b3122cdbfce747bbf5f6f02c313f1fe1e9f02c461025b0a1` |
| `17-license-status-card.png` | 1899×1026 | `4d7086278d4184e22f46ac86eb59a36e753216610fdb7f1c5fd5a0d3caf73a4e` | 2028×1097 | `f723248eed69c121bdf5a7cc8c431ca8200b96d46f258193d17ad612c48c701c` |
| `18-required-online-services-card.png` | 1899×1026 | `a3d09bcab0145b581b11c01160c6dfa0887faa0ec9bb35096552c3ffe68b19e6` | 2028×1097 | `a6e77b1317ff3227252f7a196a2239eed5e086299b99da0b3034d2267860fe9f` |
| `19-ai-http-error-card.png` | 1899×1026 | `de9032b7bb1af9ee6d4d885802988a45b08c59aac2e884f3c9e9ceb7a123229f` | 2028×1097 | `cc1450f079de6fe36a84e987f627ee428b5a470c55c8ed21b55d818b489c10ba` |
| `20-markdown-editor-fullscreen-dialog.png` | 1899×1026 | `4e5b84d867a60557eb31369b50fb091c9cf5ea18ae2867d46b48bf332714169f` | 2028×1097 | `181c839afc7c98e3047e3cfa453091cb49294930769af6a29655fe161b568e0c` |
| `21-markdown-fullscreen-dialog.png` | 1899×1026 | `f67a8ab048eae1a3b744efd085fc094bfc3b9846556b1984d4dab55ebfa0a88e` | 2028×1097 | `503a2fee49bc0e766a8791ed4f4d68074db97f241d429bc0a0cd118067e20f7d` |
| `22-knowledge-migration-card.png` | 1899×1026 | `719363cc4911a3392b7b5bcf5a0b70184bbdb97533d10de8a0e6893b654c64d1` | 2028×1097 | `163c8bbfee524ac26d856426ecfcaa138e31bd85852d3c53d10253d6753754b1` |
| `23-knowledge-source-viewer.png` | 1899×1026 | `1a8ef0ef55b4a5605097883aefc138f957457758d80dadce9f12a7c49b7cc222` | 2028×1097 | `50d1dbd9b9015b96acebc28bd8d59c02c1adb805e6df9d70717897398d0f9992` |
| `24-export-test-progress-card.png` | 1899×1026 | `6820e334e9c334b92d6369b9a8c3f6798e184c97674a60620c7ce86da66711ec` | 2028×1097 | `96e09f112856c3471ab23ab51d1ed21912e86a9694a45008bb4ef50d606a7bb4` |
| `25-template-delete-dialog.png` | 1899×1026 | `82942f279222b4aba1e2be0ff951aac669ff5099e1f656ebd268e43e6e8be439` | 2028×1097 | `f8d1dba24d14da6331781c636b69e7cf2f52e49ee79952685e47e799ec130290` |
| `26-image-library-preview.png` | 1899×1026 | `8506924a1b91ac688807fed52baad473b7f0011f13cf01ba305c5bb48c113753` | 2028×1097 | `5081afc2f6b9d038d48af2a07163d62b52a70117d8562997e2a9ea9587e0add1` |
| `27-image-library-edit-card.png` | 1899×1026 | `fbe334aac0c243ac8b318aa7411f30aaf6444eb63da64b65011ba4517a083d39` | 2028×1097 | `ff63e0550b598ed364d721df01b24c0d1adf3cb23d8626745368683866341ac2` |
| `28-bid-analysis-config-card.png` | 1899×1026 | `df718d2ee38176f25fda3ad73966138b34f827fa5426ff3eadfed1f3e16fc2b0` | 2028×1097 | `913ae76ea37da7ac364bbd41390b0df7cb28828cdaac7bd221117c79a5080869` |
| `29-section-mode-warning.png` | 1899×1026 | `c161a2562310175dd742341151f4047910f9baafaedbf4a4aab472859de6b4cd` | 2028×1097 | `56358c13a78be3128434aee06159ff205889f4b4f64469ca34928ea2ec233a1e` |
| `30-minimum-words-choice.png` | 1899×1026 | `6397ab91bfb1782649e3e763cdc42dc106286672ae674df1a94d7e7455509fe3` | 2028×1097 | `6b421c2fe5eb93f493c0f33d77d68dab2573a6592f848b93f3d642374882b64f` |
| `31-section-regenerate-card.png` | 1899×1026 | `de342bd76790befc6275bdac3ff341573484286c6fb7a0d8a94eecb0ad1cf56a` | 2028×1097 | `ba0e5d60fcee30278f55413496751639a676e389c31676081d535e70d6f775aa` |
| `32-rejection-check-config-card.png` | 1899×1026 | `2a6bb96c60ce39cc2dd4f1d75660a6ee49b6d992c1f17cc0139bf2a4e55c7def` | 2028×1097 | `9df8f267a91faa9c5d5023a8df85559ac94f3c8004f89c90296000f8a3f4c440` |
| `33-bid-section-selector-card.png` | 1899×1026 | `459cc49d416abdcb40c379596dee8f638722340762400825b8652ef80e877f09` | 2028×1097 | `f34e997646a8229eee2f97e5e7e615177e1089c86b1385127c01b56800bdc213` |
| `34-outline-generation-config-card.png` | 1899×1026 | `1e6dea92a86f1be732efaf901542c25eef6c25609bbd41a6ca7e17287a51bceb` | 2028×1097 | `3c42dbe3586c0398b4f1c8ac37eecee1c2ce3e06dcbe01a530c82ec343585987` |
| `35-outline-sort-leave-card.png` | 1899×1026 | `55de03746067a82c622ca2ef04fb267c22aaccb953c8c9bc6c9725e6e35cfd68` | 2028×1097 | `b12d423ed5c4f1c48e2491943b018a1dce0d7480c7d169c889d3d2f3068a316b` |
| `36-workflow-switch-card.png` | 1899×1026 | `c99e55402ec6a372b4b0a888fbecc0a0c943b8dc426e6e03938e7236e83143d7` | 2028×1097 | `ce3a58ba47ad593eb796d601d591abe29e4ad82c25146067c05a19e446cac4f7` |
| `37-export-template-select-dialog.png` | 1899×1026 | `3cba27de443f1d4e6b53c672b022aabee80c410a03eea136720dd1c92d966875` | 2028×1097 | `65f6723904b968ac0841b5241f74be4f4a648c13c88766c338ad5b0ea0ce77c2` |
| `38-technical-export-progress-card.png` | 1899×1026 | `b48face3bcc2b66fa0cfbbca0921fc0322e06f615bb108423f8be75a0bf728d9` | 2028×1097 | `8966372e86171fbefda2fbd0c87550103b29a916d4cc6b67b91880e40e7f13df` |

## 边界声明

- 未修改 `tokens.css`。
- 未修改业务逻辑、AI 提示词内容或生成算法。
- 未修改 schema 或 `window.citichic`。
- 未新增第三方依赖，也未执行依赖安装。
- 未打包 EXE/ZIP。
- 未推送 origin。
- 未打 tag。
- 未创建或修改 GitHub Release。
- 未实施 TASK-20260725-002。

## 结论

TASK-20260725-004 的 17 项验收标准均具备代码、自动测试或两档 Electron 截图证据。请 AUDITOR_AGENT 以最终冻结提交为唯一对象独立复验；WORKER_AGENT 不自批合并。
