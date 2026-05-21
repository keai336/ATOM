# Migration and Rollback

## Source of truth

Markdown, frontmatter, wikilinks, and list items remain the only source of truth. IndexedDB stores derived records only and can be cleared at any time.

## Install

Copy `manifest.json`, `main.js`, and `styles.css` into `.obsidian/plugins/atom/`, then enable the plugin. Startup migration copies `data.json` and legacy `.lifeos` snapshots from `.obsidian/plugins/lifeos-indexeddb-runtime/` when that folder exists. The plugin is mobile-capable because `manifest.json` sets `isDesktopOnly` to `false`.

## Index lifecycle

`onload()` registers commands, settings, views, file listeners, and the `atom-view` code block. The older `lifeos-view` block remains a compatibility alias for existing vault content. Indexing starts after `workspace.onLayoutReady()`.

Commands:

- `atom: rebuild index`
- `atom: clear index`
- `atom: reindex current file`
- `atom: open diagnostics`
- `atom: export diagnostics`
- `atom: insert contract view`

## Multi-device

Each device builds its own IndexedDB cache. Sync Markdown and plugin files only; do not sync IndexedDB. If an index looks wrong, clear and rebuild it on that device.

## Rollback

Existing `11 scripts` files and DataviewJS entries are not moved or deleted. Disable this plugin to return to the old runtime, then keep using the current Markdown pages.
