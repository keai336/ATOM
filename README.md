# LifeOS IndexedDB Runtime

LifeOS IndexedDB Runtime is an Obsidian plugin that indexes LifeOS Markdown into a local rebuildable IndexedDB cache and renders finance, wallet, people, project, task, activity, calendar, and diagnostics views through `lifeos-view` blocks.

## Architecture

- Markdown and frontmatter are the source of truth.
- IndexedDB is a local cache and can be cleared or rebuilt at any time.
- Parser output uses two base atoms: `bill` and `event`.
- Contracts attach business attributes as extensions.
- Application contracts describe bindings, resources, views, templates, docs, and diagnostics for the Contract Explorer.
- Projections cache aggregate summaries such as `walletSummary`.
- Consumers assemble view datasets.
- UICore and ViewKit render the UI.
- Macro charts use Chart.js through UICore; micro UI such as rank bars, distribution rows, progress bars, and heatmaps uses DOM/CSS.

## Install

Copy these files into `.obsidian/plugins/lifeos-indexeddb-runtime/`:

- `manifest.json`
- `main.js`
- `styles.css`

Enable the plugin in Obsidian. The plugin is mobile-capable and has `isDesktopOnly: false`.

## Quick Start

1. Run **LifeOS: rebuild index**.
2. Insert a view block:

````
```lifeos-view
wallet-collection
```
````

3. Open **LifeOS: open diagnostics** to confirm source, atom, object, extension, and projection counts.
4. Open **LifeOS: open contract explorer** to inspect contract bindings/resources/views/templates/docs.

## App Package Folder

External app packages are maintained under the plugin private directory by default:

```text
.obsidian/plugins/lifeos-indexeddb-runtime/apps/
```

The setting value is stored as `<plugin-dir>/apps`, so the path follows the plugin directory instead of polluting the vault root. The old root-level `lifeos-apps/` path is treated as a legacy location and is no longer the default.

## Commands

- **LifeOS: rebuild index**
- **LifeOS: clear index**
- **LifeOS: reindex current file**
- **LifeOS: open diagnostics**
- **LifeOS: open contract explorer**
- **LifeOS: insert contract template**
- **LifeOS: insert contract view**
- **LifeOS: create contract object note**
- **LifeOS: export index snapshot manifest**

## Documentation

- User guide: `docs/user-guide.md`
- Developer guide: `docs/developer-guide.md`
- Migration guide: `docs/migration-guide.md`
- Documentation index: `docs/index.md`
- Release checklist: `docs/release-checklist.md`

## Development

```bash
npm install
npm run typecheck
npm test
npm run release:prepare
```

Release output is written to `dist/lifeos-indexeddb-runtime/`.
