# M18 Current Codebase Detailed Audit

Date: 2026-05-26

Scope: architecture, performance, UI, extensibility, security, verification, release hygiene, and next-change readiness for the current `atom` plugin codebase.

Baseline: `1.3.0-beta.8`

Parser version: `1.0.2`

Commit baseline: `c815085 Add UI budget guardrails`

## 1. Audit Guardrail And Revert Record

This report is an audit deliverable only. It does not include runtime, UI, parser, or release-artifact changes.

Before this audit report was generated, the accidental uncommitted UICore split WIP was fully reverted:

- Restored `src/view/uicore.ts` to the committed `c815085` baseline.
- Removed the untracked WIP file `src/view/uicore-calendar.ts`.
- Verified `git status --short` was clean after the revert.

The code state assessed below is therefore the current committed M18 baseline, not the interrupted WIP split.

## 2. Current Verification Evidence

Commands run after the revert:

| Check | Result | Evidence |
| --- | --- | --- |
| `git status --short` | Clean before adding this report | No modified or untracked files after WIP revert. |
| `npm run typecheck` | Passed | `tsc --noEmit` completed successfully. |
| `npm test` | Passed | 200 tests / 31 suites / 200 pass / 0 fail. |
| `npm run build` | Passed | `tsc --noEmit && node esbuild.config.mjs` completed successfully. |
| `npm run audit:bundle-budget` | Passed | 3/3 checks within budget. |
| `npm run export:app` | Passed | Wrote `reports/plugin-app-output-2026-05-26.json`. |
| `npm run parity:check -- --actual ..\reports\plugin-app-output-2026-05-26.json --json ..\reports\plugin-js-parity-audit-2026-05-26.json --md ..\reports\plugin-js-parity-audit-2026-05-26.md` | Passed | 26/26 parity checks. |
| `npm run audit:ui-screenshots -- --strict` | Passed | COMPLETE: plugin desktop 10/10, tablet 10/10, mobile required 8/8; new feature desktop/tablet/mobile 4/4; legacy desktop/tablet 10/10 and mobile required 8/8. |

Current package and parser state:

| Item | Value |
| --- | --- |
| `package.json` version | `1.3.0-beta.8` |
| `manifest.json` version | `1.3.0-beta.8` |
| `src/core/version.ts` `PLUGIN_VERSION` | `1.3.0-beta.8` |
| `src/constants.ts` `PARSER_VERSION` | `1.0.2` |
| `src/constants.ts` `INDEX_SCHEMA_VERSION` | `4` |

Bundle budget report:

| Artifact | Current | Warn | Max | Status |
| --- | ---: | ---: | ---: | --- |
| `main.js` | 765,502 bytes | 800 KiB | 850 KiB | Pass |
| `styles.css` | 106,993 bytes | 120 KiB | 130 KiB | Pass |
| `dist/atom-1.3.0-beta.8.zip` | 381,569 bytes | 420 KiB | 450 KiB | Pass |

## 3. Codebase Shape

Current code shape before adding this report:

| Area | File count | TS files | Approx. TS lines |
| --- | ---: | ---: | ---: |
| `src/apps` | 182 | 125 | 9,365 |
| `src/view` | 15 | 15 | 6,946 |
| `src/index` | 7 | 7 | 1,817 |
| `src/plugin` | 9 | 9 | 1,680 |
| `src/consumer` | 12 | 12 | 1,504 |
| `src/prism` | 6 | 6 | 1,185 |
| `src/core` | 5 | 5 | 1,079 |
| `src/parser` | 5 | 5 | 990 |
| `src/contracts` | 3 | 3 | 736 |
| `src/script` | 3 | 3 | 731 |
| `src/query` | 3 | 3 | 416 |
| `src/projection` | 2 | 2 | 384 |
| `src/settings` | 3 | 3 | 326 |
| `src/source` | 3 | 3 | 190 |
| `src/utils` | 2 | 2 | 158 |
| `src/debug` | 2 | 2 | 81 |
| `src/indexer` | 1 | 1 | 74 |

Largest TypeScript files:

| File | Lines | Assessment |
| --- | ---: | --- |
| `src/view/uicore.ts` | 2,233 | Main maintainability hotspot. Shared UI contract is useful, but file size now creates review and merge risk. |
| `src/view/views/diagnostics.ts` | 1,190 | High-value diagnostic surface, but graph, timeline, tables, and interaction rendering are mixed. |
| `src/view/view-kit.ts` | 1,009 | Low-level DOM and legacy-compatible view helper layer. It must remain below UICore. |
| `src/plugin/prism-builder-modal.ts` | 955 | Dense modal state machine: params, persistence, preview, rendering, scroll restoration. |
| `src/apps/collections/finance/finance/views/finance-analysis.ts` | 835 | Mature app-owned surface; risk is feature-local UI mechanics competing with UICore. |
| `src/apps/app-graph-renderer.ts` | 787 | Useful map surface; data shaping and DOM rendering are interleaved. |
| `src/core/AtomRuntime.ts` | 778 | Main lifecycle orchestrator; improved, but still central concurrency hotspot. |
| `src/consumer/consumer-utils.ts` | 716 | Shared data shaping utility layer; monitor for business-rule drift. |
| `src/parser/markdown-parser.ts` | 703 | Parser boundary is stable but high impact. Any behavior change requires parser-version review. |
| `src/apps/app-registry.ts` | 664 | App package registration center; important extension surface. |

## 4. Architecture Assessment

The architecture is directionally solid. `src/main.ts` is now a thin Obsidian shell. It loads settings, creates `AtomRuntime`, registers workspace views, commands, code block processors, status bar, settings UI, and delegates app/template actions. This is the right boundary: Obsidian integration is not mixed deeply into parser/index/projection logic.

The core layering is clear:

- Parser and registries own Markdown-to-atom/object extraction.
- Index store and cached store own persistence/query invalidation.
- Projection engine owns derived projection rows.
- Consumers own stable read models for app views.
- UICore owns reusable view primitives.
- App packages own business interpretation, templates, docs, actions, views, resources, and Prism presets.
- Plugin shell owns Obsidian commands, modals, status bar, workspace views, and settings.

The strongest architectural property is the app ownership rule: Core exposes generic mechanisms, while built-in apps carry domain policy. This is visible in events, person, project, task, wallet, living-cost, finance, and finance-suite surfaces.

Main architecture risks:

1. `AtomRuntime` is still the central coordinator for startup, store setup, source indexing, dirty refresh, projection maintenance, contract hot-swap, snapshot recovery, diagnostics, and status notification.
2. `UICore` is a valuable shared contract but too large for continued feature growth in one file.
3. `PrismBuilderModal` mixes state, rendering, persistence, execution preview, field catalog derivation, and scroll recovery.
4. Diagnostics and app graph surfaces are productive but dense; future edits will be safer if data preparation and render helpers are separated.
5. Historical goal and release documentation is comprehensive but heavy to scan. Current-line summaries are now necessary.

Architecture verdict: healthy, but now in a hotspot-management phase. The next changes should reduce concentration and add repeatable UI interaction evidence before major UI refactors.

## 5. Runtime And Lifecycle Assessment

Runtime improved materially in M18.2:

- `AtomRuntime` now tracks projection maintenance timer state.
- `stop()` cancels scheduled projection maintenance before store close.
- A running projection maintenance task is awaited during shutdown.
- Contract hot-swap tests cover the scheduled maintenance shutdown case.

Current runtime strengths:

- `DirtySourceTracker`, `IndexSnapshotManager`, and `VaultEventController` are already extracted.
- Startup rebuild decisions use schema/parser/contract metadata and snapshot manifest state.
- Source delete/rename/dirty recovery has direct tests.
- Query cache invalidation uses generation tracking through `CachedIndexStore`.
- Runtime status is observable through status listeners and diagnostics.

Current runtime risks:

- `AtomRuntime` still owns too many async paths to safely accept broad edits without narrow tests.
- Projection maintenance, dirty refresh, and startup recovery interact with store lifecycle; each new path needs shutdown and coalescing tests.
- Status notifications are throttled, but UI-level observation of status transitions is covered mostly by unit tests and status-bar tests, not browser smoke.
- Runtime telemetry exists but does not yet enforce performance budgets for normal vault sizes.

Recommended runtime policy:

- Do not do a broad `AtomRuntime` decomposition now.
- Extract only when modifying a specific lifecycle path.
- Every lifecycle edit must include at least one concurrency/shutdown test.
- Keep `PARSER_VERSION` unchanged unless parser output, atom identity, source stats semantics, or index migration requirements change.

## 6. UI Architecture Assessment

UICore is now the shared UI center for:

- list views,
- record lists,
- timelines,
- bounded/progressive lists,
- rank lists,
- chart shells,
- diverging bars,
- doughnut/line/dual-axis charts,
- heatmap cells and calendar heatmaps,
- gradient legends,
- rosters,
- source/openable text.

This is a strong product architecture because app/query/script/Prism surfaces share behavior instead of each inventing independent list and chart handling.

The cost is concentration. `src/view/uicore.ts` is now the largest file in the codebase at 2,233 lines. The correct next step is not a blind split; it is a sequence of small splits that preserve public imports:

1. Choose one cohesive primitive group.
2. Keep `LifeOSUICore` as the public facade.
3. Move private helpers into a focused module.
4. Keep app/query/script/Prism imports unchanged.
5. Run `npm test`, screenshot audit, and `npm run audit:bundle-budget`.

Most reasonable first split candidate after approval:

- Calendar heatmap helpers, because the state, period, cell, legend, grain, and calendar formatting logic is cohesive and has a single public facade method: `LifeOSUICore.renderCalendarHeatmap()`.

Do not start this split until the report and plan are approved.

## 7. Prism Builder And Workflow UI Assessment

Prism Builder is feature-rich and already solves the original scroll regression:

- tag/link facets,
- value filters,
- sorting,
- evidence options,
- app presets,
- user presets,
- in-place edit,
- compact mobile pane switch,
- internal pane scroll preservation.

The remaining risk is that the modal is now a dense interaction surface with many stateful controls. Static source-contract tests helped, but they are not enough for future changes.

Recommended next UI quality gate:

- Add browser-level smoke fixtures for Prism Builder before further Builder changes.
- Assert aggregation dimension changes do not reset internal pane scroll.
- Assert mobile pane switching keeps controls inside viewport.
- Assert primary actions remain available after structural rerender.
- Assert preview markdown stays in sync after debounced changes.

This is why M18.4 should come before large UI refactors.

## 8. Performance Assessment

Current performance posture is acceptable and improved:

- `main.js` is under the hard max budget: 765,502 bytes vs 850 KiB.
- `styles.css` is under the hard max budget: 106,993 bytes vs 130 KiB.
- Release zip is under budget: 381,569 bytes vs 450 KiB.
- UICore progressive primitives avoid rendering unbounded lists by default.
- Chart lifecycle is centralized in `ChartAdapter`.
- Dirty source refresh and index snapshots are coalesced.
- Status notifications are throttled.

Performance risks that remain:

- No large-vault query latency benchmark currently fails CI.
- No browser-level render timing budget exists for Prism Builder, diagnostics, app graph, finance tabs, or long lists.
- `styles.css` remains centralized; selector growth can cause layout and mobile regressions.
- `src/view/uicore.ts` and app-owned finance views are large enough that future additions can accidentally bypass shared progressive primitives.
- Chart cleanup is tested at unit level, but repeated mount/unmount behavior is not part of a scripted browser smoke suite.

Recommended performance gates:

- Keep `npm run audit:bundle-budget` required after UI/runtime build-output changes.
- Add interaction smoke first, then add timing assertions only where deterministic enough.
- Avoid introducing new global CSS selectors without updating `docs/ui-css-ownership.md`.

## 9. Extension And App Package Assessment

The extension/app package model is useful and mostly bounded:

- `getAPI()` exposes consumers, readonly store access, contracts, app packages, registration hooks, rebuild, and diagnostics.
- External app packages load metadata, docs, action declarations, scripts declarations, and Prism presets.
- External package manifests reject malformed ids, unsafe paths, invalid action ids, invalid Prism presets, and missing declared files.
- App packages can own contracts, views, resources, templates, actions, presets, scripts, docs, and graphs.
- Script facade exposes query/render helpers without raw Obsidian app access.

Current extension risks:

- The external app package schema is validated in code but not exported as a formal JSON Schema artifact.
- Extension API capability levels are not formally versioned as stable/experimental/readonly/admin.
- External executable package code is intentionally not supported; this must remain a separate security milestone if ever introduced.
- Current docs are enough for internal work, but third-party package authors would need a stricter contract.

Recommended next extension milestone:

- M18.5 should publish a JSON Schema for external app package manifests.
- M18.5 should document capability stability levels.
- M18.5 should keep executable external package code explicitly out of scope.

## 10. Script Security Assessment

`atom-script` is a trusted-local convenience feature, not a hard sandbox.

Current protections:

- Uses `AsyncFunction` with prechecks.
- Blocks imports, `require`, `eval`, `Function`, `fetch`, `XMLHttpRequest`, and `navigator.sendBeacon`.
- Limits script length to 10KB.
- Applies execution timeout.
- Does not expose raw Obsidian app object.
- Does not expose low-level ViewKit directly to scripts.

Current risks:

- Regex prechecks are not a complete sandbox.
- Future capability expansion could accidentally turn trusted-local scripts into a broader execution surface.
- Network, file writes, plugin access, or executable external packages would need explicit opt-in capability design.

Recommended security milestone:

- M18.6 should document script trust limits in user/developer docs.
- M18.6 should add dedicated tests for all blocked browser/network/import capabilities.
- M18.6 should keep script facade on readonly query paths and UICore render helpers.

## 11. Test Coverage Assessment

Automated coverage is broad:

- Parser: bills, events, frontmatter, link-only fallback, malformed input, LIFE, repayment semantics.
- Runtime: contract hot-swap, dirty tracking, snapshot recovery, source delete/rename, projection rebuild, status, Extension SDK.
- Apps: app package manifests, actions, templates, graphs, external loading, finance views.
- UI contracts: settings mobile, workflow shell, template mobile, UICore primitives, Prism renderer.
- Scripts: query facade, consumers API, UICore-backed render facade, security errors, timeout, length errors.
- Release tools: export, parity, screenshot audit, bundle budget.

Largest test files indicate good attention on high-risk runtime paths:

| Test file | Lines | Coverage role |
| --- | ---: | --- |
| `tests/contract-hot-swap.test.ts` | 955 | Runtime lifecycle, hot-swap, dirty recovery, projection maintenance shutdown. |
| `tests/runtime.test.ts` | 489 | Dirty tracker and runtime support behavior. |
| `tests/script-runner.test.ts` | 399 | Script facade and security behavior. |
| `tests/m5-coverage.test.ts` | 390 | Parser and consumer regression bed. |
| `tests/external-app-loader.test.ts` | 376 | External package loader and schema validation. |

Coverage gaps:

- Browser-level interaction smoke is not yet first-class.
- Some UI tests assert source text and CSS presence rather than executing actual DOM workflows.
- No large-vault performance budget is enforced.
- No formal schema artifact test exists for external app package JSON Schema because the artifact does not yet exist.

## 12. Release And Evidence Hygiene

Current release/version policy remains correct:

- User-visible runtime/UI behavior changes require bumping `package.json`, `package-lock.json`, `manifest.json`, and `src/core/version.ts`.
- Parser output or atom identity semantics changes require `PARSER_VERSION` review and likely bump.
- Docs-only audits and report-only changes do not bump runtime version.
- `v1.0.0` final remains separate and must not be inferred from the current `1.3.0-beta.8` line.

Current release hygiene strengths:

- Release artifacts are packageable via `npm run release:prepare`.
- Export/parity commands are available and passed in this audit.
- Screenshot audit is repeatable and passed in strict mode.
- Bundle budget command now exists and passed.

Current release hygiene risks:

- Evidence lives in multiple places: repo `reports/`, workspace-level `../reports/`, goal docs, and dist artifacts.
- Historical `lifeos-indexeddb-runtime*` artifacts can confuse audits unless clearly marked as historical.
- Master goal is long; current-line release index would reduce audit time.

Recommended M18.7 work:

- Add a current-line release evidence index.
- Mark legacy artifacts as historical.
- Keep root/dist/vault hash verification documented for runtime releases.
- Keep docs/report-only work out of runtime version bumps.

## 13. Current M18 Backlog Status

| Item | Status | Notes |
| --- | --- | --- |
| M18.1 Current audit | Complete | Current-state assessment exists. This report is the expanded post-revert audit. |
| M18.2 Runtime boundary and lifecycle audit | Complete | Runtime projection maintenance shutdown guard released as `1.3.0-beta.8`. |
| M18.3 UICore and CSS modularization | Partially complete | Guardrails complete: CSS ownership index, bundle budget command, tests. Source-file split is pending and should wait for approval. |
| M18.4 Browser-level UI smoke suite | Pending | Highest leverage next audit-backed engineering task. |
| M18.5 Extension API versioning and package schema | Pending | Needed before broader third-party package use. |
| M18.6 Script security and trust model | Pending | Needed to make trust boundary explicit. |
| M18.7 Release and evidence hygiene | Pending | Needed to reduce future audit overhead. |

## 14. Risk Register

| Priority | Risk | Why it matters | Recommended action |
| --- | --- | --- | --- |
| P0 | Browser-level modal regressions | Prism Builder and Workflow Shell are high-state workflows; unit/source checks are insufficient for scroll, pane, and action availability regressions. | Implement M18.4 smoke suite before broad UI changes. |
| P1 | UICore file concentration | 2,233 lines in one shared UI file increases review risk and accidental coupling. | After M18.4, split one cohesive primitive group at a time behind the public `LifeOSUICore` facade. |
| P1 | Runtime lifecycle coupling | `AtomRuntime` still coordinates many async paths. | Continue extracting only when a concrete lifecycle path changes; require shutdown/concurrency tests. |
| P1 | Extension API contract informality | Third-party package maintenance needs schema and capability stability language. | Implement JSON Schema and API stability docs in M18.5. |
| P2 | Script trust ambiguity | Current script runner is protected but not sandboxed. | Document trusted-local model and add blocked-capability tests in M18.6. |
| P2 | Evidence spread | Reports and release evidence are distributed across multiple folders and historical docs. | Add current-line evidence index in M18.7. |
| P2 | CSS centralization | One `styles.css` is still manageable but can accumulate selector creep. | Keep prefix ownership index updated and require bundle/CSS budget checks. |

## 15. Recommended Execution Order

The safest order after this report is approved:

1. M18.4 Browser-Level UI Smoke Suite.
   - Add scripted fixtures for Prism Builder, Workflow Shell, app graph, settings, and finance tabs.
   - Assert scroll preservation, pane switching, action availability, and no horizontal overflow.
   - Keep screenshot audit as visual evidence, but add interaction-level checks.

2. M18.3 UICore source split.
   - Start with calendar heatmap only if approved.
   - Preserve public imports and `LifeOSUICore` facade.
   - Run typecheck, targeted UICore/Prism tests, full test, screenshot audit, and bundle budget.

3. M18.5 Extension API and package schema.
   - Publish JSON Schema.
   - Version capability surface.
   - Separate stable, experimental, readonly, and admin APIs.

4. M18.6 Script security and trust docs.
   - Document trusted-local model.
   - Add blocked capability tests.

5. M18.7 Release evidence hygiene.
   - Add current-line evidence index.
   - Mark historical artifacts.

## 16. Approval Gate Before Code Changes

No code refactor should proceed from this audit until the next slice is explicitly approved.

Minimum approval packet for any next slice:

- Chosen M18 item.
- Files expected to change.
- Public API/version impact.
- Required tests and evidence.
- Rollback scope.
- Runtime version decision.

For the likely next engineering slice, the recommendation is:

- First implementation slice: M18.4 browser-level smoke suite.
- Version: no runtime bump unless shipped runtime behavior changes.
- Parser: keep `PARSER_VERSION = 1.0.2`.
- Release: no `release:prepare` unless runtime artifact changes.

## 17. Final Audit Verdict

The codebase is in a good but no longer lightweight state. The core architecture is coherent, tests are broad, and the current `1.3.0-beta.8` baseline verifies cleanly. The main problem is not correctness today; it is future-change safety around dense UI/runtime hotspots.

The next work should therefore improve verification before refactoring. M18.4 browser-level smoke coverage is the highest-leverage next step because it protects the exact workflows most likely to regress during UICore, Prism Builder, workflow shell, app graph, settings, and finance UI changes.

Version decision for this report: docs/report-only. Runtime remains `1.3.0-beta.8`; `PARSER_VERSION` remains `1.0.2`; no release package or acceptance-vault sync is required.
