# atom Migration Guide

This guide covers migration from DataviewJS / `11 scripts` to the IndexedDB runtime.

## What Changes

Old runtime:

- DataviewJS scripts scan Markdown at render time.
- View code owns data collection and rendering together.
- Performance depends on each view implementation.

New runtime:

- Markdown remains the source of truth.
- IndexedDB is a rebuildable cache.
- Parser emits `bill` and `event` atoms.
- Contracts attach business extensions.
- Projections cache aggregate summaries.
- Consumers assemble view datasets.
- UICore and ViewKit render the UI.

## View Mapping

| Old area | New `atom-view` |
|---|---|
| wallet list / dashboard | `wallet-collection` |
| wallet detail | `wallet-profile` |
| finance overview | `finance-analysis` |
| living-cost page | `living-cost` |
| person overview | `person-compass` |
| person detail | `person-profile` |
| project overview | `project-compass` |
| project detail | `project-profile` |
| task overview | `task-compass` |
| task detail | `task-profile` |
| generic object page | `object-profile` |
| diary page | `diary-profile` |
| recent events | `event-stream` |
| calendar heatmap | `calendar-heatmap` |
| emotion chart | `emotion-chart` |

Example replacement:

````
```atom-view
finance-analysis
```
````

## Data Model Mapping

Old `Wallet` objects map to:

- `ObjectRecord` for wallet identity.
- `ExtensionRecord` with `walletConfig` for wallet settings.
- `ExtensionRecord` with `wallet` for bill-level wallet data.
- `ProjectionRecord` with `walletSummary` for collection summaries.

Old `Utils.collectWallets()` maps to:

```ts
const wallets = await consumers.wallet.collection();
```

## Wallet Contract During Migration

Preserve current semantics:

- Ordinary credit-card spending is balance movement, not debt.
- `#贷款`, `MULTI`, and explicit repayment syntax become liabilities and repayment-plan entries.
- `availableCredit = creditLimit + currentBalance`.

Do not add ad hoc parser atom types for wallet business states. Keep wallet business fields in contracts and projections.

## Frontmatter Updates

Keep object pages as Markdown files with stable frontmatter supertags.

Wallet example:

```markdown
---
tags: [钱包]
aliases: [Main Card]
信用: 12000
还款日: [15, 14, 15]
---
```

Person, project, and task pages follow the same pattern: frontmatter defines identity and configuration; list items and journal entries define activity.

## Chart and UI Migration

Macro views may render Chart.js charts through UICore. Micro UI should stay DOM/CSS:

- rank bars
- distribution rows
- progress bars
- heatmap cells

Do not migrate heatmaps or microbars to Chart.js.

## Step-by-Step Rollout

1. Install and enable atom. The legacy plugin id remains `lifeos-indexeddb-runtime` for compatibility.
2. Run **atom: rebuild index**.
3. Open **atom: open diagnostics** and confirm source/object/atom/projection counts.
4. Replace one DataviewJS block with an `atom-view` block.
5. Compare the old and new output.
6. Repeat by page group.
7. Keep the old `11 scripts` directory until acceptance is complete.

## External App Package Location

External app packages now live under the plugin private directory by default:

```text
.obsidian/plugins/lifeos-indexeddb-runtime/apps/
```

The settings value is `<plugin-dir>/apps`. If an old vault still has `externalAppPackagesPath: "lifeos-apps"`, the plugin normalizes it to the new default. Move any maintained packages from root-level `lifeos-apps/` into the plugin directory, for example:

```text
lifeos-apps/collections/finance/wallet
  -> .obsidian/plugins/lifeos-indexeddb-runtime/apps/collections/finance/wallet
```

This keeps app maintenance assets out of the note repository root. Markdown under `.obsidian/` is excluded from atom business indexing, so app package docs and templates do not become indexed source records.

## Rollback

Disable the plugin to return to DataviewJS. No Markdown data migration is destructive, and IndexedDB can be cleared or rebuilt at any time.

## Validation

Before release, run:

```bash
npm run typecheck
npm test
npm run release:prepare
npm run export:app
npm run parity:check
npm run audit:ui-screenshots
```

Record the app export, parity report, screenshot audit, and diagnostics companion in `reports/`.
