# 05 Task Audit

This file maps the current plugin implementation to `维护文档/LifeOS插件化IndexedDB重构/05_细粒度小Goal任务清单.md`.

## Completed in this repository

- G0.1-G0.6: dedicated branch, plugin workspace, mobile manifest, TypeScript build, minimal entrypoint, centralized version constants.
- G1.1-G1.6: settings schema, load/save with stable `vaultIndexId`, settings tab, commands, runtime container, layout-ready index start.
- G2.1-G2.9: record/query re-export modules, `IndexStore`, `MemoryIndexStore`, `IndexedDbIndexStore`, relation/projection queries, atomic per-file replacement, reset and memory fallback.
- G3.1-G3.8: `SourceAdapter`, `ObsidianSourceAdapter`, content hashing, `IndexQueue`, metadata scan, vault event watching, per-file indexing, index status subscription.
- G4.1-G4.10: parser contracts, Markdown list tree extraction, frontmatter parsing, object registry, object records, wiki link/tag tokenizing, event/bill atoms, source refs, and an initial port of core parser cases covering value children, inherited links, tag normalization, wallet/source display filtering, LIFE suffixes, and journal/event isolation.
- G5.1-G5.8: contract registry, wallet/livingCost/source atom contracts, wallet/project/person/task object config contracts, persisted extension records.
- G6.1-G6.7: projection registry/engine, dirty marking, wallet/person/project/task summaries, finance daily/category summaries with transfer exclusion, and living cost summaries.
- G7.1-G7.9: dataset contracts, query services with `byType` / `byDateRange` / `byLinkedObject` / `byTag` / `withExtensions`, wallet/person/project/task/finance/livingCost consumers, and profile datasets with config, timeline, transactions, events, extensions, and metrics.
- G8.1-G8.9: view registry, display parts, source refs, filter bar search/tag/link/date/sort/persistence semantics, timeline, data table, metric cards, Markdown codeblock, commands for inserting view blocks.
- G9.1-G9.10: diagnostics, wallet collection/profile, project/person/task compass, project/person profile, living cost, finance analysis view entries.
- G10.1-G10.6: legacy comparison placeholder, diagnostics surface, migration docs, release checklist, `release:prepare` package generation, build/test regression.

## Verification Commands

```text
npm run typecheck
npm run build
npm test
```

## Known Alpha Limits

- Legacy comparison does not execute DataviewJS `11 scripts`; it exposes indexed counts for manual side-by-side comparison.
- The G4.10 parser test port currently covers the most important atom assembly cases first; more old `core-pipeline.mock.js` cases can still be migrated for broader parity.
- View migrations are plugin-native alpha views, not pixel-perfect ports of existing DataviewJS pages.
- Projection dirty marking is dependency-based and conservative; future work can narrow affected object detection further.

## Remaining Work Assessment

- G4.10 depth: 9 old parser cases have been ported; the goal asks for 20 critical cases. Remaining candidates include source guard, calendar heatmap query defaults, frontmatter entries, link-only default descriptions, and transfer exclusion.
- G6.3-G6.4 depth: dirty projection marking works by dependency path, but affected object discovery is still conservative and the projection worker does not yet expose detailed per-projection warnings.
- G6.5-G6.7 depth: wallet/person/project/task/finance/livingCost summaries exist, including finance category summaries and transfer exclusion, but wallet credit-cycle logic and living-cost retirement trend are not yet at old-view parity.
- G8 UI depth: FilterBar semantics are implemented and tested, but the rendered toolbar still exposes only search in the first alpha UI.
- G9 parity: plugin-native views exist for the required entries, but they are alpha views and not old DataviewJS visual/metric parity ports.
- G10.1 parity: legacy comparison is not executing the old DataviewJS pipeline inside the plugin runtime.
