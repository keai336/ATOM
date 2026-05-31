# atom Developer Guide

This guide documents the current atom extension surface and internal architecture.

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
- `src/prism/`: versioned read-only observation specifications, facet hydration, serialization, validation, and execution.
- `src/api.ts`: extension SDK returned by `getAPI()`.

## Extension API

`AtomPlugin.getAPI()` returns the current SDK:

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

### Custom Parser Methods
When defining a new atom type, you can implement custom parsing logic directly within the `AtomTypeDefinition` by providing two crucial functions:
*   `matches(text: string): boolean`: Evaluates whether a given Markdown line belongs to this atom type.
*   `parseValue(text: string): Record<string, number | string | boolean | null>`: Extracts structured key-value pairs from the raw Markdown line and returns them to be indexed in IndexedDB.

For example:

```ts
const atom = plugin.getAPI();
const unregister = atom.registerAtomType({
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
const atom = plugin.getAPI();
atom.registerView("weekly-digest", async (ctx) => {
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

Use UICore for shared surfaces, bounded lists, compass/rank lists, timelines, record lists, rosters, heatmaps, and macro charts. Treat ViewKit as an internal low-level DOM utility for legacy tables, filters, source links, debug panels, and helper formatting. New app views and scripts should not call ViewKit directly unless the UICore surface is missing and the exception is documented in review.

## ViewCore Boundary

ViewCore primitives must stay business-neutral. They may render common shapes such as module shells, rosters, timelines, source links, display parts, tags, badges, and chart shells, but they must not encode app-specific meanings such as "transfer", "loan", "repayment", "wallet", or custom atom semantics.

When an app needs special display behavior, pass it through a mapper or hook at the app layer:

```ts
ctx.ui.renderRecordList(ctx.container, {
  title: "Transactions",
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

## Prism Boundary

`PrismSpecV1` provides a shared declaration and execution path for `atom-view type: prism`, the guided Builder, and the additive `atom-script` `prism.execute(spec)` / `prism.render(spec)` facade. `tag` and direct `link` are required V1 facet dimensions: both support filtering, grouping, and bucket-to-source drilldown.

Prism Core may:

- batch indexed `queryTags()` and `queryLinks()` calls;
- apply direct relationship scope and generic field filters;
- group by day, tag, or link and render through UICore.

Prism Core must not decide business meanings such as transfer exclusion, wallet cash-flow rules, project state, or relationship scoring. Those defaults belong in App-owned presets or fixed App views.

`PrismBuilderModal` edits the same serialized parameters consumed by the renderer. Its live preview reads through `executePrism`; its commit path only inserts a new block or replaces the source range of an existing rendered Prism block. It must surface app-owned defaults, selected tag/link chips, direct-link scope, value filters, condition logic, sort choices, evidence mode, and numeric field choices as explicit UI state so hidden preset conditions do not silently affect results. Preview updates should be debounced and structural re-renders must preserve the user's scroll position. The script facade also delegates to `executePrism` and optionally `renderPrismResult`; neither path grants write access to facts or indexes.

Apps publish stable entry points through versioned `PrismPresetV1` metadata in `AppPackageManifest.prismPresets`. A preset owns business defaults and serializes to the same generic `atom-view type: prism` block; a matching app action should expose it in the ordinary insertion flow and load it into the Builder before insertion when the user needs to inspect or adjust conditions. The Extension API exposes `appPackages.presets(appId?)` and `appPackages.findPreset(id)`, and external manifests may declare `prismPresets` with `schema: "prism-preset@1"`. User-owned saved presets use `user-prism-preset@1` in plugin settings; they copy a `PrismSpecV1` and must not mutate the app-owned manifest.

`LifeOSUICore.renderCalendarHeatmap()` keeps its existing dual net/focus behavior for application dashboards, and accepts an optional `singleSeries` declaration for generic callers such as Prism. A single-series caller may provide `cellValueLabel` for constrained heatmap cells while preserving the full `valueLabel` in stats, legends, and tooltips. Prism uses these declarations to render exactly the selected measure and connects `onViewChange` / `onDaySelect` to period-scoped source evidence; it does not embed finance or activity semantics into Core.

The current event best-practice baseline is `atom@1.3.0-rc.19` with `PARSER_VERSION = 1.0.2`. Event semantics, parser boundaries, link-only fallback behavior, parser syntax warnings, and object app consumption rules are documented in [事件契约](./apps/events/contract.md) and [事件最佳写法](./apps/events/writing-guide.md). When changing parser behavior, update those documents and rerun the validation examples in [事件文档验证记录](./apps/events/validation.md).

## App Package Organization

Each app package should own its manifest, contract, scripts, templates, views, resources, docs, and relation graph. Core registers packages and provides parser/index/query/UICore infrastructure; app packages define business interpretation.

For repeatable observations, an app package may also own `prismPresets`. Use `tag` or direct `link` facets for the data relationship, keep app policy in the preset spec, and add an app action whose output endpoint is `preset:<preset-id>` so settings, recipes, and the graph identify the owner.

Use `.github/PULL_REQUEST_TEMPLATE/new-app.md` for built-in app changes, and use `docs/templates/atom-contract-rfc.md` before introducing a new parser atom.

External app packages are plugin-maintained assets. The default external package root is:

```text
<plugin-dir>/apps
```

In a normal vault this resolves to:

```text
.obsidian/plugins/atom/apps
```

Do not place maintained app packages in the vault root. The current runtime loads maintained app packages from `<plugin-dir>/apps` by default and does not normalize old root app package paths.

Recommended package layout:

```text
<plugin-dir>/apps/
  collections/
    finance/
      my-app/
        manifest.json
        scripts/register.js
        templates/
        docs/
        views/
        resources/
```

An app suite is also an app package. It may provide an overview view and documentation that groups multiple apps, but it should not merge their contracts. The built-in `finance-suite` is the reference pattern: it groups wallet, finance analysis, bill heatmap, and living-cost while those apps keep their own contracts, resources, templates, and scripts.

If an event app package is added later, keep it as an owner of event documentation, templates, resources, and suite entry points. It must not redefine the shared `event` atom, and it must not absorb person/project/task object ownership.

The loader scans package roots recursively. Once a directory contains `manifest.json`, its child folders such as `scripts/` and `templates/` are treated as package internals, not as nested app packages.

## App Action Templates

`src/apps/app-actions.ts` defines the user-facing action layer. `AppActionTemplate` is intentionally above app package templates: it collects simple fields, renders Markdown, and may reference an existing `templateId` for traceability. It must not duplicate parser semantics in a new storage path or write IndexedDB directly.

`src/apps/app-recipes.ts` adapts app-owned actions to the ordinary insert/create chooser. A recipe classifies an existing action as `create`, `fact`, or `view` and retains that action as its executor. Do not put parser logic, Markdown rendering, or independent storage behavior into recipes.

Use actions when a user should think in verbs:

- 新建钱包
- 新建人物 / 项目 / 任务
- 记一笔账
- 记录订阅/生活成本
- 记录事件
- 插入钱包总览 / 财务大盘 / 对象画像 / 对象集合
- 插入生活成本视图
- 插入日记画像 / 事件流 / 活动热力图 / 情绪趋势

Actions can declare an `impactPath`. The application workbench uses that path to explain how an action flows from Markdown creation to projection resources and rendered views.

Keep raw app package templates in the app-owned `templates/` folders. The action wizard defaults to simple actions, advanced mode exposes the existing template list and Markdown preview, and developer mode may show app/template/contract identifiers. When adding a new high-frequency app template, add an action wrapper only if it reduces user-facing protocol fields.

Finance tag convention:

- Protocol/behavior tags are interpreted first: `记账`, `转账`, `贷款`, `还款`.
- After protocol tags, the first business tag is category level 1.
- Later business tags are drilldown levels.
- Finance analysis should default to level-1 aggregation and expose optional drilldown. ViewCore should not hard-code these meanings.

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

## Runtime Shutdown

Runtime shutdown is an ordered lifecycle boundary. New work is blocked first; active vault events, rebuilds, lazy flushes, background scan, dynamic projection registration, indexer debounce/drain work, snapshot writes, and IndexedDB batch replacements settle before the store closes.

See [Runtime Shutdown Lifecycle Boundary](./runtime-shutdown-lifecycle-boundary.md) before adding a new timer, detached promise, or store-writing background task. Any new producer must either be canceled or awaited by `AtomRuntime.stop()`.

## Testing

Run:

```bash
npm run typecheck
npm test
npm run release:prepare
```

Use focused tests for parser/contract/projection changes, and full runtime tests for consumer and view contracts. For release evidence, also run app export, parity, and screenshot audit scripts.

## Release Evidence Discipline

Classify changes before bumping or packaging:

| Change type | Version | Package | Required evidence |
| --- | --- | --- | --- |
| `docs/test only` | Keep current runtime version | Do not package | Focused tests or static docs tests |
| `source runtime change` | Bump to the next beta/RC if user-visible or bundle-shipped | Package only when signing an installable artifact | Typecheck, tests, build, current-line evidence update |
| `release artifact change` | Bump or preserve the already-bumped target version | Run `npm run release:prepare` | Release package, install/acceptance, bundle, performance, semantic boundary, smoke gates |

The current-line evidence index must state the source runtime version, latest packaged runtime, whether the source line is ahead of the artifact, and which gates are still required before installation. Do not refresh a zip for report-only work, and do not claim a source change is install-ready until the release artifact gates have run for that version.
