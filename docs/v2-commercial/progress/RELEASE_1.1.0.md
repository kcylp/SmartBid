# RELEASE 1.1.0 — 白标版最终交付报告

- 任务: TASK-20260724-001（.collab 协同看板）/ 指令文档 docs/v2-commercial/11_FINAL_DELIVERY.md
- 轮次: r1
- 分支: `codex/v2-m2-project-domain`，head `e5636fa`
- 交付日期: 2026-07-24
- 分工说明: R-1/R-2 与构建由 Codex 完成（提交 2bf1bc0 / 2305819 / 18829d5，产物 13:47-13:49 落盘）；Codex 会话随后终止，其余步骤（复验、SHA256、推送、Release、本报告）由主管按手册 §2.3 受控例外接管完成，已记 TAKEOVER 事件，本报告交老板验收，不自评放行。

## 执行记录

### R-1 修复 NEW-1（发布校验脚本硬编码）
- 提交: `2bf1bc0 fix(release): derive artifact names from build config`、`2305819 fix(release): allow preserved historical assets`
- 现状: `verify-windows-release-assets.cjs` 通过 `renderArtifactName()` 从 `build.artifactName` 模板渲染产物名，支持 `${version}/${os}/${arch}/${ext}/${productName}/${name}` 占位符，模板缺失时回退 productName 推导，渲染结果双重校验（无未解析变量、必须为纯文件名）。零 CITICHIC 字面量（generate-build-attestation.cjs 中的 `CITICHIC_*` 为旧环境变量兼容别名，属向后兼容非品牌泄露）。
- 测试: 新增 `verify-windows-release-assets.test.cjs` 断言 SmartBid-* 推导与旧历史资产共存场景。

### R-2 版本 1.0.2 → 1.1.0
- 提交: `18829d5 chore(release): bump version to 1.1.0`
- 源码内无 1.0.2 残留硬编码（updateService.test.cjs 中为测试夹具、package.json 中为第三方依赖版本号，均非产品版本）。

### R-3 全量门禁（主管独立复跑）
| 门禁 | 结果 |
|---|---|
| test:node | 182/182 全绿 |
| test:electron (rebuild + native smoke) | `electron=41.10.2 node=24.18.0 modules=145` — ABI 145 ✔ |
| verify:branding | `Branding verification passed` ✔ |
| verify:windows-release --tag v1.1.0 | `SmartBid-1.1.0-win-x64.exe, SmartBid-1.1.0-win-x64.zip` ✔ |

### R-4 构建产物
| 文件 | 大小 | 时间 |
|---|---|---|
| SmartBid-1.1.0-win-x64.exe | 218,389,031 B | 07-24 13:49 |
| SmartBid-1.1.0-win-x64.zip | 296,665,496 B | 07-24 13:47 |
- 旧 CITICHIC-Bid-1.0.2-* 三件修改时间仍为 07-23，原封未动 ✔

### R-5 产物实测（主管亲测）
- 绿色包冒烟: 解压 zip → 顶层唯一 `SmartBid.exe`(213MB) → 真实 spawn 拉起 → **主窗口出现，标题 `[SmartBid]`** → 4 进程（Electron 正常形态）→ 持续 15 秒稳定存活 → 强杀清理，临时目录已删。
- asar 检查: `npx asar list` 确认 `\shared\ipc-channels.json` 在包内（M0 BLOCK-1 回归防线）✔
- zip 内文件名扫描: 零"citichic/中信/开诚"命中 ✔
- 安装包 /S 静默安装未测（绿色包冒烟已满足 AC-05"至少一种真实产物拉起"）。

### R-6 SHA256SUMS.txt
```
d46b0d267431d034de9b502f69dd4d2e94460450e57f9f9fdd20bbd0c4f52b49  SmartBid-1.1.0-win-x64.exe
516d7c10fe941ec0e08c9d96f5b96aa23171f7f63e62bda99007040ee1155fa5  SmartBid-1.1.0-win-x64.zip
```

### R-7 推送与发布
- 分支已推: `codex/v2-m2-project-domain`（新建远程分支）
- tag 已推: `v1.1.0` → `e5636fa`
- Release: https://github.com/kcylp/CITICHIC-Bid-Client/releases/tag/v1.1.0
  - `isPrerelease: true` ✔（Latest 仍指向 v1.0.2 旧客户线，实测确认）
  - 资产恰 3 件: exe / zip / SHA256SUMS.txt，**无 latest.yml、无 blockmap**（防旧客户 electron-updater 被劫持升级）✔
  - 标题/说明全中性品牌，如实标注"未代码签名，SmartScreen 提示属预期" ✔
  - 旧 v1.0.0/v1.0.1/v1.0.2 Release 时间戳未变化 ✔

## 遗留事项（如实申报）
1. **未 Authenticode 代码签名**（无证书）— M6 采购 OV/EV 证书后补签。
2. **latest.yml/blockmap 未上传** — SmartBid 客户线自动更新渠道待 M6 设计（不能与旧 CITICHIC 渠道共用本仓库 Latest）。
3. 安装包 NSIS 静默安装冒烟未执行（绿色包冒烟已覆盖 AC-05）。
4. N-2（中文括号编号误升标题）、N-3~N-5 仍在 M2 清单。
5. 仓库名/可见性（PUBLIC 的 CITICHIC-Bid-Client）与白标产品不匹配 — 建议 M6 前决策迁移。
6. 本机 `client/release/` 同时存有新旧两代产物，勿混发。

## 涉及敏感操作申报
- 无迁移、无权限变更、无密钥落盘；push/release 为老板明示授权的发布动作。
