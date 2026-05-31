# Plugin UI Browser Smoke Report

- Generated: 2026-05-31T07:55:26.318Z
- Plugin version: 1.3.0-rc.19
- Fixture: `scripts/fixtures/prism-ui-evidence.html`
- Browser: channel:msedge
- Summary: 11/11 pass, 0 fail

| Status | Check | Surface | Viewport | Evidence |
|---|---|---|---|---|
| pass | Prism Builder keeps internal scroll after groupBy rerender | builder | 1280x640 | scroll 180->180; summary sticky; token wrap; date date; excludeTags: 转账 filter.1: amount >= -500 filter.2: amount <= 0 filter.3: occurredAt >= 1777593600000 filter.4: occurredAt < 1780272000000 groupBy: link aggregate: sum valueField: amount visual: rank sortBy: value sortDir: desc absoluteSort: value evidence: default title: 标签分布 |
| pass | Prism Builder preserves scroll across every primary control | builder | 1280x640 | 9 controls; scroll 210->210 |
| pass | Prism Builder mobile pane switch stays bounded | builder | 430x860 | browser assertions passed |
| pass | Workflow shell desktop keeps selection and work panes visible | workflow | 1280x720 | browser assertions passed |
| pass | Workflow shell preserves pane scroll across selection rerenders | workflow | 1280x720 | workflow scroll 160/220->160/220 |
| pass | Workflow shell mobile pane switch stays bounded | workflow | 430x860 | atom-template-insert-flow atom-workflow-shell has-work is-work |
| pass | App graph search and inspector update stay bounded | app-graph | 430x860 | selected preset:finance.prism-expense-tags |
| pass | Settings tabs and health strip update without overflow | settings | 430x860 | active contracts |
| pass | Finance dashboard tabs switch without overflow | finance | 430x860 | active transactions |
| pass | Affected app profile and finance surfaces stay visible on desktop | affected | 1280x900 | browser assertions passed |
| pass | Affected app profile and finance surfaces stay bounded on mobile | affected | 430x860 | browser assertions passed |

## Screenshot Baseline

| Screenshot | Check | Phase | Viewport | Bytes | SHA-256 |
|---|---|---|---|---:|---|
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/prism-builder-desktop-config.png` | `builder.desktop.scroll` | before | 1280x640 | 75055 | `e78865d6c4901d0138c247b9fe137f59e389051afaeab44401366c40751670c2` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/prism-builder-mobile-config.png` | `builder.mobile.panes` | before | 430x860 | 36555 | `561b60fc138d4ef32510876642485a798908193b4ac33cd32667f121af3aab19` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/prism-builder-mobile-preview.png` | `builder.mobile.panes` | after | 430x860 | 38325 | `02ef5d6bd0f925f68e2be4cf3c1117619aae8d7de5d7c7a2420e1abb21fdf3b7` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-diary-desktop.png` | `affected.desktop.surfaces` | before | 1280x900 | 24117 | `d8b2ad6ed455ebca7b01a5e36fe07b0b19ed0f528e15462e07541a7407b4186b` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-profile-desktop.png` | `affected.desktop.surfaces` | before | 1280x900 | 31876 | `acc0f425e24a153dcc49789f30d3ef930ea842f44a92415333d7abd14e53ea74` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-compass-desktop.png` | `affected.desktop.surfaces` | before | 1280x900 | 22193 | `5e83feea22d8c6f8cea7a3f345ab5a0581d462a9faca9e82d97e52387720c5e1` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-wallet-desktop.png` | `affected.desktop.surfaces` | before | 1280x900 | 21783 | `c996064d126e345e116c545818417d943e290ed4920301f8769791f8a16fe599` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-living-cost-desktop.png` | `affected.desktop.surfaces` | before | 1280x900 | 23385 | `bf9c040d69f0ce1883a0cde831982a094e1b5b3163948f98ce4813d3ecec421d` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-finance-desktop.png` | `affected.desktop.surfaces` | before | 1280x900 | 30689 | `91facd60dc45ccbfa2ea8ea1b5107072129bf811f164dbd1fb3b79cd6e92f453` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-diary-mobile.png` | `affected.mobile.surfaces` | before | 430x860 | 24925 | `d133d1a7e333f3b45ce2b33d8772fcdb870b6660985352bda137e7ce1c1d6f40` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-profile-mobile.png` | `affected.mobile.surfaces` | before | 430x860 | 32393 | `d20b2c9727919ac3870a5d4b7c33da150be170705a7e69ba0056ac1974c0b8f4` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-compass-mobile.png` | `affected.mobile.surfaces` | before | 430x860 | 21770 | `143ba55d10817316c07f1649d55ef4cfcc638e7c96c1336c698079a8e5aa983b` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-wallet-mobile.png` | `affected.mobile.surfaces` | before | 430x860 | 20006 | `445b8479ee3398adac1ee670b8a9541ebd6b194d331d55e4ce58a1beff19d097` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-living-cost-mobile.png` | `affected.mobile.surfaces` | before | 430x860 | 21554 | `899adb3db7fb91bc578db84a2b36a26badd9e87b6d423c275752abed9fa15fec` |
| `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/affected-finance-mobile.png` | `affected.mobile.surfaces` | before | 430x860 | 28538 | `8a15edf059e77d5c20050880d5e93d831967743e5f3adf09aaa37ea4a93c65fb` |
