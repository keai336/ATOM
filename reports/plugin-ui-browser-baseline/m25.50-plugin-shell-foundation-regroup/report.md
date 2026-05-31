# Plugin UI Browser Smoke Report

- Generated: 2026-05-31T02:23:43.900Z
- Plugin version: 1.3.0-rc.19
- Fixture: `scripts/fixtures/prism-ui-evidence.html`
- Browser: channel:msedge
- Summary: 9/9 pass, 0 fail

| Status | Check | Surface | Viewport | Evidence |
|---|---|---|---|---|
| pass | Prism Builder keeps internal scroll after groupBy rerender | builder | 1280x640 | scroll 180->180; summary sticky; token wrap; date date; excludeTags: 转账 filter.1: amount >= -500 filter.2: amount <= 0 filter.3: occurredAt >= 1777593600000 filter.4: occurredAt < 1780272000000 groupBy: link aggregate: sum valueField: amount visual: rank sortBy: value sortDir: desc absoluteSort: value evidence: default title: 标签分布 |
| pass | Prism Builder preserves scroll across every primary control | builder | 1280x640 | 9 controls; scroll 210->210 |
| pass | Prism Builder mobile pane switch stays bounded | builder | 430x860 | active true |
| pass | Workflow shell desktop keeps selection and work panes visible | workflow | 1280x720 | browser assertions passed |
| pass | Workflow shell preserves pane scroll across selection rerenders | workflow | 1280x720 | workflow scroll 160/220->160/220 |
| pass | Workflow shell mobile pane switch stays bounded | workflow | 430x860 | atom-template-insert-flow atom-workflow-shell has-work is-work |
| pass | App graph search and inspector update stay bounded | app-graph | 430x860 | selected preset:finance.prism-expense-tags |
| pass | Settings tabs and health strip update without overflow | settings | 430x860 | active contracts |
| pass | Finance dashboard tabs switch without overflow | finance | 430x860 | active transactions |

## Screenshot Baseline

| Screenshot | Check | Phase | Viewport | Bytes | SHA-256 |
|---|---|---|---|---:|---|
| `reports/plugin-ui-browser-baseline/m25.50-plugin-shell-foundation-regroup/prism-builder-desktop-config.png` | `builder.desktop.scroll` | before | 1280x640 | 75055 | `e78865d6c4901d0138c247b9fe137f59e389051afaeab44401366c40751670c2` |
| `reports/plugin-ui-browser-baseline/m25.50-plugin-shell-foundation-regroup/prism-builder-mobile-config.png` | `builder.mobile.panes` | before | 430x860 | 37099 | `50ae725e89d0cdf2bc51499b779296d424abd08f45b1a4c70014d98a128df905` |
| `reports/plugin-ui-browser-baseline/m25.50-plugin-shell-foundation-regroup/prism-builder-mobile-preview.png` | `builder.mobile.panes` | after | 430x860 | 38841 | `3e220307392210538b4baadbfa869b503664fed5956c0dec4cf924b2bf74a3b4` |
