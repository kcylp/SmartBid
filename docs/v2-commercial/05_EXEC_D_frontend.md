# EXEC-D · 前端工作台 Agent

> 角色：React/UI 工程师 | 里程碑：M0/M2/M3/M4/M5 | 上游：`01_DEV_SPEC.md` §4/§8/§9 + 商业审计 §6/§8 | 分支：`feat/v2-frontend`
> 依赖：对应 IPC 域由 EXEC-C 先行或以 mock 契约并行

## 目标

四个新 feature 页面 + 一级导航重构 + 全局健壮性修复，风格为高密度企业工作台。

## 任务清单

### D1 全局健壮性（M0，最先做）
- P0-18：`AppRouter.renderPage` 包 ErrorBoundary（fallback 含错误信息+重试）。
- P0-5：`main.tsx` token-stats 窗口包 `AppProviders`。
- P0-6/P0-7：`developer-test` 与三个开发者菜单项路由补齐或删菜单；default case 返回"页面不存在"可恢复页（P2-5）。
- P0-8:new-template/export-format 重复路由二选一清理。
- P0-11：`normalizeUpdateChannel` 假函数——删更新渠道下拉（保留 github 单渠道文案）。
- P2-1 侧栏折叠持久化、P2-2 版本号动态读取。

### D2 一级导航重构（M2）
- 按 SPEC §4.1 七大区重排 `navigation.ts` + `menuConfig.ts` + `AppRouter.tsx`；创建 `toolbarConfig.tsx` 或删除 AGENTS.md 引用（P0-16 配合 EXEC-H）。
- 未完成功能不占一级入口；所有页面 React.lazy。

### D3 投标项目总控台（M2）
- `features/project-control/ProjectControlPage.tsx` 替代现首页：
  - 顶部：搜索/阶段/负责人筛选 + 新建项目 + 导入招标文件。
  - 主区：项目表格（编号/客户/截止倒计时/负责人/阶段/决策/完成度条/风险/最近导出）。
  - 右栏：选中项目风险、待补资料、资质到期、最近活动。
- 完成度只展示 `projects:get-dashboard` 返回的规则计算值，前端不自算。
- 从雷达公告"创建项目"入口打通。

### D4 需求追溯矩阵（M3）
- `features/requirements-matrix/`：左筛选（类别/强制性/状态/风险）、中条款表（点击可定位原文 locator）、右绑定面板（响应章节/证据/资质/finding 处理）。
- 操作：确认/合并/拆分/不适用/绑定/解绑/解决 finding；全部走 IPC，无本地状态兜底写。

### D5 企业资产库（M4）
- `features/enterprise-assets/`：左类型标签树、中资产表（状态文字标签+图标，不只靠颜色）、右详情（版本时间线/结构化事实/使用限制/匹配记录/到期提醒）。
- 过期/受限资产在推荐与选择器里默认灰置并注明原因。

### D6 有出处审阅工作台（M5）
- `features/review-workbench/`：三栏——章节树+条款覆盖状态 / 正文编辑+AI diff 提案（接受/拒绝/锁定/解锁）/ 出处面板（引用列表，点击定位 PDF 页、DOCX 段落路径、Excel 单元格）。
- AI 提案以 diff 视图展示，接受后才合入版本；locked 章节编辑器只读并显示锁定者。
- 与商务标/技术方案现有入口融合（入口跳转，不重写旧页）。

### D7 视觉与适配（贯穿）
- 圆角≤8px、1px 中性边框、清理大面积渐变/发光/卡片嵌套；主色从品牌配置取。
- 1280×720/1440×900/1920×1080 × 100%/125%/150% 缩放无溢出遮挡；浮动工具条固定化。
- 雷达页 `prompt()` → Radix Dialog（P1-4）、公告分页（P1-5）、删除关键词二次确认（P2-6）。

### D8 全流程对话式需求输入（SPEC §17.1，与 EXEC-C 的 groundedAiService 配合）
- 技术方案：STEP01 需求区强化（多条累积/示例/历史加载）；STEP03 要求回顾卡可编辑；STEP05 前 Prompt 预览弹窗（可改后再生成）；生成中底部"追加要求"输入栏；STEP06 每章节"再扩写/不满意+原因"。
- 商务标：对话工作台保持，补引用连线（哪段草稿来自哪份资料/哪次对话）。
- 所有用户要求随项目持久化并可回看。

### D9 窗口管理与顶级体验（SPEC §17.3/§17.5）
- F11 全屏切换、最大化/还原、记住窗口 bounds（多显示器越界回落主屏）；最小 1280×720。
- 全屏/最大化布局自适应铺满，禁止固定窄列+两侧空白。
- 快捷键：Ctrl+S/Ctrl+F/Ctrl+N/F11/Ctrl+/（快捷键面板）。
- 全局搜索（顶栏）：项目/文档/条款/资产，SQLite FTS。
- 生成类操作流式输出+可中断；长任务后台+进度+完成通知。
- 危险操作二次确认+软删除回收站（30 天）；编辑器 undo/redo。
- 首启引导与各模块空态 3 步引导。
- 每页过 SPEC §17.4 排版清单（含 2560×1440），截图归档。

## 禁止

- Renderer 直接访问 Node/fs/ipcRenderer；绕过 `window.citichic`。
- 前端本地计算完成度/资产状态等规则值。
- 保留任何白屏或"即将推出"占位一级入口。

## 验收

tsc/vite build 过；全菜单巡检无白屏；三分辨率×三缩放截图存 `docs/v2-commercial/screenshots/`；异步操作四态齐全；跨项目事件丢弃逻辑生效。
