# TASK-20260725-002 交付报告 R1

- 日期：2026-07-25
- 角色：WORKER_AGENT / codex
- 分支：`codex/v2-m2-project-domain`
- 实际开工基线：`2ea2cf9f640da4e622a81ea09c2bfad9674aff28`
- 实现提交：
  - `abb2163` `fix: derive project illustration asset URLs from files`
  - `b1bf85c` `fix: centralize registered asset resolution for exports`
  - `aa18236` `fix: harden registered asset path boundaries`
- 发布动作：未 push、未打 tag、未创建 Release、未打包

## 1. 结论

本任务修复了技术方案项目隔离后，HTML 配图 PNG 的实际写入路径与正文 `assetUrl` 不一致的问题。

修复后：

1. `saveIllustrationPng` 从实际 `filePath` 相对 `generated-images` 根目录反推 URL。
2. 两个不同项目的配图 URL 包含各自项目哈希路径，不再互相冲突。
3. Word 导出能从项目隔离路径读取 PNG，并真实嵌入 DOCX。
4. 资产域根目录集中为单一真源，主协议、Word 导出和查重共用同一解析器。
5. 未知域、文件缺失、格式不支持三类错误不再混为同一句话。
6. 增加了编码路径穿越、原型继承键域名和 junction/symlink 逃逸防护。

## 2. AC-01 assetUrl 从实际写入路径推导

实现位置：

- `client/electron/services/technicalPlanStore.cjs:475`
- `client/electron/services/technicalPlanStore.cjs:479`

实现逻辑：

```js
const relativePath = path.relative(getGeneratedImagesDir(app), filePath);
if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
  throw new Error('生成图片路径超出资源目录');
}
writeIllustrationFile(filePath, buffer);
assetUrl = `citichic-asset://generated-images/${relativePath.split(path.sep).map(encodeURIComponent).join('/')}`;
```

越界检查已放在写盘前。函数中不存在手写
`technical-plan/illustrations/<revision>/<item>.png` URL 模板。

## 3. AC-02 / AC-03 项目隔离回归

测试位置：

- T-1：`client/electron/services/technicalPlanProjectIsolation.test.cjs:157`
- T-2：`client/electron/services/technicalPlanProjectIsolation.test.cjs:174`

### 修复前 RED

在替换旧硬编码 URL 前运行新增的 6 项项目隔离测试：

```text
tests 6
pass 4
fail 2
```

失败内容：

1. T-1 返回的 URL 解析到
   `generated-images/technical-plan/illustrations/...`，
   但文件实际位于
   `generated-images/technical-plan/projects/<hash>/illustrations/...`。
2. T-2 两个不同 `projectId` 返回相同 URL，`notEqual` 断言失败。

### 修复后 GREEN

首次修复后同一测试文件：

```text
tests 6
pass 6
fail 0
```

最终局部回归命令：

```powershell
node --test electron/utils/assetRoots.test.cjs electron/services/exportService.test.cjs electron/services/technicalPlanProjectIsolation.test.cjs
```

最终输出：

```text
tests 24
pass 24
fail 0
```

T-1 同时断言：

- URL 解析后的绝对路径等于实际 `filePath`
- 文件真实存在
- 返回 URL 不含 `..`

T-2 断言两个项目的 `filePath` 和 `assetUrl` 均不同。

## 4. AC-04 Word 红字提示

实现位置：`client/electron/services/exportService.cjs:1288`

三类核心文案：

1. 未知域：`未知图片来源`
2. `generated-images` 文件缺失：`图片文件缺失，请重新生成配图`
3. 文件存在但格式不支持：`图片格式不受支持`

对其他已登记域进一步给出可执行提示：

- `branding`：`图片文件缺失，请检查品牌配置`
- `imported-images` / `image-library`：`图片文件缺失，请重新导入或检查图片资料`

测试位置：

- `client/electron/services/exportService.test.cjs:195`
- `client/electron/services/exportService.test.cjs:207`
- `client/electron/services/exportService.test.cjs:229`

修复前三个测试均失败并得到旧文案
`未找到可用图片数据`；修复后三项均通过。

## 5. AC-05 / AC-06 四域单一真源

新模块：`client/electron/utils/assetRoots.cjs`

`getAssetRoots(app)` 恰好返回四个自有键：

```text
generated-images
imported-images
image-library
branding
```

调用点：

- `client/electron/main.cjs`
- `client/electron/services/exportService.cjs`
- `client/electron/services/duplicateCheckService.cjs`

最终检查：

```powershell
rg -n --fixed-strings "'generated-images':" client/electron
```

输出仅一处：

```text
client/electron/utils/assetRoots.cjs:11
```

为避免 `constructor`、`__proto__` 等继承属性被误判成合法域，
资产根对象使用 `Object.create(null)`。

## 6. AC-07 路径穿越防护

实现位置：

- `client/electron/utils/assetRoots.cjs:19`
- `client/electron/utils/assetRoots.cjs:46`
- `client/electron/utils/assetRoots.cjs:65`

覆盖：

- 明文 `.` / `..`
- `%2e%2e` 和重复编码
- `/` 与 `\` 分隔
- NUL
- 未知域
- 原型继承键域名
- 资产目录内 junction/symlink 指向根目录外

测试：

- `client/electron/utils/assetRoots.test.cjs:45`
- `client/electron/utils/assetRoots.test.cjs:59`

解析器对上述越界 URL 返回 `null`。主协议保持未知域 404、越界 403；
查重调用点继续把无效资产转换为原有空路径/`null` 外部行为。

## 7. AC-08 Node 全量测试

命令：

```powershell
npm run rebuild:node
npm run test:node
```

最终输出：

```text
tests 236
pass 236
fail 0
cancelled 0
skipped 0
```

基线要求为至少 191，本次实际为 236。

## 8. AC-09 Electron ABI 145

Node 测试后执行：

```powershell
npm run test:electron
```

最终输出：

```text
[native-smoke] electron=41.10.2 node=24.18.0 modules=145 platform=win32 arch=x64
[native-smoke] better-sqlite3 loaded and queried successfully.
```

最终工作区保持 Electron ABI 145。

## 9. AC-10 品牌与私密配置扫描

命令：

```powershell
npm run verify:branding
npm run verify:no-private-ai-config
```

输出：

```text
Branding verification passed: SmartBid commercial package contains no legacy company or personal payment branding.
Private AI configuration check passed: no bundled keys, environment files or CC Switch local data found.
```

额外门禁：

```text
npx tsc --noEmit -> exit 0
npm run build -> 2354 modules transformed, built successfully
node --check -> 5 个改动 CommonJS 文件全部 exit 0
git diff --check -> exit 0
```

Vite 只有既有的大 chunk 警告，无构建错误。

## 10. AC-11 Git 范围

任务实际开始时，003、004、005 等已批准成果已经叠加到
`codex/v2-m2-project-domain`，因此任务书旧基线 `56517f1` 不能用于隔离
本卡改动。本卡准确执行基线为 `2ea2cf9`。

代码提交范围：

```powershell
git diff --stat 2ea2cf9..aa18236
```

```text
9 files changed, 371 insertions(+), 63 deletions(-)
```

九个代码/测试文件：

1. `client/electron/main.cjs`
2. `client/electron/services/duplicateCheckService.cjs`
3. `client/electron/services/exportService.cjs`
4. `client/electron/services/exportService.test.cjs`
5. `client/electron/services/technicalPlanProjectIsolation.test.cjs`
6. `client/electron/services/technicalPlanStore.cjs`
7. `client/electron/utils/assetRoots.cjs`
8. `client/electron/utils/assetRoots.test.cjs`
9. `client/scripts/m1-a6-compliance.test.cjs`

无任务外源码改动。未推送 origin，无新 tag，无 Release。

## 11. AC-12 Word 真机验收

### 已完成

使用正式 `buildDocxResult` 路径，把位于
`workspace/generated-images/technical-plan/projects/<hash>/illustrations/...`
的有效 PNG 通过 `citichic-asset://generated-images/...` 嵌入 DOCX。

自动检查结果：

```json
{
  "warnings": [],
  "mediaEntries": [
    "word/media/2115a1d881432165b3be8d5059cd4a2ba1c0f58e.png"
  ],
  "hasImageRelationship": true,
  "sizeBytes": 10494
}
```

文档：

```text
C:\Users\lenovo\AppData\Local\Temp\SmartBid-TASK-20260725-002-word-evidence.docx
SHA-256 69ED8C765ED15E201CFC7FF7ABEF0B0DC90C9EF5341F2DD8E2DD49CF248AF7A9
```

本机 Microsoft Word COM 实际打开结果：

```text
WordVersion    : 16.0
InlineShapes   : 1
Shapes         : 0
Paragraphs     : 3
OpenedReadOnly : True
```

结论：图片已被 Word 识别为内嵌图片，文档无红字占位。

### 未伪造的限制

本任务环境没有配置可调用的用户生图 API Key/端点，且任务禁止注入私人
AI 配置，因此没有声称完成“在 UI 中调用真实 AI 生成 HTML”这一步。
已完成的是该步骤之后与本缺陷直接相关的正式存储、URL、导出、OOXML
和 Word 打开全链验证。

## 12. 存量数据说明

按批准的方案 A，本任务不扫描或改写用户已有正文，不做旧 URL 数据迁移。

**已有项目中已经生成过的旧配图不会自动修复。用户需要在该项目中重新点击
一次“生成配图”，新生成的正文 URL 才会包含项目隔离路径并正常导出 Word。**

## 13. 范围确认

未实施：

- 存量正文 URL 迁移
- SVG/TIFF/ICO 转 PNG
- 修改 `citichic-asset` privileged 注册
- 图片知识库 schema 或插入正文功能
- M2 其他模块
- 打包、push、tag、Release
