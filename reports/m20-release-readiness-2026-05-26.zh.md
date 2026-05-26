# M20 Release Readiness Report

日期：2026-05-26

当前线：`atom@1.3.0-beta.9`

分支：`codex/prism-builder-v1`

阶段：M20.7 Evidence Index And Readiness Report

## 1. 总结论

M20 已完成。

最终 release decision：

- 发下一 beta：`1.3.0-beta.9`
- Latest packaged runtime：`dist/atom-1.3.0-beta.9.zip`
- Runtime version：`1.3.0-beta.9`
- Parser version：保持 `1.0.2`
- Index schema：保持 `4`
- 不签发 `v1.0.0 final`

`1.3.0-beta.9` 是 M19 后源码当前线的可安装 beta artifact。它不是 final，也不应被描述为 final release candidate。

## 2. Release artifact

| 项 | 值 |
| --- | --- |
| Zip path | `dist/atom-1.3.0-beta.9.zip` |
| Zip size | 382,139 bytes |
| Zip SHA256 | `8CFE771851F450EF5BC74E6621651F6192D9476B0E026A0880525F2EDE639FCD` |
| `main.js` SHA256 | `6C248ED39DA7E0E037FA2C2F038B41A7116610B04355FD4D953BABE583FBF19A` |
| `styles.css` SHA256 | `33F8C4A300EF83B0CB3C23ADACBAA5E1A8234D6372617833218F69EE288D2173` |
| `manifest.json` SHA256 | `66264D72252B7675589A103F6E4614117DB7CA042FCA2E52334EE4F0CF75F1DC` |

M20.4 已验证 zip 内 `main.js`、`styles.css`、`manifest.json` 与工作区对应文件 hash 一致。M20.5 已验证 zip 内 `manifest.json` 和 `package.json` version 均为 `1.3.0-beta.9`。

说明：M20.5 新增的 `audit:release-package` 是仓库侧 release guardrail，不是 installed runtime 功能。beta.9 zip 的安装相关主文件为 `manifest.json`、`main.js`、`styles.css`，并包含 app package assets；该 zip 已通过静态内容审计。

## 3. 切片完成情况

| 阶段 | 提交 | 报告 | 结论 |
| --- | --- | --- | --- |
| M20.1 | `80443c4` | `reports/m20.1-release-artifact-delta-audit-2026-05-26.zh.md` | 证明 beta.8 zip 不包含 M19 后当前 `main.js` |
| M20.2 | `80443c4` | `reports/m20.2-release-decision-2026-05-26.zh.md` | 决定发下一 beta，目标 `1.3.0-beta.9` |
| M20.3 | `24b7289` | `reports/m20.3-version-bump-2026-05-26.zh.md` | package/manifest/source version 同步 bump 到 beta.9 |
| M20.4 | `5fc9fa3` | `reports/m20.4-release-package-prepare-2026-05-26.zh.md` | 生成 beta.9 zip，bundle budget 3/3 pass |
| M20.5 | `8f444a7` | `reports/m20.5-release-package-static-audit-2026-05-26.zh.md` | 新增 release package static audit，真实 zip 10/10 pass |
| M20.6 | `1268a1c` | `reports/m20.6-install-ready-gate-2026-05-26.zh.md` | install-ready gates 全部通过 |
| M20.7 | 当前提交 | `reports/m20-release-readiness-2026-05-26.zh.md` | current-line evidence index 与 release readiness 收口 |

## 4. Final validation gates

M20.6 最终门禁结果：

| 命令 | 结果 |
| --- | --- |
| `npm run build` | 通过；构建后工作树保持干净 |
| `npm run typecheck` | 通过 |
| `npm test` | 通过，233/233 tests passed |
| `npm run smoke:ui` | 通过，8/8 checks passed |
| `npm run audit:bundle-budget` | 通过，3/3 within budget |
| `npm run audit:release-package` | 通过，10/10 checks passed |
| `npm run audit:perf-budget` | 通过，5/5 within budget，162.6ms total |
| `npm run audit:ui-screenshots -- --strict` | 通过，COMPLETE |
| `npm run export:app` | 通过 |
| `npm run parity:check` | 通过，26 checks passed |
| `npm run validate:app-package -- examples\app-package\minimal\atom-app.json` | 通过 |

## 5. Current evidence

| 证据 | 文件 | 状态 |
| --- | --- | --- |
| Current-line evidence index | `reports/current-line-evidence-index-2026-05-26.zh.md` | 已更新到 beta.9 |
| Browser smoke | `reports/plugin-ui-browser-smoke-2026-05-26.md/json` | beta.9，8/8 pass |
| Bundle budget | `../reports/plugin-bundle-budget-1.3.0-beta.9.md/json` | 3/3 pass |
| Release package audit | `../reports/plugin-release-package-1.3.0-beta.9.md/json` | 10/10 pass |
| Performance budget | `reports/plugin-performance-budget-1.3.0-beta.9.md/json` | 5/5 pass |
| UI screenshot audit | `../reports/plugin-ui-parity-screenshot-audit-2026-05-26.md/json` | COMPLETE |
| Diagnostics companion | `../reports/plugin-ui-parity/plugin/diagnostics-1-3-0-beta-9.json` | present |
| App export | `../reports/plugin-app-output-2026-05-26.md/json` | refreshed |
| JS parity | `../reports/plugin-js-parity-1-3-0-beta-9.md/json` | 26 checks pass |

## 6. Requirement-by-requirement audit

| Requirement | Evidence | Status |
| --- | --- | --- |
| 发包或不发包结论明确 | M20.2 决定发 beta.9；本报告复述最终结论 | done |
| current-line evidence index 不混淆源码和 release zip | `reports/current-line-evidence-index-2026-05-26.zh.md` 指向 beta.9 zip、beta.9 budgets、beta.9 parity | done |
| 如果发包，新 beta zip 存在 | `dist/atom-1.3.0-beta.9.zip`，382,139 bytes | done |
| version files 同步 | `package.json`、`manifest.json`、`src/core/version.ts` 均为 `1.3.0-beta.9` | done |
| Parser version 不误 bump | `PARSER_VERSION = 1.0.2` | done |
| Index schema 不误 bump | `INDEX_SCHEMA_VERSION = 4` | done |
| Release package content audit | `npm run audit:release-package` 10/10 pass | done |
| Bundle budget | `npm run audit:bundle-budget` 3/3 pass | done |
| Install-ready gate | M20.6 所列命令全部通过 | done |
| 工作树干净 | M20.7 最终提交后以 `git status --short --branch` 验证 | post-commit verification |

## 7. 后续建议

M20 已完成 release artifact decision 和 beta.9 readiness。下一阶段如果继续推进，应执行：

- `docs/goals/M21-install-acceptance/M21.1-install-acceptance-and-beta-hardening-master-goal.md`

M21 的前置条件现在已经具备：M20 release package、static audit、install-ready gate 和 readiness report 都已完成。
