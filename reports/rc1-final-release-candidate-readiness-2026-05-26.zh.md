# RC1 Final Release Candidate Readiness Report

日期：2026-05-26
当前线：`atom@1.3.0-rc.1`
分支：`codex/prism-builder-v1`
结论：`1.3.0-rc.1` 是当前 final release candidate 线。它已完成版本一致性、发布包、安装模拟、真实验收 vault 插件目录安装、性能矩阵、UI smoke、应用导出、parity 和测试门禁；它仍不是 `v1.0.0 final`。

## 1. 为什么从 RC0 bump 到 RC1

RC0 后新增了 `audit:acceptance-install` 到 `package.json`。由于 `package.json` 被包含在 release zip 内，继续覆盖 `dist/atom-1.3.0-rc.0.zip` 会造成同版本 artifact 内容变化。

因此按版本管理规则 bump 到 `1.3.0-rc.1`，并重新生成 release artifact。

## 2. 版本状态

| 项 | 当前值 | 状态 |
| --- | --- | --- |
| `package.json` | `1.3.0-rc.1` | pass |
| `package-lock.json` | `1.3.0-rc.1` | pass |
| `manifest.json` | `1.3.0-rc.1` | pass |
| `src/core/version.ts` | `PLUGIN_VERSION = "1.3.0-rc.1"` | pass |
| `CHANGELOG.md` | 含 `1.3.0-rc.1` entry | pass |
| `PARSER_VERSION` | `1.0.2` | unchanged |
| `INDEX_SCHEMA_VERSION` | `4` | unchanged |

本 RC 没有改变 Markdown parser 输出、atom id、contract semantics、PrismSpec executor 语义或 index schema。

## 3. Release Artifact

| 项 | 当前值 |
| --- | --- |
| RC zip | `dist/atom-1.3.0-rc.1.zip` |
| zip size | 382,545 bytes / 373.6 KiB |
| zip SHA-256 | `9B4EB558910537D36D0EECD1F9A5D456DB8EBDA7E3DD9705B59E8B9A2DC8299C` |
| zip file count | 167 |
| app package assets | 163 files |

发布包通过 `npm run release:prepare` 生成。

## 4. 发布与安装门禁

| 门禁 | 结果 | 证据 |
| --- | --- | --- |
| Release package audit | 13/13 pass | `../reports/plugin-release-package-1.3.0-rc.1.md` |
| Bundle budget | 3/3 pass | `../reports/plugin-bundle-budget-1.3.0-rc.1.md` |
| Fresh/upgrade install simulation | 19/19 pass | `reports/plugin-install-simulation-1.3.0-rc.1.md` |
| Acceptance vault install | 12/12 pass | `reports/plugin-acceptance-vault-install-1.3.0-rc.1.md` |

Acceptance vault install 已将 RC1 zip 安装到：

`Plugin-Acceptance-Vault/.obsidian/plugins/atom`

验收结果：

- previous version：`1.3.0-rc.0`
- installed manifest/package version：`1.3.0-rc.1`
- installed `main.js` contains `1.3.0-rc.1`
- installed `main.js` hash matches zip extraction
- all 167 package files are present
- no zip-external install files found outside private `.atom` data

## 5. 性能矩阵

| 样本 | 结果 | 总耗时 | 证据 |
| --- | --- | ---: | --- |
| 240 files | 5/5 pass | 148.6ms | `reports/plugin-performance-budget-1.3.0-rc.1.md` |
| 1000 files | 5/5 pass | 618.6ms | `reports/plugin-performance-budget-1.3.0-rc.1-1000.md` |
| 5000 files | 5/5 pass | 10557ms | `reports/plugin-performance-budget-1.3.0-rc.1-5000.md` |

5000 文件矩阵关键结果：

- parse/index：9261.9ms / 12500ms
- projection rebuild：894.5ms / 6000ms
- consumer queries：52.7ms / 4000ms
- Prism tag/day aggregation：343.1ms / 4000ms
- UICore render smoke：4.8ms / 700ms

## 6. UI、输出与 Parity

| 门禁 | 结果 | 证据 |
| --- | --- | --- |
| Browser UI smoke | 9/9 pass | `reports/plugin-ui-browser-smoke-2026-05-26.md` |
| App export | pass | `../reports/plugin-app-output-2026-05-26.md` |
| JS parity | 26/26 pass | `../reports/plugin-js-parity-1-3-0-rc-1.md` |
| Minimal app package validation | pass | `examples/app-package/minimal/atom-app.json` |

## 7. 最终验证命令

| 命令 | 结果 |
| --- | --- |
| `npm run release:prepare` | pass |
| `npm run audit:release-package` | pass，13/13 |
| `npm run audit:bundle-budget` | pass，3/3 |
| `npm run audit:install-simulation` | pass，19/19 |
| `npm run audit:acceptance-install` | pass，12/12 |
| `npm run audit:perf-budget` | pass，5/5 |
| `npm run audit:perf-budget -- --files 1000 ...` | pass，5/5 |
| `npm run audit:perf-budget -- --files 5000 ...` | pass，5/5 |
| `npm run smoke:ui` | pass，9/9 |
| `npm run export:app` | pass |
| `npm run parity:check -- --actual ..\reports\plugin-app-output-2026-05-26.json --json ..\reports\plugin-js-parity-1-3-0-rc-1.json --md ..\reports\plugin-js-parity-1-3-0-rc-1.md` | pass，26/26 |
| `npm run validate:app-package -- examples\app-package\minimal\atom-app.json` | pass |

## 8. 仍然不是 Final 的边界

- RC1 是 final release candidate，不是 `v1.0.0 final`。
- 已完成真实 acceptance vault 插件目录安装，但没有自动驱动 Obsidian GUI 做人工视觉确认。
- 当前大库矩阵覆盖 240/1000/5000 synthetic files，未做 20,000 文件长期 soak。
- `atom-script` 仍是 trusted-local guardrail，不是安全沙箱。
- External app package 仍采用 metadata-first 策略，不开放任意外部脚本执行。

## 9. Release Candidate 判断

`1.3.0-rc.1` 满足当前路线中“最终 RC”的核心要求：

- 版本管理一致且有 release audit 门禁。
- changelog 当前版本存在。
- release zip 已重新生成，且 main bundle 内含当前版本。
- fresh/upgrade install simulation 通过。
- acceptance vault 真实插件目录安装通过。
- bundle、release、install、acceptance、performance、UI、export、parity、validator 全部通过。
- parser/index schema 未变且有明确记录。

下一步如果需要签发 final，应只在真实 Obsidian GUI 人工验收和 final blocker list 均通过后进行；不要把 RC1 自动等同 final。
