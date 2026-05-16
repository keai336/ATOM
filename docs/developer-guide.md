# LifeOS IndexedDB Runtime Developer Guide

This guide documents the v1.0 extension surface and internal architecture.

## Architecture

The runtime is a six-stage pipeline:

```text
Markdown
  -> parser registries
AtomRecord: bill | event
  -> contracts
ExtensionRecord
  -> IndexStore
ProjectionRecord
  -> consumers
UICore / ViewKit / ViewRegistry
```

Markdown is authoritative. IndexedDB stores derived, rebuildable records only.

Important modules:

- `src/parser/`: Markdown parsing and atom/object registries.
- `src/contracts/`: built-in and extension contracts.
- `src/index/`: memory and IndexedDB stores.
- `src/projection/`: projection registry and rebuild engine.
- `src/consumer/`: query-facing data models.
- `src/view/`: UICore, ViewKit, views, and ChartAdapter.
- `src/api.ts`: extension SDK returned by `getAPI()`.

## Extension API

`LifeOSPlugin.getAPI()` returns:

- `consumers`: wallet/person/project/task/object/finance/livingCost/activity consumers.
- `store`: read-only index store.
- `registerAtomType(definition)`
- `registerObjectType(definition)`
- `registerContract(definition)`
- `registerProjection(definition)`
- `registerView(name, renderer, options?)`
- `rebuildIndex()`
- `diagnostics()`

The store exposed to extensions is read-only. Extension code should not mutate IndexedDB directly.

## Custom Atom Types

Register atom types only for truly new low-level records. Built-in business data should usually remain `bill` or `event` plus contract extensions.

```ts
const unregister = lifeos.registerAtomType({
  type: "reading",
  matches: (text) => /\bREAD\s*:/i.test(text),
  parseValue: (text) => ({
    pages: Number(text.match(/\bREAD\s*:\s*(\d+)/i)?.[1] ?? 0)
  })
});
```

Call the returned unregister function during plugin unload.

## Custom Contracts

Contracts attach business fields to atoms or objects.

Contract rules:

- Use stable `namespace` and `version`.
- Keep parsing deterministic.
- Return `ExtensionRecord` payload data, not view-specific data.
- Prefer warnings over throwing when user Markdown is malformed.

## Custom Projections

Projections are aggregate caches. They should be rebuildable from the store.

Use projections for expensive collection summaries and consumers for query assembly. Mark dirty projections are rebuilt by the runtime; consumers may fallback to live queries when projection data is missing or dirty.

## Custom Views

Register views with:

```ts
lifeos.registerView("weekly-digest", async (ctx) => {
  const data = await ctx.consumers.activity.all();
  ctx.ui.renderBoundedList(ctx.container, {
    title: "Weekly digest",
    items: data.items.slice(0, 20),
    renderItem: (list, item) => {
      ctx.ui.renderDisplay(list.createDiv(), {
        app: ctx.app,
        text: item.displayText,
        sourcePath: item.sourcePath,
        line: item.line
      });
    }
  });
});
```

Use UICore for shared surfaces and macro charts. Use ViewKit for tables, rank lists, filters, source links, debug panels, and helper formatting.

## ViewCore Boundary

ViewCore primitives must stay business-neutral. They may render common shapes such as module shells, rosters, timelines, source links, display parts, tags, badges, and chart shells, but they must not encode app-specific meanings such as "transfer", "loan", "repayment", "wallet", or custom atom semantics.

When an app needs special display behavior, pass it through a mapper or hook at the app layer:

```ts
ViewKit.renderRecordList(list, {
  app: ctx.app,
  items: atoms,
  displayText: (atom) => atom.displayText,
  date: (atom) => formatTimestamp(atom.occurredAt),
  tags: (atom) => atom.tags.filter((tag) => tag !== "转账"),
  amount: (atom) => atom.value.amount,
  source: (atom) => atom
});
```

Built-in `bill` and `event` atoms are only built-in presets. They have the same architectural status as future custom atom types, so app contracts own their interpretation and ViewCore owns only their display surface.

## Chart Boundary

Use Chart.js only through macro UICore primitives:

- `LifeOSUICore.renderLineChart()`
- `LifeOSUICore.renderDivergingBarChart()`
- `LifeOSUICore.renderDualAxisLineChart()`

Do not use Chart.js for rank rows, distribution rows, progress bars, heatmaps, table cells, or list microbars.

`ChartAdapter` owns Chart.js lifecycle and detached canvas cleanup. ViewKit must not import it.

## Diagnostics and Telemetry

Diagnostics include index counts, queue state, runtime start timing, rebuild timing, and background scan timing.

Wallet collection metrics include:

- consumer query duration
- projection query duration
- live fallback duration
- future-bill query duration
- collection source

Wallet view debug mode adds DOM render, roster render, and Chart render timings.

## Testing

Run:

```bash
npm run typecheck
npm test
npm run release:prepare
```

Use focused tests for parser/contract/projection changes, and full runtime tests for consumer and view contracts. For release evidence, also run app export, parity, and screenshot audit scripts.
