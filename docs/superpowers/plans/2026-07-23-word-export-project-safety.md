# CITICHIC Bid Client 1.0.2 Implementation Plan

## 1. Project workspace migration

1. Add failing tests for migrating legacy technical/business workspaces into a legacy project.
2. Add failing tests proving project create/list/switch isolation.
3. Implement the smallest schema and service changes that pass.
4. Extend IPC/preload/types and rerun focused tests.

## 2. Historical-reference safety

1. Add a standalone preflight test suite for exact and normalized leakage matches.
2. Cover current-source exclusions, same-project expansion, severity, and override metadata.
3. Implement deterministic extraction and scan functions.
4. Integrate the scan into export without depending on model output.

## 3. Explicit Word export contract

1. Add failing exporter tests for extension enforcement, default template, no forced AI notice, cover metadata, optional TOC, atomic write, OOXML validation, and SHA-256 result.
2. Introduce a normalized export request shared by business and technical flows.
3. Refactor the exporter behind that contract while preserving existing callers.
4. Run generated-package assertions against `[Content_Types].xml`, `word/document.xml`, styles, numbering, and footer.

## 4. Templates and export history

1. Add failing tests for supported formatting profile extraction and fallback behavior.
2. Add failing tests for project-scoped export history persistence.
3. Implement template/profile mapping and history storage.
4. Expose list/get operations through IPC, preload, and TypeScript types.

## 5. Workbench integration

1. Add renderer/service tests for explicit project, source role, template, cover, TOC, and preflight payloads.
2. Update business and technical workbench state to use active project data.
3. Add current-source and historical-reference upload choices.
4. Add preflight review, override confirmation, export history, and Word-only download feedback.

## 6. Technical workflow convergence

1. Add tests proving the formal chapter draft is the technical export source.
2. Make the workbench assistant send accepted content into formal chapters.
3. Remove the empty-template export block and use the default format.
4. Split same-project expansion instructions from cross-project reference instructions.

## 7. Release metadata and verification

1. Update application/package/UI version to `1.0.2` and add release notes.
2. Run service, IPC, renderer, type, and build tests.
3. Generate representative business and technical `.docx` files; inspect OOXML and hash results.
4. Search packaged/source output for secrets and old product/repository names.
5. Build NSIS EXE and green ZIP; launch-smoke-check the unpacked executable where feasible.

## 8. GitHub release

1. Review the complete diff and run final verification from a clean state.
2. Commit the release, merge the feature branch into `main`, and push `main`.
3. Create and push annotated tag `v1.0.2`.
4. Create or verify the GitHub Release and both Windows assets.
5. Record artifact paths, checksums, and release URL in the completion report.

## Working rules

- Never read from or write to the real user database under `%APPDATA%` during tests.
- Use temporary directories and isolated SQLite files for every test.
- Follow red-green-refactor for each behavioral change.
- Keep renderer access behind `window.citichic`; update preload and shared IPC types together.
- Do not bundle API keys, personal CCSwitch settings, or machine-specific credentials.
- Preserve existing analytics and unrelated user changes.
