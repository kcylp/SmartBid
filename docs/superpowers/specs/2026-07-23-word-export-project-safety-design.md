# CITICHIC Bid Client 1.0.2 Design

## Goal

Version 1.0.2 must turn business-bid and technical-plan generation into a project-safe, editable Word workflow. Users may upload current tender files and historical bids, direct generation through chat prompts, reuse approved material, and download a valid `.docx` without copying Markdown.

## Project isolation

- Business and technical workspaces belong to a `project_id`.
- Legacy global workspace data is migrated without deletion into a deterministic legacy project.
- Current-project source files and historical/template sources are distinct records.
- Switching projects must never expose another project's draft, sources, export history, or generated chapters.

## Historical reuse rules

- `current-project` sources are authoritative for names, dates, quantities, people, prices, commitments, and technical parameters.
- `reference-only` historical sources may supply structure, writing style, generic methods, reusable explanations, and approved company capability text.
- Same-project expansion may preserve facts already present in the current draft.
- Cross-project reuse must not preserve old project-specific facts.
- Before export, a deterministic preflight scanner reports suspicious historical names, identifiers, dates, monetary values, and other explicitly extracted facts found in the final draft.
- Blocking findings require correction or an explicit user override recorded with the export.

## Final-document model

- The formal chapter workflow is the authoritative technical proposal.
- The writing workbench is an assistant and scratch-writing surface; it can feed formal chapters but is not a second competing final technical document.
- Business and technical exports use one explicit export payload and one backend contract.
- A usable default format exists even when the template library is empty.

## Word export

- Exports always end in `.docx` and are written atomically through a temporary file and rename.
- The saved package is reopened and validated as OOXML before success is returned.
- Success includes absolute path, file size, SHA-256 hash, timestamp, project, document kind, template, and preflight result.
- Formal output does not force an `??? AI ??` notice.
- Supported cover fields include project name, tender number, bidder, document title, date, confidentiality, and optional logo.
- An optional Word table of contents field may be inserted.
- Template selection applies supported formatting profiles. Imported Word files are reference/template sources; 1.0.2 does not claim pixel-perfect arbitrary DOCX reproduction.

## Export history

- Export history is stored per project.
- The UI shows document type, file name, template, time, size, hash, and preflight state.
- Records remain available after restart and do not affect document content.

## UI behavior

- Business and technical pages expose the active project, current files, historical references, template selection, cover/TOC options, preflight status, export action, and recent exports.
- Upload intent is explicit: current tender material or historical/template reference.
- API keys remain user-supplied and are never bundled into source or packages.
- Version is displayed consistently as `1.0.2`.

## Release acceptance

- Service and IPC tests cover migration, isolation, preflight, export validation, and history.
- Renderer build succeeds.
- A generated Word file is unzipped and inspected for required OOXML parts and expected text.
- Windows NSIS installer and green ZIP are generated and smoke-checked.
- Clean source is committed, merged to `main`, pushed, tagged `v1.0.2`, and published with both artifacts.
