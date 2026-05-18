# Release Checklist

- `npm run build` passes.
- `npm test` passes.
- `manifest.json` has `isDesktopOnly: false`.
- No plugin source imports top-level `fs`, `path`, `electron`, SQLite, or Node native modules.
- Production files are `manifest.json`, `main.js`, and `styles.css`.
- `npm run release:prepare` creates `dist/lifeos-indexeddb-runtime/` with only `manifest.json`, `main.js`, and `styles.css`.
- Do not include `.obsidian/workspace*.json`, private Markdown data, release archives, `node_modules`, or diagnostics exports in a release package.
- Acceptance vault app packages should live under `.obsidian/plugins/lifeos-indexeddb-runtime/apps/`, not root-level `lifeos-apps/`.
- Clear index and rebuild index commands are available.
- Disabling the plugin does not change Markdown data.
