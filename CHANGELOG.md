# Changelog

## 1.3.0-rc.20

### Source-Ahead Runtime and UI Maintenance Rollup

- Productized the accumulated source-ahead runtime, parser-adjacent, plugin UI, CSS source-module, SDK policy, and evidence tooling maintenance slices since rc19.
- Included the runtime shutdown lifecycle hardening, Prism Builder pane/scroll renderer maintenance, CSS source-module segmentation evidence, and Chart.js lazy named wrapper bundle reduction.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC changes runtime/UI source, tracked bundle, tests, docs, and release evidence only.

## 1.3.0-rc.19

### Runtime Projection Maintenance Split

- Moved app-owned projection maintenance execution into `src/core/runtime/ProjectionMaintenance.ts`, keeping `AtomRuntime` responsible for lifecycle scheduling and cache invalidation wiring.
- Added focused coverage for current task skipping, stale task namespace rebuilds, meta updates, telemetry, trace, and invalidation evidence.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC changes runtime structure, tests, and release evidence only.

## 1.3.0-rc.18

### Runtime Startup Reconciliation Split

- Moved startup rebuild decision logic into `src/core/runtime/StartupReconciliation.ts`, reducing `AtomRuntime` startup/reconciliation responsibility to dependency collection and orchestration.
- Added focused coverage for empty-index metadata drift, stored metadata drift, stale per-source metadata, and current incremental recovery paths.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC changes runtime structure, tests, and release evidence only.

## 1.3.0-rc.17

### Runtime Diagnostics Assembly Split

- Moved runtime diagnostics assembly out of `AtomRuntime` into `src/core/runtime/RuntimeDiagnostics.ts`, keeping `AtomRuntime` focused on lifecycle orchestration.
- Added focused coverage proving queue state, app diagnostics, snapshot metadata, telemetry, and trace are assembled without mutating telemetry references.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC changes runtime structure, tests, and release evidence only.

## 1.3.0-rc.16

### IndexedDB Batch Write Hardening

- Coalesced same-source `IndexedDbIndexStore.replaceFileIndex()` batch writes so the latest queued source index wins within one microtask batch.
- Added IndexedDB-backed regression coverage for same-source replace/replace and replace/delete batches, proving stale objects, atoms, links, tags, and extensions are not left behind.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC changes IndexedDB write ordering hardening and evidence only.

## 1.3.0-rc.15

### Parser Diagnostics and Bundle Hardening

- Added non-persistent Markdown parser syntax warnings for common skipped bill/event shapes, surfaced through source index diagnostics without changing parser output, atom identity, persisted index schema, projection payloads, or Prism schema.
- Simplified diagnostics application graph surfaces by consolidating runtime entry points on the focused graph workbench and removing the unused app overview renderer from the packaged runtime.
- Reduced packaged runtime size below the bundle warning threshold while preserving the application graph explorer, settings application center entry, and contract diagnostics surfaces.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC changes diagnostics feedback, runtime UI composition, docs, and release evidence only.

## 1.3.0-rc.14

### Architecture Assessment Hardening

- Fixed dirty-source scoped selection so `maxFiles` is honored during unscoped dirty recovery batches.
- Hardened `CachedIndexStore` query memoization by deep-cloning cached arrays and plain-object payloads before returning them, preventing caller-side nested payload mutation from polluting later reads.
- Updated user/developer docs for the current command surface, query `isEmpty` / `isNotEmpty` semantics, and the active RC line.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC changes runtime cache/dirty recovery hardening and docs only.

## 1.3.0-rc.13

### M23 Product Readiness

- Moved profile explanation surfaces behind explicit `debug: true` mode and marked Prism Builder sample trace as an advanced troubleshooting disclosure instead of ordinary preview content.
- Added `npm run audit:real-vault-acceptance`, a repeatable near-real vault acceptance gate covering wallet/project shared bills, Prism direct-link scopes, current-file scope, date conditions, Obsidian-like tag/link tokens, object identity ambiguity, and interactive timing.
- Added the M23 product readiness goal and release/evidence discipline for distinguishing docs/test-only changes, source runtime changes, and signed release artifact changes.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC changes UI visibility, validation tooling, docs, and release evidence only.

## 1.3.0-rc.12

### Prism Builder 90 Point UI Polish

- Consolidated Prism Builder condition context around the fixed semantic summary while keeping the config pane focused on execution flow and semantic warnings.
- Further reduced field selector noise by prioritizing user-facing fields and keeping select labels to field label, field id, and type; detailed ownership remains in the field metadata line.
- Added keyboard selection for tag/link token suggestions with ArrowUp/ArrowDown and Enter, while preserving Obsidian-like `#标签`, `!#排除`, `[[页面]]`, and `![[页面]]` entry.
- Shortened linked-scope explanations and kept `linked-to-supertag target=钱包` as a direct linked-object scope, not a project-exclusion or wallet business rule.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC changes Builder UI/UX and smoke evidence only.

## 1.3.0-rc.11

### Projection Payload Migration

- Productized M22.39 by persisting all seven built-in projection namespaces with the `projection-payload@2` envelope and a migration-period `legacy` compatibility mirror.
- Added projection registry fingerprint reconciliation on startup so existing flattened cached rows are rebuilt when projection versions or persisted payload contracts change.
- Preserved flattened readonly API, query, script, and consumer read surfaces while storing namespace-owned fields under `app.wallet`, `app.project`, `app.finance`, and `app.livingCost`.
- Bumped `walletSummary` to `@10`, `personSummary` to `@8`, `projectSummary` to `@12`, `taskSummary` to `@7`, `financeDailySummary` to `@7`, `financeCategorySummary` to `@3`, and `livingCostSummary` to `@7`; kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, and `PRISM_SCHEMA_V1` at `prism@1`.

## 1.3.0-rc.10

### Semantic System Productization

- Productized the post-rc.9 semantic ownership line: Field Catalog V2 ownership metadata, app-owned semantic definitions, parser object registry consumption, protocol provenance, projection maintenance ownership, and semantic conflict diagnostics/preflight.
- Added Graph Query read-only runtime with app-owned relation provider support through the trusted script facade, while keeping Prism V1 scope on direct links only.
- Added the fixed Prism Builder semantic summary/native tag-link input improvements and default Profile explanation surfaces for wallet/project/object views.
- Added projection payload path metadata and compatible V1/V2 payload readers without writing the proposed `projection-payload@2` envelope yet.
- Added grouped semantic-boundary compatibility-debt reporting and release-line reconciliation so warning-bearing passing gates are not reported as failures.
- Emit the bundled runtime with UTF-8 source text rather than escaped non-ASCII UI strings, preserving visible copy while keeping the productized semantic/UI surface within the runtime bundle hard limit.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, existing `PROJECTION_VERSIONS` unchanged, and `PRISM_SCHEMA_V1` at `prism@1`; this RC packages runtime/UI/metadata and developer-gate changes without changing persisted parser, index, projection, or Prism schemas.

## 1.3.0-rc.9

### Parser Provenance Trace

- Added non-persistent parser provenance reasons to Prism sample trace so Builder explanations can show atomType, date, amount, and linkRole source hints.
- Updated Builder semantic trace rendering with a dedicated “解析” stage for parser-derived facts without changing persisted Prism block schema.
- Fixed atom-script `query.atoms({ where: { occurredAt: day } })` pushdown so date equality uses the same calendar-day semantics as Prism and atom-query instead of exact millisecond matching.
- Added parity coverage for the script query facade path, not only in-memory `applyScriptFilter`.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, and `PRISM_SCHEMA_V1` at `prism@1`; this changes trace metadata and query pushdown behavior, not Markdown parser output, atom ids, index schema, projection payloads, or persisted Prism schema.

## 1.3.0-rc.8

### Field Catalog Applicability

- Added Field Catalog metadata for field source and sample applicability so Builder fields distinguish base atom fields from atom value fields.
- Updated Prism Builder field dropdown labels and condition rows to show field source and applicability instead of exposing only raw field names, types, and counts.
- Added regression coverage for partial atom-value fields so fields such as category are marked as applying to the sampled atom type rather than implying global availability.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, and `PRISM_SCHEMA_V1` at `prism@1`; this changes Builder metadata and labels, not Markdown parser output, atom ids, index schema, projection payloads, or persisted Prism schema.

## 1.3.0-rc.7

### Object Identity Diagnostics

- Added shared object identity helpers for path, name, alias, and basename matching with explicit match basis metadata.
- Enriched Prism link facets and record trace output with object identity match basis, object path, object type/supertag, and ambiguous candidate counts.
- Added Prism runtime diagnostics for duplicate object basenames, duplicate aliases, same-supertag duplicate names, and explicit link targets that resolve to multiple objects.
- Improved Prism Builder link suggestions so object-backed links expose stable paths, object type/supertag, match basis, hit count, and ambiguity warnings instead of indistinguishable labels.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, and `PRISM_SCHEMA_V1` at `prism@1`; this changes runtime diagnostics and Builder suggestion metadata, not Markdown parser output, atom ids, index schema, or persisted Prism schema.

## 1.3.0-rc.6

### Shared Semantic Operators

- Added a shared semantic operator module for scalar, numeric, date-day, empty, path, range, and sort comparisons.
- Migrated Prism, atom-query, and atom-script filtering/sorting paths to the shared comparison semantics.
- Extended atom-query where clauses with `isEmpty` and `isNotEmpty` so empty checks align with Prism and script filters.
- Added cross-surface parity tests proving Prism, Query, and Script agree on date-day equality, path prefix matching, empty checks, and numeric comparisons.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, and `PRISM_SCHEMA_V1` at `prism@1`; this changes shared execution semantics and Query operator support, not Markdown parser output, atom ids, index schema, or persisted Prism schema.

## 1.3.0-rc.5

### Prism Semantic Trace

- Added record-level Prism trace output for sampled records, explaining scope, facet, value filter, and condition outcomes without changing the persisted Prism block schema.
- Added a Prism Builder “语义解释” preview panel showing why sampled records are included or excluded, including linked object supertag matches and failed facet/condition reasons.
- Extended Builder smoke fixtures and UI contract tests to cover the semantic trace panel.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, and `PRISM_SCHEMA_V1` at `prism@1`; this changes Prism runtime result metadata and Builder UI explainability, not Markdown parser output, atom ids, index schema, or persisted Prism schema.

## 1.3.0-rc.4

### Prism Semantic Explainability

- Added a semantic-system glossary documenting atom/object/tag/supertag/objectType/linkRole/scope/facet/condition boundaries and the wallet/project overlap model.
- Added a Prism Builder execution chain so source, scope, facet, field condition, transform, measure, and visual order is visible without reading the Markdown block.
- Added Builder preview step counts for source, scoped records, facet buckets, filtered records, and final output.
- Clarified linked object-class scope and link role wording so `linked-to-supertag target=钱包` is not confused with `linkRole=wallet` or with project-exclusion business logic.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, and `PRISM_SCHEMA_V1` at `prism@1`; this changes UI/docs explainability, not Markdown parser output, atom ids, index schema, or persisted Prism schema.

## 1.3.0-rc.3

### Prism Condition Builder and Advanced Filters

- Added a first-class Prism condition builder core that compiles and parses date ranges, numeric ranges, enum multi-value conditions, empty checks, and path folder filters without adding UI-only Markdown parameters.
- Extended Prism V1 operators with `isEmpty` and `isNotEmpty` across the spec, validator, serializer, executor, Builder UI, and tests.
- Upgraded the Prism Builder field-condition UI from simple `filter.N` rows to typed condition rows with date range controls, numeric range controls, enum token input, advanced JSON fallback rows, and condition round-trip recognition.
- Refreshed browser smoke fixture coverage for sticky condition bars, date ranges, token wrapping, and enum multi-value controls.
- Kept `PARSER_VERSION` at `1.0.2`, `INDEX_SCHEMA_VERSION` at `4`, and `PRISM_SCHEMA_V1` at `prism@1`; this changes Prism condition semantics/UI, not Markdown parser output, atom ids, or index schema.

## 1.3.0-rc.2

### Prism Builder Native Filter UX

- Added a sticky Prism Builder condition bar so active scope, tags, links, and field filters remain visible while the config pane scrolls.
- Added type-aware Prism field catalogs and filter controls so date fields render date inputs and date operators instead of generic text `contains` filters.
- Added tokenized tag/link input helpers for Obsidian-like `#标签`, `!#排除`, `[[页面]]`, and `[[页面|别名]]` entry, plus object-supertag scope suggestions for `linked-to-supertag`.
- Fixed `occurredAt` equality in Prism execution to compare calendar days rather than exact millisecond timestamps.
- Kept `PARSER_VERSION` at `1.0.2` and `INDEX_SCHEMA_VERSION` at `4`; this changes Prism execution/UI behavior, not Markdown parser output, atom ids, or index schema.

## 1.3.0-rc.1

### Acceptance Vault Install Gate

- Promoted the release candidate line from `1.3.0-rc.0` to `1.3.0-rc.1` because the RC tooling surface changed after RC0 and `package.json` is part of the release artifact.
- Added a repeatable acceptance vault install audit that installs the RC zip into `Plugin-Acceptance-Vault/.obsidian/plugins/atom`, validates version/hash/file coverage, and detects zip-external install files outside private `.atom` data.
- Kept the RC0 large-set store and Prism performance fixes, including Set-backed ID filtering and bucket de-duplication.
- Kept `PARSER_VERSION` at `1.0.2` and `INDEX_SCHEMA_VERSION` at `4`; this RC does not change Markdown parser output, atom ids, contract semantics, or index schema.

## 1.3.0-rc.0

### Release Candidate Version Discipline

- Promoted the active 1.3 line to `1.3.0-rc.0` after the beta.10 workflow scroll fix and current beta readiness evidence.
- Aligned `package.json`, `package-lock.json`, `manifest.json`, and `src/core/version.ts` on the same runtime version.
- Hardened the release package audit plan so future RC packages must prove workspace version consistency, bundled runtime version presence, and a current changelog entry.
- Kept `PARSER_VERSION` at `1.0.2` and `INDEX_SCHEMA_VERSION` at `4`; this release candidate does not change Markdown parser output, atom ids, contract semantics, or index schema.

## 1.3.0-beta.10

### Workflow Scroll Preservation

- Fixed the shared insert/create workflow so switching selections preserves the selection pane, work pane, and content scroll positions instead of jumping back to the top.
- Added browser smoke coverage for workflow scroll preservation alongside the existing Prism Builder scroll guardrails.
- Generated the `dist/atom-1.3.0-beta.10.zip` beta artifact and refreshed bundle, release package, performance, UI smoke, export, and parity evidence for the current beta line.
- Kept `PARSER_VERSION` at `1.0.2` and `INDEX_SCHEMA_VERSION` at `4`; this beta changes workflow UI behavior, not Markdown parsing or index semantics.

## 1.3.0-beta.9

### Install-Ready Beta Packaging

- Promoted the M20 release artifact line to `1.3.0-beta.9` after release package decision, bundle budget, static package audit, install-ready gate, performance budget, export, and parity validation.
- Generated the `dist/atom-1.3.0-beta.9.zip` beta artifact with manifest/package version alignment and required plugin files.
- Added release package static audit evidence to prove the packaged zip excludes source, tests, docs, reports, scripts, node modules, and root build config files.
- Kept `PARSER_VERSION` at `1.0.2` and `INDEX_SCHEMA_VERSION` at `4`; this beta packaged the current runtime line without parser or index schema changes.

## 1.3.0-beta.8

### Runtime Lifecycle Shutdown Guard

- Cancel scheduled projection maintenance timers during runtime shutdown so plugin stop/unload cannot run delayed maintenance against a stopped runtime.
- Wait for any already-running projection maintenance task before closing the store.
- Added regression coverage proving shutdown does not emit projection maintenance trace or telemetry after the runtime has stopped.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom ids, index schema, PrismSpec, app-owned presets, and the separate `v1.0.0` final line are unchanged.

## 1.3.0-beta.7

### Prism Builder Scroll Stability

- Fixed Prism Builder structural rerenders so changing grouped dimensions, source scope, visual type, filters, or facet candidates preserves the internal config and preview pane scroll positions instead of jumping back to the top.
- Added regression coverage that asserts the Builder captures and restores `.atom-prism-builder-config` and `.atom-prism-builder-preview` scroll state, not only the outer modal scroll position.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom ids, index schema, PrismSpec, app-owned presets, and the separate `v1.0.0` final line are unchanged.

## 1.3.0-beta.6

### Shared Insert/Create Workflow Shell

- Added a shared Workflow Shell renderer for insert/create modals so header state, step labels, selection pane, work pane, and mobile pane switching are owned by one UI boundary.
- Routed app actions, direct create actions, advanced app templates, contract templates, Prism recipe entry, and unified insert choices through explicit selection/work hosts instead of relying on DOM-order grid placement.
- Kept submit actions sticky inside the work pane and bounded pane scrolling on desktop, tablet, and mobile so long action lists no longer turn the whole modal into one page scroll.
- Added strict UI screenshot evidence for the Workflow Shell surface across desktop, tablet, and mobile, expanding plugin-only feature coverage from 3 to 4 surfaces.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom ids, index schema, app-owned semantics, and the separate `v1.0.0` final line are unchanged.

## 1.3.0-beta.5

### Prism Single-Series Heatmap and Period Evidence

- Added an optional single-series calendar heatmap surface in UICore so Prism displays only its selected measure rather than fixed net/focus controls and summaries.
- Routed Prism heatmaps through the generic single-series surface for count, amount, time, and custom numeric measures with matching value formatting and intensity/diverging color semantics.
- Made `evidence: panel` on Prism heatmaps follow the visible month/week/year period and switch to a selected day when the user selects a populated heatmap cell.
- Added compact heatmap cell value formatting and narrow-screen grid constraints so monetary day cells remain readable on phones while totals and legends keep full formatted values.
- Delivered the planned beta.4 dynamic-heatmap scope and beta.5 linked-evidence scope together; no separate beta.4 artifact was published.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom ids, index schema, app-owned semantics, and the separate `v1.0.0` final line are unchanged.

## 1.3.0-beta.3

### Workflow Shell and Prism Query UX

- Added first-class Prism condition logic, sort options, and evidence display modes across `PrismSpecV1`, serialization, validation, execution, rendering, and the guided Builder.
- Reduced Builder flicker and scroll resets by debouncing live preview refreshes and preserving modal scroll across structural re-renders.
- Started the shared Workflow Shell treatment for insert/create surfaces with bounded action lists, desktop two-column work areas, and mobile-safe fallback layout.
- Kept heatmap single-series and period-linked evidence as the next beta slice; this release only stops unwanted default evidence panels and exposes the evidence mode switch.
- Kept `PARSER_VERSION` at `1.0.2`; this changes Prism/UI behavior, not parser output, atom ids, or index schema.

## 1.3.0-beta.2

### Prism Builder Preset Workflow and Filter Transparency

- Added user-owned Prism presets in plugin settings so Builder configurations can be saved, updated, deleted, and reloaded without changing app-owned manifests.
- Let the Builder load app-owned presets as editable drafts, including launch from the insert wizard for preset actions.
- Made active conditions visible in the Builder: selected tag/link chips, scoped link presets, value filters, and dirty preset source state are now surfaced outside the Markdown preview.
- Replaced the freeform numeric field text box with data-derived field choices and coverage labels while preserving existing serialized `valueField` values.
- Kept `PARSER_VERSION` at `1.0.2`; this changes only Prism configuration UI and user preset persistence, not parser output, atom ids, or index schema.

## 1.3.0-beta.1

### App-Owned Prism Presets and Beta Readiness

- Published versioned `prism-preset@1` ownership on app packages and the Extension API, with finance tag, events direct-link, and project linked-scope/tag presets.
- Surfaced preset provenance in App Center, app graph, and action endpoints; validated external preset metadata and hardened Prism spec validation for external/script input.
- Restored the live project collection fields consumed by project compass (`totalAmount`, project tag, expected effort, and expected cost) through app-owned shared policy after fresh parity exposed the regression.
- Expanded UI screenshot audit coverage with desktop, tablet, and mobile evidence for the Prism view and Builder surfaces.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, index schema semantics, and the separately authorized `v1.0.0` final line are unchanged.

## 1.3.0-alpha.4

### Read-Only Prism Script Facade

- Added the optional `prism.execute(spec)` and `prism.render(spec)` facade to `atom-script`.
- Reused the shared Prism executor and view rendering path so scripts can filter and aggregate indexed tags/direct links with bucket evidence.
- Kept all existing query and view facade methods unchanged and did not expose the store, raw app, mutation, import, or network capabilities.
- Added regression coverage for tag-to-link aggregation evidence and shared Prism rendering from scripts.
- Kept `PARSER_VERSION` at `1.0.2`; this is an additive script API over existing indexed facts.

## 1.3.0-alpha.3

### Prism Builder and Recipe Entry

- Added a guided Prism Builder with live execution preview, Markdown output, and first-class tag/link facet candidate selection.
- Added a Prism recipe in the insert-content flow and a direct insert command without moving business-specific defaults into Core.
- Added read-back editing for rendered Prism blocks that updates the originating Markdown code block when its source editor is active.
- Added bounded desktop layout and a mobile configuration/preview switch for the builder.
- Kept `PARSER_VERSION` at `1.0.2`; the builder only serializes and executes existing Prism specifications.

## 1.3.0-alpha.2

### Declarative Prism View

- Registered deterministic `atom-view type: prism` rendering over the shared Prism executor.
- Added UICore mappings for Prism record lists, timelines, daily heatmaps, trend charts, tag/link rank lists, and doughnut summaries.
- Added grouped-source drilldown controls and responsive styling so tag/link buckets remain inspectable on narrow layouts.
- Passed the runtime store into built-in view context as a read-only execution dependency; external view semantics remain unchanged.
- Kept `PARSER_VERSION` at `1.0.2`; the view consumes existing indexed atoms, tags, and links.

## 1.3.0-alpha.1

### Prism Specification and Facet Executor

- Added the versioned, read-only `PrismSpecV1` model with validation and deterministic `atom-view` block serialization.
- Added a Prism executor that batches existing indexed `tag` and `link` facts, supports scope/value/facet filtering, and produces grouped results with source-record drilldown evidence.
- Made `tag` and direct `link` first-class V1 dimensions for filtering and single-axis aggregation without moving app-specific interpretation into Core.
- Added focused tests for tag/link grouping, direct-link identity and role matching, current-file scope, round-trip serialization, and read-only store boundaries.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-beta.7

### Live Settings Status and Recipe Runtime Boundary

- Subscribed the settings health strip to runtime status updates and release the subscription when settings are hidden or re-rendered, so index and dirty state no longer stale while settings stay open.
- Promoted shortcut recipes from display labels to an app-owned action adapter model for create, fact, and view flows.
- Routed the insert/create modal selection and direct-create path through recipes while retaining existing app action renderers as the only business execution source.
- Added focused coverage for recipe mapping/filtering and the settings status subscription lifecycle.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-beta.6

### Settings, Recipes, and Status Hardening

- Added 100ms runtime status notification coalescing for bursty index queue updates while keeping dirty-to-idle clears immediate.
- Reworked the settings page to show a shared runtime health strip in every mode and replaced the developer contract table with responsive collapsible cards.
- Introduced a shortcut recipe presentation layer for insert/create flows, so users see 快捷指令 first while developer template controls remain available in advanced modes.
- Cleaned visible runtime log/debug naming and DOM/chart identifiers from old LifeOS labels where they are not compatibility sentinels.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-beta.5

### Status Bar Dirty-State Follow-up

- Added a runtime-level status subscription so dirty-source changes and dirty clears notify the status bar directly instead of relying only on index queue updates.
- Fixed the status bar staying on dirty state after `ensureFresh()` or background flush had already updated the atom index.
- Replaced verbose status bar text with compact atom/status symbols while keeping full Chinese diagnostics in the tooltip.
- Added regression coverage for the `dirty -> idle` status transition.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-beta.4

### Status Bar Index Signal

- Added a lightweight Obsidian status bar item for the atom runtime index state.
- Consolidated index state and recent-index information into one compact entry: starting, indexing, dirty, failed, or idle.
- Added tooltip details for backend, pending/completed/failed counts, dirty files, last index duration, recent dirty path, and recent indexed files.
- Kept the status bar click target wired to the runtime diagnostics view instead of duplicating full diagnostics in the status bar.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-beta.3

### Finance Analysis Information Architecture

- Reworked `finance-analysis` into task-focused tabs: overview, category, compare, transactions, and accounts.
- Moved previous-period comparison out of the category rank tail into a dedicated comparison page with metric deltas and bounded progressive rows.
- Kept category analysis focused on drilldown charts plus expense/income rank lists, all on Core bounded progressive list behavior.
- Added an all-transactions Core record list under the expense/income Top 10 page so long financial lists use the same scroll/load pattern as bill detail views.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-beta.2

### Finance View and Wallet Forecast Polish

- Moved rank lists onto the Core progressive list path so category ranks render in bounded scroll containers with load-more/auto-load behavior.
- Split finance TOP transactions into expense Top 10 and income Top 10 columns.
- Reworked finance category rank into expense rank, income rank, and previous-period comparison columns.
- Renamed wallet collection prediction to cash-flow forecast and changed the default daily spend to `20`.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-beta.1

### M16 Beta Readiness

- Completed M16 beta-readiness gates for atom-only runtime naming, full tests, export/parity, UI screenshot audit, release packaging, acceptance-vault sync, and root/dist/vault hash alignment.
- Removed the remaining user-visible `lifeos-` CSV export filename prefix; exports now use `atom-...csv`.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.
- Kept `v1.0.0` final untouched; it still requires explicit manual authorization from the rc.1 evidence line.

## 1.2.0-alpha.4

### M16.5 Mobile Settings and Bundle Budget

- Added a bundle/performance/mobile audit for the M16.5 beta-readiness path, including the current Chart.js bundling constraint.
- Tightened Settings app center tabs and app graph mobile layout so controls, metrics, search, and inspector panels stay inside narrow viewports.
- Added settings mobile UI regression coverage.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-alpha.3

### Project Metadata and Compass Core Boundary

- Promoted project-owned metadata into `projectConfig@2`, including `projectTag`, `expectedEffort`, and `expectedCost`.
- Updated `projectSummary@11` so project tags ignore identity tags like `项目`, normalize `#tag`/wiki-style values, and avoid treating generic `类型/type` as a business project tag.
- Added `LifeOSUICore.renderCompassList()` and moved person/project compass rank lists off direct app-level progressive list wiring while preserving fixed-height scroll loading.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-alpha.2

### Script Facade Boundary

- Removed direct `viewKit` injection from `atom-script`; scripts should use the stable `views.*` facade first, with `ui` and `chart` retained for advanced rendering.
- Added regression coverage that confirms scripts do not receive raw `app` or low-level `viewKit` objects.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.2.0-alpha.1

### M16 Parser and Type Safety Baseline

- Added focused Markdown parser contract tests for bill, event, link-only, frontmatter, LIFE, repayment, invalid-shape, date inference, parser version, and index schema behavior.
- Moved shared timing helpers into `src/utils/time.ts` and removed duplicate runtime, snapshot, consumer, and wallet view timing implementations.
- Tightened remaining explicit `any` usage in source code, including script pushdown query typing, consumer dataset payloads, template preview calls, atom tag aggregation, and finance trend rows.
- Kept `PARSER_VERSION` at `1.0.2`; parser output, atom id semantics, and index schema semantics are unchanged.

## 1.1.0-beta.9

### Shared Transaction List Core Convergence

- Added `LifeOSUICore.renderRecordList()` as the shared Core transaction/record list primitive.
- Moved the shared transaction module off nested `ViewKit.renderRecordList()` calls while preserving row classes, source links, tags, amount labels, export action, and bounded progressive loading.
- Kept parser, index schema, and contract versions unchanged.

## 1.1.0-beta.8

### Wallet List Core Convergence

- Moved wallet profile upcoming bills and wallet collection funds radar bill groups onto `LifeOSUICore.renderBoundedList()`.
- Kept wallet row renderers, page sizes, empty states, and auto-load behavior unchanged while removing app-owned direct progressive list wiring.
- Kept parser, index schema, and contract versions unchanged.

## 1.1.0-beta.7

### Script Chart Facades

- Added `views.chart.line()` and `views.chart.doughnut()` to the `atom-script` context as stable facades over UICore chart rendering.
- Kept raw `chart.createChart()` available for power users while documenting the UICore facade as the preferred script surface.
- Kept parser, index schema, and contract versions unchanged.

## 1.1.0-beta.6

### Script Heatmap Facade

- Added `views.heatmap()` to the `atom-script` context as a narrow Dataview-like facade over UICore calendar heatmap rendering.
- Kept script heatmap input limited to normalized day/count/net/totalTime records instead of exposing the full UICore heatmap spec.
- Kept parser, index schema, and contract versions unchanged.

## 1.1.0-beta.5

### Script Timeline Facade

- Added `views.timeline()` to the `atom-script` context as a Dataview-like stable facade over UICore timeline rendering.
- Kept raw Obsidian app access unavailable to scripts while preserving source-open behavior through the facade.
- Kept parser, index schema, and contract versions unchanged.

## 1.1.0-beta.4

### Query Timeline Core Convergence

- Changed `atom-query display: timeline` to render through UICore timeline instead of the legacy ViewKit-only path.
- Added auto-load-on-scroll defaults to legacy ViewKit timeline and record list helpers so remaining wrappers keep the unified list behavior.
- Kept parser, index schema, and contract versions unchanged.

## 1.1.0-beta.3

### Script-Friendly Core List Surface

- Added a UICore list view spec that centralizes bounded progressive list rendering for query, script, and app surfaces.
- Changed `atom-query display: list` to render through the shared UICore list view instead of a separate ViewKit-only path.
- Added `views.list()` to the `atom-script` context as a Dataview-like stable facade over UICore list rendering while keeping raw app access unavailable.
- Kept parser, index schema, and contract versions unchanged.

## 1.1.0-beta.2

### Wallet List Progressive Loading

- Changed wallet profile upcoming bills to auto-load progressively while scrolling instead of placing every bill row in the DOM at once.
- Changed wallet collection funds radar bill groups to auto-load progressively while scrolling, reducing the initial vertical footprint without adding a separate button-driven flow.
- Removed the wallet profile data cap that limited upcoming bills to the first 20 rows; list length is now controlled by the shared progressive scrolling UI.
- Fixed the shared insert/create action modal on mobile so wallet, living-cost, activity, person, project, and task actions use single-column wrapping controls instead of clipping long Chinese labels.
- Kept parser, index schema, and contract versions unchanged.

## 1.1.0-beta.1

### M15 Beta Readiness

- Promoted the post-v1 atom line from `1.1.0-alpha.58` to `1.1.0-beta.1` after atom-only boundary review, automated regression, export, parity, screenshot inventory audit, and release packaging passed.
- Synced the acceptance vault active plugin to the beta artifact and updated acceptance vault Markdown fixtures to use `atom-view`.
- Kept `PARSER_VERSION` at `1.0.2`; no Markdown parser output, atom id, or index schema semantics changed.

## 1.1.0-alpha.58

### Atom-Only Runtime Surface

- Removed old `lifeos-view` and `lifeos-script` Markdown code block registrations; use `atom-view`, `atom-query`, and `atom-script`.
- Removed startup migration from the old plugin id folder and stopped special-casing old root app package settings.
- Removed public `LifeOSExtensionAPI` / `createLifeOSExtensionAPI` aliases and the `registerLifeOSView` plugin method.
- Updated user and developer documentation for the atom-only surface.

## 1.1.0-alpha.48

### Wallet App Field Cleanup

- Removed nonessential wallet creation fields from the public app action and wallet object template: wallet type, standalone billing day, and initial balance are no longer emitted by default.
- Kept wallet object creation focused on `tags: [钱包]`, `信用`, and three-part `还款日` while preserving runtime compatibility for existing vault pages.
- Trimmed wallet docs, template notes, field facets, and sample acceptance wallet pages to match the reduced wallet app surface.

## 1.1.0-alpha.47

### Legacy Wallet Repayment Parity

- Realigned wallet debt granularity with the legacy JS `FinanceCore.js` logic: only `#贷款` movements create repayment records and enter the debt bucket.
- Kept ordinary `MULTI` spending in cash/balance movement unless it is also marked `#贷款`.
- Matched legacy repayment date, installment rounding, manual `YYYYMMDD@value` record parsing, and signed `futureOutflow` semantics.

## 1.1.0-alpha.46

### Wallet Repayment Plans

- Added default repayment bill generation for plain negative `#贷款` wallet movements when no manual repayment record or `MULTI` installment rule is present.
- Reused wallet `还款日` / `repaymentTerms` config to place generated repayment bills on the next due date, with a 30-day fallback when no due-day config exists.
- Carried source atom metadata into generated repayment bills so wallet profile and wallet collection repayment surfaces render the same plan.

## 1.1.0-alpha.45

### Wallet Debt Contract

- Restored the M3.2 wallet contract so ordinary credit-card spending stays in balance movement unless the bill explicitly carries `#贷款`, `#还款`, `MULTI`, or `REPAY/还款` syntax.
- Made repayment movements reduce the debt balance instead of being ignored by the liability summary.
- Aligned wallet profile consumer output with wallet summary projections for `creditLimit`, `liabilities`, `debt`, `currentBalance`, and `availableCredit`.
- Added wallet config compatibility for `信用额度` and `credit-card` / `card` type aliases.

## 1.1.0-alpha.40

### M13 Application Workbench

- Expanded the app action catalog with person/project/task object creation, wallet/finance/object view insertion, event stream, activity heatmap, and emotion chart actions.
- Changed the default app graph into a workflow map that connects source atoms/objects, app capabilities, executable actions, and output views/resources while preserving the developer graph mode.
- Added action impact paths and Markdown previews to the insert/create flow so graph actions and modal actions share one execution model.
- Added the M13 application workbench goal and updated tests for action coverage and workflow graph rendering.

## 1.1.0-alpha.39

### M12 Atom Contract Closure

- Unified the plugin id and default install/app package folder around `atom`; at this stage startup migration from the legacy `lifeos-indexeddb-runtime` data and snapshot folders still existed.
- Changed built-in templates and application contract docs to emit `atom-view` by default; at this stage `lifeos-view` still existed as a runtime compatibility alias.
- Removed `task` from shared atom declarations and app package atom refs; task state now belongs to task objects, task config extensions, and `taskSummary`.
- Added external app package schema validation with focused warnings for duplicate refs, invalid consume bindings, invalid script metadata, and malformed manifest fields.
- Added the new app PR checklist and atom contract RFC template to lock in file layout, registration points, version bump rules, tests, and acceptance evidence.
- Cleaned the public docs and release checklist to prefer `atom` naming, `atom-query`, and the new review templates.

## 1.1.0-alpha.35

### M11.1 Graph UI Polish

- Reworked the contract graph tab from a table into a visual lane-based relationship map.
- Added lane labels, curved edges, typed node accents, node descriptions, and connection counts to the app graph.
- Changed the app package report from a table-first surface to capability cards with package internals folded under details.

## 1.1.0-alpha.34

### M11.1 App Action Wizard

- Added the `AppActionTemplate` layer and six simple actions for wallet creation, bill entry, living-cost entry, event entry, living-cost view insertion, and diary profile insertion.
- Changed the app insertion command to open the action wizard by default while keeping the raw app template list in advanced/developer modes.
- Reworked settings into quick actions, app center, status overview, and advanced diagnostics sections.
- Upgraded the app graph default view into an application capability map with action buttons; developer mode still exposes the raw app graph.
- Updated user/developer docs and tests for action rendering, LIFE syntax, wallet profile output, and graph action buttons.

## 1.1.0-alpha.1

### M6.1 Contract System

- Added first-class application contract metadata for wallet, living cost, source, person, project, task, finance analysis, activity stream, calendar heatmap, and emotion chart.
- Added the public application contract API: list/get/resources/diagnostics/templates/renderTemplate plus third-party register/unregister support.
- Added `LifeOS: open contract explorer`, `LifeOS: insert contract template`, `LifeOS: insert contract view`, and `LifeOS: create contract object note`.
- Added the `contract-explorer` operational view with overview, relationship graph, contract detail, template catalog, and metadata diagnostics tabs.
- Added Markdown-only template insertion and new-note creation paths; templates do not write IndexedDB directly.
- Kept `PARSER_VERSION` at `1.0.0` because this alpha adds contract metadata/UI/API without changing Markdown parsing semantics.

## 1.0.0-rc.1

### M5 Release Readiness

- Added current README release and development instructions.
- Added this changelog as release-prep material.
- Revalidated alpha.90 with typecheck, tests, coverage, production build, release package preparation, current-scope parity, and screenshot audit.
- Captured real Obsidian first-render performance evidence for wallet collection and emotion chart.
- Updated the release-candidate bundle gate to `main.js < 450KB` for the Chart.js macro-chart scope.

### M4 Documentation

- Added `docs/user-guide.md`.
- Added `docs/developer-guide.md`.
- Added `docs/migration-guide.md`.
- Updated README for the current IndexedDB runtime architecture.

### M3.8 Performance Hardening

- Reverted rank and distribution micro UI from Chart.js to lightweight DOM/CSS microbars.
- Kept macro charts on UICore Chart.js primitives.
- Made wallet collection prefer clean `walletSummary` projection data.
- Batched wallet future-bill config lookup to avoid per-wallet object config queries.
- Added telemetry for runtime rebuild/background scan, wallet consumer query, DOM render, and chart render paths.

### Earlier v1.0 Path

- M2.1 introduced `lifeos-query`.
- M2.2 introduced guarded `lifeos-script`, which is superseded by `atom-script` in `1.1.0-alpha.58`.
- M2.3 stabilized the Extension SDK.
- M3.1 restored cashflow prediction.
- M3.2 aligned wallet credit, loan, and available-credit semantics.
- M3.3 through M3.7 restored navigation, mobile behavior, view polish, Chart.js macro charts, and UI consistency.

## Release Notes

Markdown remains the source of truth. IndexedDB is rebuildable cache state and is not part of the release artifact.
