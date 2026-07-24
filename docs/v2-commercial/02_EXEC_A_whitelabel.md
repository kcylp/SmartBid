# EXEC-A · 白标化与品牌工程 Agent

> 角色：品牌/发布工程师 | 里程碑：M1 | 上游：`01_DEV_SPEC.md` §0/§3/§12.4 | 指挥：`00_COMMAND_GPT56.md`
> 工作区：独立分支 `feat/v2-whitelabel`

## 目标

产品中不再出现"中信重工/开诚/中信重工开诚智能装备有限公司/自动化技术部/殷力鹏"，品牌全部走运行时配置，出厂默认为中性品牌 SmartBid（见 SPEC §0.1），软件可卖给任何公司。

## 任务清单（按序执行，每项可独立验证）

### A1 构建层标识替换（L2）
- `client/package.json`：name=`smartbid-client`、description=`智能投标工作台桌面客户端`、author=`kcylp`（保留）、appId=`com.smartbid.workbench`、productName=`SmartBid`、copyright=`Copyright © 2026 kcylp`、artifactName=`SmartBid-${version}-${os}-${arch}.${ext}`。
- `publish` 暂保留 `kcylp/CITICHIC-Bid-Client`（仓库更名是用户决策点，勿自作主张改）。
- `scripts/generate-build-attestation.cjs`、`electron/resources/build-attestation.json` 同步去公司化。
- 图标：`assets/icon.ico` 若含公司元素，先用中性占位图标（记录 TODO 让用户提供正式 Logo）。

### A2 brandService 默认值中性化
- `client/electron/services/brandService.cjs` `DEFAULT_BRAND` 改为 SPEC §0.1 值；`primary_color` 改 `#1f2937`。
- `productIdentity.test.cjs` 断言同步更新。

### A3 展示层文案全量替换（L1）
- 逐文件处理 `client/src` 608 处、`client/electron` 129 处命中（`grep -i "中信重工|开诚|CITICHIC|citichic|kcylp"`）：
  - UI 可见公司/产品名 → 改读 `brandContext`（前端）/ `brandService.getBrand()`（主进程/导出）。
  - 注释、日志前缀中的公司名 → 直接中性化。
  - `window.citichic`、`citichic-*` CSS 类、IPC 前缀、userData 目录 → **本期不改**（L3 冻结），仅在 preload 加 `window.smartbid = window.citichic` 别名。
- `exportService.cjs` 封面/页眉页脚/logo 路径全部从品牌配置读取；logo 缺失显式警告不静默（顺修 P2-10）。

### A4 品牌设置向导
- `InitWizardPage` 增加品牌步骤：公司全称/简称/产品显示名/Logo 上传/主色/页脚 → 写 `mt_brand_configs`。
- 设置页新增"品牌"标签：随时可改，改后侧栏/关于页/导出即时生效。
- 新增 IPC：`brand:get / brand:update / brand:reset`（同步 service+ipc+preload+ipc.ts 四层）。

### A5 校验脚本反转（L4）
- 重写 `scripts/verify-branding.cjs`：扫描 `dist/`、`electron/`、`src/`、打包配置，断言 0 出现"中信重工|开诚|殷力鹏|中信重工开诚智能装备|自动化技术部"及个人收款码图片；断言 LICENSE/NOTICE 打包存在。命中即 exit 1 并列出文件行号。
- 保持在 `prebuild` 钩子中。

### A6 合规残留清理
- 移除商业包个人微信收款码入口（`Sidebar.tsx` "支持我们"），替换为"服务与支持"（占位页：公司联系方式由品牌配置提供）。
- 关于页重排：产品标识（读品牌配置）/版本/许可证（LICENSE+NOTICE+第三方+源码获取说明）/更新/隐私。保留"致敬原开源开发者"。
- 修 P0-17：`findings.md` 旧仓库引用加"历史残留"注释。

## 禁止

- 删除 LICENSE/NOTICE/开源归属。
- 改 `window.citichic` 实名、CSS 前缀、userData 目录名（L3 冻结）。
- 改 publish 仓库指向。

## 验收

1. `npm run verify:branding` 通过（新语义）。
2. `tsc --noEmit`、`vite build`、全部 `node --check`、现有测试通过。
3. 启动应用：侧栏/首页/关于页/登录页无公司字样；配置测试品牌"XX科技"后全 UI 生效。
4. 导出一份技术方案 docx：封面/页眉页脚为品牌配置值。
