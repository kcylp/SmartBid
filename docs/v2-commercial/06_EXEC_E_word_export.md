# EXEC-E · Word 导出与快照 Agent

> 角色：文档导出工程师 | 里程碑：M6（编排）+ M0 顺修（商务标结构）| 上游：`01_DEV_SPEC.md` §8.2/§11 + handoff §14.6 | 分支：`feat/v2-word-export`
> 铁律：**复用 `exportService.cjs`（2403 行）现有能力，禁止重写导出引擎**

## 目标

标书与技术方案 100% 可导出可编辑 `.docx`：预检→门禁→冻结快照→生成→校验→记录，正式版/审阅版双产物。

## 任务清单

### E1 商务标章节结构（P0-14，可提前到 M0 单独交付）
- `DocumentWritingWorkbench.tsx` 导出链路：草稿按 markdown heading（#/##/###）拆分为多级 outline 传给 exportService；无 heading 时按"一、二、三"中文序号启发式拆分；仍无结构则整体为单章并 UI 提示"建议为草稿添加章节标题"。
- 验收：导出 docx 在 Word 中有真实标题层级、目录可生成。

### E2 快照服务（M6）
- `documentSnapshotService.cjs`：冻结 document_version 全量内容为 JSON 落盘（`userData/snapshots/<project>/<snapshot_id>.json`）+ snapshot_hash；写 export_snapshots。
- 快照不可变：文件写后只读；重复导出同版本复用快照。

### E3 导出编排器（M6）
- `wordExportOrchestrator.cjs`：
  1. 运行 preflight（现有 13 类事实检测，扩展覆盖商务标；封堵"禁用历史资料"绕过路径 P2-9）。
  2. 门禁：blocking finding 或 mandatory missing/unreviewed → 正式版阻断；管理员覆盖需 override_reason，写审计。
  3. 冻结快照 → 调 exportService 生成 → OOXML 校验 + SHA-256 → export_records（路径/模板/hash/大小/快照 ID/操作者/时间）。
- IPC：`review-workbench:export-word`（edition 参数 formal|internal-review）。

### E4 双版本产物（M6）
- 正式版：纯正文+附件，无 AI 提示词/引用面板/风险说明；清理 `include_ai_disclaimer` 死代码（P2-8：真读或删字段）。
- 审阅版：正文后附三个附加章节——条款响应矩阵（表格）、finding 清单（severity/状态/位置）、证据索引（引用+SourceLocator 展示格式）；首页加"内部审阅版"水印标识。
- 引用展示格式走 `sourceLocatorService`，非 PDF 不出现页码。

### E5 品牌与一致性
- 封面/页眉页脚公司名、logo 从 brandService 取（与 EXEC-A 对齐）。
- 导出 docx 与快照 hash 对应关系可复核：提供 `export:verify-record` 开发者校验命令。

## 验收

- 商务标+技术方案均出 docx，Word/WPS 双开正常、目录可更新、表格图片完好。
- 正式版无任何 AI/内部痕迹；审阅版三附录齐全。
- 未解决 mandatory 时正式版被阻断；覆盖导出留审计。
- 导出内容 hash = 快照 hash；现有 exportService 测试全绿。
