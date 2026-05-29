# Current Line Evidence Index

日期：2026-05-26

当前线：`atom@1.3.0-rc.19` M25.12 Prism Builder Preview Controller Split 续线；M24.7 Runtime Projection Maintenance Split 是当前已签发 runtime artifact 基线，M25.2/M25.4/M25.5/M25.6 runtime source、M25.7/M25.8/M25.9/M25.10 parser source 与 M25.11/M25.12 plugin UI source 已进入下一 plugin artifact 候选但尚未刷新 zip，M25.3 dependency intent 仅为 maintenance docs/test，M24 Official Website docs/site 和 M25.1 非 runtime guardrail tooling 仍与插件 runtime 分离，M23 Product Readiness 是上一条完整产品验收基线，M22.40 Projection Payload Signoff 仍是上一条 persisted payload 签发基线，M22.41-M22.46 evidence/compatibility migration 继续保留为历史源码续线证据

分支：`codex/comprehensive-plugin-audit`

索引性质：当前开发线证据导航，不代表 final release 签发。

## 1. 当前版本状态

| 项 | 当前值 | 证据 |
| --- | --- | --- |
| Runtime version | `1.3.0-rc.19` | `package.json` / `manifest.json` / `src/core/version.ts` |
| Parser version | `PARSER_VERSION = 1.0.2` | `src/constants.ts` |
| Index schema version | `INDEX_SCHEMA_VERSION = 4` | `src/constants.ts` |
| Projection source versions | `walletSummary@10` / `personSummary@8` / `projectSummary@12` / `taskSummary@7` / `financeDailySummary@7` / `financeCategorySummary@3` / `livingCostSummary@7` | M22.39 V2 dual-write，并由 M22.40 纳入 rc11 artifact |
| Latest packaged runtime | `dist/atom-1.3.0-rc.19.zip` | M24.7 runtime projection maintenance split 安装包；继承 rc18 startup reconciliation split、rc17 diagnostics split、rc16 IndexedDB hardening、rc15 parser diagnostics/bundle hardening、rc13 product readiness、rc12 Builder polish 与 rc11 persisted payload/rebuild 基线；M25.2/M25.4/M25.5/M25.6 runtime source maintenance、M25.7/M25.8/M25.9/M25.10 parser source maintenance 与 M25.11/M25.12 plugin UI source maintenance 尚未进入 zip，下一次 plugin artifact refresh 需 bump 到 rc20；parser/index/projection/Prism schema 不变 |
| Source/artifact status | plugin source ahead of artifact by M25.2/M25.4/M25.5/M25.6/M25.7/M25.8/M25.9/M25.10/M25.11/M25.12；website docs/site source ahead；non-runtime guardrail/dependency docs source ahead | rc19 插件 runtime 已打包并通过 release/install/acceptance/perf/semantic gates；M25.2 是 behavior-preserving runtime helper 复用，M25.4 集中 telemetry key 且保持 key 名不变，M25.5 抽出 dirty flush 编排且保持 reason/telemetry/snapshot write 语义不变，M25.6 抽出 snapshot recovery 执行体且保持 startup dirty/delete 语义不变，M25.7 抽出 frontmatter parser 且保持 parser 输出不变，M25.8 抽出 value-line parser 且保持数值/协议行语义不变，M25.9 抽出 syntax warning 模块且保持非持久 warning 语义不变，M25.10 抽出 display/link/tag helper 且保持 display text、displayParts、link role 与 tag extraction 语义不变，M25.11 抽出 Prism Builder state helper 且保持预设加载、dirty/source label、用户预设 origin 与 UI 交互语义不变，M25.12 抽出 Prism Builder preview controller 且保持 debounce、in-flight stale guard、live preview 和 render flow 语义不变，尚未刷新 plugin artifact；M24 官网源码、M25.1 guardrail tooling 与 M25.3 dependency intent 不进入运行时行为面，只有 runtime/package artifact 语义变更才触发 runtime bump |
| Browser smoke | `reports/plugin-ui-browser-smoke-2026-05-28.md` | M23 workflow/prism/settings/app graph/finance smoke，9/9 pass，包含 Prism Builder sticky/token/date range/enum token/advanced trace disclosure checks；M24.2 未改浏览器交互面 |
| Bundle budget | `../reports/plugin-bundle-budget-1.3.0-rc.19.md` | rc19 bundle/stylesheet/zip budget evidence，3/3 pass |
| Release package audit | `../reports/plugin-release-package-1.3.0-rc.19.md` | rc19 static release package audit，13/13 pass |
| Install simulation | `reports/plugin-install-simulation-1.3.0-rc.19.md` | rc19 fresh/upgrade install simulation，19/19 pass |
| Acceptance vault install | `reports/plugin-acceptance-vault-install-1.3.0-rc.19.md` | rc19 acceptance vault plugin directory install validation，12/12 pass |
| Performance budget | `reports/plugin-performance-budget-1.3.0-rc.19.md` | rc19 synthetic index/query/Prism/UICore performance budget，5/5 pass |
| Real vault acceptance | `reports/m23.1-real-vault-acceptance-2026-05-28.zh.md` | M23 near-real local vault gate，覆盖钱包/项目共享账单、Prism direct-link/date/token/object identity 与交互预算 |
| UI screenshot audit | `../reports/plugin-ui-parity-screenshot-audit-2026-05-28.md` | rc13 strict screenshot audit COMPLETE；plugin/new feature/legacy required coverage、diff notes 与 diagnostics companion 内容一致性均满足 |
| JS parity | `../reports/plugin-js-parity-2026-05-12.md` | current JS parity gate，26/26 pass |
| App export | `../reports/plugin-app-output-2026-05-27.md` | current app export evidence |
| Diagnostics companion | `../reports/plugin-ui-parity/plugin/diagnostics-1-3-0-rc-13.json` | rc13 screenshot audit companion evidence；M24.2 未刷新 screenshot companion |
| Release readiness | `reports/m22.40-rc11-projection-payload-signoff-2026-05-27.zh.md` | RC11 payload/rebuild 签发与 release gate 报告 |
| Semantic boundary audit | `../reports/plugin-semantic-boundary-1.3.0-rc.19.md` | rc19 semantic boundary strict evidence，7/10 pass、3 warning；已登记 warning 仍不伪装成 fail |
| Graph Query RFC | `docs/rfcs/graph-query-v1.md` / `reports/m22.8-graph-query-rfc-2026-05-27.zh.md` | M22.8 docs-first RFC，独立 `graph-query@1`、direct-link scope 不变 |
| Semantic residual register | `scripts/semantic-boundary-residuals.json` / `reports/m22.9-semantic-residual-register-2026-05-27.zh.md` | 已知 parser 业务残留登记，带 reason 和 migration target；runtime finance projection maintenance residual 已由 M22.23 迁出 |
| Parser object definition ownership | `scripts/semantic-boundary-residuals.json` / `reports/m22.10-parser-object-definition-ownership-2026-05-27.zh.md` | `wallet/person/project/task` 默认对象定义独立登记；新增 parser-owned object definition 未登记会 fail |
| Parser protocol token ownership | `scripts/semantic-boundary-residuals.json` / `reports/m22.11-parser-protocol-token-ownership-2026-05-27.zh.md` | `#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` 协议词独立登记；新增 parser-owned protocol token 未登记会 fail |
| Semantic optimization goal | `docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md` | M22 语义系统优化 goal、路线、版本纪律 |
| Semantic comprehensive optimization report | `reports/m22.12-semantic-system-comprehensive-optimization-2026-05-27.zh.md` | M22.12 当前语义系统问题、优化点、风险矩阵与后续路线图；docs/report-only |
| Field Catalog V2 metadata registry | `src/prism/prism-field-catalog.ts` / `reports/m22.13-field-catalog-metadata-registry-2026-05-27.zh.md` | 字段 namespace、owner app、适用范围与稳定性 metadata；source/test/report，未刷新 release zip |
| App-owned semantic definitions registry | `src/contracts/application-contracts.ts` / `reports/m22.14-app-owned-semantic-definitions-2026-05-27.zh.md` | app/contract 侧对象定义与协议词 owner metadata；source/test/report，未刷新 release zip |
| Semantic deep problem review | `reports/current-semantic-system-deep-problem-and-optimization-report-2026-05-27.zh.md` | 当前语义系统问题、已落地能力、剩余债务、优化路线与不建议误修项；docs/report-only |
| Consumer/Profile debug trace | `src/consumer/consumer-utils.ts` / `src/consumer/wallet-consumer.ts` / `reports/m22.15-consumer-profile-debug-trace-2026-05-27.zh.md` | profile dataset 非持久 debugTrace，解释对象解析、direct-link 纳入、projection/live source、facets 与 extensions；source/test/report，未刷新 release zip |
| Parser semantic object registry prototype | `src/parser/semantic-object-registry.ts` / `reports/m22.16-parser-semantic-object-registry-prototype-2026-05-27.zh.md` | app-owned semantic object definitions 可生成与默认 parser object registry 等价的 registry；source/test/report，未刷新 release zip |
| Current semantic problem map and roadmap | `reports/current-semantic-system-problem-map-and-optimization-roadmap-2026-05-27.zh.md` | 当前语义系统问题地图、优化点、UI 体验、扩展风险与 Phase A-F 路线；docs/report-only，不刷新 release zip |
| Protocol token neutral provenance | `src/parser/protocol-token-provenance.ts` / `tests/parser-protocol-token-provenance.test.ts` / `reports/m22.17-protocol-token-neutral-provenance-2026-05-27.zh.md` | app-owned protocol token metadata 可动态抽取中立 occurrence/provenance；source/test/report，未刷新 release zip |
| Builder semantic metadata consumption | `src/plugin/prism-builder-modal.ts` / `tests/prism-builder-ui.test.ts` / `reports/m22.18-builder-semantic-metadata-consumption-2026-05-27.zh.md` | Builder 标签/对象范围候选消费 app-owned protocol/object metadata 并显示 owner；source/test/report，未刷新 release zip |
| Profile debug trace protocol owner | `src/consumer/consumer-utils.ts` / `tests/consumer-debug-trace.test.ts` / `reports/m22.19-profile-debug-trace-protocol-owner-2026-05-27.zh.md` | Profile debugTrace 消费 neutral protocol provenance，逐条解释 `#记账/BILL/SOURCE` owner；source/test/report，未刷新 release zip |
| Projection ownership field metadata | `src/contracts/application-contracts.ts` / `src/plugin/prism-builder-modal.ts` / `src/prism/prism-field-catalog.ts` / `reports/m22.20-projection-ownership-field-metadata-2026-05-27.zh.md` | Projection-facing 字段 owner metadata 迁入 app/application contract 资源声明，并由 Builder 注入 Field Catalog；source/test/report，未刷新 release zip |
| Projection registry field metadata | `src/projection/projection-engine.ts` / `src/projection/projection-field-metadata.ts` / `reports/m22.21-projection-registry-field-metadata-2026-05-27.zh.md` | Runtime projection definition 暴露 fields metadata，wallet/project contract 与 builtin projection 共用字段常量；source/test/report，未刷新 release zip |
| Current semantic optimization review | `reports/current-semantic-system-optimization-review-2026-05-27.zh.md` | 当前语义系统优化点、问题、UI 缺口、性能/扩展风险与 Phase A-F 路线；docs/report-only，不刷新 release zip |
| Global projection field metadata | `src/apps/collections/finance/finance/domain/finance-projection-fields.ts` / `src/apps/collections/finance/living-cost/domain/living-cost-projection-fields.ts` / `reports/m22.22-global-projection-field-metadata-2026-05-27.zh.md` | finance daily/category 与 living-cost summary 字段 metadata 补齐，contract resource 与 runtime projection definition 对齐；source/test/report，未刷新 release zip |
| App-owned projection maintenance | `src/contracts/application-contracts.ts` / `src/core/AtomRuntime.ts` / `reports/m22.23-app-owned-projection-maintenance-2026-05-27.zh.md` | finance projection maintenance 迁到 application contract metadata，Core runtime 只执行通用 maintenance task；source/test/report，未刷新 release zip |
| Parser app-owned object registry runtime | `src/core/AtomRuntime.ts` / `src/parser/semantic-object-registry.ts` / `tests/parser-semantic-object-registry.test.ts` / `reports/m22.24-parser-app-owned-object-registry-runtime-2026-05-27.zh.md` | AtomRuntime 默认 parser object registry 消费 application contract semantic definitions；parser compatibility fallback 保留，parser 输出不变；source/test/report，未刷新 release zip |
| Semantic definition conflict diagnostics | `src/contracts/application-contracts.ts` / `tests/application-contracts.test.ts` / `reports/m22.25-semantic-definition-conflict-diagnostics-2026-05-27.zh.md` | Application Contract diagnostics 报告 objectType、supertag、protocol token 与 protocol alias owner 冲突；只暴露 warning，不改变 parser/Prism 执行语义，未刷新 release zip |
| Builder semantic conflict visibility | `src/plugin/prism-builder-modal.ts` / `tests/prism-builder-ui.test.ts` / `reports/m22.26-builder-semantic-conflict-visibility-2026-05-27.zh.md` | Prism Builder 标签/对象范围候选与当前条件 warning 消费 semantic conflicts，显示 owner 冲突 marker；不改变 Prism 执行语义，未刷新 release zip |
| Contract Explorer semantic conflict graph | `src/view/views/diagnostics.ts` / `tests/contract-explorer-ui.test.ts` / `reports/m22.27-contract-explorer-semantic-conflict-graph-2026-05-27.zh.md` | Contract Explorer 契约图谱显示 semantic conflict chip 与 owner 冲突边；只改变 diagnostics UI，不改变执行语义，未刷新 release zip |
| Graph Query read-only runtime | `src/graph/graph-query.ts` / `tests/graph-query-runtime.test.ts` / `reports/m22.28-graph-query-read-only-runtime-2026-05-27.zh.md` | 独立 `graph-query@1` 只读 runtime 与 trusted `atom-script query.graph()`；支持 direction/depth/budget/cycle/path trace，不改变 Prism V1 direct-link scope，未刷新 release zip |
| Parser provenance persistence decision | `tests/parser-provenance-persistence-decision.test.ts` / `reports/m22.29-parser-provenance-persistence-decision-2026-05-27.zh.md` | Parser provenance 继续保持派生 trace，暂不进入 AtomRecord/IndexedDB 持久事实层；parser/index schema 不变，未刷新 release zip |
| Current semantic full optimization audit | `reports/current-semantic-system-full-optimization-audit-2026-05-27.zh.md` | M22.30 后当前语义系统完整问题与优化报告；覆盖钱包范围/项目记账、linkRole/object identity、typed filters、Builder 原生输入、Graph Query app-owned relation provider 路线；docs/report-only，不刷新 release zip |
| Graph Query app-owned relation provider | `src/contracts/application-contracts.ts` / `src/graph/graph-query.ts` / `src/script/script-context.ts` / `tests/graph-query-runtime.test.ts` / `reports/m22.30-graph-query-app-owned-relation-provider-2026-05-27.zh.md` | Application contract `resources.relations` 与 `ApplicationContractRegistry.relations()` 接入 Graph Query `app-owned-relation` provider；trusted `query.graph()` 消费 runtime relations；Prism V1 direct-link scope 不变，未刷新 release zip |
| Builder semantic summary and native input V2 | `src/plugin/prism-builder-modal.ts` / `styles.css` / `tests/prism-builder-ui.test.ts` / `reports/m22.31-builder-semantic-summary-native-input-v2-2026-05-27.zh.md` | Builder 增加固定语义摘要、scope/facet/field/output 分层摘要和 tag/link 候选按钮；不改变 Prism executor、parser 输出、projection payload 或 Prism 持久 schema，未刷新 release zip |
| Profile explanation productization | `src/view/views/shared.ts` / `src/apps/project/views/project-profile.ts` / `src/apps/collections/finance/wallet/views/wallet-profile.ts` / `tests/profile-explanation-ui.test.ts` / `reports/m22.32-profile-explanation-productization-2026-05-27.zh.md` | Profile debugTrace 产品化为 debug-only 画像解释模块，覆盖对象解析、数据来源、direct-link 纳入、protocol owner 和样本原因；普通 profile 默认隐藏该诊断模块，不改变 profile 纳入规则或持久 schema，未刷新 release zip |
| Projection Payload Split RFC | `docs/rfcs/projection-payload-split-v1.md` / `tests/projection-payload-split-rfc.test.ts` / `reports/m22.33-projection-payload-split-rfc-2026-05-27.zh.md` | Docs-first 决定 legacy flattened payload 当前保留，未来 `projection-payload@2` 使用 common/app/facets/legacy envelope；不改变 projection payload、`PROJECTION_VERSIONS`、parser/index schema 或 Prism 持久 schema，未刷新 release zip |
| Semantic Conflict Policy And Package Preflight | `src/contracts/application-contracts.ts` / `src/apps/external-loader.ts` / `src/apps/app-registry.ts` / `schemas/atom-app-package.schema.json` / `tests/application-contracts.test.ts` / `tests/external-app-loader.test.ts` / `reports/m22.34-semantic-conflict-policy-package-preflight-2026-05-27.zh.md` | Semantic conflicts 分级为 `fail/warn/shadowed`；Application Contract 提供 preflight，external app package manifest 可声明 `semanticDefinitions` 并在加载前阻断 fail 冲突；不改变 parser 输出或持久 schema，未刷新 release zip |
| Projection Payload Metadata Path | `src/projection/projection-payload.ts` / `src/projection/projection-field-metadata.ts` / `tests/projection-payload.test.ts` / `reports/m22.35-projection-payload-metadata-path-2026-05-27.zh.md` | Projection fields 增加 `payloadPath/legacyFlattened`，Builder/Profile/Query 通过 adapter 兼容 legacy flattened 与未来 `projection-payload@2` envelope；不改变当前 persisted payload 或 `PROJECTION_VERSIONS`，未刷新 release zip |
| Semantic Boundary Warning Polish | `scripts/audit-semantic-boundary.mjs` / `tests/semantic-boundary.test.ts` / `reports/m22.36-semantic-boundary-warning-polish-2026-05-27.zh.md` | Semantic boundary report 增加 `warningSummary` 和 per-check `warningGroups`，按登记项展示 reason、migration target 与去重 evidence；strict fail 规则不放松，未刷新 release zip |
| Release Line Reconciliation | `reports/m22.37-release-line-reconciliation-2026-05-27.zh.md` / `tests/release-line-reconciliation.test.ts` | 明确 rc9 zip 仍是最新已签发 artifact，rc9 后 M22 源码线若要产品化应进入 `1.3.0-rc.10` 并重跑完整 release gates；不直接打包，不刷新 release zip |
| RC10 Signoff Package | `reports/m22.38-rc10-signoff-package-2026-05-27.zh.md` / `tests/rc10-signoff-package.test.ts` | 执行 M22.37 决策，将 rc9 后 M22 runtime/UI/metadata/tooling 变化签发为 `dist/atom-1.3.0-rc.10.zip` 并运行完整门禁 |
| Projection Payload Dual-write And Rebuild | `src/projection/projection-payload.ts` / `src/projection/builtin-projections.ts` / `src/core/AtomRuntime.ts` / `tests/projection-payload-dual-write.test.ts` / `reports/m22.39-projection-payload-dual-write-rebuild-2026-05-27.zh.md` | M22.39 写入 `projection-payload@2` envelope、提升受影响 projection versions、以 projection fingerprint 启动重建旧 cache，并保持 API/Script/Consumer compatibility read；新 RC 签发已由 M22.40 完成 |
| RC11 Projection Payload Signoff | `reports/m22.40-rc11-projection-payload-signoff-2026-05-27.zh.md` / `tests/rc11-signoff-package.test.ts` | M22.40 将 M22.39 persisted payload/rebuild 变化签发到 `dist/atom-1.3.0-rc.11.zip`；release/install/acceptance/UI/performance 门禁已闭环 |
| Projection Payload Evidence Hardening | `scripts/diagnostics-companion-validation.mjs` / `scripts/audit-ui-screenshots.mjs` / `tests/diagnostics-companion-validation.test.ts` / `reports/m22.41-projection-payload-evidence-hardening-2026-05-27.zh.md` | M22.41 将 companion 从存在性检查提升为 runtime/source/snapshot/V2 声明深校验，并将 legacy mirror 删除判为等待兼容证明的 No-Go；tooling/test/report，不刷新 rc11 zip |
| Projection Payload Legacy Compatibility Proof | `src/projection/projection-payload.ts` / `tests/projection-payload-compatibility-proof.test.ts` / `reports/m22.42-projection-payload-legacy-compatibility-proof-2026-05-27.zh.md` | M22.42 证明七个 builtin namespace declared fields 可按 owner path 脱离 mirror 读取，并识别阻止 public flattened API 静默切换的 mirror-only 历史键；不改变 persisted writer，不刷新 rc11 zip |
| Projection Payload Public Compatibility Migration Surface | `src/api.ts` / `src/script/script-context.ts` / `src/query/query-executor.ts` / `src/consumer/query-services.ts` / `tests/projection-payload-compatibility-proof.test.ts` / `tests/query.test.ts` / `tests/script-runner.test.ts` / `tests/contract-hot-swap.test.ts` / `reports/m22.43-projection-payload-public-compatibility-migration-surface-2026-05-27.zh.md` | M22.43 将 No-Go 重新分类为 public compatibility/removal gate，新增显式 owned read surface；默认 `queryProjections()` / Script / Query / Consumer 兼容读取不变，不删除 mirror，不刷新 rc11 zip |
| Projection Payload Mirror-only Inventory | `src/projection/projection-payload.ts` / `reports/projection-payload-mirror-only-inventory-2026-05-27.json` / `tests/projection-payload-mirror-inventory.test.ts` / `reports/m22.44-projection-payload-mirror-only-inventory-2026-05-27.zh.md` | M22.44 机器可读盘点七个 builtin namespace 的 mirror-only 字段：48 个 namespace/field pair、16 个 unique fields、0 个未声明字段；不改变 persisted writer，不删除 mirror，不刷新 rc11 zip |
| Projection Payload Compatibility Deprecation Policy | `src/projection/projection-payload-compatibility-policy.ts` / `tests/projection-payload-compatibility-policy.test.ts` / `reports/m22.45-projection-payload-compatibility-deprecation-policy-2026-05-27.zh.md` | M22.45 澄清当前没有自动化 fail；`semantic-boundary` / `bundle-budget` warning 是已登记兼容债或容量预警，并固化 mirror removal readiness policy |
| Projection Payload Runtime Compatibility Adapter Coverage | `src/projection/projection-payload.ts` / `reports/projection-payload-runtime-compatibility-coverage-2026-05-27.json` / `tests/projection-payload-runtime-compatibility-adapter.test.ts` / `reports/m22.46-projection-payload-runtime-compatibility-adapter-coverage-2026-05-27.zh.md` | M22.46 验证 no-legacy runtime adapter 覆盖范围：global summaries 已覆盖，object summaries 仍有 48 个 requires-persisted-legacy-mirror pair；不删除 mirror，不刷新 rc11 zip |
| M23 Product Readiness | `docs/goals/M23-product-readiness/M23.1-product-readiness-ui-vault-release-goal.md` / `scripts/audit-real-vault-acceptance.mjs` / `tests/real-vault-acceptance.test.ts` / `reports/m23.1-real-vault-acceptance-2026-05-28.zh.md` | UI 默认降噪、debug 分层、近真实 vault 端到端验收与 release/evidence 纪律收口；runtime bump 到 rc13，parser/index/projection/Prism schema 不变 |
| M24 Official Website | `docs/goals/M24-official-website/M24.0-official-website-master-goal.md` / `website/` / `tests/website-official.test.ts` / `reports/website-official-smoke-2026-05-28.md` | `site@0.2.0` 官网重制：16 个页面、atom story 交互、脱敏样例截图资产、版本/证据生成、Trust Dashboard、desktop/mobile browser smoke 122/122；docs/site/test/report，不改变插件 runtime 或 release zip |
| M24.2 Architecture Assessment Hardening | `reports/current-plugin-comprehensive-architecture-assessment-2026-05-28.zh.md` / `src/core/runtime/DirtySourceTracker.ts` / `src/index/cached-index-store.ts` / `tests/dirty-source-tracker.test.ts` / `tests/cached-index-store.test.ts` / `reports/m24.2-architecture-assessment-hardening-2026-05-28.zh.md` | 按综合架构评估报告推进非网站项：dirty source `maxFiles` 生效、CachedIndexStore 嵌套 payload clone 防污染、用户/开发文档漂移收口；runtime bump 到 rc14，parser/index/projection/Prism schema 不变 |
| M24.3 Parser Diagnostics and Bundle Hardening | `reports/current-plugin-comprehensive-architecture-assessment-2026-05-28.zh.md` / `src/parser/markdown-parser.ts` / `src/index/source-indexer.ts` / `src/apps/app-graph-renderer.ts` / `src/view/views/diagnostics.ts` / `tests/parser-contract.test.ts` / `tests/source-indexer.test.ts` / `tests/app-graph-renderer.test.ts` / `reports/m24.3-parser-diagnostics-and-bundle-hardening-2026-05-29.zh.md` | 按综合架构评估报告继续推进非网站项：parser syntax warning 非持久诊断、SourceIndexer warning 暴露、diagnostics/app graph 去重瘦身、bundle budget 从 warning 降到 3/3 pass；runtime bump 到 rc15，parser/index/projection/Prism schema 不变 |
| M24.4 IndexedDB Batch Write Hardening | `reports/current-plugin-comprehensive-architecture-assessment-2026-05-28.zh.md` / `src/index/indexeddb-index-store.ts` / `tests/indexeddb-index-store.test.ts` / `reports/m24.4-indexeddb-batch-write-hardening-2026-05-29.zh.md` | 按综合架构评估报告继续推进非网站项：同一 microtask batch 内同源 `replaceFileIndex()` 合并为最后一次写入 wins，补 replace/replace 与 replace/delete IndexedDB 回归覆盖；runtime bump 到 rc16，parser/index/projection/Prism schema 不变 |
| M24.5 Runtime Diagnostics Assembly Split | `reports/current-plugin-comprehensive-architecture-assessment-2026-05-28.zh.md` / `src/core/AtomRuntime.ts` / `src/core/runtime/RuntimeDiagnostics.ts` / `tests/runtime-diagnostics.test.ts` / `reports/m24.5-runtime-diagnostics-assembly-split-2026-05-29.zh.md` | 按综合架构评估报告继续推进非网站项：从 `AtomRuntime` 拆出 diagnostics assembly，聚焦测试覆盖 queue/app diagnostics/snapshot/telemetry/trace 组合；runtime bump 到 rc17，parser/index/projection/Prism schema 不变 |
| M24.6 Runtime Startup Reconciliation Split | `reports/current-plugin-comprehensive-architecture-assessment-2026-05-28.zh.md` / `src/core/AtomRuntime.ts` / `src/core/runtime/StartupReconciliation.ts` / `tests/startup-reconciliation.test.ts` / `reports/m24.6-runtime-startup-reconciliation-split-2026-05-29.zh.md` | 按综合架构评估报告继续推进非网站项：从 `AtomRuntime` 拆出启动重建判定，聚焦覆盖空库、meta drift、source record drift 与增量恢复路径；runtime bump 到 rc18，parser/index/projection/Prism schema 不变 |
| M24.7 Runtime Projection Maintenance Split | `reports/current-plugin-comprehensive-architecture-assessment-2026-05-28.zh.md` / `src/core/AtomRuntime.ts` / `src/core/runtime/ProjectionMaintenance.ts` / `tests/projection-maintenance.test.ts` / `reports/m24.7-runtime-projection-maintenance-split-2026-05-29.zh.md` | 按综合架构评估报告继续推进非网站项：从 `AtomRuntime` 拆出 app-owned projection maintenance 执行逻辑，聚焦覆盖当前任务跳过、stale task namespace rebuild、meta/telemetry/trace/invalidation；runtime bump 到 rc19，parser/index/projection/Prism schema 不变 |
| M25.1 Non-Website Hygiene Guardrails | `scripts/check-worktree-hygiene.mjs` / `tests/worktree-hygiene.test.ts` / `reports/m25.1-non-website-hygiene-guardrails-2026-05-29.zh.md` | 按非官网优化报告推进工程守门：新增 strict-unused npm gate 与 tracked artifact hygiene gate，防止 `.codegraph/`、`dist/`、`website/dist/`、coverage、logs、root zip 等本地产物进入版本库；保持 rc19，不刷新插件 zip |
| M25.2 Runtime Snapshot Diagnostics Helper | `src/core/runtime/IndexSnapshotManager.ts` / `src/core/AtomRuntime.ts` / `tests/index-snapshot-manager.test.ts` / `reports/m25.2-runtime-snapshot-diagnostics-helper-2026-05-29.zh.md` | 按非官网优化报告处理残余 dead code：删除未接入的 `IndexSnapshotManager.runtimeNotStartedDiagnostics()` 方法，改为导出 `runtimeNotStartedSnapshotDiagnostics()` 并让 `AtomRuntime.indexSnapshotDiagnostics()` 复用；行为保持 runtime-not-started 诊断不变；runtime source ahead，下一次 artifact refresh 需 bump rc20 |
| M25.3 Dependency Intent | `docs/maintenance/dependency-intent.md` / `docs/maintenance/README.md` / `tests/dependency-intent.test.ts` / `reports/m25.3-dependency-intent-2026-05-29.zh.md` | 按非官网优化报告处理 `chartjs-plugin-annotation` 依赖取舍：保留为 intentional dev dependency，明确当前 runtime 不直接导入、未来直接导入必须通过 bundle/UI/release gates；只改 maintenance docs/test/report，不改变 package dependency、runtime artifact 或版本 |
| M25.4 Runtime Telemetry Keys | `src/core/runtime/RuntimeTelemetry.ts` / `src/core/AtomRuntime.ts` / `src/core/runtime/IndexSnapshotManager.ts` / `src/core/runtime/ProjectionMaintenance.ts` / `src/core/runtime/VaultEventController.ts` / `tests/runtime-telemetry.test.ts` / `reports/m25.4-runtime-telemetry-keys-2026-05-29.zh.md` | 按非官网优化报告推进 M25-C：集中 runtime telemetry key 常量、动态 error/trace key builder、typed setter/increment helper，并替换 runtime 写入点；测试证明 key 名不变且 runtime source 不再直接写静态 telemetry key；runtime source ahead，下一次 artifact refresh 需 bump rc20 |
| M25.5 Runtime Dirty Flush Split | `src/core/runtime/RuntimeDirtyFlush.ts` / `src/core/AtomRuntime.ts` / `tests/runtime-dirty-flush.test.ts` / `reports/m25.5-runtime-dirty-flush-split-2026-05-29.zh.md` | 按非官网优化报告推进 M25-C：从 `AtomRuntime` 抽出 foreground selected dirty flush 与 queued lazy flush 执行体，保留 `DirtySourceTracker` 为状态容器；覆盖 live/missing path、source path reindex、telemetry、cache invalidation 和 snapshot write reason；runtime source ahead，下一次 artifact refresh 需 bump rc20 |
| M25.6 Runtime Snapshot Recovery Split | `src/core/runtime/RuntimeSnapshotRecovery.ts` / `src/core/AtomRuntime.ts` / `tests/runtime-snapshot-recovery.test.ts` / `reports/m25.6-runtime-snapshot-recovery-split-2026-05-29.zh.md` | 按非官网优化报告推进 M25-C：从 `AtomRuntime` 抽出 startup snapshot recovery 执行体，保留 `IndexSnapshotManager` 的 snapshot IO/diagnostics 职责与 `DirtySourceTracker` 的状态职责；覆盖 background skip、manifest-present/db-empty 全量标脏、no-indexed/no-snapshot skip、增量 stat/schema/contract drift 与 missing indexed delete；runtime source ahead，下一次 artifact refresh 需 bump rc20 |
| M25.7 Parser Frontmatter Split | `src/parser/frontmatter.ts` / `src/parser/markdown-parser.ts` / `tests/parser-frontmatter.test.ts` / `reports/m25.7-parser-frontmatter-split-2026-05-29.zh.md` | 按非官网优化报告推进 M25-D：从 `markdown-parser.ts` 抽出 frontmatter parse、malformed fallback、scalar/list/array/comma coercion，并保持 `markdown-parser` 原导出路径；parser output、atom id、object identity、link role、tag extraction、`PARSER_VERSION` 与 `INDEX_SCHEMA_VERSION` 不变；plugin source ahead，下一次 artifact refresh 需 bump rc20 |
| M25.8 Parser Value Lines Split | `src/parser/value-lines.ts` / `src/parser/markdown-parser.ts` / `tests/parser-value-lines.test.ts` / `reports/m25.8-parser-value-lines-split-2026-05-30.zh.md` | 按非官网优化报告推进 M25-D：从 `markdown-parser.ts` 抽出 bill/event 数值子行判定、协议行判定、inline currency signal、bill/event value parsing 与 malformed numeric hint；保留 `markdown-parser` 的 `stripProtocolText` re-export；parser output、atom id、object identity、link role、tag extraction、`PARSER_VERSION` 与 `INDEX_SCHEMA_VERSION` 不变；plugin source ahead，下一次 artifact refresh 需 bump rc20 |
| M25.9 Parser Syntax Warnings Split | `src/parser/syntax-warnings.ts` / `src/parser/markdown-text.ts` / `src/parser/markdown-parser.ts` / `tests/parser-syntax-warnings.test.ts` / `reports/m25.9-parser-syntax-warnings-split-2026-05-30.zh.md` | 按非官网优化报告推进 M25-D：从 `markdown-parser.ts` 抽出非持久 syntax warning collector，并把 task marker、tag detection、text normalization 收敛为 `markdown-text.ts`；保留 `markdown-parser` 的 `collectMarkdownSyntaxWarnings` re-export；warning code/message、SourceIndexer diagnostics、parser output、atom id、object identity、link role、tag extraction、`PARSER_VERSION` 与 `INDEX_SCHEMA_VERSION` 不变；plugin source ahead，下一次 artifact refresh 需 bump rc20 |
| M25.10 Parser Display Links Split | `src/parser/display-links.ts` / `src/parser/markdown-parser.ts` / `tests/parser-display-links.test.ts` / `reports/m25.10-parser-display-links-split-2026-05-30.zh.md` | 按非官网优化报告推进 M25-D：从 `markdown-parser.ts` 抽出 source label/display raw、display text、wiki link parts、object link inheritance、displayParts、link extraction 与 tag extraction helper；保持 parser output、atom id、object identity、displayText、displayParts、link role、tag extraction、`PARSER_VERSION` 与 `INDEX_SCHEMA_VERSION` 不变；plugin source ahead，下一次 artifact refresh 需 bump rc20 |
| M25.11 Prism Builder State Split | `src/plugin/prism-builder-state.ts` / `src/plugin/prism-builder-modal.ts` / `tests/prism-builder-state.test.ts` / `tests/prism-builder-ui.test.ts` / `reports/m25.11-prism-builder-state-split-2026-05-30.zh.md` | 按非官网优化报告推进 M25-E：从 `PrismBuilderModal` 抽出默认参数、初始状态、app/user preset merge、source label、dirty=false reset、用户预设创建与删除 fallback helper；保持 Prism Builder DOM、live preview、scroll restore、existing block edit、用户预设 origin 与 PrismSpec schema 不变；plugin source ahead，下一次 artifact refresh 需 bump rc20 |
| M25.12 Prism Builder Preview Controller Split | `src/plugin/prism-builder-preview-controller.ts` / `src/plugin/prism-builder-modal.ts` / `tests/prism-builder-preview-controller.test.ts` / `tests/prism-builder-ui.test.ts` / `reports/m25.12-prism-builder-preview-controller-split-2026-05-30.zh.md` | 按非官网优化报告推进 M25-E：从 `PrismBuilderModal` 抽出 preview debounce timer 与 generation stale guard；保持 `executePrism()`、preview source serialization、field/facet catalog update、renderPreviewSemantics、renderFacetOptions、renderPrismResult 与错误显示语义不变；plugin source ahead，下一次 artifact refresh 需 bump rc20 |

说明：

- `1.3.0-rc.19` 是当前 Runtime Projection Maintenance Split runtime 线，不是 `v1.0.0 final`；rc18 继续作为 Runtime Startup Reconciliation Split 基线保留，rc17 继续作为 Runtime Diagnostics Assembly Split 基线保留，rc16 继续作为 IndexedDB Batch Write Hardening 基线保留，rc15 继续作为 Parser Diagnostics and Bundle Hardening 基线保留，rc14 继续作为 Architecture Assessment Hardening 基线保留，rc13 继续作为 Product Readiness 验收基线保留，rc11 继续作为 M22.39 payload/rebuild 签发基线保留。
- `v1.0.0 final` 只能由独立 final 证据线人工签发，不能由当前 RC 线自动推断。
- M19 主要是 guardrail、tooling、测试和内部拆分；没有刷新同版本 beta.8 artifact。
- M20 通过明确 release decision 把 M19 后源码交付为 `1.3.0-beta.9` 可安装 beta artifact。
- beta.10 线用于交付模板插入工作流滚动保持修复，parser/index schema 不变。
- RC0 线用于收口版本纪律、release audit 版本门禁、安装模拟和当前证据索引，parser/index schema 不变。
- RC1 线用于把 acceptance vault 真实插件目录安装验收纳入门禁；因为 `package.json` 脚本变更进入 release artifact，所以从 RC0 bump 到 RC1。
- RC2 线用于交付 Prism Builder sticky 条、类型感知过滤、token 化标签/链接输入、对象标签范围 UX 和 `occurredAt` 当天比较；parser/index schema 不变。
- RC3 线用于交付 Prism 条件 builder、日期/数值区间、枚举多值、空值操作符和高级条件 round-trip；parser/index schema 不变。
- RC4 线用于交付 Prism Builder 语义执行链路、预览 step counts、linkRole/supertag 边界提示和语义词典；parser/index schema 不变。
- RC5 线用于交付 Prism executor sample trace 和 Builder“语义解释”面板；parser/index schema 与 Prism 持久 schema 不变。
- RC6 线用于交付 Prism、atom-query、atom-script 共享 semantic operators，并把 Query `isEmpty/isNotEmpty` 纳入同一比较语义；parser/index schema 与 Prism 持久 schema 不变。
- RC7 线用于交付对象身份诊断、Builder 链接建议元数据和 Prism trace match basis；parser/index schema 与 Prism 持久 schema 不变。
- RC8 线用于交付 Field Catalog 字段来源与样本适用性 metadata；projection payload、parser/index schema 与 Prism 持久 schema 不变。
- RC9 线用于交付 Parser Provenance trace、Builder“解析”阶段和 atom-script `occurredAt` 等值 pushdown parity；parser/index schema、projection payload 与 Prism 持久 schema 不变。
- M22.7 在 rc9 源码线上交付 semantic boundary audit tooling/test/report，不改变 runtime 行为，不刷新 release zip；当前 packaged runtime 仍为 `dist/atom-1.3.0-rc.9.zip`。
- M22.8 在 rc9 源码线上交付 Graph Query V1 RFC 与静态验收测试，不改变 runtime 行为，不刷新 release zip；Prism V1 direct-link scope 语义不变。
- M22.9 在 rc9 源码线上交付 semantic residual register 和 audit 集成，不改变 runtime 行为，不刷新 release zip；新增未登记 parser/core 业务残留会 fail。
- M22.10 在 rc9 源码线上交付 parser object definition ownership guardrail，不改变 runtime 行为，不刷新 release zip；新增未登记 parser-owned object definition 会 fail。
- M22.11 在 rc9 源码线上交付 parser protocol token ownership guardrail，不改变 runtime 行为，不刷新 release zip；新增未登记 parser-owned protocol token 会 fail。
- M22.12 在 rc9 源码线上形成语义系统全面优化评估报告，不改变 runtime 行为，不刷新 release zip；下一步建议优先推进 Field Catalog V2 metadata registry。
- M22.13 在 rc9 源码线上交付 Field Catalog V2 metadata registry 和字段 owner label；该切片改变 runtime source 的字段解释/UI metadata，但不改变 parser/index/projection/Prism 持久 schema，未刷新 release zip；签发前需要单独做 runtime version/package 决策。
- M22.14 在 rc9 源码线上交付 app-owned semantic definitions registry；该切片改变 runtime source 的 application contract metadata，但不改变 parser/index/projection/Prism 持久 schema，未刷新 release zip；签发前需要单独做 runtime version/package 决策。
- 当前语义系统深度问题报告在 rc9 源码线上补充 M22.13/M22.14 后的再审计，不改变 runtime 行为，不刷新 release zip；报告建议的 Profile/consumer trace、protocol provenance、projection maintenance registry 已分别由后续 M22.15-M22.23 推进。
- M22.15 在 rc9 源码线上交付 Consumer/Profile debug trace；该切片改变 runtime source 的 profile dataset 诊断 metadata，但不改变 parser/index/projection/Prism 持久 schema，未刷新 release zip；签发前需要单独做 runtime version/package 决策。
- M22.16 在 rc9 源码线上交付 parser semantic object registry prototype；该切片新增可选 helper 和等价测试，当时不替换 `MarkdownParserRuntime` 默认 object registry；M22.24 已接入 AtomRuntime 默认路径。两者均不改变 parser/index/projection/Prism 持久 schema，未刷新 release zip。
- 当前语义系统问题地图在 rc9 源码线上复核 M22.13-M22.16 后的剩余问题和路线，不改变 runtime 行为，不刷新 release zip；报告建议下一步优先推进 protocol token neutral provenance、Builder metadata consumption、Profile trace 产品化和 Projection/Field ownership。
- M22.17 在 rc9 源码线上交付 protocol token neutral provenance helper；该切片新增可选 helper 和测试，不替换默认 parser 路径，不改变 parser/index/projection/Prism 持久 schema，未刷新 release zip。
- M22.18 在 rc9 源码线上交付 Builder semantic metadata consumption 第一切片；该切片改变 Builder 候选 metadata/UI label，不改变 Prism executor 语义、parser/index/projection/Prism 持久 schema，未刷新 release zip。
- M22.19 在 rc9 源码线上交付 Profile debug trace protocol owner；该切片改变 profile dataset 诊断 metadata，并修正 neutral protocol directive value 边界，不改变 profile 纳入规则、Prism executor、parser 输出、index schema、projection payload 或 Prism 持久 schema，未刷新 release zip。
- M22.20 在 rc9 源码线上交付 Projection ownership field metadata；该切片改变 application contract metadata 和 Builder/Field Catalog projection 字段解释，不改变 projection payload、parser/index schema、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip。
- M22.21 在 rc9 源码线上交付 Projection registry field metadata；该切片改变 runtime projection definition metadata，不改变 projection payload、parser/index schema、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip。
- 当前语义系统优化点与问题总报告在 rc9 源码线上复核 M22.13-M22.22 后的剩余问题和路线，不改变 runtime 行为，不刷新 release zip；报告建议下一步优先推进 Builder 原生输入 V2、解释产品化、projection payload 分层和 parser app-owned registry 默认消费原型。
- M22.22 在 rc9 源码线上交付 Global projection field metadata；该切片改变 finance/living-cost contract resource metadata 与 runtime projection definition metadata，不改变 projection payload、parser/index schema、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip。
- M22.23 在 rc9 源码线上交付 App-owned projection maintenance；该切片改变 application contract metadata 与 runtime maintenance 调度实现，不改变 projection payload、parser/index schema、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip；runtime finance projection maintenance residual 已从 register 移除。
- M22.24 在 rc9 源码线上交付 Parser app-owned object registry runtime；该切片改变 AtomRuntime 默认 object registry 来源，让 runtime parser 走 application contract semantic definitions，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip；parser compatibility fallback residual 仍保留。
- M22.25 在 rc9 源码线上交付 Semantic definition conflict diagnostics；该切片改变 application contract diagnostics metadata 和 diagnostics UI 指标，不改变 parser 输出、object registry winner、index schema、projection payload、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip。
- M22.26 在 rc9 源码线上交付 Builder semantic conflict visibility；该切片改变 Builder 候选 label 和 semantic warnings，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip。
- M22.27 在 rc9 源码线上交付 Contract Explorer semantic conflict graph；该切片改变 diagnostics/Contract Explorer UI，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip。
- M22.28 在 rc9 源码线上交付 Graph Query read-only runtime；该切片新增独立 `graph-query@1` runtime 与 trusted script facade，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism V1 direct-link scope，未刷新 release zip。
- M22.29 在 rc9 源码线上交付 Parser provenance persistence decision；该切片明确 provenance 继续保持派生 trace，暂不进入 AtomRecord/IndexedDB 持久事实层，不改变 parser 输出、index schema、projection payload 或 PrismSpec 持久 schema，未刷新 release zip。
- 当前语义系统完整优化审计在 rc9 源码线上复核 M22.30 后的剩余问题和路线；该报告明确 `linked-to-supertag target=钱包` 不自动排除项目链接，下一步推荐 Builder Semantic Summary/Input V2；docs/report-only，不刷新 release zip。
- M22.30 在 rc9 源码线上交付 Graph Query app-owned relation provider；该切片改变 contract metadata、Graph Query runtime capability 和 trusted script facade，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism V1 direct-link scope，未刷新 release zip；阶段完成后源码线 M22 语义系统优化约 78% 完成，距离可签发产品化闭环约 70%。
- M22.31 在 rc9 源码线上交付 Builder Semantic Summary And Native Input V2；该切片改变 Builder UI/UX metadata presentation，不改变 Prism executor 语义、parser 输出、index schema、projection payload 或 PrismSpec 持久 schema，未刷新 release zip；阶段完成后源码线 M22 语义系统优化约 82% 完成，距离可签发产品化闭环约 73%。
- M22.32 在 rc9 源码线上交付 Profile Explanation Productization；该切片改变 profile view UI presentation，不改变 profile 纳入规则、parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip；阶段完成后源码线 M22 语义系统优化约 85% 完成，距离可签发产品化闭环约 76%。
- M22.33 在 rc9 源码线上交付 Projection Payload Split RFC；该切片只新增 RFC、静态测试和证据文档，决定当前保留 legacy flattened projection payload，并把未来 `projection-payload@2` envelope、dual-write、version/rebuild/migration 策略固定下来，不改变 projection payload 或任何持久 schema，未刷新 release zip；阶段完成后源码线 M22 语义系统优化约 88% 完成，距离可签发产品化闭环约 79%。
- M22.34 在 rc9 源码线上交付 Semantic Conflict Policy And Package Preflight；该切片改变 application contract diagnostics/preflight metadata、external app package manifest schema 和 loader 预检，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip；阶段完成后源码线 M22 语义系统优化约 91% 完成，距离可签发产品化闭环约 82%。
- M22.35 在 rc9 源码线上交付 Projection Payload Metadata Path；该切片改变 projection field metadata、Builder 字段说明和 Profile/Query 读取 adapter，不改变当前 projection payload 写入形状、index schema、`PROJECTION_VERSIONS`、PrismSpec 持久 schema 或 Prism executor 语义，未刷新 release zip；阶段完成后源码线 M22 语义系统优化约 93% 完成，距离可签发产品化闭环约 84%。
- M22.36 在 rc9 源码线上交付 Semantic Boundary Warning Polish；该切片改变 semantic boundary report 的 warning summary/grouping 展示，不改变 strict fail 规则、parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 runtime 行为，未刷新 release zip。
- M22.37 在 rc9 源码线上交付 Release Line Reconciliation；该切片不改变 runtime 行为或版本文件，只明确当前最新已签发 artifact 仍为 `dist/atom-1.3.0-rc.9.zip`，rc9 后 M22 源码线若要产品化应 bump 到 `1.3.0-rc.10` 并重跑完整 release gates；当前 bundle budget 与 semantic boundary 均为 0 fail，warning 是风险提示/兼容债，不是未通过门禁。
- M22.38 执行 release-line 决策，将 rc9 后的 M22 runtime/UI/metadata/package tooling 变化签发到 `dist/atom-1.3.0-rc.10.zip`；保留 rc9 zip 历史证据。完整门禁已闭环：unit 324/324、release package 13/13、install 19/19、acceptance 12/12、performance 独立运行 5/5、browser smoke 9/9、UI screenshot `COMPLETE`、JS parity 26/26；bundle/boundary 均为 pass with warning 且 0 fail。
- M22.39 在 rc10 签发后的源码线上交付 Projection Payload Dual-write And Rebuild；七个内置 projection namespace 写入 `projection-payload@2` envelope 与迁移期 `legacy` mirror，并分别提升 projection version。通用 `projectionFingerprint` 会在启动时 rebuild 旧 flattened cache；stable readonly API、Script、Query 与 Consumer 继续返回兼容字段视图。本切片改变 persisted projection payload，未覆盖 rc10 zip，产品化需后续新 RC signoff。源码级门禁已闭环：typecheck pass、聚焦回归 100/100、全量 unit 329/329、semantic boundary `7/10 pass, 3 warning, 0 fail`、独立 performance `5/5`（135ms）。
- M22.40 将 M22.39 变化签发为 `dist/atom-1.3.0-rc.11.zip`，并保留 rc10 artifact。门禁闭环：unit 332/332、release package 13/13、install 19/19、acceptance 12/12、performance 独立运行 5/5（137.8ms）、browser smoke 9/9、UI screenshot `COMPLETE`、JS parity 26/26；bundle/boundary 均为 pass with warning 且 0 fail。
- M22.41 在 rc11 签发后交付 evidence hardening tooling：strict screenshot audit 自动校验 diagnostics companion 的 runtime/source/app-output snapshot/V2 schema/projection version/持久变更声明；当前 rc11 companion 在新规则下仍为 `COMPLETE`。聚焦回归 `4/4`、`typecheck` pass、全量测试 `336/336` pass。本阶段定义 `legacy` mirror 删除前置证据且判定当前为 No-Go，不改变 runtime 或 release zip。
- M22.42 在 rc11 后源码线交付 Projection Payload Legacy Compatibility Proof：新增 owned-view/inspection adapter，实证七个内置 projection 的 declared fields 在无 `legacy` mirror 的 V2 row 上仍可读取；同时识别 `personSummary` 等返回中的 mirror-only 历史键，证明稳定 flattened surface 还需要显式迁移/弃用决策。聚焦 proof `8/8`、build pass、全量 `339/339`、boundary `0 fail`、bundle `0 fail`、独立 performance `5/5`（`143.1ms`）。本阶段不改变 persisted payload 或 release zip。
- M22.43 在 rc11 后源码线交付 Projection Payload Public Compatibility Migration Surface：确认未通过的不是自动化门禁或 Core 语义门禁，而是默认 public compatibility 静默切换/`legacy` mirror 删除门禁；新增 Extension API、Script、Query、Consumer 的显式 owned 读取入口。`typecheck` pass、build pass、聚焦回归 `65/65` pass、全量 `342/342` pass、boundary `0 fail`、bundle `0 fail`、独立 performance `5/5`（`136ms`）。本阶段不改变 persisted writer、projection versions、parser/index/Prism schema 或 release zip。
- M22.44 在 rc11 后源码线交付 Projection Payload Mirror-only Inventory：新增 inventory helper、机器可读 JSON 和测试，确认 mirror-only 字段集中在 object summary compatibility leak；当前 48 个 namespace/field pair 均已在其他 namespace 正式声明，`undeclared-legacy-compatibility-field` 为 0。`typecheck` pass、build pass、聚焦 inventory/evidence/RFC 回归 `15/15` pass、全量 `344/344` pass、boundary `0 fail`、bundle `0 fail`、独立 performance `5/5`（`143.8ms`）。本阶段不改变 persisted writer、projection versions、parser/index/Prism schema 或 release zip。
- M22.45 在 rc11 后源码线交付 Projection Payload Compatibility Deprecation Policy：新增 policy helper 与测试，确认当前 `semantic-boundary` 的 `3 warning` 和 `bundle-budget` 的 `1 warning` 均不是 failed gate；persisted `legacy` mirror removal 仍需要 consumer audit、runtime adapter 或弃用窗口、projection version/rebuild、fresh/upgrade/rollback 与 release signoff。`typecheck` pass、build pass、聚焦 policy/inventory/evidence/RFC 回归 `15/15` pass、全量 `348/348` pass、boundary `0 fail`、bundle `0 fail`、独立 performance `5/5`（`127.8ms`）。当前阶段不改变 persisted writer、projection versions、parser/index/Prism schema 或 release zip。
- M22.46 在 rc11 后源码线交付 Projection Payload Runtime Compatibility Adapter Coverage：新增 no-legacy runtime compatibility view、coverage helper、机器可读 JSON 和测试，确认当前 global summary 可脱离 mirror，但 object summary 仍有 48 个 field pair 需要 persisted `legacy` mirror。`typecheck` pass、build pass、聚焦 adapter/metadata/evidence/RFC 回归 `14/14` pass、全量 `351/351` pass、boundary `0 fail`、bundle `0 fail`、独立 performance `5/5`（`132.2ms`）。当前阶段不改变 persisted writer、projection versions、parser/index/Prism schema 或 release zip；状态是“证据充足，暂不继续拆阶段”，剩余项只在真实迁移或发版前处理。
- M17.7 将 Prism Builder 90 分交互打磨产品化到 rc12：固定摘要收敛、字段选择器降噪、tag/link 候选键盘闭环和链接范围短提示；不改变 Prism executor、parser 输出、index schema、projection payload 或 PrismSpec 持久 schema。

## 2. M18 当前线主证据

| 阶段 | 提交 | 证据文件 | 当前结论 |
| --- | --- | --- | --- |
| M18.1 全维度审计 | `5fe5884` | `reports/m18-current-codebase-detailed-audit-2026-05-26.zh.md` | 当前代码库可用，但需要补 browser smoke、UICore 拆分、extension schema、script trust 和证据索引 |
| M18.2 runtime 生命周期修复 | `1867fa6` | `docs/goals/M18-current-state-audit/M18.2-runtime-boundary-and-lifecycle-audit.md` | `cancelScheduledProjectionMaintenance()` 在 shutdown 中覆盖，runtime bump 到 `1.3.0-beta.8` |
| M18.3 UI budget guardrails | `c815085` | `docs/goals/M18-current-state-audit/M18.3-uicore-and-css-modularization.md` | bundle/CSS budget guard 已落地，不 bump |
| 路线报告 | `87a09c8` | `reports/m18-follow-up-improvement-roadmap-2026-05-26.zh.md` | 后续按 R1-R5 推进 |
| R1 Browser UI smoke | `7bf6012` | `reports/m18.4-browser-ui-smoke-2026-05-26.zh.md` | `npm run smoke:ui` 覆盖 Builder、Workflow、App Graph、Settings、Finance |
| R2 UICore calendar split | `56f3ea5` | `reports/m18.5-uicore-calendar-split-2026-05-26.zh.md` | 日历热力图实现移入内部模块，public `LifeOSUICore` facade 不变 |
| R3 Extension API schema | `bc18fa3` | `reports/m18.6-extension-api-schema-2026-05-26.zh.md` | Extension API stability docs 与 app package schema 已落地 |
| R4 Script trust model | `de672da` | `reports/m18.7-script-trust-model-2026-05-26.zh.md` | trusted-local 脚本边界、blocked host capabilities 和 review rule 已文档化 |
| R5 Evidence index | 当前提交 | `reports/m18.8-current-line-evidence-index-2026-05-26.zh.md` | 当前线证据集中索引，降低后续审计成本 |

## 3. M19/M20/RC 当前优化与发包线证据

| 阶段 | 提交 | 证据文件 | 当前结论 |
| --- | --- | --- | --- |
| M19 master goal | `0cad08a` | `docs/goals/M19-optimization/M19.1-post-m18-optimization-master-goal.md` | M19 一次性优化路线已定义，要求分切片提交与版本决策 |
| M19.1 baseline review | 当前提交 | `reports/m19.1-baseline-evidence-review-2026-05-26.zh.md` | beta.8 zip、bundle budget 与 current-line evidence 复核通过，不需要 release prepare 或版本 bump |
| M19.2 Builder smoke expansion | 当前提交 | `reports/m19.2-prism-builder-smoke-expansion-2026-05-26.zh.md` | Builder 主要配置控件 browser smoke 防跳顶覆盖已扩展到 9 个控件，`npm run smoke:ui` 为 8/8 pass |
| M19.3 UICore chart split | 当前提交 | `reports/m19.3-uicore-chart-split-2026-05-26.zh.md` | Chart shell/bar/doughnut/line/dual-axis 实现移入 `src/view/uicore-chart.ts`，public `LifeOSUICore` facade 不变 |
| M19.4 UICore list split | 当前提交 | `reports/m19.4-uicore-list-rank-split-2026-05-26.zh.md` | Rank/list/compass/record/bounded list primitives 移入 `src/view/uicore-list.ts`，public `LifeOSUICore` facade 不变 |
| M19.5 Performance budget guard | 当前提交 | `reports/m19.5-performance-budget-guard-2026-05-26.zh.md` | 新增 deterministic synthetic large-vault 性能预算门禁，5/5 checks pass，`npm test` 为 220/220 pass |
| M19.6 App graph boundary cleanup | 当前提交 | `reports/m19.6-app-graph-diagnostics-boundary-2026-05-26.zh.md` | App Graph model/layout/search/grouping helpers 移入 `src/apps/app-graph-model.ts`，renderer public entry 与 UI 行为不变 |
| M19.7 Extension package authoring UX | 当前提交 | `reports/m19.7-extension-package-authoring-2026-05-26.zh.md` | 新增 `npm run validate:app-package`、minimal example 和 validator tests，external loader/runtime 行为不变 |
| M19.8 Runtime lifecycle small slice | 当前提交 | `reports/m19.8-runtime-lifecycle-small-slice-2026-05-26.zh.md` | Runtime status listener/throttle/immediate-flush 逻辑移入 `src/core/runtime/RuntimeStatusNotifier.ts`，start/stop/dirty 语义不变 |
| M19.9 Beta readiness audit | 当前提交 | `reports/m19-beta-readiness-audit-2026-05-26.zh.md` | M19 全切片收口完成，最终门禁通过，保持 `1.3.0-beta.8` 且不刷新同版本 release artifact |
| M20.1 Release artifact delta audit | 当前提交 | `reports/m20.1-release-artifact-delta-audit-2026-05-26.zh.md` | 当前 `main.js` 与 beta.8 zip 内 `main.js` 不一致，beta.8 zip 不包含 M19 后全部源码构建结果 |
| M20.2 Release decision | 当前提交 | `reports/m20.2-release-decision-2026-05-26.zh.md` | 决定发下一 beta，目标版本 `1.3.0-beta.9` |
| M20.3 Version bump | 当前提交 | `reports/m20.3-version-bump-2026-05-26.zh.md` | Runtime version bump 到 `1.3.0-beta.9`，parser/index schema 不变，release zip 待 M20.4 生成 |
| M20.4 Release package prepare | 当前提交 | `reports/m20.4-release-package-prepare-2026-05-26.zh.md` | 已生成 `dist/atom-1.3.0-beta.9.zip`，bundle budget 3/3 pass，zip 内 manifest/package version 均为 beta.9 |
| M20.5 Release package static audit | 当前提交 | `reports/m20.5-release-package-static-audit-2026-05-26.zh.md` | 新增 `npm run audit:release-package`，真实 beta.9 zip 静态审计 10/10 pass |
| M20.6 Install-ready gate | 当前提交 | `reports/m20.6-install-ready-gate-2026-05-26.zh.md` | typecheck/test/build/smoke/bundle/release/perf/screenshot/export/parity/validator 全部通过 |
| M20.7 Release readiness | 当前提交 | `reports/m20-release-readiness-2026-05-26.zh.md` | M20 完成，latest packaged runtime 为 `dist/atom-1.3.0-beta.9.zip`，不是 final |
| Workflow scroll fix | 当前提交 | `src/plugin/template-insert-modal.ts` / `scripts/smoke-ui-browser.mjs` | 模板插入工作流 selection/work 滚动保存恢复，runtime bump 到 `1.3.0-beta.10` |
| RC0 Version discipline | 当前提交 | `CHANGELOG.md` / `package.json` / `manifest.json` / `src/core/version.ts` | 活动线推进到 `1.3.0-rc.0`，package/manifest/core/changelog 对齐 |
| RC0 Release audit hardening | 当前提交 | `scripts/audit-release-package.mjs` / `tests/release-package-audit.test.ts` | release audit 增加 workspace version、main bundle version、changelog entry 门禁，13/13 pass |
| RC0 Release package prepare | 当前提交 | `dist/atom-1.3.0-rc.0.zip` | `npm run release:prepare` 重新构建并生成 RC zip，main.js 内含 `1.3.0-rc.0` |
| RC0 Install simulation | 当前提交 | `scripts/audit-install-simulation.mjs` / `reports/plugin-install-simulation-1.3.0-rc.0.md` | fresh/upgrade install simulation 19/19 pass，升级路径保留 `.atom` 私有数据 |
| RC0 Gate refresh | 当前提交 | `reports/rc0-release-candidate-readiness-2026-05-26.zh.md` | typecheck/test/release/bundle/perf/install/UI smoke/export/parity/validator 收口到 RC0 |
| RC1 Acceptance vault install gate | 当前提交 | `scripts/audit-acceptance-vault-install.mjs` / `reports/plugin-acceptance-vault-install-1.3.0-rc.1.md` | RC zip 安装到真实 acceptance vault 插件目录，12/12 pass，无 zip 外残留 |
| RC1 Final readiness | 当前提交 | `reports/rc1-final-release-candidate-readiness-2026-05-26.zh.md` | RC1 作为当前 final RC 线，release/bundle/install/acceptance/perf/UI/export/parity/test 全部通过 |
| RC2 Prism Builder native filter UX | 当前提交 | `reports/rc2-prism-builder-native-filter-ux-2026-05-27.zh.md` | Builder sticky 条、类型感知过滤、token 化标签/链接、对象标签范围 UX 和 occurredAt 当天比较交付，runtime bump 到 `1.3.0-rc.2` |
| RC3 Prism condition builder | 当前提交 | `reports/m17.6-prism-condition-builder-2026-05-27.zh.md` | Prism condition builder、高级日期/数值/枚举/空值条件、Builder typed condition rows 与 round-trip 测试交付，runtime bump 到 `1.3.0-rc.3` |
| RC4 Prism semantic explainability | 当前提交 | `reports/current-semantic-system-optimization-audit-2026-05-27.zh.md` | Builder 执行链路、预览 step counts、linkRole/supertag 边界提示和语义词典交付，runtime bump 到 `1.3.0-rc.4` |
| RC5 Prism semantic trace | 当前提交 | `reports/m22.2-prism-semantic-trace-2026-05-27.zh.md` | Prism executor sample trace、Builder“语义解释”面板、scope/facet/condition trace 测试交付，runtime bump 到 `1.3.0-rc.5` |
| RC6 Shared semantic operators | 当前提交 | `reports/m22.3-shared-semantic-operators-2026-05-27.zh.md` | Prism、atom-query、atom-script 比较/排序语义迁移到共享 `semantic-operators`，Query `isEmpty/isNotEmpty` 对齐，runtime bump 到 `1.3.0-rc.6` |
| RC7 Object identity diagnostics | 当前提交 | `reports/m22.4-object-identity-diagnostics-2026-05-27.zh.md` | 对象身份冲突诊断、Builder 链接候选路径/类型/依据提示、Prism trace match basis 交付，runtime bump 到 `1.3.0-rc.7` |
| RC8 Field Catalog applicability | 当前提交 | `reports/m22.5-field-catalog-applicability-2026-05-27.zh.md` | Field Catalog 字段来源、样本适用性、Builder 字段 metadata 交付，runtime bump 到 `1.3.0-rc.8`，projection payload 不变 |
| RC9 Parser provenance trace | 当前提交 | `reports/m22.6-parser-provenance-trace-2026-05-27.zh.md` | Prism sample trace 增加 parser provenance，Builder 显示“解析”阶段，atom-script occurredAt day-equality pushdown parity 修复，runtime bump 到 `1.3.0-rc.9` |
| M22.7 Semantic boundary audit | 当前提交 | `reports/m22.7-semantic-boundary-audit-2026-05-27.zh.md` / `../reports/plugin-semantic-boundary-1.3.0-rc.9.md` | 新增 `npm run audit:semantic-boundary` 与测试，Prism Core/App 边界进入 strict gate；tooling/test 不 bump、不刷新 release zip |
| M22.8 Graph Query RFC | 当前提交 | `docs/rfcs/graph-query-v1.md` / `reports/m22.8-graph-query-rfc-2026-05-27.zh.md` | 定义 `graph-query@1` edge/direction/depth/budget/cycle/消费边界，保持 Prism V1 direct-link scope 不变；docs/test 不 bump、不刷新 release zip |
| M22.9 Semantic residual register | 当前提交 | `scripts/semantic-boundary-residuals.json` / `reports/m22.9-semantic-residual-register-2026-05-27.zh.md` | 已知 Prism provenance mirror 与 parser/core legacy residual 带 reason/migration target 登记；新增未登记 residual fail |
| M22.10 Parser object definition ownership | 当前提交 | `scripts/semantic-boundary-residuals.json` / `reports/m22.10-parser-object-definition-ownership-2026-05-27.zh.md` | `parserObjectDefinitions` 独立登记 `wallet/person/project/task` 默认对象定义；新增未登记 parser-owned object definition fail |
| M22.11 Parser protocol token ownership | 当前提交 | `scripts/semantic-boundary-residuals.json` / `reports/m22.11-parser-protocol-token-ownership-2026-05-27.zh.md` | `parserProtocolTokens` 独立登记 `#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款`；audit 7/10 pass、3 warn、0 fail，新增未登记 parser-owned protocol token fail |
| M22.12 Semantic system comprehensive optimization report | 当前提交 | `reports/m22.12-semantic-system-comprehensive-optimization-2026-05-27.zh.md` | 汇总当前语义系统架构、核心边界、UI、性能、完成度、扩展性、问题清单、风险矩阵和 M22.13-M22.29 路线；docs/report-only |
| M22.13 Field Catalog V2 metadata registry | 当前提交 | `src/prism/prism-field-catalog.ts` / `tests/prism-field-catalog.test.ts` / `reports/m22.13-field-catalog-metadata-registry-2026-05-27.zh.md` | Field Catalog 字段增加 namespace、owner app、applicabilityScope、stability、applicableObjectTypes；semantic boundary audit 仍 7/10 pass、3 warn、0 fail |
| M22.14 App-owned semantic definitions registry | 当前提交 | `src/contracts/application-contracts.ts` / `tests/application-contracts.test.ts` / `reports/m22.14-app-owned-semantic-definitions-2026-05-27.zh.md` | Application contracts 增加 semanticDefinitions inventory，声明 `wallet/person/project/task` object definitions 与 `#记账/BILL/LIFE/MULTI/REPAY/SOURCE` owner metadata |
| M22.15 Consumer/Profile debug trace | 当前提交 | `src/consumer/consumer-utils.ts` / `src/consumer/wallet-consumer.ts` / `tests/consumer-debug-trace.test.ts` / `reports/m22.15-consumer-profile-debug-trace-2026-05-27.zh.md` | Profile dataset 增加非持久 debugTrace，解释对象解析、direct-link 纳入、projection/live source、facets 和 extensions；同一账单可被项目与钱包 profile 分别解释纳入 |
| M22.16 Parser semantic object registry prototype | 当前提交 | `src/parser/semantic-object-registry.ts` / `tests/parser-semantic-object-registry.test.ts` / `reports/m22.16-parser-semantic-object-registry-prototype-2026-05-27.zh.md` | App-owned semantic object definitions 生成与 `createDefaultObjectRegistry()` 等价的 `ObjectTypeRegistry`；M22.24 已把该 registry 接入 AtomRuntime 默认路径 |
| Current semantic problem map and roadmap | 当前提交 | `reports/current-semantic-system-problem-map-and-optimization-roadmap-2026-05-27.zh.md` | 汇总当前语义系统问题地图、优化点、linkRole/objectType 边界、Builder 原生输入差距、protocol token/Projection ownership 路线；docs/report-only |
| M22.17 Protocol token neutral provenance | 当前提交 | `src/parser/protocol-token-provenance.ts` / `tests/parser-protocol-token-provenance.test.ts` / `reports/m22.17-protocol-token-neutral-provenance-2026-05-27.zh.md` | 从 app-owned protocol token metadata 动态抽取中立 occurrence/provenance；默认 parser 输出不变 |
| M22.18 Builder semantic metadata consumption | 当前提交 | `src/plugin/prism-builder-modal.ts` / `tests/prism-builder-ui.test.ts` / `reports/m22.18-builder-semantic-metadata-consumption-2026-05-27.zh.md` | Builder 标签候选合并 app-owned protocol tag owner，对象范围候选合并 app-owned object definition owner；Prism executor 语义不变 |
| M22.19 Profile debug trace protocol owner | 当前提交 | `src/consumer/consumer-utils.ts` / `src/parser/protocol-token-provenance.ts` / `tests/consumer-debug-trace.test.ts` / `tests/parser-protocol-token-provenance.test.ts` / `reports/m22.19-profile-debug-trace-protocol-owner-2026-05-27.zh.md` | Profile debugTrace 逐条显示 protocol token owner，并修正 inline directive/link-role value 边界；profile 纳入规则与 Prism executor 语义不变 |
| M22.20 Projection ownership field metadata | 当前提交 | `src/contracts/application-contracts.ts` / `src/apps/app-contract-helpers.ts` / `src/apps/collections/finance/wallet/contract.ts` / `src/apps/project/contract.ts` / `src/plugin/prism-builder-modal.ts` / `src/prism/prism-field-catalog.ts` / `tests/application-contracts.test.ts` / `tests/prism-field-catalog.test.ts` / `tests/prism-builder-ui.test.ts` / `reports/m22.20-projection-ownership-field-metadata-2026-05-27.zh.md` | Application contracts 声明 wallet/project projection-facing 字段 owner；Builder 从 contract inventory 生成 projection metadata 并注入 Field Catalog，payload 不变 |
| M22.21 Projection registry field metadata | 当前提交 | `src/projection/projection-engine.ts` / `src/projection/builtin-projections.ts` / `src/projection/projection-field-metadata.ts` / `src/apps/collections/finance/wallet/domain/wallet-projection-fields.ts` / `src/apps/project/domain/project-projection-fields.ts` / `tests/projection-engine.test.ts` / `tests/application-contracts.test.ts` / `reports/m22.21-projection-registry-field-metadata-2026-05-27.zh.md` | Projection registry runtime fields metadata 与 app-owned projection field constants 对齐；projection payload、version 与 Prism executor 语义不变 |
| Current semantic optimization review | 当前提交 | `reports/current-semantic-system-optimization-review-2026-05-27.zh.md` | 汇总当前语义系统优化点、P0/P1/P2 问题、linkRole/objectType 边界、Builder 原生输入缺口、projection payload 分层与 Phase A-F 路线；docs/report-only |
| M22.22 Global projection field metadata | 当前提交 | `src/apps/collections/finance/finance/domain/finance-projection-fields.ts` / `src/apps/collections/finance/living-cost/domain/living-cost-projection-fields.ts` / `src/apps/collections/finance/finance/contract.ts` / `src/apps/collections/finance/living-cost/contract.ts` / `src/projection/builtin-projections.ts` / `tests/projection-engine.test.ts` / `tests/application-contracts.test.ts` / `reports/m22.22-global-projection-field-metadata-2026-05-27.zh.md` | financeDailySummary、financeCategorySummary、livingCostSummary 字段 metadata 与 runtime registry 对齐；projection payload、version 与 Prism executor 语义不变 |
| M22.23 App-owned projection maintenance | 当前提交 | `src/contracts/application-contracts.ts` / `src/apps/app-contract-helpers.ts` / `src/apps/collections/finance/finance/contract.ts` / `src/core/AtomRuntime.ts` / `scripts/semantic-boundary-residuals.json` / `tests/application-contracts.test.ts` / `tests/contract-hot-swap.test.ts` / `tests/semantic-boundary.test.ts` / `reports/m22.23-app-owned-projection-maintenance-2026-05-27.zh.md` | finance dependency compaction task 由 finance app contract 声明，AtomRuntime 只调度通用 projection maintenance；runtime finance residual 移除 |
| M22.24 Parser app-owned object registry runtime | 当前提交 | `src/core/AtomRuntime.ts` / `src/parser/semantic-object-registry.ts` / `tests/parser-semantic-object-registry.test.ts` / `reports/m22.24-parser-app-owned-object-registry-runtime-2026-05-27.zh.md` | AtomRuntime 默认 parser object registry 由 application contract semantic definitions 生成；parser compatibility fallback 和 parser 输出保持不变 |
| M22.25 Semantic definition conflict diagnostics | 当前提交 | `src/contracts/application-contracts.ts` / `src/view/views/diagnostics.ts` / `tests/application-contracts.test.ts` / `reports/m22.25-semantic-definition-conflict-diagnostics-2026-05-27.zh.md` | Application Contract diagnostics 报告 semantic definition owner 冲突；default contracts 0 conflict，冲突第三方 fixture 覆盖 objectType/supertag/protocol token/protocol alias |
| M22.26 Builder semantic conflict visibility | 当前提交 | `src/plugin/prism-builder-modal.ts` / `tests/prism-builder-ui.test.ts` / `reports/m22.26-builder-semantic-conflict-visibility-2026-05-27.zh.md` | Builder 协议标签候选、对象范围候选和当前条件 warning 显示 semantic conflict owner marker；只做解释，不改变 Prism executor |
| M22.27 Contract Explorer semantic conflict graph | 当前提交 | `src/view/views/diagnostics.ts` / `styles.css` / `tests/contract-explorer-ui.test.ts` / `reports/m22.27-contract-explorer-semantic-conflict-graph-2026-05-27.zh.md` | Contract Explorer 图谱显示 semantic conflict chip、owner 冲突边和 diagnostics conflict list；只做 diagnostics UI |
| M22.28 Graph Query read-only runtime | 当前提交 | `src/graph/graph-query.ts` / `src/script/script-context.ts` / `tests/graph-query-runtime.test.ts` / `tests/script-runner.test.ts` / `reports/m22.28-graph-query-read-only-runtime-2026-05-27.zh.md` | 独立 graph-query runtime 支持 atom-object/source-evidence edge、direction、budget、cycle 与 path trace；trusted script 通过 `query.graph()` 消费，Prism V1 scope 不变 |
| M22.29 Parser provenance persistence decision | 当前提交 | `tests/parser-provenance-persistence-decision.test.ts` / `reports/m22.29-parser-provenance-persistence-decision-2026-05-27.zh.md` | Parser provenance 暂不持久化，继续作为 Prism/Profile/helper 的派生 trace；AtomRecord、parser/index schema 与 release artifact 不变 |
| Current semantic full optimization audit | 当前提交 | `reports/current-semantic-system-full-optimization-audit-2026-05-27.zh.md` | 复核 M22.29 后当前语义系统问题、优化点、路线图和不建议误修项；docs/report-only，不改变 runtime 行为 |
| M22.30 Graph Query app-owned relation provider | 当前提交 | `src/contracts/application-contracts.ts` / `src/graph/graph-query.ts` / `src/script/script-context.ts` / `src/plugin/code-block-processors.ts` / `tests/graph-query-runtime.test.ts` / `tests/script-runner.test.ts` / `tests/application-contracts.test.ts` / `reports/m22.30-graph-query-app-owned-relation-provider-2026-05-27.zh.md` | Contract relation declarations 进入 registry inventory，Graph Query 生成 `app-owned-relation` edge 并返回 owner trace，trusted script facade 消费 runtime relations；Prism V1 direct-link scope 不变 |
| M22.31 Builder semantic summary and native input V2 | 当前提交 | `src/plugin/prism-builder-modal.ts` / `styles.css` / `tests/prism-builder-ui.test.ts` / `reports/m22.31-builder-semantic-summary-native-input-v2-2026-05-27.zh.md` | Builder 固定当前条件摘要，分层展示范围/面/字段/输出，并为 tag/link token 输入增加候选按钮；Prism executor 与持久 schema 不变 |
| M22.32 Profile explanation productization | 当前提交 | `src/view/views/shared.ts` / `src/view/views/object-profile.ts` / `src/apps/project/views/project-profile.ts` / `src/apps/person/views/person-profile.ts` / `src/apps/task/views/task-profile.ts` / `src/apps/collections/finance/wallet/views/wallet-profile.ts` / `tests/profile-explanation-ui.test.ts` / `reports/m22.32-profile-explanation-productization-2026-05-27.zh.md` | Profile 页面默认显示用户级画像解释，消费已有 debugTrace 的对象解析、纳入范围、protocol owner 和样本原因；profile 纳入规则不变 |

## 4. R1-R5 交付物索引

| 类型 | 文件 |
| --- | --- |
| 后续路线 | `reports/m18-follow-up-improvement-roadmap-2026-05-26.zh.md` |
| Browser smoke 脚本 | `scripts/smoke-ui-browser.mjs` |
| Browser smoke fixture | `scripts/fixtures/prism-ui-evidence.html` |
| Browser smoke 静态测试 | `tests/ui-browser-smoke.test.ts` |
| Browser smoke 报告 | `reports/plugin-ui-browser-smoke-2026-05-26.md` / `reports/plugin-ui-browser-smoke-2026-05-26.json` |
| UICore calendar 内部模块 | `src/view/uicore-calendar.ts` |
| UICore public facade | `src/view/uicore.ts` |
| UICore split 静态测试 | `tests/uicore-source-split.test.ts` |
| UI/CSS ownership | `docs/ui-css-ownership.md` |
| Extension API 文档 | `docs/extension-api.md` |
| App package JSON Schema | `schemas/atom-app-package.schema.json` |
| Extension API schema 测试 | `tests/extension-api-schema.test.ts` |
| Script trust model 文档 | `docs/script-trust-model.md` |
| Script trust model 静态测试 | `tests/script-trust-model.test.ts` |
| Script runner blocked capability 测试 | `tests/script-runner.test.ts` |
| Current line evidence index | `reports/current-line-evidence-index-2026-05-26.zh.md` |
| Release package audit 脚本 | `scripts/audit-release-package.mjs` |
| Release package audit 测试 | `tests/release-package-audit.test.ts` |

## 5. 当前推荐验证门禁

日常变更至少运行：

| 命令 | 目的 |
| --- | --- |
| `npm run typecheck` | TypeScript 类型边界 |
| `npm run check:unused` | strict-unused 回归门禁，防止 view/shared destructuring 和 dead import 回潮 |
| `npm run check:worktree-hygiene` | 已跟踪文件与 ignore 策略 hygiene，防止 cache/build/coverage/log/root zip 进入版本库 |
| `npm test` | 全量 Node test suite |
| `npm run smoke:ui` | browser-level 高风险 UI 交互防回归 |
| `npm run audit:bundle-budget` | runtime bundle、stylesheet、release zip 预算 |
| `npm run audit:release-package` | release zip 必需文件、版本一致、打包 main 版本、changelog 和开发材料排除 |
| `npm run audit:install-simulation` | fresh/upgrade install simulation 与插件私有数据保留 |
| `npm run audit:acceptance-install` | RC zip 到真实 acceptance vault 插件目录的安装验收 |
| `npm run audit:real-vault-acceptance` | M23 近真实 vault 钱包/项目/Prism/date/token/object identity 端到端验收 |
| `npm run audit:perf-budget` | parse/index、projection、consumer、Prism、UICore render 性能预算 |
| `npm run audit:semantic-boundary` | Prism Core/App 语义边界、parser protocol 文档、projection/contract version coverage 与 app-owned preset 边界 |
| `npm run audit:ui-screenshots -- --strict` | UI screenshot/parity strict audit |
| `npm run website:render-screenshots` | M24 官网脱敏样例截图生成，避免真实 vault 机构、项目、账户或金额进入官网资产 |
| `npm run website:build` | M24 官网静态站构建 |
| `npm run website:check` | M24 官网版本、页面、截图资产和无 analytics 检查 |
| `npm run website:smoke` | M24 官网 desktop/mobile browser smoke 与截图证据 |
| `node --test --import tsx tests/semantic-boundary.test.ts` | M22.7/M22.9/M22.10/M22.11 semantic boundary register、parser object definition ownership 与 parser protocol token ownership 静态验收 |
| `node --test --import tsx tests/graph-query-rfc.test.ts` | M22.8 Graph Query RFC 术语、预算、cycle、Prism direct-link 边界静态验收 |
| `node --test --import tsx tests/consumer-debug-trace.test.ts tests/parser-protocol-token-provenance.test.ts tests/application-contracts.test.ts` | M22.15/M22.17/M22.19 profile debugTrace 与 app-owned protocol provenance 静态验收 |
| `node --test --import tsx tests/application-contracts.test.ts tests/prism-field-catalog.test.ts tests/prism-builder-ui.test.ts tests/semantic-boundary.test.ts` | M22.13/M22.20 app-owned projection field metadata、Builder 注入、Field Catalog 消费与 Prism/Core 边界验收 |
| `node --test --import tsx tests/projection-engine.test.ts tests/application-contracts.test.ts` | M22.21/M22.22 projection registry fields metadata 与 app-owned projection field constants 对齐验收 |
| `node --test --import tsx tests/application-contracts.test.ts tests/contract-hot-swap.test.ts tests/semantic-boundary.test.ts` | M22.23 app-owned projection maintenance、runtime generic scheduler 与 residual register 验收 |
| `node --test --import tsx tests/parser-semantic-object-registry.test.ts tests/application-contracts.test.ts tests/semantic-boundary.test.ts` | M22.24 parser app-owned object registry runtime 默认路径与边界验收 |
| `node --test --import tsx tests/application-contracts.test.ts` | M22.25 semantic definition conflict diagnostics 验收 |
| `node --test --import tsx tests/prism-builder-ui.test.ts tests/application-contracts.test.ts` | M22.26 Builder semantic conflict visibility 验收 |
| `node --test --import tsx tests/contract-explorer-ui.test.ts tests/application-contracts.test.ts` | M22.27 Contract Explorer semantic conflict graph 验收 |
| `node --test --import tsx tests/graph-query-runtime.test.ts tests/script-runner.test.ts tests/graph-query-rfc.test.ts` | M22.28 Graph Query read-only runtime、trusted script facade 与 RFC 边界验收 |
| `node --test --import tsx tests/parser-provenance-persistence-decision.test.ts tests/parser-protocol-token-provenance.test.ts tests/current-line-evidence-index.test.ts tests/semantic-boundary.test.ts` | M22.29 Parser provenance 持久化决策、neutral provenance helper、current evidence 与边界验收 |
| `node --test --import tsx tests/graph-query-runtime.test.ts tests/script-runner.test.ts tests/application-contracts.test.ts` | M22.30 app-owned relation provider、trusted script relation injection 与 contract relation inventory 验收 |
| `node --test --import tsx tests/prism-builder-ui.test.ts` | M22.31 Builder 固定语义摘要、tag/link 原生化候选输入和移动端布局静态验收 |
| `node --test --import tsx tests/profile-explanation-ui.test.ts tests/consumer-debug-trace.test.ts` | M22.32 Profile explanation UI 与既有 debugTrace 纳入原因验收 |
| `node --test --import tsx tests/real-vault-acceptance.test.ts tests/prism-builder-ui.test.ts tests/profile-explanation-ui.test.ts tests/current-line-evidence-index.test.ts` | M23 Product Readiness：debug-only UI、advanced trace disclosure、近真实 vault 验收与 current-line evidence 一致性 |
| `node --test --import tsx tests/website-official.test.ts` | M24 Official Website：官网 root scripts、版本纪律、页面清单和真实截图资产 |

发布或证据刷新时额外运行：

| 命令 | 目的 |
| --- | --- |
| `npm run export:app` | 生成 app output 当前证据 |
| `npm run parity:check` | 生成 JS parity 当前证据 |
| `npm run validate:app-package -- examples/app-package/minimal/atom-app.json` | Extension package authoring 示例验证 |
| `npm run release:prepare` | 仅在确实要生成新 release package 时运行 |

## 6. 版本决策摘要

| 阶段 | Runtime version | Parser version | Release package | 原因 |
| --- | --- | --- | --- | --- |
| M18.2 | bump 到 `1.3.0-beta.8` | 保持 `1.0.2` | 需要 | runtime lifecycle 行为修复 |
| M18.3 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/tooling/test guardrail |
| R1 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | browser smoke、fixture、测试和报告 |
| R2 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | 内部 source split，public facade 和行为不变 |
| R3 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/schema/test-only |
| R4 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/test-only |
| R5 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/test-only evidence hygiene |
| M19.1 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/evidence review-only |
| M19.2 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | smoke test/fixture/report-only |
| M19.3 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | 内部 chart source split，public facade 和行为不变 |
| M19.4 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | 内部 list/rank/record source split，public facade 和行为不变 |
| M19.5 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | 新增性能预算 tooling/test/evidence，runtime/parser/index 语义不变 |
| M19.6 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | App Graph 内部 model/renderer 边界拆分，public render entry 和 UI 行为不变 |
| M19.7 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | app package validator/docs/examples/test-only，loader/runtime 行为不变 |
| M19.8 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | Runtime status notifier 内部 helper extraction，lifecycle 行为由 regression 覆盖且不变 |
| M19.9 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | readiness audit/docs/evidence-only；未运行 release prepare，避免同版本 artifact 混淆 |
| M20.1 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | release artifact delta audit，证明 beta.8 zip 与当前 main.js 不一致 |
| M20.2 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | release decision-only，决定发下一 beta |
| M20.3 | bump 到 `1.3.0-beta.9` | 保持 `1.0.2` | M20.4 生成 | runtime beta version bump，parser/index schema 语义不变 |
| M20.4 | 保持 `1.3.0-beta.9` | 保持 `1.0.2` | 需要 | 生成 `dist/atom-1.3.0-beta.9.zip`，bundle budget 通过 |
| M20.5 | 保持 `1.3.0-beta.9` | 保持 `1.0.2` | 保持 beta.9 zip | release package static audit tooling/test/evidence，真实 zip 10/10 pass |
| M20.6 | 保持 `1.3.0-beta.9` | 保持 `1.0.2` | 保持 beta.9 zip | install-ready gate 全部通过，性能预算单独运行 5/5 pass |
| M20.7 | 保持 `1.3.0-beta.9` | 保持 `1.0.2` | latest packaged runtime | release readiness/docs/evidence-only，M20 收口完成 |
| Workflow scroll fix | bump 到 `1.3.0-beta.10` | 保持 `1.0.2` | 需要 | 修复模板插入工作流选择后跳顶，生成 `dist/atom-1.3.0-beta.10.zip` |
| RC0 | bump 到 `1.3.0-rc.0` | 保持 `1.0.2` | 需要 | 收口版本纪律、release audit 版本门禁、安装模拟和 RC 证据；parser/index schema 语义不变 |
| RC1 | bump 到 `1.3.0-rc.1` | 保持 `1.0.2` | 需要 | `package.json` 新增 acceptance install 门禁脚本且进入 release artifact；真实 acceptance vault 插件目录安装验收通过 |
| RC2 | bump 到 `1.3.0-rc.2` | 保持 `1.0.2` | 需要 | Prism Builder sticky 条、类型感知过滤、token 化标签/链接输入和对象标签范围 UX；parser/index schema 语义不变 |
| RC3 | bump 到 `1.3.0-rc.3` | 保持 `1.0.2` | 需要 | Prism 条件 builder、日期/数值区间、枚举多值、空值操作符和 round-trip；parser/index schema 语义不变 |
| RC4 | bump 到 `1.3.0-rc.4` | 保持 `1.0.2` | 需要 | Prism Builder 语义执行链路、Preview step counts、linkRole/supertag 边界提示和语义词典；parser/index schema 语义不变 |
| RC5 | bump 到 `1.3.0-rc.5` | 保持 `1.0.2` | 需要 | Prism executor sample trace 与 Builder“语义解释”面板；parser/index schema 与 Prism 持久 schema 不变 |
| RC6 | bump 到 `1.3.0-rc.6` | 保持 `1.0.2` | 需要 | Prism、atom-query、atom-script 共享 semantic operators，Query 空值语法对齐；parser/index schema 与 Prism 持久 schema 不变 |
| RC7 | bump 到 `1.3.0-rc.7` | 保持 `1.0.2` | 需要 | 对象身份冲突 diagnostics、Builder 链接建议元数据和 Prism trace match basis；parser/index schema 与 Prism 持久 schema 不变 |
| RC8 | bump 到 `1.3.0-rc.8` | 保持 `1.0.2` | 需要 | Field Catalog 字段来源与样本适用性 metadata、Builder 字段条件 metadata；projection payload、parser/index schema 与 Prism 持久 schema 不变 |
| RC9 | bump 到 `1.3.0-rc.9` | 保持 `1.0.2` | 需要 | Parser provenance trace、Builder“解析”阶段、atom-script occurredAt day-equality pushdown parity；parser/index schema、projection payload 与 Prism 持久 schema 不变 |
| M22.7 | 保持 `1.3.0-rc.9` | 保持 `1.0.2` | 不刷新 | semantic boundary audit tooling/test/report；runtime 行为、parser 输出、index schema、projection payload、PrismSpec 持久 schema 不变 |
| M22.8 | 保持 `1.3.0-rc.9` | 保持 `1.0.2` | 不刷新 | Graph Query V1 RFC 与静态测试；runtime API、parser 输出、index schema、projection payload、PrismSpec 持久 schema 不变 |
| M22.9 | 保持 `1.3.0-rc.9` | 保持 `1.0.2` | 不刷新 | Semantic residual register 与 audit 集成；runtime API、parser 输出、index schema、projection payload、PrismSpec 持久 schema 不变 |
| M22.10 | 保持 `1.3.0-rc.9` | 保持 `1.0.2` | 不刷新 | Parser object definition ownership guardrail；runtime API、parser 输出、index schema、projection payload、PrismSpec 持久 schema 不变 |
| M22.11 | 保持 `1.3.0-rc.9` | 保持 `1.0.2` | 不刷新 | Parser protocol token ownership guardrail；runtime API、parser 输出、index schema、projection payload、PrismSpec 持久 schema 不变 |
| M22.12 | 保持 `1.3.0-rc.9` | 保持 `1.0.2` | 不刷新 | Semantic system comprehensive optimization report；docs/report-only，runtime API、parser 输出、index schema、projection payload、PrismSpec 持久 schema 不变 |
| M22.13 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Field Catalog V2 metadata registry；字段解释/UI metadata 变化，不改变 parser 输出、index schema、projection payload 或 PrismSpec 持久 schema；签发前需 runtime version/package 决策 |
| M22.14 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | App-owned semantic definitions registry；application contract metadata 变化，不改变 parser 输出、index schema、projection payload 或 PrismSpec 持久 schema；签发前需 runtime version/package 决策 |
| M22.15 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Consumer/Profile debug trace；profile dataset 诊断 metadata 变化，不改变 parser 输出、index schema、projection payload 或 PrismSpec 持久 schema；签发前需 runtime version/package 决策 |
| M22.16 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Parser semantic object registry prototype；新增可选 helper 和等价测试，当时不替换默认 parser registry；M22.24 已接 AtomRuntime 默认路径；不改变 parser 输出、index schema、projection payload 或 PrismSpec 持久 schema |
| Current semantic problem map and roadmap | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | 语义系统问题地图与优化路线报告；docs/report-only，不改变 runtime API、parser 输出、index schema、projection payload 或 PrismSpec 持久 schema |
| M22.17 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Protocol token neutral provenance；新增可选 helper 和测试，不替换默认 parser 路径，不改变 parser 输出、index schema、projection payload 或 PrismSpec 持久 schema |
| M22.18 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Builder semantic metadata consumption；候选 metadata/UI label 变化，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism executor 语义；签发前需 runtime version/package 决策 |
| M22.19 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Profile debugTrace protocol owner；诊断 metadata 与 neutral helper value 边界变化，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema、Prism executor 语义或 profile 纳入规则；签发前需 runtime version/package 决策 |
| M22.20 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Projection ownership field metadata；contract resource metadata 与 Builder/Field Catalog 字段解释变化，不改变 projection payload、parser 输出、index schema、PrismSpec 持久 schema 或 Prism executor 语义；签发前需 runtime version/package 决策 |
| M22.21 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Projection registry field metadata；runtime projection definition metadata 变化，不改变 projection payload、parser 输出、index schema、PrismSpec 持久 schema 或 Prism executor 语义；签发前需 runtime version/package 决策 |
| Current semantic optimization review | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | 语义系统优化点与问题总报告；docs/report-only，不改变 runtime API、parser 输出、index schema、projection payload 或 PrismSpec 持久 schema |
| M22.22 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Global projection field metadata；finance/living-cost contract resource metadata 与 runtime projection definition metadata 变化，不改变 projection payload、parser 输出、index schema、PrismSpec 持久 schema 或 Prism executor 语义；签发前需 runtime version/package 决策 |
| M22.23 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | App-owned projection maintenance；application contract metadata 与 runtime maintenance 调度实现变化，不改变 projection payload、parser 输出、index schema、PrismSpec 持久 schema 或 Prism executor 语义；签发前需 runtime version/package 决策 |
| M22.24 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Parser app-owned object registry runtime；AtomRuntime 默认 object registry 来源变化为 application contract semantic definitions，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism executor 语义；签发前需 runtime version/package 决策 |
| M22.25 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Semantic definition conflict diagnostics；contract diagnostics metadata 变化，不改变 parser 输出、object registry winner、index schema、projection payload 或 PrismSpec 持久 schema；签发前需 runtime version/package 决策 |
| M22.26 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Builder semantic conflict visibility；Builder candidate label/warning metadata 变化，不改变 Prism executor 或持久 schema；签发前需 runtime version/package 决策 |
| M22.27 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Contract Explorer semantic conflict graph；diagnostics UI 变化，不改变 runtime fact model 或持久 schema；签发前需 runtime version/package 决策 |
| M22.28 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Graph Query read-only runtime；新增 `graph-query@1` 只读 runtime 与 trusted script facade，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism V1 direct-link scope；签发前需 runtime version/package 决策 |
| M22.29 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Parser provenance persistence decision；provenance 继续作为派生 trace，不进入 AtomRecord/IndexedDB 持久事实层，不改变 parser 输出、index schema、projection payload 或 PrismSpec 持久 schema |
| Current semantic full optimization audit | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | docs/report-only；复核当前语义系统优化点、问题、路线和版本纪律，不改变 runtime 行为、parser 输出、index schema、projection payload 或 PrismSpec 持久 schema |
| M22.30 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Graph Query app-owned relation provider；contract metadata、Graph Query runtime capability 和 trusted script facade 变化，不改变 parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism V1 direct-link scope；签发前需 runtime version/package 决策 |
| M22.31 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Builder fixed semantic summary 与 tag/link native input V2；只改变 Builder UI，不改变 Prism executor、parser 输出、index schema、projection payload 或 PrismSpec 持久 schema；签发前需 runtime version/package 决策 |
| M22.32 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Profile explanation productization；只改变 profile view UI，不改变 profile 纳入规则、parser 输出、index schema、projection payload、PrismSpec 持久 schema 或 Prism executor 语义；签发前需 runtime version/package 决策 |
| M22.33 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Projection Payload Split RFC；docs/test-only，不改变 projection payload 或任何持久 schema |
| M22.34 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Semantic conflict policy/package preflight；external package schema/loader preflight 和 diagnostics metadata 变化，不改变 parser 输出或持久 schema；签发前需 runtime version/package 决策 |
| M22.35 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Projection payload metadata path；field metadata 和 Profile/Query adapter 变化，不改变当前 persisted payload 或 projection versions；签发前需 runtime version/package 决策 |
| M22.36 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Semantic boundary warning polish；tooling/report 展示变化，不改变 runtime 行为或 strict fail 规则 |
| M22.37 | 保持 `1.3.0-rc.9` 源码线 | 保持 `1.0.2` | 不刷新 | Release line reconciliation；决定当前源码线若产品化应进入 `1.3.0-rc.10`，本阶段不 bump、不打包、不覆盖 rc9 zip |
| M22.38 | bump 到 `1.3.0-rc.10` | 保持 `1.0.2` | 需要 | RC10 signoff package；将 M22.13-M22.37 产品化源码变化纳入新 artifact，保留 rc9 zip，并执行完整 release/acceptance/UI/parity 门禁 |
| M22.39 | rc10 签发后的源码续线；新 artifact 待决策 | 保持 `1.0.2` | 后续需新 RC | Projection payload V2 dual-write 与 startup rebuild；提升七个 `PROJECTION_VERSIONS`，不改变 parser/index/Prism schema，不覆盖 rc10 zip |
| M22.40 | bump 到 `1.3.0-rc.11` | 保持 `1.0.2` | 需要 | RC11 projection payload signoff；将 M22.39 V2/rebuild 变化纳入新 artifact，保留 rc10 zip，并执行完整 release 门禁 |
| M22.41 | 保持 `1.3.0-rc.11` | 保持 `1.0.2` | 不刷新 | Projection payload evidence hardening；审计脚本/测试/报告校验 companion 内容一致性并定义 legacy 退出门槛，不改变 runtime 或持久 schema |
| M22.42 | 保持 `1.3.0-rc.11` 源码续线 | 保持 `1.0.2` | 不刷新 | Projection payload legacy compatibility proof；增加 owner-path inspection/adapter 和 proof tests，不改变 persisted writer 或稳定 public compatibility contract |
| M22.43 | 保持 `1.3.0-rc.11` 源码续线 | 保持 `1.0.2` | 不刷新 | Projection payload public compatibility migration surface；新增显式 owned 读取入口，默认 public compatibility 不变，不删除 mirror |
| M22.44 | 保持 `1.3.0-rc.11` 源码续线 | 保持 `1.0.2` | 不刷新 | Projection payload mirror-only inventory；机器可读盘点 compatibility leak 字段，不改变 persisted writer 或默认 compatibility surface |
| M22.45 | 保持 `1.3.0-rc.11` 源码续线 | 保持 `1.0.2` | 不刷新 | Projection payload compatibility deprecation policy；固化 warning/fail 口径和 mirror removal readiness，不改变 persisted writer 或默认 compatibility surface |
| M22.46 | 保持 `1.3.0-rc.11` 源码续线 | 保持 `1.0.2` | 不刷新 | Projection payload runtime compatibility adapter coverage；验证 no-legacy adapter 覆盖缺口，不改变 persisted writer 或默认 compatibility surface |
| M17.7 | bump 到 `1.3.0-rc.12` | 保持 `1.0.2` | 需要 | Prism Builder 90 分交互打磨；只改变 Builder UI/UX、field catalog 排序和 smoke fixture，parser/index/projection/Prism schema 不变 |
| M23.1 | bump 到 `1.3.0-rc.13` | 保持 `1.0.2` | 需要 | Product readiness：profile explanation debug-only、Builder sample trace 高级排查、近真实 vault acceptance gate、release/evidence 纪律；parser/index/projection/Prism schema 不变 |
| M24.1 | 保持 `1.3.0-rc.13`；官网为 `site@0.1.0` | 保持 `1.0.2` | 不刷新插件 zip | Official website prototype：新增 `website/` 静态站、官网 build/check/smoke、截图资产和报告；docs/site/test/report，不改变插件 runtime |
| M24.0 | 保持 `1.3.0-rc.13`；官网为 `site@0.2.0` | 保持 `1.0.2` | 不刷新插件 zip | Official website 重制：atom story、通俗/技术架构、三条学习路径、Trust Dashboard、脱敏样例截图、warning/rollback/final readiness 口径和 122/122 website smoke；只改 docs/site/test/report/website assets，不改变插件 runtime |
| M24.2 | bump 到 `1.3.0-rc.14` | 保持 `1.0.2` | 需要 | Architecture assessment hardening：DirtySourceTracker 批量选择尊重 `maxFiles`、CachedIndexStore 返回深 clone 的 plain-object payload、docs drift 收口；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M24.3 | bump 到 `1.3.0-rc.15` | 保持 `1.0.2` | 需要 | Parser diagnostics and bundle hardening：新增非持久 parser syntax warning、SourceIndexer 暴露 warning、diagnostics/app graph 去重瘦身、bundle budget 3/3 pass；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M24.4 | bump 到 `1.3.0-rc.16` | 保持 `1.0.2` | 需要 | IndexedDB batch write hardening：同一 batch 内同源 file index 写入合并为最后一次写入 wins，并补 IndexedDB replace/replace、replace/delete 覆盖；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M24.5 | bump 到 `1.3.0-rc.17` | 保持 `1.0.2` | 需要 | Runtime diagnostics assembly split：从 `AtomRuntime` 拆出 diagnostics 组装模块，并补 queue/app diagnostics/snapshot/telemetry/trace 组合测试；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M24.6 | bump 到 `1.3.0-rc.18` | 保持 `1.0.2` | 需要 | Runtime startup reconciliation split：从 `AtomRuntime` 拆出启动重建判定纯函数，并补空库、meta drift、source record drift、增量恢复路径测试；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M24.7 | bump 到 `1.3.0-rc.19` | 保持 `1.0.2` | 需要 | Runtime projection maintenance split：从 `AtomRuntime` 拆出 app-owned projection maintenance 执行 helper，并补 current/stale task、namespace rebuild、meta、telemetry、trace、invalidation 覆盖；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.1 | 保持 `1.3.0-rc.19` | 保持 `1.0.2` | 不刷新 | Non-Website Hygiene Guardrails：新增 `check:unused` 和 `check:worktree-hygiene`，补脚本测试和执行报告；只改 tooling/test/report，不改变插件 runtime、parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.2 | 已签发 artifact 保持 `1.3.0-rc.19`；runtime source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 runtime artifact refresh bump 到 `1.3.0-rc.20` | Runtime Snapshot Diagnostics Helper：复用 runtime-not-started snapshot diagnostics helper，消除未接入 dead code 和重复对象构造；行为保持不变，不改变 parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.3 | 已签发 artifact 保持 `1.3.0-rc.19`；runtime source 仍为 M25.2 ahead | 保持 `1.0.2` | 不刷新 | Dependency Intent：文档化 `chartjs-plugin-annotation` 的 intentional dev dependency 决策和 bundle gate，不改变 package dependency、runtime source、parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.4 | 已签发 artifact 保持 `1.3.0-rc.19`；runtime source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 runtime artifact refresh bump 到 `1.3.0-rc.20` | Runtime Telemetry Keys：集中 telemetry key 与 typed helper，保持所有既有 telemetry key 字符串不变；不改变 parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.5 | 已签发 artifact 保持 `1.3.0-rc.19`；runtime source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 runtime artifact refresh bump 到 `1.3.0-rc.20` | Runtime Dirty Flush Split：抽出 selected/queued dirty flush 执行 helper，保持 dirty reason、telemetry key、cache invalidation reason、snapshot write reason 和 `DirtySourceTracker` 状态语义不变；不改变 parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.6 | 已签发 artifact 保持 `1.3.0-rc.19`；runtime source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 runtime artifact refresh bump 到 `1.3.0-rc.20` | Runtime Snapshot Recovery Split：抽出 startup snapshot recovery 执行 helper，保持 background skip、db-empty manifest recovery、startup dirty reason、delete recovery、telemetry key 和 trace event 语义不变；不改变 parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.7 | 已签发 artifact 保持 `1.3.0-rc.19`；plugin source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 plugin artifact refresh bump 到 `1.3.0-rc.20` | Parser Frontmatter Split：抽出 frontmatter parse helper 并保持 `markdown-parser` re-export，plain/malformed/scalar/list/array/comma 解析语义不变；不改变 parser 输出、atom id、object identity、link role、tag extraction、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.8 | 已签发 artifact 保持 `1.3.0-rc.19`；plugin source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 plugin artifact refresh bump 到 `1.3.0-rc.20` | Parser Value Lines Split：抽出数值/协议行 helper 并保持 `markdown-parser` 的 `stripProtocolText` re-export，value-line classification、protocol-only classification、bill/event value parsing、inline currency signal 与 malformed numeric hint 语义不变；不改变 parser 输出、atom id、object identity、link role、tag extraction、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.9 | 已签发 artifact 保持 `1.3.0-rc.19`；plugin source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 plugin artifact refresh bump 到 `1.3.0-rc.20` | Parser Syntax Warnings Split：抽出非持久 warning collector 并保持 `markdown-parser` 的 `collectMarkdownSyntaxWarnings` re-export，warning code/message、SourceIndexer diagnostics 与 parser 输出语义不变；不改变 atom id、object identity、link role、tag extraction、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.10 | 已签发 artifact 保持 `1.3.0-rc.19`；plugin source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 plugin artifact refresh bump 到 `1.3.0-rc.20` | Parser Display Links Split：抽出 display/link/tag helper，display text、displayParts、source link、inherited wallet fallback、object link inheritance 与 tag extraction 语义不变；不改变 parser 输出、atom id、object identity、link role、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.11 | 已签发 artifact 保持 `1.3.0-rc.19`；plugin source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 plugin artifact refresh bump 到 `1.3.0-rc.20` | Prism Builder State Split：抽出 builder state helper，默认参数、初始状态、预设合并、用户预设 origin、source label 与 dirty reset 语义不变；不改变 parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema |
| M25.12 | 已签发 artifact 保持 `1.3.0-rc.19`；plugin source 进入 rc20 候选 | 保持 `1.0.2` | 本提交不刷新；下一次 plugin artifact refresh bump 到 `1.3.0-rc.20` | Prism Builder Preview Controller Split：抽出 debounce timer 与 generation stale guard，live preview 查询、Markdown source、field/facet catalog 更新、render flow 与 error display 语义不变；不改变 parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema |

Parser bump 规则：

- 只有 parser 输出、atom id、index schema 或可重建事实语义改变时，才评估 `PARSER_VERSION` bump。
- M22.38 签发出的 RC10 没有改变 Markdown 解析输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema。
- M22.39 源码续线改变可重建的 projection persisted payload，因此已提升 `PROJECTION_VERSIONS` 并补 startup rebuild；仍不需要提升 `PARSER_VERSION` 或 `INDEX_SCHEMA_VERSION`。
- M22.40 仅签发该已版本化的 projection payload 变化；runtime bump 到 rc11，不额外改变 parser/index/Prism schema。
- M22.41 仅收紧 companion 证据门禁并记录 legacy 退出条件；不修改已签发 runtime、projection payload 或 parser/index/Prism schema。
- M22.42 仅证明 declared fields 可脱离 mirror 读取并记录 public compatibility blocker；不删除 mirror、不改变 persisted payload 或 parser/index/Prism schema。
- M22.43 仅新增显式 owned 读取 surface 并重新分类 No-Go 门禁；默认 compatibility surface、persisted writer、projection versions、parser/index/Prism schema 均不变。
- M22.44 仅新增 mirror-only inventory helper/test/report/json；不改变 default compatibility surface、persisted writer、projection versions、parser/index/Prism schema。
- M22.45 仅新增 compatibility policy helper/test/report；不改变 default compatibility surface、persisted writer、projection versions、parser/index/Prism schema。
- M22.46 仅新增 no-legacy runtime adapter helper、coverage helper/test/report/json；不改变 default compatibility surface、persisted writer、projection versions、parser/index/Prism schema。
- M17.7 仅改变 Prism Builder UI/UX、字段展示排序、smoke fixture 和版本线；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema。
- M23.1 仅改变 UI 默认可见性、Builder trace 入口文案、验收 tooling/docs/evidence 和版本线；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema。
- M24.1 仅新增官网 docs/site source、root website scripts、官网测试和报告；不改变插件 runtime、parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此不刷新插件 zip。
- M24.0 仅重制官网 docs/site source、脱敏样例截图、website renderer/check/smoke、官网测试和报告；不改变插件 runtime、parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此不刷新插件 zip。
- M24.2 改变 runtime hardening 代码和用户/开发文档，因此 bump 插件 runtime 到 rc14；但不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema。
- M25.1 仅新增非官网 hygiene tooling、npm scripts、测试和报告；不改变插件 runtime、parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此保持 rc19 且不刷新插件 zip。
- M25.2 改变 runtime source 但只复用现有 runtime-not-started diagnostics 语义；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema。本提交不刷新 rc19 artifact；下一次 runtime artifact refresh 必须 bump 到 rc20 并跑 release gates。
- M25.3 仅新增 dependency intent maintenance docs/test/report；不改变 package dependency、runtime source、parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此保持 rc19 且不刷新插件 zip。
- M25.4 改变 runtime source 但只集中 telemetry key 常量与写入 helper，所有既有 telemetry key 字符串保持不变；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema。本提交不刷新 rc19 artifact；下一次 runtime artifact refresh 必须 bump 到 rc20 并跑 release gates。
- M25.5 改变 runtime source 但只拆出 dirty flush 编排 helper，dirty reason、telemetry key、cache invalidation reason、snapshot write reason 和 `DirtySourceTracker` 状态语义保持不变；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema。本提交不刷新 rc19 artifact；下一次 runtime artifact refresh 必须 bump 到 rc20 并跑 release gates。
- M25.6 改变 runtime source 但只拆出 startup snapshot recovery 执行 helper，background skip、db-empty manifest recovery、startup dirty reason、delete recovery、telemetry key 和 trace event 语义保持不变；不改变 parser 输出、atom identity、index schema、projection persisted payload 或 PrismSpec 持久 schema。本提交不刷新 rc19 artifact；下一次 runtime artifact refresh 必须 bump 到 rc20 并跑 release gates。
- M25.7 改变 parser source 但只拆出 frontmatter parse helper 并保留 `markdown-parser` re-export；plain markdown、malformed frontmatter fallback、scalar/list/array/comma coercion 语义保持不变；不改变 parser 输出、atom identity、link role、tag extraction、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此不 bump `PARSER_VERSION`。本提交不刷新 rc19 artifact；下一次 plugin artifact refresh 必须 bump 到 rc20 并跑 release gates。
- M25.8 改变 parser source 但只拆出 value-line/protocol-line helper 并保留 `markdown-parser` 的 `stripProtocolText` re-export；数值子行判定、协议行判定、bill/event value parsing、inline currency signal 与 malformed numeric hint 语义保持不变；不改变 parser 输出、atom identity、link role、tag extraction、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此不 bump `PARSER_VERSION`。本提交不刷新 rc19 artifact；下一次 plugin artifact refresh 必须 bump 到 rc20 并跑 release gates。
- M25.9 改变 parser source 但只拆出非持久 syntax warning collector 并保留 `markdown-parser` 的 `collectMarkdownSyntaxWarnings` re-export；warning code/message、SourceIndexer diagnostics 与 parser 输出语义保持不变；不改变 atom identity、link role、tag extraction、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此不 bump `PARSER_VERSION`。本提交不刷新 rc19 artifact；下一次 plugin artifact refresh 必须 bump 到 rc20 并跑 release gates。
- M25.10 改变 parser source 但只拆出 display/link/tag helper；source label fallback、displaySourceText、displayParts、cleanText、source link、inherited wallet fallback、object link inheritance 与 tag extraction 语义保持不变；不改变 parser 输出、atom identity、link role、tag extraction、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此不 bump `PARSER_VERSION`。本提交不刷新 rc19 artifact；下一次 plugin artifact refresh 必须 bump 到 rc20 并跑 release gates。
- M25.11 改变 plugin UI source 但只拆出 Prism Builder 状态 helper；默认参数、当前视图初始化、app/user preset merge、source label、dirty reset、用户预设 origin、删除 fallback 和 DOM 渲染/preview/scroll 行为保持不变；不改变 parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此不 bump `PARSER_VERSION`。本提交不刷新 rc19 artifact；下一次 plugin artifact refresh 必须 bump 到 rc20 并跑 release gates。
- M25.12 改变 plugin UI source 但只拆出 Prism Builder preview controller；debounce timer、cancelScheduled 和 generation stale guard 行为保持不变，`executePrism()` 参数、preview source serialization、field/facet catalog update、render flow 和 error display 仍留在 Modal 原路径；不改变 parser 输出、index schema、projection persisted payload 或 PrismSpec 持久 schema，因此不 bump `PARSER_VERSION`。本提交不刷新 rc19 artifact；下一次 plugin artifact refresh 必须 bump 到 rc20 并跑 release gates。

## 7. 历史材料边界

以下材料是历史证据，不应被误认为当前 release candidate：

- `dist/atom-1.1.0-*`、`dist/atom-1.2.0-*`、`dist/atom-1.3.0-beta.1` 到 `dist/atom-1.3.0-rc.8`
- `../reports/*alpha*`
- `../reports/*v1.0.0-rc.1*`
- `../reports/legacy-js-*`
- `docs/goals/v1.0-master.md` 中的旧阶段记录

这些文件可用于追溯，但当前线判断应优先看本索引、M24.7 Runtime Projection Maintenance Split 报告、M24.6 Runtime Startup Reconciliation Split 报告、M24.5 Runtime Diagnostics Assembly Split 报告、M24.4 IndexedDB Batch Write Hardening 报告、M24.3 Parser Diagnostics and Bundle Hardening 报告、M24.2 Architecture Assessment Hardening 报告、M24 Official Website goal、M23 Product Readiness goal、M17.7 Prism Builder goal、M22 语义优化 goal、M22.39 payload migration 报告、M22.40 signoff 报告、M22.41 evidence hardening 报告、M22.42 compatibility proof 报告、M22.43 public compatibility migration surface 报告、M22.44 mirror-only inventory 报告、M22.45 compatibility deprecation policy 报告、M22.46 runtime compatibility adapter coverage 报告，以及 `1.3.0-rc.19` artifact 证据。

## 8. 后续维护规则

每次出现以下情况之一，应更新本索引：

- runtime version bump
- parser/index schema bump
- 新 release zip 生成
- parity、app export、screenshot audit 或 bundle budget 证据刷新
- 新增或移除当前线关键 guardrail
- 对 R1-R5 已列交付物做结构性迁移

更新时必须同步说明版本决策，避免只改代码不更新证据口径。
