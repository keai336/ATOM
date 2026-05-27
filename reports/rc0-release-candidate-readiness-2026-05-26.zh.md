# RC0 Release Candidate Readiness Report

日期：2026-05-26
当前线：`atom@1.3.0-rc.0`
分支：`codex/prism-builder-v1`
结论：`1.3.0-rc.0` 已达到 release candidate 证据线，可作为 RC0 安装包进入后续真实 vault 验收；它不是 `v1.0.0 final`。

## 1. 版本管理结论

| 项 | 当前值 | 状态 |
| --- | --- | --- |
| `package.json` | `1.3.0-rc.0` | pass |
| `package-lock.json` | `1.3.0-rc.0` | pass |
| `manifest.json` | `1.3.0-rc.0` | pass |
| `src/core/version.ts` | `PLUGIN_VERSION = "1.3.0-rc.0"` | pass |
| `CHANGELOG.md` | 含 `1.3.0-rc.0`、`1.3.0-beta.10`、`1.3.0-beta.9` | pass |
| `PARSER_VERSION` | `1.0.2` | unchanged |
| `INDEX_SCHEMA_VERSION` | `4` | unchanged |

本次 RC0 没有改变 Markdown parser 输出、atom id、PrismSpec executor 语义或 index schema，因此 parser 和 index schema 不 bump。

## 2. 发布包

| 项 | 当前值 |
| --- | --- |
| RC zip | `dist/atom-1.3.0-rc.0.zip` |
| zip size | 382,525 bytes / 373.6 KiB |
| zip SHA-256 | `49B249ADCB7710607755CACC09AC6AE370E2CC3E3D9AA1F84F7681C6283209DD` |
| zip file count | 167 |
| app package assets | 163 files |

发布包由 `npm run release:prepare` 重新构建生成，不沿用 beta.10 的 `main.js` 或 zip。

## 3. 新增门禁

### Release Package Audit

`npm run audit:release-package` 已从 10 项扩展到 13 项，并通过 13/13：

- zip exists
- required files present
- manifest/package version match
- bundled `main.js` contains `1.3.0-rc.0`
- manifest id match
- no dev materials
- app package assets present
- workspace package/manifest/core version match
- changelog current version entry present

证据：

- `../reports/plugin-release-package-1.3.0-rc.0.md`
- `../reports/plugin-release-package-1.3.0-rc.0.json`

### Install Simulation

新增 `npm run audit:install-simulation`，通过 19/19：

- fresh vault plugin directory install simulation
- upgrade install simulation
- required files present
- manifest/package version match
- installed `main.js` contains RC version
- installed `main.js` hash matches package extraction
- no source/tests/docs/reports/scripts/node_modules in install surface
- existing `.atom/index-snapshots/atom-index-manifest.json` private data preserved during upgrade simulation

证据：

- `reports/plugin-install-simulation-1.3.0-rc.0.md`
- `reports/plugin-install-simulation-1.3.0-rc.0.json`

## 4. 性能优化与矩阵

本次 RC0 在准备 5000 文件矩阵时发现大集合路径存在重复线性扫描风险，已做小切片优化：

- `MemoryIndexStore` 对 `objectIds`、`atomIds`、`ownerIds` 查询使用 `Set` 命中。
- `IndexedDbIndexStore` 对已通过 index 获取的 ID 查询跳过重复的大数组 membership 过滤。
- Prism facet bucket 和 aggregate bucket 使用 `Set` 去重，避免桶内 `.some()` 退化。
- Prism facet `groupBy` helper 改为原地 push，避免重复数组复制。

性能证据：

| 样本 | 结果 | 总耗时 | 证据 |
| --- | --- | ---: | --- |
| 240 files | 5/5 pass | 124.8ms | `reports/plugin-performance-budget-1.3.0-rc.0.md` |
| 1000 files | 5/5 pass | 454.9ms | `reports/plugin-performance-budget-1.3.0-rc.0-1000.md` |
| 5000 files | 5/5 pass | 9555.5ms | `reports/plugin-performance-budget-1.3.0-rc.0-5000.md` |

5000 文件最终关键项：

- parse/index：8168.4ms / 12500ms
- projection rebuild：937.2ms / 6000ms
- common consumer queries：46.7ms / 4000ms
- Prism tag/day aggregation：397ms / 4000ms
- UICore render smoke：6.2ms / 700ms

## 5. UI 与应用证据

| 门禁 | 结果 | 证据 |
| --- | --- | --- |
| Browser UI smoke | 9/9 pass | `reports/plugin-ui-browser-smoke-2026-05-26.md` |
| App export | exported | `../reports/plugin-app-output-2026-05-26.md` |
| JS parity | 26/26 pass | `../reports/plugin-js-parity-1-3-0-rc-0.md` |
| App package validation | pass | `examples/app-package/minimal/atom-app.json` |

UI smoke 覆盖：

- Prism Builder groupBy rerender scroll preservation
- Prism Builder primary controls
- Prism Builder mobile pane
- Workflow desktop layout
- Workflow scroll preservation
- Workflow mobile pane
- App graph mobile search/inspector
- Settings mobile tabs/health strip
- Finance mobile tabs

## 6. 最终验证命令

| 命令 | 结果 |
| --- | --- |
| `npm run release:prepare` | pass |
| `npm run typecheck` | pass |
| `npm test` | pass，42 suites / 236 tests |
| `npm run audit:release-package` | pass，13/13 |
| `npm run audit:bundle-budget` | pass，3/3 |
| `npm run audit:install-simulation` | pass，19/19 |
| `npm run audit:perf-budget` | pass，5/5 |
| `npm run audit:perf-budget -- --files 1000 ...` | pass，5/5 |
| `npm run audit:perf-budget -- --files 5000 ...` | pass，5/5 |
| `npm run smoke:ui` | pass，9/9 |
| `npm run export:app` | pass |
| `npm run parity:check -- --actual ..\reports\plugin-app-output-2026-05-26.json --json ..\reports\plugin-js-parity-1-3-0-rc-0.json --md ..\reports\plugin-js-parity-1-3-0-rc-0.md` | pass，26/26 |
| `npm run validate:app-package -- examples\app-package\minimal\atom-app.json` | pass |

## 7. 已知边界

- RC0 不是 `v1.0.0 final`，不能自动等同 final 签发。
- 当前安装验收是 zip 解压级 fresh/upgrade simulation，不是人工打开 Obsidian GUI 的完整真实设备验收。
- 当前大库矩阵覆盖 240/1000/5000 synthetic Markdown files，尚未扩展到 20,000 文件长期 soak。
- `atom-script` 仍是 trusted-local guardrail，不是安全沙箱。
- External app package 仍采用 metadata-first 策略，不开放任意外部脚本执行。

## 8. RC0 判断

`1.3.0-rc.0` 当前满足 release candidate 的核心条件：

- 版本文件一致。
- changelog 当前版本存在。
- release audit 能阻止版本断点和旧 bundle 混入。
- RC zip 已重新构建。
- fresh/upgrade install simulation 通过。
- bundle、release、install、performance、UI、export、parity、validator、typecheck、test 全部通过。
- parser/index schema 保持不变且有明确说明。

下一步建议：

- 用 `dist/atom-1.3.0-rc.0.zip` 做真实 Obsidian vault 手动安装验收。
- 若真实验收无 P0/P1 问题，可进入 `1.3.0-rc.1` 或 final blocker list。
- 若发现真实设备/大 vault 问题，保持 RC0，不签发 final，先修复并重新打下一个 RC。
