# SmartBid 1.1.1 客户复测包交付报告

- 交付日期：2026-07-25
- 分支：`codex/v2-m2-project-domain`
- 目标系统：Windows 10 / Windows 11 x64
- 发布性质：本地客户评测包，不创建 GitHub tag 或 Release
- 独立交付目录：`client/release/customer-test/1.1.1/`

## 修复内容

1. 修复 Word 导出结果误报：只有真实生成 `.docx` 并取得保存路径后才显示成功。
2. 商务标和技术方案导出结果显示完整保存路径，并提供打开文件操作。
3. 修复打包版自动更新初始化参数错误，增加未处理异常回归门禁。
4. 商务标括号编号事实行保持为正文，避免工期、金额等内容误升为标题。

对应提交：

- `9b89c1d fix(export): show actual Word save result`
- `57c2a83 chore(release): bump version to 1.1.1`
- `c42c9b3 fix(release): validate packaged updater startup`

## 构建产物

| 文件 | 字节数 | SHA-256 |
|---|---:|---|
| `SmartBid-1.1.1-win-x64.exe` | 218389028 | `606d0f47ce03b85b0403b1e01f1b07d5fcdc63ea94ddb824dc8714d6721fb799` |
| `SmartBid-1.1.1-win-x64.exe.blockmap` | 224167 | `f88e2e2732a4ed03980c39bbfbb4b056ec453a392c26f5cb33c5f902ff7a016f` |
| `SmartBid-1.1.1-win-x64.zip` | 296666101 | `195ce95d2997f959429a0516889b4b79133ebf6152dc3644a551ab534cfae396` |
| `latest.yml` | 349 | `f7deea70e111a9945e9abd57956485a054ed3531982d1a550405d991da2acfb0` |

旧 `1.1.0` 和 `1.0.2` 产物未删除、未覆盖。

## 门禁结果

| 门禁 | 结果 |
|---|---|
| Node 全量测试 | 188/188 PASS |
| TypeScript `tsc --noEmit` | PASS |
| Vite 正式构建 | PASS |
| 品牌残留检查 | PASS |
| 私有 API 配置与密钥检查 | PASS |
| Windows 发布资产校验 | PASS |
| OpenCode Windows x64 运行时 | PASS |
| `rg.exe` / `fd.exe` / `jq.exe` | PASS |
| Electron 原生模块 | Electron 41.10.2 / Node 24.18.0 / ABI 145 / PASS |
| `better-sqlite3` 查询冒烟 | PASS |
| `win-unpacked` 主窗口 ready | PASS，180 个 IPC 通道 |
| 全新解压绿色版主窗口 ready | PASS，180 个 IPC 通道 |
| NSIS 隔离安装、启动、卸载 | PASS |
| SHA-256 清单复算 | PASS |

## Word 导出实测

实际生成并保留两份验收文档：

- `client/release/gate-evidence/word-export-1.1.1-final/SmartBid-1.1.1-business-bid.docx`
- `client/release/gate-evidence/word-export-1.1.1-final/SmartBid-1.1.1-technical-plan.docx`

验证结果：

1. 导出结果返回的绝对路径与磁盘文件一致。
2. 文件大小和 SHA-256 与导出返回值一致。
3. OOXML 必需结构存在，可编辑 `.docx` 有效。
4. 商务标“（1）工期 90 天”等事实行保持正文。
5. 技术方案 H1/H2/H3 标题层级存在。
6. 两份文档均通过 Microsoft Word 和 WPS 实际打开、解析、关闭验证。

## 包内审计

1. 绿色包包含 `app.asar`、`app-update.yml`、OpenCode、`rg/fd/jq`、`LICENSE` 和 `NOTICE`。
2. 未发现开发者 API Key、`.env`、CC Switch 私有配置、客户资料或 `C:\Users\lenovo` 本机路径。
3. 用户需自行填写 API 地址、API Key 和模型名称。
4. 本评测版未进行商业代码签名，Windows 可能显示 SmartScreen 提示。

## 交付边界

- 本轮未创建或推送 `v1.1.1` tag。
- 本轮未创建或修改 GitHub Release。
- 本轮未上传 `latest.yml` 或 blockmap 到公开更新渠道。
