# atom

atom is an Obsidian plugin that indexes Markdown into a local rebuildable IndexedDB cache and renders finance, wallet, people, project, task, activity, calendar, and diagnostics views through `atom-view` blocks. The legacy `lifeos-view` block still works for compatibility.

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

Enable the plugin in Obsidian. The visible brand is atom; the legacy plugin folder stays `lifeos-indexeddb-runtime` for compatibility. The plugin is mobile-capable and has `isDesktopOnly: false`.

## Quick Start

1. Run **atom: rebuild index**.
2. Insert a view block:

````
```atom-view
wallet-collection
```
````

3. Open **atom: open diagnostics** to confirm source, atom, object, extension, and projection counts.
4. Open **atom: open app map** to inspect contract bindings/resources/views/templates/docs.

## App Package Folder

External app packages are maintained under the plugin private directory by default:

```text
.obsidian/plugins/lifeos-indexeddb-runtime/apps/
```

The setting value is stored as `<plugin-dir>/apps`, so the path follows the plugin directory instead of polluting the vault root. The old root-level `lifeos-apps/` path is treated as a legacy location and is no longer the default.

## Commands

- **atom: rebuild index**
- **atom: clear index**
- **atom: reindex current file**
- **atom: open diagnostics**
- **atom: open app map**
- **atom: insert contract template**
- **atom: insert contract view**
- **atom: insert action**
- **atom: create contract object note**
- **atom: export index snapshot manifest**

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

Release output is written to `dist/atom/`.
