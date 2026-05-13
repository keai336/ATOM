# LifeOS IndexedDB Runtime

This is a new standalone Obsidian plugin project for the LifeOS IndexedDB refactor.

Principles:

- Markdown and frontmatter remain the source of truth.
- IndexedDB is a local rebuildable cache.
- Existing `11 scripts` DataviewJS views are left in place as the rollback path.
- Mobile support is required, so the runtime has no top-level `fs`, `path`, `electron`, SQLite, or Node native dependency.

Commands:

- LifeOS: rebuild index
- LifeOS: clear index
- LifeOS: reindex current file
- LifeOS: open diagnostics
- LifeOS: insert view block

Development:

```text
npm install
npm run build
npm run typecheck
npm test
```

Version strategy starts at `0.1.0-alpha.3`. Schema, parser, contract, object, and projection versions are declared in `src/constants.ts`.

The implementation is tracked against the fine-grained task list in `docs/05-task-audit.md`.


