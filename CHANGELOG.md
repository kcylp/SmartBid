# 更新日志

## Unreleased

- 暂无。

## 1.1.4 - 2026-07-27

### Fixed

- Fixed local Windows packages that could bundle `better-sqlite3` for Node ABI 137 instead of Electron ABI 145.
- Windows packaging now force-rebuilds `better-sqlite3` for the bundled Electron runtime before creating artifacts.
- Windows packaging now starts the unpacked application after packaging and blocks release when native database initialization fails.

### Release reliability

- Added the same forced Electron rebuild and packaged-application smoke gate to the GitHub Windows release workflow.

## 1.1.3 - 2026-07-26

### Added

- Added the OCR configuration center and Document Parsing settings entry for OpenAI Chat/Responses Vision, Anthropic Messages Vision, Google Gemini, and compatible OCR endpoints.
- Added PDF OCR scheduling coverage for `auto`, `force-ocr`, and `local-only` modes across mixed selectable-text and scanned pages.

### Security

- Verified OCR API keys stay in local secure storage and are not returned in full through IPC, logs, test-connection errors, export paths, or bundled defaults.
- Added regression coverage for OCR config normalization, IPC consistency, protocol adapters, frontend config helpers, and scanned-PDF conversion behavior.

## 1.0.2 - 2026-07-23

### 新增

- 商务标与技术方案支持按项目隔离当前资料、历史标书、企业模板、对话和导出记录。
- 商务标与正式技术方案均可直接导出为可编辑的 Word `.docx` 文档。
- 正式技术方案新增内置标准版式，首次使用无需预先创建模板即可导出。
- Word 导出新增封面字段、可选目录、导出进度和文件校验元数据。

### 安全与可靠性

- 跨项目历史资料只复用结构、写法和通用技术方法，禁止继承旧项目名称、编号、地址、日期、金额、人员、证书号、参数和承诺。
- 导出前检查历史项目事实泄漏；当前项目资料已确认的相同事实不会误报。
- Word 文件采用临时文件原子写入并校验 OOXML 关键结构，返回 SHA-256 和文件大小。
- 不内置个人 API Key、CC Switch 配置或机器专属凭据。

### 发布资产

- 增加商务标书和正式技术方案 DOCX 导出。
- 增加封面、目录、模板和导出历史。
- 增强项目资料隔离与历史标书引用安全。
- 修复技术方案后台任务跨项目串写问题。
- 增加 Windows 绿色 ZIP 和自动更新资产。

## 1.0.1 - 2026-07-23

### 新增

- 登录页新增“本机管理员密码重置”入口。
- 支持通过管理员用户名、新密码、重复确认和安全确认词 `RESET` 完成本机密码重置。

### 数据保护

- 密码重置只更新目标管理员的密码哈希。
- 重置后仅注销该管理员原有登录会话，其他用户会话保持不变。
- 标书、技术方案、商务模板、知识库、招标雷达和其他业务数据全部保留。

### 安全说明

- 不包含默认密码、个人 API Key 或 CC Switch 私有配置。
- 管理员密码继续使用现有 scrypt 密码哈希机制存储，不保存明文密码。
