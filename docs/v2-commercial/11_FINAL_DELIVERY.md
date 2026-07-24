# 11 — 最终交付指令：SmartBid 白标版打包 + GitHub 发布（自动模式）

> **执行者**: GPT-5.6 (Codex) · **审核者**: Claude Code
> **模式**: 自动模式 —— 除遇到"⛔ 硬停止"条款外，全程不提问、不等待确认，按 R-1 → R-8 顺序执行到底。任一门禁失败 → 修复后重跑该门禁，直到通过；连续 3 次修不过同一门禁才停下来报告。
> **前置状态**: M1 已 PASS（见 gate-reports/M1_CLAUDE_REVIEW.md）。本文档是 M1 之后、M2 之前的一次**白标临时交付**（把 M1 成果打成可分发的包），不包含 M2-M6 的任何新功能。
> **全局铁律不变**: 署名 kcylp；产物与发布页零"中信重工/开诚/殷力鹏"（NOTICE 内法定开源归属除外）；提交信息无 AI 痕迹；不动 schemaVersion=21；不动 window.citichic 冻结项。

---

## 0. 本次交付物（Definition of Delivery）

| # | 交付物 | 形态 |
|---|--------|------|
| 1 | `SmartBid-1.1.0-win-x64.exe` | NSIS 安装包 |
| 2 | `SmartBid-1.1.0-win-x64.zip` | 绿色免安装包（解压即用） |
| 3 | `SHA256SUMS.txt` | 两个产物的完整性校验（代替代码签名，见 R-6 说明） |
| 4 | GitHub **Pre-release** `v1.1.0` | 挂上述 3 个资产，标题与说明全中性品牌 |
| 5 | 分支 + tag 推送到 origin | `codex/v2-m2-project-domain` + `v1.1.0` |
| 6 | 交付报告 | `docs/v2-commercial/progress/RELEASE_1.1.0.md` |

---

## R-1 修复 NEW-1（发布校验脚本硬编码）——必须第一个做

**文件**: `client/scripts/verify-windows-release-assets.cjs:139`

现状（错误）：
```js
const artifactBase = 'CITICHIC-Bid-' + version + '-win-x64';
```

**要求**：从 `client/package.json` 的 `build.artifactName`（`SmartBid-${version}-${os}-${arch}.${ext}`）**推导**产物名，不许再写死任何产品名。实现要点：
1. 读 `package.json` 的 `build.artifactName` 模板，替换 `${version}`/`${os}`(=win)/`${arch}`(=x64)/`${ext}` 占位符得到文件名。
2. 若模板缺失，回退到 `build.productName + '-' + version + '-win-x64'`，仍然不许出现字面量产品名。
3. 同文件内其他所有 `CITICHIC` 字面量一并清理（先 grep 全文件确认）。
4. 补一个单测（或脚本自检模式）：断言推导结果 === `SmartBid-<version>-win-x64.exe/.zip`。

**门禁**: `node client/scripts/verify-windows-release-assets.cjs --help`（或 dry-run 模式）不再含 CITICHIC；`grep -r "CITICHIC-Bid-" client/scripts/` 只允许出现在与旧版本历史校验明确相关且有注释说明的位置（原则上应为 0 命中）。

## R-2 版本号升到 1.1.0

- `client/package.json` `version`: `1.0.2` → `1.1.0`。
- **理由（写进提交信息不用写这么细）**: v1.0.2 的 tag 和 Release 已存在且属于旧品牌客户线，白标版必须用新版本号，否则 tag 撞车。
- 检查 `git grep -n "1\.0\.2" client/` 里是否有其它硬编码版本号需要同步（build attestation、about 页等）；有就一并改。

## R-3 全量门禁（发布前最后一道体检）

按顺序全部通过才许进 R-4：

```
npm run rebuild:node      # 如 test:node 需要
npm run test:node         # 全绿
npm run rebuild:electron
npm run test:electron     # 全绿（合计应仍为 179/179 或以上）
npm run smoke:electron-native   # 必须报 ABI 145
npm run verify:branding   # 反品牌门禁通过
npm run verify:no-private-ai-config
```

⚠️ ABI 判定只认 `smoke:electron-native` 的输出（modules=145），不认"Node 能不能 load"。

## R-4 构建正式产物

```
cd client
npm run dist:win -- --publish never
```

- **必须带 `--publish never`**：禁止 electron-builder 自动发布到 GitHub——发布由 R-7 的 gh CLI 手动控制，否则会自动生成带默认命名的 Release 并上传 latest.yml（见 R-7 的劫持风险说明）。
- 产出应为 `client/release/SmartBid-1.1.0-win-x64.exe` + `.zip` + `.blockmap` + `latest.yml`。
- ⛔ **硬停止**：如果产出文件名不是 `SmartBid-*`，停下报告，不许改名硬凑。
- **不许删除/覆盖** `client/release/` 里已有的 `CITICHIC-Bid-1.0.2-*` 旧产物（旧客户稳定基线）。

## R-5 产物验证（打完包必须实测）

1. `npm run verify:windows-release`（用 R-1 修好的脚本）→ 通过。
2. **安装包实测**：静默安装到隔离目录 → 启动 → 冒烟：
   - `SmartBid-1.1.0-win-x64.exe /S /D=%TEMP%\smartbid-install-test` 完成后，用与 `packaged-artifact-smoke.cjs` 同等强度的方式拉起安装目录里的 `SmartBid.exe`（隔离 userData），断言主窗口 ready、标题含 SmartBid。测完 taskkill + 删除安装目录。
   - 如静默安装在环境里确实不可行，降级为：解压 `.zip` 绿色包到临时目录做同样的启动冒烟（这一步无论如何不可跳过——至少要有一种真实产物被真实拉起过）。
3. **绿色包实测**：解压 zip → 直接双击等效启动（spawn）→ 主窗口 ready → 关闭清理。
4. OOXML 抽验：对打包版跑一次导出（或复用既有导出冒烟），确认 docx 封面/页眉走品牌配置、零旧公司名。
5. 用 asar 检查确认 `shared/ipc-channels.json` 在包内（M0 BLOCK-1 的回归防线）。

## R-6 完整性校验文件（代替代码签名）

- 对 `.exe` 和 `.zip` 生成 `SHA256SUMS.txt`（`certutil -hashfile <file> SHA256` 或 Node crypto），格式：`<hash>  <filename>` 每行一条。
- **说明**：当前没有购买 Authenticode 代码签名证书，本次交付**不做**数字签名（自签证书反而触发 SmartScreen 更难看）。"绿色包"以 zip 免安装形态交付 + SHA256 校验保完整性。正式商用签名（OV/EV 证书）列入 M6 发布清单，需要用户采购证书后补。
- 在交付报告里如实写明"未签名"状态，不许写成"已签名"。

## R-7 推送 GitHub + 创建 Pre-release

**⚠️ 自动更新劫持风险（本节的存在理由）**：旧客户的 CITICHIC-Bid 1.0.2 客户端通过 electron-updater 读本仓库 **Latest Release** 的 `latest.yml` 自动更新。如果 v1.1.0 发成正式 Release（成为 Latest）并挂 latest.yml，**老客户的中信重工版会被静默升级成 SmartBid**——生产事故。规避手段（两道保险都要）：
1. Release 必须用 `--prerelease` 创建（Pre-release 不会成为 Latest，electron-updater 默认忽略）。
2. **不上传 `latest.yml` 和 `.blockmap`** 到 Release 资产（SmartBid 客户线的自动更新渠道等 M6 再正式设计）。

执行：

```
git add <R-1、R-2 改动的文件>
git commit -m "fix(release): derive artifact names from build config"   # 风格参考 git log，无 AI 痕迹
git commit ...   # 版本号提交可并入或单独 chore(release): bump version to 1.1.0
git push origin codex/v2-m2-project-domain
git tag v1.1.0
git push origin v1.1.0
gh release create v1.1.0 --prerelease \
  --title "SmartBid 智能投标工作台 1.1.0" \
  --notes "<发布说明>" \
  client/release/SmartBid-1.1.0-win-x64.exe \
  client/release/SmartBid-1.1.0-win-x64.zip \
  SHA256SUMS.txt
```

**发布说明（--notes）铁律**：
- 全中性品牌，零"中信重工/开诚/殷力鹏"，零 AI 痕迹。
- 内容包含：白标版首发、安装包/绿色包两种形态、SHA256 校验方法、"未代码签名，SmartScreen 提示属预期"的用户提示、最低系统要求。
- 明确标注"Pre-release / 内部测试版"。
- ⛔ **硬停止**：不许动（编辑/删除/取消 Latest）任何既有的 v1.0.0/v1.0.1/v1.0.2 Release。

## R-8 交付报告 + 提交审核

写 `docs/v2-commercial/progress/RELEASE_1.1.0.md`，包含：
- R-1~R-7 每步的实际命令与关键输出（门禁数字、产物大小、SHA256、Release URL）。
- 遗留事项如实列出：未代码签名、latest.yml 未上传（自动更新待 M6）、N-2~N-5 仍在 M2 清单。
- 报告本身提交（`docs: record 1.1.0 release`）并推送。

完成后停止，等 Claude Code 复审（复审通过才算交付闭环；M2 开发继续按 00_COMMAND §3 走）。

---

## DoD 一览（Codex 自查后逐项打勾写进报告）

- [ ] NEW-1 修复且有测试，scripts 目录零 CITICHIC 硬编码
- [ ] version=1.1.0，全库无残留旧版本号硬编码
- [ ] test:node / test:electron 全绿，ABI 145，verify:branding 通过
- [ ] dist:win 产出 SmartBid-1.1.0-win-x64.exe/.zip
- [ ] 安装包或绿色包至少一种被真实拉起、主窗口 ready（写明是哪种、怎么测的）
- [ ] verify:windows-release 通过；asar 内含 shared/ipc-channels.json
- [ ] SHA256SUMS.txt 覆盖两个产物
- [ ] GitHub Pre-release v1.1.0 创建成功，无 latest.yml/blockmap 资产，旧 Release 未被触碰
- [ ] 发布标题/说明零旧品牌、零 AI 痕迹
- [ ] RELEASE_1.1.0.md 交付报告已提交推送
