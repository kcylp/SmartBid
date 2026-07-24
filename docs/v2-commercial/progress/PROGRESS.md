# v2.0.0 Commercialization Progress

Updated: 2026-07-24
Branch: `codex/v2-m1-whitelabel`
Baseline: `v1.0.2` / `9e41556` / schema 21

## M0 Foundation Repairs

Planned order: H1 -> B1 -> D1 -> C1 -> E1 -> M0 gate report.

### H1 Engineering Governance

Status: `[COMPLETE]`

Task restatement:
- Repair repository guidance so every developer has one valid entry point into the client architecture and v2 specification.
- Add the missing `client/开发说明.md`, repair AGENTS references, resolve the stale toolbar reference, annotate historical repository names, and make npm/package-lock the single install path.
- Acceptance: documentation references resolve, repository identity is unambiguous, lockfile policy is deterministic, `npm ci` succeeds, and existing tests/build remain green.

Impact surface:
- Repository guidance: `AGENTS.md`, new `client/开发说明.md`, v2 document index.
- Navigation guidance: `toolbarConfig.tsx` reference coordinated with EXEC-D.
- Historical records: `findings.md`, `task_plan.md` annotations only; historical content is not rewritten.
- Dependency governance: `.gitignore`, lockfiles, `client/package.json`, `node_modules` reinstall state.

Existing precedent to preserve:
- Client commands run from `client/` using npm.
- Renderer -> preload -> IPC -> service boundaries remain unchanged.
- Release workflow uses Node 22 and `npm ci`.

Predicted failure modes:
- Removing the wrong lockfile or changing dependency versions unintentionally.
- Treating historical audit text as current product identity.
- Adding a toolbar file that creates a second navigation source of truth.
- Claiming Electron/native tests are repaired without a clean `npm ci` and rerun evidence.

Verification strategy:
- RED/baseline checks first: missing development guide, stale references, competing lockfiles, current test state.
- GREEN checks after edits: path/reference checks, clean `npm ci`, relevant Node tests, TypeScript/Vite build, and changed-file syntax checks.

H1 GREEN evidence (2026-07-24):
- Added tracked `AGENTS.md`, `client/开发说明.md`, and `HISTORICAL_NOTES.md`; removed the stale toolbar source and corrected Renderer paths/boundary validation guidance.
- Canonical package manager: npm + `package-lock.json`; removed and ignored `client/pnpm-lock.yaml`.
- Password reset timestamp test now injects a fixed clock; RED observed against the old implementation, then GREEN: 4/4.
- Clean `npm ci` completed.
- Node native state: Node v24.14.0 / ABI 137 after `npm run rebuild:node`; `npm run test:node` passed 108/108.
- Electron native state: Electron 41.10.2 / embedded Node 24.18.0 / ABI 145 after forced `electron-rebuild -f -w better-sqlite3`; native smoke passed.
- `npm run build` passed; only the existing Vite chunk-size warning remains.

### B1 Database Migration Foundation

Status: `[COMPLETE]`

Task restatement:
- Preserve the hardened BrowserWindow boundary and document why Electron sandbox cannot be enabled with the approved CommonJS preload/channel source design.
- Convert pending schema migrations from per-step commits to one atomic batch: begin, run all DDL, validate, update version inside the same transaction, commit; any failure rolls back every DDL/data change and leaves `user_version` unchanged.

Predicted failure modes:
- A later migration fails after earlier migrations committed, leaving a partially upgraded database.
- Schema health repair runs outside the migration transaction and survives rollback.
- `user_version` advances before post-migration validation succeeds.

Verification strategy:
- Add a real in-memory SQLite fault-injection test that creates artifacts in an early migration and throws later; assert artifacts are absent and `user_version` remains at the starting value.
- Add a success-path batch test; run relevant database/project-isolation tests under Node ABI 137.
- Run syntax checks for `main.cjs` and `sqliteDatabase.cjs`.


B1 GREEN evidence (2026-07-24):
- Added `runMigrationBatch`: all pending DDL, schema-health repairs, validation, and `user_version` changes execute in one better-sqlite3 transaction.
- Fault-injection regression proved a v3 failure removes v2/v3 artifacts, restores modified data, and keeps `user_version = 1`.
- Success-path regression proved all migrations commit and target validation completes; 2/2 new migration tests passed.
- Existing technical-plan migration/isolation tests passed 2/2 under Node v24.14.0 / ABI 137.
- `node --check electron/main.cjs` and `node --check electron/services/sqliteDatabase.cjs` passed.
- BrowserWindow boundary confirmed; sandbox exception recorded in `docs/v2-commercial/notes/sandbox.md` because the approved unbundled CommonJS preload must load the local channel JSON.

### D1 Frontend Global Resilience

Status: `[COMPLETE]`

Task restatement:
- Add a recoverable route-level ErrorBoundary; make every visible developer route resolve or remove it; remove duplicate template routing and fake update-channel control.
- Ensure token-stats uses the same provider tree, persist sidebar collapse, and read the runtime version dynamically.

Verification strategy:
- Establish static/behavior tests for route coverage, boundary fallback/reset, update-channel UI removal, sidebar persistence, and dynamic version bridge use before production edits.
- Run TypeScript/Vite build and targeted source contract tests.

D1 GREEN evidence (2026-07-24):
- Added a recoverable route-level ErrorBoundary with retry and return-to-bid-writing actions; unknown routes now show a real not-found state.
- Removed three unimplemented developer routes, the duplicate export-format route/type/icon, and the unused DeveloperDemoPage.
- Moved the token-stats window under AppProviders, persisted sidebar collapse under `citichic.sidebar.collapsed`, and kept runtime version loading through `window.citichic.getVersion()`.
- Replaced the fake update-channel selector with a fixed GitHub Release channel label.
- `node --test scripts/frontend-m0-contracts.test.cjs` passed 5/5; `npm run build` passed with only the existing Vite chunk-size warning.

### C1 IPC Type Foundation

Status: `[COMPLETE]`

Task restatement:
- Replace `TaskEvent.task: unknown` with a discriminated BackgroundTask union covering all eight real task kinds.
- Make `shared/ipc-channels.json` the single channel catalog consumed by preload/Main and exposed to Renderer through a typed wrapper.
- Add boundary validation for untrusted URL, absolute path, Word outline byte size, and document-kind enum inputs.

Predicted failure modes:
- Preload exposes a channel that Main does not register, or Main retains hard-coded channel strings.
- Validation helpers exist but are not wired into the actual IPC entry points.
- Task type tightening breaks existing Renderer consumers.

Verification strategy:
- RED tests for missing channel catalog, validation module, real boundary wiring, and BackgroundTask typing.
- Exact three-way channel tests for Renderer invoke/Main handle, Renderer send/Main on, and Renderer on/Main event emission.
- CommonJS syntax checks and TypeScript/Vite build.

C1 GREEN evidence (2026-07-24):
- Added `client/shared/ipc-channels.json` with 176 unique channels and `src/shared/ipc/channels.ts` typed access.
- Main/preload now reference the JSON catalog; no catalog channel remains hard-coded in those layers.
- `scripts/ipc-channel-consistency.test.cjs` proves exact JSON/preload/Main catalog parity and exact registration parity for all three IPC directions.
- `app:open-external`, `export:word`, and `export:open-file` are wired through the shared boundary validators; Word outline input is capped at 100 MiB and document kind is restricted to technical/business.
- `TaskEvent.task` and task bridge return values now use the eight-kind BackgroundTask discriminated union.
- C1 focused suite passed 8/8; all 28 modified CommonJS production files passed `node --check`.
- `npm run build` passed after C1 with only the existing Vite chunk-size warning.

### E1 Business Bid Word Chapter Structure

Status: `[COMPLETE]`

Task restatement:
- Convert the business-draft Markdown into a real nested outline before calling the existing Word export service.
- Fall back to Chinese section numbering when Markdown headings are absent; preserve a single chapter and show `建议为草稿添加章节标题` when no reliable structure exists.
- Preserve parent-section body text when a section also owns child sections, including chapter-frame templates.

Predicted failure modes:
- A parser exists but the workbench continues sending the former one-chapter payload.
- Markdown-looking text inside fenced code blocks becomes a false chapter.
- Parent body text disappears because the export recursion renders content only for leaf nodes.
- A custom chapter-frame template follows a separate path and still loses parent content.

Verification strategy:
- RED parser/component tests before creating the parser; RED OOXML regression against the existing export engine.
- Inspect generated `word/document.xml` for Heading1/Heading2, TOC field, parent text, child text, and chapter-frame table content.
- Run `node --check electron/services/exportService.cjs`, the focused E1 tests, and the Renderer production build.

E1 GREEN evidence (2026-07-24):
- Added `buildBusinessDraftOutline` with Markdown H1-H6 parsing, fenced-code protection, stable hierarchical IDs, Chinese numbering fallback, and the required single-chapter warning.
- `DocumentWritingWorkbench` now sends `outlineResult.outline` to `exportWord` and surfaces the non-blocking structure warning.
- The existing `exportService.cjs` now renders a node's own content before recursing into children in both normal and chapter-frame paths; no export engine rewrite was introduced.
- Focused E1 suite passed 7/7; generated OOXML contains real Heading1/Heading2 styles, a TOC field, and all parent/child body content.
- `node --check electron/services/exportService.cjs` passed.
- `npm run build` passed with only the existing Vite chunk-size warning.

### M0 Claude Review Repairs

Status: `[PASS - CLAUDE REVALIDATED 5/5]`

Review disposition:
- Claude Code marked M0 as conditional pass and required five repairs before M1.
- This repair cycle remains inside M0. No M1 work, release installer, push, tag, or version change was performed.

Repair evidence (2026-07-24):
- Packaging now includes `shared/**/*`; `npm run test:packaged` rebuilt `release/win-unpacked`, opened the real ASAR, found `shared/ipc-channels.json`, verified 176 unique channels, and exited successfully.
- The strict-mode directive is back in the directive prologue for tender radar files; the repair contract scans every production CommonJS file for the same placement defect.
- `app:open-external` now returns one object-shaped failure contract for both URL validation and `shell.openExternal` failures.
- Added a nested technical-outline OOXML regression covering empty parent bodies, Heading1/Heading2 levels, preserved manual numbering, and child content.
- Added fixed-clock `validateSession` tests at expiry -1 ms and +1 ms; `@electron/rebuild@4.2.0` is a direct devDependency.
- Focused repair tests passed 24/24; full Node tests passed 137/137 on Node 24.14.0 / ABI 137; production CommonJS syntax passed 102/102.
- Final `npm run test:electron` passed on Electron 41.10.2 / Node 24.18.0 / ABI 145, leaving native modules in Electron ABI state.
- Dependency audit note: the configured npmmirror endpoint returns 404 `[NOT_IMPLEMENTED]`; the official npm endpoint returned 0 vulnerabilities earlier in this M0 repair cycle, while final retries were unavailable due Cloudflare 522/socket hang up. Re-run audit before any release.

Stop line:
- Claude Code revalidated all five repairs and formally approved M0. M1 may start on `codex/v2-m1-whitelabel`; task-scoped commits are mandatory from this point.

## M1 Whitelabel Commercial Edition

Status: `[GATE COMPLETE - AWAITING CLAUDE REVIEW]`

Planned order: A1 -> A2 -> A3 -> A4 -> A5 -> A6 -> M0 residual-risk repairs -> packaged EXE ready smoke -> M1 gate report.

Task-scoped commit rule:
- Each A task and each independent residual-risk repair must be verified and committed before the next task starts.
- No M2 implementation, release tag, GitHub push, or public installer publication is allowed before Claude Code reviews the M1 gate report.

Work checklist:
- [x] A1 SmartBid build/package identity; keep publish target `kcylp/CITICHIC-Bid-Client`.
- [x] A2 neutral `brandService` defaults and product-identity tests.
- [x] A3 runtime brand display and `window.smartbid = window.citichic` compatibility alias.
- [x] A4 brand wizard/settings plus `brand:get`, `brand:update`, `brand:reset` four-layer IPC closure.
- [x] A5 inverse branding verifier with line-number diagnostics and LICENSE/NOTICE packaging checks.
- [x] A6 remove personal payment entry; rebuild About/Service and Support compliance surfaces.
- [x] M-1 Chinese numbered paragraph false-heading prevention.
- [x] M-2 introduction-before-first-heading preservation.
- [x] M-3 `export:open-file` allowed-root enforcement, including UNC/absolute path denial.
- [x] M-4 strengthen IPC catalog tests for out-of-catalog literals and duplicate runtime registrations.
- [x] M-5 direct `@electron/rebuild` devDependency (closed in M0).
- [x] M-6 fixed-clock `validateSession` +/-1 ms boundaries (closed in M0).
- [x] M-7 migration rollback retry and real schema 0 -> 21 coverage.
- [x] M-8 ErrorBoundary recovery for rejected `React.lazy` imports.
- [x] M-9 task-scoped commits (M1 process rule active).
- [x] M-10 replace source-text-only IPC boundary assertions with executable registration coverage where practical.
- [x] M-11 bound the full Word export payload, not only outline bytes.
- [x] L-1 localize visible English error messages.
- [x] L-2 replace permanent version-loading ellipsis with a stable fallback.
- [x] L-3 remove or connect the currently unused typed channel wrapper.
- [x] L-4 remove direct `.mjs` -> `.ts` runtime dependence or prove supported runtime contract.
- [x] L-5 replace weak source-regex contracts with behavior tests where practical.
- [x] L-6 remove dead `feature-developer.css` styles after proving no consumers.
- [x] L-7 add an explicit blocker field to M1 progress tracking.
- [x] L-8 remove obsolete trust wording from repository guidance if any remains.
- [x] Upgrade packaged smoke to launch `release/win-unpacked/SmartBid.exe` and observe main-window ready.

Current blocker: none; stop at M1 pending Claude Code review.

Baseline evidence (2026-07-24):
- Branch `codex/v2-m1-whitelabel`; clean worktree before M1 edits.
- Existing product-identity suite passed 4/4 before A1 RED conversion.
- M0 final native state remains Electron 41.10.2 / Node 24.18.0 / ABI 145 per approved M0 gate evidence.

### A1 Build Identity

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: the updated identity contract failed because the package still reported `citichic-bid-client` instead of `smartbid-client`.
- GREEN: product-identity tests passed 4/4; generator syntax check passed.
- Package and build attestation now agree on `smartbid-client`, `com.smartbid.workbench`, and `SmartBid`.
- New `SMARTBID_*` build/signing variables take precedence while legacy `CITICHIC_*` variables remain compatible.
- GitHub publish target remains `kcylp/CITICHIC-Bid-Client` by explicit product decision.

### A2 Neutral Brand Defaults

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: 2/2 tests exposed the former company name, company red, and department footer in factory defaults.
- GREEN: 2/2 brand-service tests and 4/4 product-identity tests passed; CommonJS syntax passed.
- Factory defaults are now SmartBid Workbench / smartbid / 智能投标工作台 with `#1f2937` and the AGPL footer.
- Existing persisted tenant rows remain untouched; only missing/default/reset values use the neutral identity.

### A3 Runtime Brand Display

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: display contracts failed on the export-format preview company ID and then on remaining visible legacy company text; Word tests failed on stale bidder/logo/footer behavior and missing-logo warnings.
- GREEN: display contracts passed 3/3; Word export tests passed 9/9; brand/product identity tests passed 6/6.
- Business, technical, and template-test Word callers now carry the authenticated company ID; asynchronously loaded brand defaults no longer overwrite a bidder edited by the user.
- Main-process export resolves the tenant brand after workspace database startup and applies its full name, footer, and optional logo without mutating the renderer payload.
- The legacy `window.citichic` bridge remains frozen while `window.smartbid` exposes the same bridge object.
- `npx tsc --noEmit`, `npx vite build`, production CommonJS syntax checks, and `git diff --check` passed. Native state remained Electron ABI 145; these A3 checks did not rebuild native modules.


### A4 Brand Management

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: the A4 contract suite failed because the initialization wizard did not use the standard `window.smartbid.brand.update` path; TypeScript also exposed the legacy platform-update mismatch, missing shared editor import, unsupported icon dependency, and the interim support-modal display type.
- GREEN: brand management contracts passed 3/3, brand service behavior passed 5/5, brand IPC registration passed 1/1, and JSON/preload/main-process IPC consistency passed 1/1.
- Platform defaults persist under an internal reserved scope, tenant brands inherit platform defaults, tenant/platform reset semantics are covered, and selected Logo files are copied into the managed userData branding directory.
- Initialization now saves the platform brand before creating the first administrator; Settings and Platform Admin share one brand editor with identity, colors, footer, Logo, preview, module toggles, save, and reset flows.
- Legacy `tenant:*` brand IPC and `window.citichic` remain compatible; the preferred renderer API is `window.smartbid.brand`.
- `npx tsc --noEmit`, `npx vite build`, production CommonJS syntax checks, and `git diff --check` passed. The build still contained legacy company/payment assets scheduled for A5/A6 removal. Native modules were not rebuilt during A4; the retained state is Electron 41.10.2 / ABI 145.


### A5 Inverse Branding Gate

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: importing the previous verifier immediately executed stale CITICHIC identity assertions and failed on the new `smartbid-client` package identity.
- GREEN: verifier behavior tests passed 3/3, covering deterministic file/line/column diagnostics, LICENSE/NOTICE source and `extraResources` mappings, and longest-match deduplication for overlapping legacy names.
- The command now scans `src/`, `electron/`, an existing `dist/`, `package.json`, and payment-like asset filenames while excluding compatibility identifiers and test fixtures that intentionally contain forbidden strings.
- The retained public update repository `kcylp/CITICHIC-Bid-Client` remains explicitly allowed by product decision; release identity must otherwise be neutral SmartBid.
- Real-project `node scripts/verify-branding.cjs` currently exits 1 with 12 actionable A6 findings in the old support/payment UI, payment asset, and stale `dist`; this is the intended inverse gate before A6 cleanup.
- Syntax checks and `git diff --check` passed. Native modules were not used; retained release target remains Electron 41.10.2 / ABI 145.

### A6 Compliance Cleanup

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: the real-project inverse branding gate failed on fixed-company support/about content, personal payment artwork, and the legacy static HTML title; the first post-cleanup rerun still failed on `dist/index.html`, tracing the source to `client/index.html`.
- GREEN: `npm run verify:branding` passed after rebuilding `dist`; the focused A6/branding/service/identity suite passed 16/16.
- Sidebar, login, brand preview, support, and About surfaces now resolve the runtime tenant Logo through the managed `citichic-asset://branding/` protocol, with neutral initials when no Logo is configured.
- Removed fixed company/factory artwork and the personal WeChat payment asset; support now explains local data, user-managed model endpoints, and account licensing without private payment or API-key content.
- About now presents runtime identity, version/update/licensing, AGPL-3.0 LICENSE/NOTICE/source attribution, accurate local/network boundaries, and the retained tribute to the original open-source developers.
- L-2 is closed: missing version data renders the stable Chinese fallback `版本信息暂不可用` instead of a loading ellipsis.
- `npx tsc --noEmit`, `npx vite build`, all production CommonJS `node --check` checks, and `git diff --check` passed. Vite retains only the existing chunk-size warning.
- No native rebuild was performed during A6; the retained release target remains Electron 41.10.2 / ABI 145.

### M-1 Numbered List Classification

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: Chinese-numbering fallback promoted `1. 工期 90 天` and `2. 质保期 24 个月` into empty level-three headings; the focused parser suite failed 1/6 on the new factual-list regression.
- GREEN: Arabic-number heading detection now rejects overlong, sentence-terminated, and inline quantitative fact rows while retaining concise structural headings such as `1. 交付期限`.
- Focused parser suite passed 6/6, `npx tsc --noEmit` passed, and `git diff --check` reported no whitespace errors.


### M-2 Business Preamble Ordering

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: the real DOCX OOXML regression passed the preamble through the renderer payload but failed 1/3 because `buildDocxResult` ignored it; the generated document contained no preamble before the first heading.
- GREEN: Markdown and Chinese-numbering parsers now return introductory content as a separate `preamble`, the workbench forwards it, and the export service renders it after the optional TOC but before the first outline heading.
- The parser/workbench suite passed 7/7; the real regular-layout and chapter-frame OOXML suite passed 3/3 and proves the preamble precedes the first business heading in both layouts.
- The complete export regression suite passed 9/9, `npx tsc --noEmit`, `node --check electron/services/exportService.cjs`, and `git diff --check` passed. Native modules were not rebuilt; retained release target remains Electron 41.10.2 / ABI 145.


### M-3 Export Open-File Boundary

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: focused tests failed because `export:open-file` accepted any absolute path, had no dedicated validator, could not inject a real IPC test harness, and successful exports did not authorize their chosen directory.
- GREEN: opening is restricted to local `.docx` files beneath standard export folders or a local directory that completed a successful Word export in the current session; UNC/network paths, non-Word files, paths outside approved roots, and empty root sets are rejected before `shell.openPath`.
- `registerExportIpc` now supports injected `ipcMain` and `shell` dependencies for behavior-level verification without changing production defaults.
- Focused IPC, validation, wiring, and export-service tests passed 20/20; `node --check` for both changed production files and `npx tsc --noEmit` passed. Native modules were not rebuilt; retained release target remains Electron 41.10.2 / ABI 145.

### M-4 IPC Catalog and Duplicate Registration Detection

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: synthetic `ipcRenderer.invoke('rogue:test')` and duplicate `CONFIG_LOAD` handle registrations were not detected by the previous catalog test; the focused suite failed because the required detection helpers did not exist.
- GREEN: the consistency gate now rejects any literal IPC channel passed to Renderer/Main IPC APIs, including values absent from the JSON catalog, and reports duplicate `ipcMain.handle` registrations.
- Duplicate `ipcMain.on` registrations are checked per source file. A repeated listener is permitted only when that file explicitly calls `removeAllListeners(IPC_CHANNELS.<KEY>)`, preserving the intentional `TASKS_SUBSCRIBE` placeholder-to-runtime lifecycle replacement without a global allowlist.
- The focused consistency suite passed 2/2, executable IPC boundary coverage passed 4/4, `node --check scripts/ipc-channel-consistency.test.cjs` passed, and `git diff --check` reported no whitespace errors.
- No native rebuild was performed; retained release target remains Electron 41.10.2 / ABI 145.

### M-7 Migration Recovery and Full Schema Coverage

Status: `[COMPLETE]`

Evidence (2026-07-24):
- Root-cause probe showed the production transaction already supports recovery: the first injected v3 failure rolled back both DDL steps and kept `user_version = 1`; rerunning the same migration list on the same connection completed at v3. This item was a missing-coverage risk, so production migration code was intentionally left unchanged.
- Added a regression that performs the failed attempt and retry on one real in-memory better-sqlite3 connection, proving no migration artifacts survive rollback and both tables exist after retry.
- Added a real on-disk empty database path that starts at `user_version = 0`, runs `createSqliteDatabase` through the actual migration and schema-health functions, reaches schema 21, and verifies representative tables and columns from v1-v21 including project isolation and removal of the legacy illustration column.
- The focused migration suite passed 4/4 and the existing technical-plan isolation suite passed 2/2; `node --check electron/services/sqliteMigrationBatch.test.cjs` and `git diff --check` passed.
- Tests ran after `npm run rebuild:node` on Node 24.14.0 / ABI 137. Native modules must be switched back to Electron 41.10.2 / ABI 145 before packaged verification.

### M-8 Rejected React.lazy Recovery

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: a focused regression failed with `ERR_MODULE_NOT_FOUND` before the retryable lazy-route controller existed, proving the old route-level retry could not replace React's cached rejected import promise.
- GREEN: each route now resolves through an attempt-scoped lazy controller; the same attempt reuses its component, while Retry increments the attempt and creates a fresh `React.lazy(importer)` instance before the boundary clears its error.
- The behavior test passed 1/1 and exercises a real first-import rejection followed by a successful second import; `node --check src/app/retryableLazyRoute.mjs`, `npx tsc --noEmit`, `npx vite build`, and `git diff --check` passed.
- Vite still emits only the existing chunk-size warning. Tests ran on Node 24.14.0 / ABI 137; native modules were not rebuilt, and Electron ABI 145 restoration remains required before packaged verification.

### M-10 Executable IPC Boundary Registration

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: the focused boundary suite failed because no independently executable `appBoundaryIpc.cjs` registration existed; the former assertions only searched source text and could not prove a handler was registered.
- GREEN: `app:open-external` now registers through an injectable boundary module used by the real IPC index; the behavior test captures the handler, rejects `file://` without calling Shell, normalizes a safe web URL, and verifies the stable result-object error contract.
- The same suite now captures `registerExportIpc` handlers and proves invalid Word payloads and out-of-root paths are rejected before export or Shell calls. The remaining BackgroundTask type check is tracked under L-5 because it validates a compile-time union rather than an IPC registration boundary.
- Focused IPC tests passed 6/6, JSON/preload/main catalog consistency passed 2/2, relevant `node --check` commands passed, and `git diff --check` passed. Tests ran on Node 24.14.0 / ABI 137; native modules were not rebuilt.

### M-11 Complete Word Payload Limit

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: a payload with an empty outline and a 100 MiB preamble passed the old validator, proving the limit could be bypassed through any non-outline field.
- GREEN: validation now normalizes `document_kind` and measures the complete payload object once, so cover data, preamble, brand fields, outline, and future fields share the same 100 MiB ceiling before the export service runs.
- Focused IPC and Word-export regressions passed 16/16, including business/technical output, tenant branding, nested headings, atomic writes, preflight blocking, and open-file authorization. `npx tsc --noEmit`, relevant `node --check`, and `git diff --check` passed.
- Tests ran on Node 24.14.0 / ABI 137; native modules were not rebuilt.

### L-1 Route Error Localization

Status: `[COMPLETE]`

Evidence (2026-07-24):
- RED: the focused test could not import a route-error display policy, while the boundary rendered raw `error.message` values such as English chunk loader paths directly into the UI.
- GREEN: the route error surface now always shows a stable Chinese recovery instruction; the original exception remains available only through `componentDidCatch` diagnostics.
- Route localization and lazy-retry behavior tests passed 2/2, `npx tsc --noEmit`, `node --check`, and `git diff --check` passed. No native rebuild was performed.

### M1 Gate Completion

Status: `[GATE COMPLETE - AWAITING CLAUDE REVIEW]`

Evidence (2026-07-24):
- Full Node gate passed 179/179 on Node 24.14.0 / ABI 137 after `npm run rebuild:node`.
- `npx tsc --noEmit`, `npm run build`, `npm run verify:branding`, `npm run verify:no-private-ai-config`, 132/132 production CommonJS syntax checks, and `git diff --check` passed; only existing non-blocking build warnings remain.
- Final native state was restored and freshly verified on Electron 41.10.2 / Node 24.18.0 / ABI 145; `better-sqlite3` loaded and completed a real query.
- Fresh packaged smoke launched `release/win-unpacked/SmartBid.exe`, observed the main window ready at the packaged ASAR renderer URL, and validated 180 IPC channels.
- Packaged smoke cleanup now retries transient Windows file-handle release; focused cleanup tests passed 6/6, three consecutive real executable launches passed, and no smoke directory or SmartBid/OpenCode/Electron process remained.
- Technical Word evidence `client/release/gate-evidence/M1-technical-brand-smoke.docx` is 11,919 bytes with SHA-256 `0ba984d9d5e92f94f4ee32d475f57b98d2d8cd187cfd4de328ed6e39d668eae0`; OOXML contains tenant cover identity, project and tender number, tenant header/footer, PAGE field, TOC, and embedded Logo with no legacy bidder identity.
- L-2 closed in A6 with the stable fallback `版本信息暂不可用`.
- L-3 removed the unused renderer channel wrapper and extended catalog protection in commit `bf23eb1`.
- L-4 removed runtime `.mjs` to `.ts` loading and added runtime-module contracts in commit `60f190e`.
- L-5 replaced the remaining practical source-regex task contract with shared JSON runtime/type parity and executable IPC boundary registration coverage in commits `d2e89dd` and `11a0c11`.
- L-6 removed retired `feature-developer.css` rules after a consumer contract test in commit `7fc0a13`.
- L-8 replaced the obsolete local-client trust assumption with explicit untrusted-boundary guidance in commit `5298904`.
- Release fixture identity was neutralized in `68cf3d7`; transient Windows smoke cleanup was hardened in `43413c8`.
- No M2 implementation, GitHub push, release publication, tag, repository retargeting, or package version change was performed.
- Current blocker: none; stop at M1 pending Claude Code review.
