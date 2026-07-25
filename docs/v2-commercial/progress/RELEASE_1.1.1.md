# SmartBid 1.1.1 客户复测包交付报告

- 交付日期：2026-07-25
- 分支：`codex/v2-m2-project-domain`
- 审计返工基线：`dec160fd6889ab536bf37af06be40ed0aa68efed`
- 返工代码提交：`d549eea25df0fb677a49c22f825739c4d6c93528`
- 目标系统：Windows 10 / Windows 11 x64
- 发布性质：本地客户评测包，不创建或推送 GitHub tag、Release
- 独立交付目录：`client/release/customer-test/1.1.1/`

## 本轮改动与归因

### r2 返工实际修复

提交 `d549eea fix(export): guard parenthesized factual lines` 完成：

1. 商务标 `chinese-numbering` 解析中，中文括号编号 `（一）` 与阿拉伯括号编号 `（1）` 统一接入事实行护栏。
2. `（1）工期 90 天` 和 `（一）90 个日历日` 保持为正文。
3. `（一）项目概述` 仍识别为二级标题，避免事实行护栏误杀真实章节。
4. 单位护栏补充精确复合单位 `个日历日`。
5. 新增专门走 `chinese-numbering` 策略的回归测试。

### 1.1.1 原提交的实际内容

- `9b89c1d fix(export): show actual Word save result`
  - 调整商务标取消导出提示，明确未生成 Word 文件。
  - 技术方案导出结果新增“保存位置”展示块。
  - 全局确认弹窗层级调整：`.app-dialog-overlay` 从 `90` 调整为 `1300`，`.app-dialog` 从 `91` 调整为 `1301`。原因是导出预检确认框会被功能模态框遮挡。
- `57c2a83 chore(release): bump version to 1.1.1`
  - 应用版本更新为 `1.1.1`。
- `c42c9b3 fix(release): validate packaged updater startup`
  - 修复打包版自动更新初始化参数，并增加启动回归门禁。

### 已有能力，不归因于上述 1.1.1 提交

1. Word 写盘成功判定、原子写入、OOXML 校验和 SHA-256 完整性链在 `9b89c1d` 之前已经存在。
2. 商务标与技术方案的“打开文件”UI 和受限 `EXPORT_OPEN_FILE` IPC 在 `9b89c1d` 之前已经存在。
3. 普通阿拉伯编号事实行护栏最初来自 `aef36c0`；本次 `d549eea` 补齐的是两个括号编号分支。

## 构建产物

| 文件 | 字节数 | SHA-256 |
|---|---:|---|
| `SmartBid-1.1.1-win-x64.exe` | 218389139 | `dd2d95d81711a6d7991928571e3c946874e26c30fb3253767a88b7fe276c7513` |
| `SmartBid-1.1.1-win-x64.exe.blockmap` | 224193 | `279b5db3575fa97e7320e1cf5d945304868a70e8829639cfda0615d18d5a69b1` |
| `SmartBid-1.1.1-win-x64.zip` | 296666697 | `91c55a2222c3961232639e13039d2de61c24b51aabe6799369ee0726a4edee7e` |
| `latest.yml` | 349 | `0391638f29db0b5bc3f0f40dd0af0d93264878d7057fb4e8926e38c265209cc8` |

旧 `1.1.0` 和 `1.0.2` 产物未删除、未覆盖。

## 门禁结果

| 门禁 | 结果 |
|---|---|
| Node 全量测试 | `189/189 PASS`。命令为 `npm run test:node`，该脚本先执行 `npm run rebuild:node`。若在 Electron ABI 145 状态下直接运行裸 `node --test`，`better-sqlite3` 会因 Node ABI 137/145 不匹配出现 `ERR_DLOPEN_FAILED`。 |
| TypeScript `tsc --noEmit` | PASS |
| Vite 正式构建 | PASS，2353 个模块完成转换 |
| 品牌残留检查 | PASS |
| 私有 API 配置和密钥检查 | PASS |
| Windows 发布资产校验 | PASS，EXE、ZIP、blockmap、`latest.yml` 及包内私密配置扫描通过 |
| OpenCode Windows x64 运行时 | PASS |
| `rg.exe` / `fd.exe` / `jq.exe` | PASS |
| Electron 原生模块 | Electron 41.10.2 / Node 24.18.0 / ABI 145 / PASS |
| `better-sqlite3` 查询冒烟 | PASS |
| `win-unpacked` 主窗口 ready | PASS，180 个唯一 IPC 通道 |
| 包内括号编号护栏 | PASS，真实 ASAR 的 `DocumentWritingWorkbench` 生产 bundle 含两个受保护分支及 `个日历日` 单位 |
| SHA-256 清单复算 | PASS |

## Word 导出证据

既有两条真实 Word 导出链路继续使用以下验收文档：

- `client/release/gate-evidence/word-export-1.1.1-final/SmartBid-1.1.1-business-bid.docx`
- `client/release/gate-evidence/word-export-1.1.1-final/SmartBid-1.1.1-technical-plan.docx`

上述文件用于证明商务标和技术方案能够生成可编辑 `.docx`、返回真实保存路径，并通过 Word/WPS 打开。

括号编号修复不再使用上述 Markdown 策略样本作为证据。本轮新增的自动化回归测试明确强制 `chinese-numbering` 策略，并断言：

1. `（1）工期 90 天` 为正文。
2. `（一）90 个日历日` 为正文。
3. `（一）项目概述` 为二级标题。

该回归测试已包含在本轮 `189/189 PASS` 中，且修复后的生产 bundle 已进入重新构建的 EXE 和 ZIP。

## 包内容审计

1. 绿色包包含 `app.asar`、`app-update.yml`、OpenCode、`rg/fd/jq`、`LICENSE` 和 `NOTICE`。
2. 未发现开发者 API Key、`.env`、CC Switch 私有配置、客户资料或 `C:\Users\lenovo` 本机路径。
3. 用户需自行填写 API 地址、API Key 和模型名称；未配置 API 时软件仍可启动。
4. 本评测版未进行商业代码签名，Windows 可能显示 SmartScreen 提示。
5. 构建证明记录实际产品代码提交 `d549eea`；任务最终冻结提交还将包含本报告等交付文档。

## 交付边界

- 未执行 `git push`。
- 未创建或推送 `v1.1.1` tag。
- 未创建或修改 GitHub Release。
- 未上传 `latest.yml` 或 blockmap 到公开更新渠道。
