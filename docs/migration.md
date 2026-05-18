# Migration and Rollback

## Source of truth

Markdown, frontmatter, wikilinks, and list items remain the only source of truth. IndexedDB stores derived records only and can be cleared at any time.

## Install

Copy `manifest.json`, `main.js`, and `styles.css` into an Obsidian plugin folder named `lifeos-indexeddb-runtime`, then enable the plugin. The plugin is mobile-capable because `manifest.json` sets `isDesktopOnly` to `false`.

## Index lifecycle

`onload()` registers commands, settings, views, file listeners, and the `lifeos-view` code block. Indexing starts after `workspace.onLayoutReady()`.

Commands:

- `LifeOS: rebuild index`
- `LifeOS: clear index`
- `LifeOS: reindex current file`
- `LifeOS: open diagnostics`
- `LifeOS: export diagnostics`
- `LifeOS: insert contract view`

## Multi-device

Each device builds its own IndexedDB cache. Sync Markdown and plugin files only; do not sync IndexedDB. If an index looks wrong, clear and rebuild it on that device.

## Rollback

Existing `11 scripts` files and DataviewJS entries are not moved or deleted. Disable this plugin to return to the old runtime, then keep using the current Markdown pages.
