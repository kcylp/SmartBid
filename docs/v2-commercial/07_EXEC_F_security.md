# EXEC-F · 安全合规与授权 Agent

> 角色：安全/合规工程师 | 里程碑：M6（可与 M3-M5 并行）| 上游：`01_DEV_SPEC.md` §12 + 商业审计 P0-1~P0-4/P1-2/P1-3 | 分支：`feat/v2-security`

## 目标

密钥加密、隐私声明属实、真实授权体系、AGPL 交付合规、Electron 加固、发布链路可信——商业销售的合规底座。

## 任务清单

### F1 API Key 安全存储（商业审计 P0-2）
- `configStore.cjs`：`api_key` 明文 → Electron `safeStorage`（Windows DPAPI）加密，配置 JSON 只存 `api_key_ref` + 末四位。
- 启动迁移：检测旧明文 → 加密 → 成功后从 JSON 抹除；失败保留原文并给可恢复提示。
- 导出配置/复制端点默认不带密钥；Renderer 只收 `{configured: true, last4}`，**取消"显示完整 key"按钮**；输入框粘贴即掩码显示（SPEC §17.2，用户红线）。
- 提供清除/替换/验证连接操作；日志、诊断包、build-attestation 全链路禁出 secret。
- 验收：user_config.json/SQLite/日志/导出包 grep 测试 key 0 命中；userData 拷到别的机器密钥不可解密；**UI 巡检断言所有页面无完整 key 字样**。

### F2 隐私声明重写（P0-3）
- 按真实生命周期重写 `SettingsPage` 隐私区：存储位置（列真实路径）、保存内容、保留期、删除方式、AI 日志范围、数据离机去向（用户自配模型服务商）。
- AI 详细日志默认关闭；开启需确认弹窗+自动到期关闭。
- 新增"查看本地数据位置""清空当前项目数据""导出脱敏诊断包（预览可勾选）"。

### F3 授权体系（P0-4）
- 重写 `licenseService.cjs` 双通道：
  - 内部版（build flag）：本地永久，隐藏授权管理 UI。
  - 商业版：Ed25519 签名授权载荷 { customer, product, edition, seats, deviceFingerprint, issuedAt, maintenanceUntil, sig }；客户端只含公钥；离线激活 + 宽限期 + 吊销名单文件；设备迁移流程。
- 反篡改验收：改 JSON/改系统时间/跨设备复制均不得静默变永久授权；授权失效时明确提示可用范围。
- 私钥不进仓库不进安装包（签发工具独立目录，gitignore）。

### F4 AGPL 交付合规（P0-1）
- electron-builder `extraResources` 已带 LICENSE/NOTICE，补第三方依赖许可证清单（license-checker 生成）+ `SOURCE_OFFER.md`（对应源码获取说明）进 EXE/ZIP。
- 关于页"许可证"标签展示上述四件。
- 干净机验收：安装/解压后可找到全部许可材料。

### F5 Electron 加固（商业审计 P1-2）
- CSP（index.html meta + session header）；`session.setPermissionRequestHandler` 默认拒绝；外链 allowlist（品牌配置的官网+GitHub）。
- `localImageRenderService` 的 `webSecurity:false` 渲染器：隔离进程、限定输入来源、任务完成即销毁。
- sandbox:true 尝试开启（与 EXEC-B 的 P0-1 确认联动）。

### F6 发布链路（P1-3 + V2-6）
- `.github/workflows/release.yml`：删 macOS job/DMG 分支/旧 `YIBIAO_*` 变量；只保留 Win x64 NSIS+ZIP。
- `updateService.cjs`：安装前强制校验 GitHub asset digest（SHA-512/SHA-256），校验失败拒装；清理 macOS 分支代码。
- Authenticode 签名：接入 electron-builder win.sign 配置位（证书由用户采购，先留配置+文档 `notes/code-signing.md`）。
- 生成发布清单（文件+hash）随 Release 发布。

## 验收

F1-F6 各自验收全过；`npm run verify:no-private-ai-config` 通过；无个人收款码/个人路径/测试账号进包。
