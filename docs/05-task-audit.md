# 05 Task Audit

This file maps the current plugin implementation to `维护文档/LifeOS插件化IndexedDB重构/05_细粒度小Goal任务清单.md`.

## Completed in this repository

- G0.1-G0.6: dedicated branch, plugin workspace, mobile manifest, TypeScript build, minimal entrypoint, centralized version constants.
- G1.1-G1.6: settings schema, load/save with stable `vaultIndexId`, settings tab, commands, runtime container, layout-ready index start.
- G2.1-G2.9: record/query re-export modules, `IndexStore`, `MemoryIndexStore`, `IndexedDbIndexStore`, relation/projection queries, atomic per-file replacement, reset and memory fallback.
- G3.1-G3.8: `SourceAdapter`, `ObsidianSourceAdapter`, content hashing, `IndexQueue`, metadata scan, vault event watching, per-file indexing, index status subscription.
- G4.1-G4.10: parser contracts, Markdown list tree extraction, frontmatter parsing, object registry, object records, wiki link/tag tokenizing, event/bill atoms, source refs, and an initial port of core parser cases covering value children, inherited links, tag normalization, wallet/source display filtering, LIFE suffixes, and journal/event isolation.
- G5.1-G5.8: contract registry, wallet/livingCost/source atom contracts, wallet/project/person/task object config contracts, persisted extension records.
- G6.1-G6.7: projection registry/engine, dirty marking, wallet/person/project/task summaries, finance daily and living cost summaries.
- G7.1-G7.9: dataset contracts, query services, wallet/person/project/task/finance/livingCost consumers.
- G8.1-G8.9: view registry, display parts, source refs, filter bar search/tag/link/date/sort/persistence semantics, timeline, data table, metric cards, Markdown codeblock, commands for inserting view blocks.
- G9.1-G9.10: diagnostics, wallet collection/profile, project/person/task compass, project/person profile, living cost, finance analysis view entries.
- G10.1-G10.6: legacy comparison placeholder, diagnostics surface, migration docs, release checklist, build/test regression.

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
