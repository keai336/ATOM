# atom User Guide

This guide describes the atom runtime as implemented in the `1.3.0-rc.19` line.

## Quick Start

1. Copy `main.js`, `manifest.json`, and `styles.css` into `.obsidian/plugins/atom/`.
2. Enable **atom** in Obsidian community plugins.
3. Run **atom: rebuild index** once.
4. Insert a view block:

````
```atom-view
wallet-collection
```
````

The plugin reads Markdown and frontmatter, rebuilds an IndexedDB cache, and renders views from that cache. If the cache is wrong, clear or rebuild it; do not edit IndexedDB directly.

## Core Model

Markdown is the source of truth. IndexedDB is a local, rebuildable cache.

The data pipeline is:

```text
Markdown files
  -> MarkdownParser
AtomRecord: bill | event
  -> ContractRegistry
ExtensionRecord: business attributes attached to atoms or objects
  -> IndexStore / IndexedDB
ProjectionRecord: aggregate cache
  -> Consumers
ViewRegistry + UICore + ViewKit
DOM rendered in atom-view blocks
```

Only two built-in atom primitives exist:

- `bill`: money movement.
- `event`: time, emotion, activity, or narrative event.

Business meaning lives in contracts and extensions, not new parser primitives.

For the current event writing contract and examples, see [事件文档集](./apps/events/README.md).

## Object Pages

Objects are Markdown files with frontmatter supertags. Common object types are wallet, person, project, and task. Object pages provide stable identity, aliases, and configuration fields.

Example wallet object:

```markdown
---
tags: [钱包]
aliases: [Main Card]
信用: 12000
还款日: [15, 14, 15]
---
```

## Inline Records

Use journal bullets or normal Markdown list items for records.

```markdown
- [[Main Card]] lunch #记账
  - -36
  - BILL:2026-05-15
```

Useful directives:

- `#记账`: marks a bill-like record.
- `BILL:YYYY-MM-DD`: billing date.
- `MULTI:N`: installment rule.
- `LIFE:30d`: living-cost lifecycle.
- `SOURCE:[[note]]` or `SOURCE:url`: evidence/source link.

## Wallet Contract

Wallet behavior follows the M3.2 contract:

- Ordinary credit-card spending without `#贷款`, `MULTI`, or explicit repayment syntax does not enter liabilities.
- `#贷款`, `MULTI`, and explicit `REPAY:` records enter debt and repayment planning.
- `availableCredit = creditLimit + currentBalance`.
- Markdown remains authoritative; projections are caches and can be rebuilt.

## Views

Common `atom-view` entries:

```text
wallet-collection
wallet-profile
finance-suite
finance-analysis
bill-heatmap
living-cost
person-compass
person-profile
project-compass
project-profile
task-compass
task-profile
object-profile
diary-profile
event-stream
calendar-heatmap
emotion-chart
diagnostics
```

Event-oriented entries:

- `event-stream`: all indexed `event` atoms.
- `diary-profile`: one diary file's events, bills, related files, and activity dashboard.
- `calendar-heatmap`: all activity by day, including event time and bill net value.
- `emotion-chart`: non-zero event emotion values over time.

Recommended event writing examples are documented in [事件最佳写法](./apps/events/writing-guide.md).

Use parameters with `key: value` lines:

````
```atom-view
wallet-profile
path: 03 人物/钱包/Main Card.md
debug: true
```
````

`debug: true` shows diagnostic data, including metrics, telemetry, and profile explanation modules when the view exposes them. Ordinary app views keep these troubleshooting panels hidden by default.

## Chart Boundary

Macro charts use Chart.js through UICore:

- line charts
- diverging bar charts
- dual-axis line charts

Micro UI does not use Chart.js:

- rank-list bars
- distribution rows
- progress bars inside lists or compact rows
- heatmap cells

Those micro components render with lightweight DOM/CSS so large collection pages stay responsive.

## Query Blocks

## Parameterized Heatmaps

Use `bill-heatmap` before writing custom JavaScript. Change only `kind`, `tags`, `link`, and optionally `measure`.

````markdown
```atom-view
type: bill-heatmap
kind: 账单
tags: 零食
measure: amount
```

```atom-view
type: bill-heatmap
kind: 专注
tags: 零食,!记账
measure: time
```

```atom-view
type: bill-heatmap
kind: 全部
link: 04 项目/FSWB.md
measure: amount
```
````

`kind` can be `账单`, `专注`, or `全部`. `tags` accepts comma-separated values and `!标签` / `-标签` for exclusion. `link` filters records linked to a page or object. `measure: auto` follows `kind`; `measure: amount` sums money, `measure: time` sums focus time, and `measure: count` counts records.

`atom-query` provides read-only table/list/card/timeline output:

````
```atom-query
from: atoms
where: atomType = bill
sort: occurredAt desc
limit: 20
display: table
columns: displayText, value.amount, sourcePath
```
````

`where` uses the same shared scalar comparison semantics as Prism and atom-script for `=`, `!=`, `>`, `<`, `>=`, `<=`, `contains`, `startsWith`, `isEmpty`, and `isNotEmpty`. Date-day fields such as `occurredAt` compare by calendar day for equality, path fields normalize slash direction for prefix checks, and empty checks treat null, missing values, blank strings, and empty arrays consistently.

Finance suite entry:

````markdown
```atom-view
type: finance-suite
```
````

Finance tag convention:

- `记账`、`转账`、`贷款`、`还款` are protocol/behavior tags.
- After protocol tags, the first business tag is the level-1 category.
- Later business tags are drilldown levels for analysis.

## Prism Views

`atom-view type: prism` is a read-only configurable observation view. It reads indexed atoms and treats tags and direct links as first-class filter and aggregation dimensions. App-specific meanings such as excluding transfer records remain explicit parameters or app presets.

````markdown
```atom-view
type: prism
schema: prism@1
source: atoms
atomType: bill
excludeTags: 转账
filter.1: amount < 0
sortBy: value
sortOrder: desc
evidence: selected
groupBy: tag
measure: sum
valueField: amount
visual: rank
title: 支出标签排行
```
````

For page-linked observation, use a direct link scope:

````markdown
```atom-view
type: prism
schema: prism@1
source: atoms
atomType: event
scope: linked-to-current
groupBy: day
measure: count
visual: heatmap
title: 当前页面活动
```
````

Supported V1 visuals are `list`, `timeline`, `heatmap`, `rank`, `doughnut`, and `line`. `conditionLogic: or` can combine simple `filter.N` rows as an OR group, while omitted logic keeps the legacy AND behavior. `filter.N` supports the executable operators `=`, `!=`, `>`, `<`, `>=`, `<=`, `contains`, `startsWith`, `isEmpty`, and `isNotEmpty`. The Builder can also compile one UI condition into several executable filters: date-on and date-between become half-open timestamp ranges for `occurredAt`, number-between becomes `>=` plus `<=`, enum “belongs to any” becomes an OR condition group, enum “not in” becomes an AND group, and folder scope is represented as `startsWith` on path fields. `sortBy`, `sortOrder`, and `sortAbs` control rank/list ordering. `evidence` accepts `none`, `selected`, or `panel`; heatmaps and trends default to no appended source panel, rank defaults to inline selected evidence, and list/timeline views default to a source panel. A Prism heatmap displays only its configured measure, for example count, amount, time, or another selected numeric field. Money day cells use compact values on narrow screens while the total, legend, and source rows keep complete formatted amounts. When a heatmap uses `evidence: panel`, its source list follows the visible month/week/year range and a selected day. V1 link scope is direct only; it does not traverse relationship graphs.

Use `scope: linked-to-supertag` when the desired range is “records linked to objects with this supertag or object type”. For example, `target: 钱包` finds wallet object pages and then includes records directly linked to those wallet objects. This is different from app-specific project accounting: Prism only applies the declared object-label scope, while higher-level app logic remains in apps or scripts.

When object names, aliases, or filenames are duplicated, Prism diagnostics and the Builder link suggestions expose the ambiguity. Prefer the suggestion that shows the full object path, object type/supertag, and match basis instead of typing only a short label such as `[[中国银行]]`.

Builder field selectors show where each field comes from and where it applies in the current sample. For example, `amount` is an atom value field, while `sourcePath` is a base atom field; a custom value such as `category` may show as applying only to bill samples.

Use `atom: insert prism view (插入棱镜视图)` or choose `视图快捷指令 -> 棱镜观察视图` from the insertion flow to open the builder. The builder exposes tag and direct-link candidates with current hit counts, previews the result, and inserts a deterministic block. Its sticky condition bar shows the active atom type, link scope, selected tags/links, field conditions such as `amount between -500..0`, date ranges, enum multi-value tokens, AND/OR condition logic, sort choice, and evidence mode while the config pane scrolls. Field conditions are type-aware: date fields such as `occurredAt` and `billDate` use date-specific controls (`on`, `before`, `after`, `between`, this month, recent N days), number fields support exact/comparison/range controls, enum-like fields support one or multiple candidate values, and all field kinds support empty/not-empty checks. For `occurredAt`, a Builder date condition matches calendar days by compiling to explicit timestamp boundaries, not by requiring exact midnight equality. Tag inputs accept Obsidian-like tokens such as `#餐饮 #会议 !#转账`; link inputs accept `[[中国银行]]` and `[[04 项目/FSWB|FSWB]]`, while the saved block remains the stable include/exclude parameter format. Sum and average views choose from numeric fields observed in the current scope instead of requiring users to guess field names. The preview keeps counts and execution order visible, while sampled record reasons live under the advanced troubleshooting disclosure. Parser provenance is an explanation-only layer for `atomType`, date, amount, and linkRole source hints; it does not change parser output or saved Prism blocks. A rendered Prism view provides `编辑` to reload its specification and update the original block while its Markdown source is the active editor.

Applications can also publish maintained Prism presets. Current built-in entries are `支出标签排行` from 财务分析, `活动关联页面排行` from 事件与日记, and `当前项目活动标签` from 项目. These app-owned actions keep their preset source visible in the app center and application graph, and can be loaded into the Builder as editable drafts. User-owned Prism presets can be saved, updated, deleted, and reloaded from the Builder without changing the original app-owned preset.

## Script Blocks

`atom-script` exposes a restricted read-only runtime for custom rendering. It gets `query`, `prism`, `consumers`, `views`, `ui`, `chart`, `container`, formatting helpers, and `openSource`, but not a raw `app` object or low-level DOM utility object. Prefer built-in views and `atom-query` for normal use. Use scripts only when a view is not expressive enough. Script query filters use the same shared comparison semantics as Prism and atom-query, including `contains`, `startsWith`, `isEmpty`, and `isNotEmpty`. Use `views.list(items, { title })`, `views.timeline(items, { title })`, `views.heatmap(days, { title })`, `views.chart.line(points, spec)`, and `views.chart.doughnut(rows, spec)` for Dataview-like custom views that still inherit shared UICore progressive loading, source links, charts, and mobile behavior.

`prism.execute(spec)` returns faceted records, tag/link buckets, aggregation buckets, source evidence, and sampled semantic trace reasons for additional script composition. `prism.render(spec)` executes the same specification and renders it through the shared Prism/UICore surface.

````markdown
```atom-script
await prism.render({
  schema: "prism@1",
  source: { kind: "atoms", atomType: "event" },
  scope: { kind: "linked-to-current" },
  transform: { kind: "group", groupBy: "tag" },
  measure: { kind: "count" },
  visual: { kind: "rank", title: "当前页面标签" }
});
```
````

## Settings and Commands

Commands:

- **atom: rebuild index**
- **atom: open diagnostics**
- **atom: open app map (打开控制中心与应用能力地图)**
- **atom: create page (创建页面)**
- **atom: insert content (插入内容/脚本)**
- **atom: insert prism view (插入棱镜视图)**
- **atom: system maintenance**

Settings:

- App center: shows app capabilities, Prism preset ownership, and shortcut buttons before low-level diagnostics.
- Status overview: stays subscribed while settings are open, so index state, pending work, and dirty files update without reopening the settings page.
- Advanced settings: contains batch size, background indexing, debug mode, and external app packages.
- Developer settings: keeps diagnostics and contract/template delivery cards for maintainers.

Use **atom: insert content** for common work. The default wizard presents shortcut recipes such as 新建钱包, 记一笔账, 记录订阅/生活成本, 记录事件, 插入生活成本视图, and 插入日记画像. These recipes route to the app-owned Markdown action that owns execution; they do not create a second data protocol. The shared insert/create modal uses the same single-column responsive flow on desktop and mobile. Advanced and developer tabs keep the template insertion surface available.

## External App Packages

External app packages are maintenance assets, not user notes. Keep them under the plugin directory:

```text
.obsidian/plugins/atom/apps/
  collections/
    finance/
      wallet/
      finance/
      living-cost/
      finance-suite/
```

Do not create root-level app package folders for normal use. atom does not migrate or normalize old root app package paths; keep maintained packages under `<plugin-dir>/apps`. Markdown files inside `.obsidian/` are excluded from atom business indexing, so app package README files and templates do not become bill/event atoms.

## Troubleshooting

- Empty view: check the view name and required object/frontmatter supertags.
- Old data: run **atom: rebuild index**.
- Parser warning in diagnostics: fix the Markdown shape, then rebuild. `bill-missing-amount` means a `#记账`/`BILL` record has no amount child; `event-multiple-value-lines` means focus and mood should be one child such as `30, 5`.
- Slow wallet collection: open `wallet-collection` with `debug: true` and inspect projection/query/render telemetry.
- Wrong credit numbers: check whether records are ordinary spending, `#贷款`, `MULTI`, or explicit repayment records.
- Mobile layout issue: verify `styles.css` is deployed with `main.js` and `manifest.json`.
- External app package does not load: check that it is under `<plugin-dir>/apps` and contains a `manifest.json` package root. Collection folders are scanned recursively.
