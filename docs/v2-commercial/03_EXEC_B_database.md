# EXEC-B · 数据库与迁移 Agent

> 角色：数据工程师 | 里程碑：M0/M2 | 上游：`01_DEV_SPEC.md` §7/§9/§13 + handoff §9/§15 | 分支：`feat/v2-schema22`

## 目标

schema 21 → 22：新增 17 张表 + 字典 + 备份回滚机制，旧数据零破坏。

## 任务清单

### B1 前置修复（M0）
- P0-1：确认 `main.cjs` BrowserWindow `webPreferences`（contextIsolation:true / nodeIntegration:false / preload 正确 / sandbox 尽量 true，开不了写明原因到 `docs/v2-commercial/notes/sandbox.md`）。
- P1-7：为 `sqliteDatabase.cjs` 迁移引入单事务批处理：`BEGIN` → 全部 DDL → 校验 → `COMMIT`，任何失败 `ROLLBACK` 并保持 schemaVersion 不变。

### B2 备份服务
- 新增 `backupService.cjs`：迁移前复制 SQLite 主库、`bidWritingWorkspace` JSON、技术方案资源目录、config 清单到 `userData/backups/<ISO时间戳>/`；写 `manifest.json`（文件列表+sha256）。
- 提供 `backup:create / backup:list / backup:restore` IPC（restore 仅开发者菜单暴露）。

### B3 schema 22 迁移
- 17 张新表 DDL 按 handoff §9 逐字段落地，含全部唯一约束与索引；统一 `PRAGMA foreign_keys=ON` 并验证现有表不炸。
- 强制修正（SPEC §7）：
  - `document_versions.base_version_id`：CHECK (version_no = 1 OR base_version_id IS NOT NULL)。
  - `enterprise_assets.status` 用普通列 + 服务层规则重算（不用 GENERATED，SQLite 不支持非确定性表达式）；建 trigger 拒绝非法枚举值。
  - `bid_projects.progress_percent` CHECK 0-100。
- 字典枚举集中到 `src/shared/types/dictionaries.ts`（SPEC §9 全表），主进程从同一来源常量引用（可用生成脚本或手工同步+测试断言一致）。

### B4 旧数据登记（只读聚合，不搬家）
- 扫描技术方案 `project_id` 与 JSON 工作区项目 → 元数据登记进 `bid_projects`（source_kind=legacy，未知字段留 NULL）。
- `legacy-project` 标记为"历史工作区"。
- 幂等：重复执行不产生重复行（以旧 project_id 为主键 upsert）。

### B5 迁移测试（验收核心）
- 用真实 v1.0.2 userData 副本三轮测试：升级→回滚（restore 备份）→再升级。
- 单元测试：全新库直达 22；21 库迁移后旧 51 表数据完好；中断注入（DDL 中途抛错）后 schemaVersion 仍为 21。
- 项目隔离回归：现有 `technicalPlanProjectIsolation.test.cjs` 等全部通过。

## 禁止

- 删除/重命名任何旧表旧列；移动旧 JSON 文件；自动"清理"旧数据。
- 让 AI 填充迁移中缺失的截止时间/客户/负责人。

## 验收

`node --check` 全过；迁移三轮测试通过；重复迁移幂等；备份目录结构与 manifest 正确；现有测试全绿。
