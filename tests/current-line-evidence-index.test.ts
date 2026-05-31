import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../src/constants";

describe("current line evidence index", () => {
  const indexPath = "reports/current-line-evidence-index-2026-05-26.zh.md";
  const reportPath = "reports/m18.8-current-line-evidence-index-2026-05-26.zh.md";
  const index = readFileSync(indexPath, "utf8");
  const report = readFileSync(reportPath, "utf8");
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { version?: string };
  const manifest = JSON.parse(readFileSync("manifest.json", "utf8")) as { version?: string };
  const versionSource = readFileSync("src/core/version.ts", "utf8");
  const changelog = readFileSync("CHANGELOG.md", "utf8");
  const escapedVersion = packageJson.version?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") ?? "";

  it("documents the active runtime, parser, and index line", () => {
    assert.match(packageJson.version ?? "", /^1\.3\.0-(?:beta\.\d+|rc\.\d+)$/);
    assert.equal(manifest.version, packageJson.version);
    assert.match(versionSource, new RegExp(`PLUGIN_VERSION = "${escapedVersion}"`));
    assert.match(changelog, new RegExp(`## ${escapedVersion}`));
    assert.equal(PARSER_VERSION, "1.0.2");
    assert.equal(INDEX_SCHEMA_VERSION, 4);

    assert.match(index, new RegExp(`atom@${escapedVersion}`));
    assert.match(index, new RegExp(`Runtime version\\s*\\|\\s*\`${escapedVersion}\``));
    assert.match(index, /PARSER_VERSION = 1\.0\.2/);
    assert.match(index, /INDEX_SCHEMA_VERSION = 4/);
    assert.match(index, new RegExp(`dist/atom-${escapedVersion}\\.zip`));
    assert.match(index, /v1\.0\.0 final/);
    assert.match(index, /不是 `v1\.0\.0 final`/);
  });

  it("indexes every R1-R5 evidence artifact", () => {
    const requiredPaths = [
      "reports/m18-current-codebase-detailed-audit-2026-05-26.zh.md",
      "reports/m18-follow-up-improvement-roadmap-2026-05-26.zh.md",
      "reports/m18.4-browser-ui-smoke-2026-05-26.zh.md",
      "reports/m18.5-uicore-calendar-split-2026-05-26.zh.md",
      "reports/m18.6-extension-api-schema-2026-05-26.zh.md",
      "reports/m18.7-script-trust-model-2026-05-26.zh.md",
      "reports/m18.8-current-line-evidence-index-2026-05-26.zh.md",
      "reports/plugin-ui-browser-smoke-2026-05-26.md",
      "scripts/smoke-ui-browser.mjs",
      "scripts/fixtures/prism-ui-evidence.html",
      "src/view/uicore-calendar.ts",
      "docs/ui-css-ownership.md",
      "docs/extension-api.md",
      "schemas/atom-app-package.schema.json",
      "docs/script-trust-model.md",
      "tests/ui-browser-smoke.test.ts",
      "tests/uicore-source-split.test.ts",
      "tests/extension-api-schema.test.ts",
      "tests/script-trust-model.test.ts",
      "tests/script-runner.test.ts",
      indexPath
    ];

    for (const file of requiredPaths) {
      assert.ok(existsSync(file), `${file} should exist`);
      assert.match(index, new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }

    for (const phase of ["R1", "R2", "R3", "R4", "R5"]) {
      assert.match(index, new RegExp(phase));
    }
  });

  it("records validation gates and version bump rules", () => {
    for (const command of [
      "npm run typecheck",
      "npm run check:unused",
      "npm run check:worktree-hygiene",
      "npm run check:css-ownership",
      "npm run check:css-source-modules",
      "npm run check:css-owner-pure-plan",
      "npm test",
      "npm run smoke:ui",
      "npm run capture:ui-css-baseline",
      "npm run audit:bundle-budget",
      "npm run audit:bundle-profile",
      "npm run audit:chartjs-boundary",
      "npm run audit:release-package",
      "npm run audit:install-simulation",
      "npm run audit:real-vault-acceptance",
      "npm run audit:semantic-boundary",
      "npm run audit:ui-screenshots -- --strict",
      "npm run website:render-screenshots",
      "npm run website:build",
      "npm run website:check",
      "npm run website:smoke",
      "node --test --import tsx tests/graph-query-rfc.test.ts",
      "node --test --import tsx tests/consumer-debug-trace.test.ts tests/parser-protocol-token-provenance.test.ts tests/application-contracts.test.ts",
      "node --test --import tsx tests/application-contracts.test.ts tests/prism-field-catalog.test.ts tests/prism-builder-ui.test.ts tests/semantic-boundary.test.ts",
      "node --test --import tsx tests/app-package-examples.test.ts",
      "node --test --import tsx tests/sdk-naming-policy.test.ts",
      "node --test --import tsx tests/sdk-naming-policy.test.ts tests/extension-api-schema.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/prism-builder-preview-renderer.test.ts tests/prism-builder-preview-execution.test.ts tests/prism-builder-responsibilities.test.ts tests/prism-builder-ui.test.ts",
      "node --test --import tsx tests/prism-builder-preview-flow.test.ts tests/prism-builder-preview-renderer.test.ts tests/prism-builder-preview-execution.test.ts tests/prism-builder-responsibilities.test.ts tests/prism-builder-ui.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/prism-builder-preview-result-controller.test.ts tests/prism-builder-preview-flow.test.ts tests/prism-builder-preview-renderer.test.ts tests/prism-builder-preview-execution.test.ts tests/prism-builder-responsibilities.test.ts tests/prism-builder-ui.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/prism-builder-preview-catalog-state.test.ts tests/prism-builder-catalogs.test.ts tests/prism-builder-preview-result-controller.test.ts tests/prism-builder-responsibilities.test.ts tests/prism-builder-ui.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/prism-builder-host-workflow.test.ts tests/prism-builder-host-boundary.test.ts tests/prism-builder-persistence.test.ts tests/prism-builder-responsibilities.test.ts tests/prism-builder-ui.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/css-owner-pure-plan.test.ts tests/css-ownership.test.ts tests/css-source-modules.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/prism-builder-form-renderer.test.ts tests/prism-builder-responsibilities.test.ts tests/prism-builder-ui.test.ts tests/prism-builder-condition-renderer.test.ts tests/prism-builder-facet-renderer.test.ts tests/prism-builder-footer.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/prism-builder-catalog-options.test.ts tests/prism-builder-preview-catalog-state.test.ts tests/prism-builder-responsibilities.test.ts tests/prism-builder-ui.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/prism-builder-object-scope-refresh.test.ts tests/prism-builder-preview-catalog-state.test.ts tests/prism-builder-responsibilities.test.ts tests/prism-builder-ui.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/prism-builder-preset-bindings.test.ts tests/prism-builder-state.test.ts tests/prism-builder-host-workflow.test.ts tests/prism-builder-responsibilities.test.ts tests/prism-builder-ui.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/ui-css-browser-screenshot-baseline.test.ts tests/ui-browser-smoke.test.ts tests/css-owner-pure-plan.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/css-plugin-shell-foundation-regroup.test.ts tests/css-owner-pure-plan.test.ts tests/css-source-modules.test.ts tests/current-line-evidence-index.test.ts",
      "node --test --import tsx tests/chartjs-bundle-boundary.test.ts tests/bundle-profile.test.ts tests/uicore-source-split.test.ts tests/script-runner.test.ts tests/current-line-evidence-index.test.ts",
      "npm run export:app",
      "npm run parity:check",
      "node --test --import tsx tests/website-official.test.ts"
    ]) {
      assert.match(index, new RegExp(command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }

    assert.match(index, /Parser bump 规则/);
    assert.match(index, /parser 输出、atom id、index schema/);
    assert.match(index, /Release package/);
    assert.match(index, /Source\/artifact status/);
    assert.match(index, /plugin source ahead of artifact by M25\.2\/M25\.4\/M25\.5\/M25\.6\/M25\.7\/M25\.8\/M25\.9\/M25\.10\/M25\.11\/M25\.12\/M25\.13/);
    assert.match(index, /M23 Product Readiness/);
    assert.match(index, /M24 Official Website/);
    assert.match(index, /site@0\.2\.0/);
    assert.match(index, /不刷新插件 zip/);
    assert.match(index, /M25\.1 Non-Website Hygiene Guardrails/);
    assert.match(index, /保持 `1\.3\.0-rc\.19`/);
    assert.match(index, /M25\.2 Runtime Snapshot Diagnostics Helper/);
    assert.match(index, /1\.3\.0-rc\.20/);
    assert.match(index, /M25\.3 Dependency Intent/);
    assert.match(index, /chartjs-plugin-annotation/);
    assert.match(index, /不改变 package dependency/);
    assert.match(index, /M25\.4 Runtime Telemetry Keys/);
    assert.match(index, /RuntimeTelemetry\.ts/);
    assert.match(index, /telemetry key 字符串保持不变/);
    assert.match(index, /M25\.5 Runtime Dirty Flush Split/);
    assert.match(index, /RuntimeDirtyFlush\.ts/);
    assert.match(index, /DirtySourceTracker` 状态语义保持不变/);
    assert.match(index, /M25\.6 Runtime Snapshot Recovery Split/);
    assert.match(index, /RuntimeSnapshotRecovery\.ts/);
    assert.match(index, /startup dirty reason、delete recovery、telemetry key 和 trace event 语义保持不变/);
    assert.match(index, /M25\.7 Parser Frontmatter Split/);
    assert.match(index, /parser output、atom id、object identity、link role、tag extraction、`PARSER_VERSION` 与 `INDEX_SCHEMA_VERSION` 不变/);
    assert.match(index, /M25\.8 Parser Value Lines Split/);
    assert.match(index, /value-line classification、protocol-only classification、bill\/event value parsing、inline currency signal 与 malformed numeric hint 语义不变/);
    assert.match(index, /M25\.9 Parser Syntax Warnings Split/);
    assert.match(index, /warning code\/message、SourceIndexer diagnostics、parser output、atom id、object identity、link role、tag extraction、`PARSER_VERSION` 与 `INDEX_SCHEMA_VERSION` 不变/);
    assert.match(index, /M25\.10 Parser Display Links Split/);
    assert.match(index, /display text、displayParts、source link、inherited wallet fallback、object link inheritance 与 tag extraction 语义不变/);
    assert.match(index, /M25\.23 Parser List Context Split/);
    assert.match(index, /inherited journal signal、tag inheritance、nearest ancestor links、business\/plain description 与 detail event suppression/);
    assert.match(index, /M25\.24 Parser Protocol Tokens Split/);
    assert.match(index, /neutral protocol token definition normalization 与 occurrence extraction helper/);
    assert.match(index, /M25\.25 Parser List Tree Builder Split/);
    assert.match(index, /plain markdown scan、metadata listItems parent relation、block id stripping、ignored sections、flatten order/);
    assert.match(index, /M25\.11 Prism Builder State Split/);
    assert.match(index, /默认参数、初始状态、预设合并、用户预设 origin、source label 与 dirty reset 语义不变/);
    assert.match(index, /M25\.12 Prism Builder Preview Controller Split/);
    assert.match(index, /debounce timer 与 generation stale guard，live preview 查询、Markdown source、field\/facet catalog 更新、render flow 与 error display 语义不变/);
    assert.match(index, /M25\.13 Prism Builder Facet Inputs Split/);
    assert.match(index, /chips、suggestion filtering、token update、include toggle、remove 与 has-value 语义不变/);
    assert.match(index, /M25\.14 Prism Builder Condition State Split/);
    assert.match(index, /filter\/condition JSON round-trip、OR 多条件序列化、advanced fallback 与 DOM 条件编辑语义不变/);
    assert.match(index, /M25\.15 Prism Builder Condition Editor Split/);
    assert.match(index, /date\/number\/path 归一化、multi\/day\/no-input 状态迁移与 DOM 条件控件语义不变/);
    assert.match(index, /M25\.16 Prism Builder Persistence Split/);
    assert.match(index, /insert\/edit、source label、dirty reset、origin metadata 与 settings order 语义不变/);
    assert.match(index, /M25\.17 Prism Builder Footer Actions Split/);
    assert.match(index, /保存\/更新\/删除\/提交按钮顺序、active preset 删除按钮显示条件、insert\/edit 文案与回调语义不变/);
    assert.match(index, /M25\.18 Prism Builder Condition Renderer Split/);
    assert.match(index, /field\/operator\/range\/days\/single\/multi\/remove 输入回调、preview scheduling、scroll restore 与 condition params serialization 语义不变/);
    assert.match(index, /M25\.19 Prism Builder Preview Semantics Split/);
    assert.match(index, /preview step counts、execution flow\/warning notes 与 sample trace renderer/);
    assert.match(index, /M25\.20 Prism Builder Facet Renderer Split/);
    assert.match(index, /facet token row\/chip\/datalist\/suggestion button renderer 与 active suggestion keyboard state/);
    assert.match(index, /M25\.21 Non-Website Line Ending Policy/);
    assert.match(index, /repo-level `\.gitattributes`/);
    assert.match(index, /worktree hygiene attributes 检查/);
    assert.match(index, /M25\.22 CSS Ownership Selector Guardrail/);
    assert.match(index, /596\/596 covered/);
    assert.match(index, /check:css-ownership/);
    assert.match(index, /M25\.26 CSS Source Modules Guardrail/);
    assert.match(index, /planned-only source module order、single `styles\.css` output rule/);
    assert.match(index, /check:css-source-modules/);
    assert.match(index, /M25\.30 CSS Source Modules Build/);
    assert.match(index, /actual source-order modules/);
    assert.match(index, /CSS rule\/order 不变/);
    assert.match(index, /M25\.27 Prism Builder Modal Responsibilities/);
    assert.match(index, /Modal 剩余 host\/preview\/catalog\/conflict\/commit\/scroll 职责/);
    assert.match(index, /docs\/test-only，不改变 PrismSpec、user preset schema、runtime、parser、index、projection、CSS 或 release artifact/);
    assert.match(index, /M25\.28 Prism Builder Catalog Split/);
    assert.match(index, /field\/facet\/object catalog helper/);
    assert.match(index, /field\/facet signature、protocol tag suggestions、link stable values、object scope suggestions/);
    assert.match(index, /M25\.29 Prism Builder Semantic Conflict Split/);
    assert.match(index, /semantic conflict key\/marker\/chip helper/);
    assert.match(index, /key normalization、kind filtering、owner sorting、chip wording/);
    assert.match(index, /M25\.31 Prism Builder Preview Orchestration Split/);
    assert.match(index, /preview result action helper/);
    assert.match(index, /field\/facet catalog rerender decision/);
    assert.match(index, /M25\.32 Prism Builder Host Boundary Tests/);
    assert.match(index, /PrismBuilderHostAdapter/);
    assert.match(index, /Notice、prompt\/confirm、settings save、active editor insert、existing block replace/);
    assert.match(index, /M25\.33 Prism Builder HostAdapter Split/);
    assert.match(index, /src\/plugin\/prism-builder-host-adapter\.ts/);
    assert.match(index, /success\/error Notice 文案、prompt\/confirm abort、commit close timing/);
    assert.match(index, /M25\.34 Prism Builder Preview Execution Split/);
    assert.match(index, /src\/plugin\/prism-builder-preview-execution\.ts/);
    assert.match(index, /source-before-execute timing、generation stale guard、catalog rerender、error rendering、scroll restoration/);
    assert.match(index, /M25\.35 Extension SDK Compatibility Matrix/);
    assert.match(index, /docs\/extension-sdk-compatibility-matrix\.md/);
    assert.match(index, /manifest schema、action declarations、Prism preset schema、semantic preflight、unsupported script execution boundary/);
    assert.match(index, /M25\.36 SDK Richer Examples/);
    assert.match(index, /examples\/app-package\/read-only-dashboard\/manifest\.json/);
    assert.match(index, /examples\/app-package\/prism-preset\/manifest\.json/);
    assert.match(index, /examples\/app-package\/semantic-shadow\/manifest\.json/);
    assert.match(index, /tests\/app-package-examples\.test\.ts/);
    assert.match(index, /validator、external loader、script non-execution 和 shadowed semantic warning/);
    assert.match(index, /M25\.37 SDK Naming Alias Policy/);
    assert.match(index, /docs\/rfcs\/sdk-naming-alias-deprecation-policy\.md/);
    assert.match(index, /tests\/sdk-naming-policy\.test\.ts/);
    assert.match(index, /LifeOSConsumers/);
    assert.match(index, /原 additive-first 草案/);
    assert.match(index, /不新增 alias、不移除旧名/);
    assert.match(index, /M25\.38 SDK Naming No-Alias Decision/);
    assert.ok(existsSync("reports/m25.38-sdk-naming-no-alias-decision-2026-05-30.zh.md"));
    assert.match(index, /reports\/m25\.38-sdk-naming-no-alias-decision-2026-05-30\.zh\.md/);
    assert.match(index, /不新增 `Atom\*` compatibility alias/);
    assert.match(index, /breaking rename proposal/);
    assert.match(index, /不新增 `AtomConsumers`、`AtomUICore`、`AtomApplicationContractDefinition` 或 `AtomDataset` 导出/);
    assert.match(index, /M25\.39 Prism Builder Preview Renderer Split/);
    assert.ok(existsSync("reports/m25.39-prism-builder-preview-renderer-split-2026-05-30.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-preview-renderer\.ts/);
    assert.match(index, /tests\/prism-builder-preview-renderer\.test\.ts/);
    assert.match(index, /reports\/m25\.39-prism-builder-preview-renderer-split-2026-05-30\.zh\.md/);
    assert.match(index, /preview host reset、Markdown source write、successful preview render continuation/);
    assert.match(index, /source-before-execute timing、generation stale guard、field\/facet catalog rerender decision、scroll restoration、error class\/message/);
    assert.match(index, /M25\.40 Prism Builder Preview Flow Split/);
    assert.ok(existsSync("reports/m25.40-prism-builder-preview-flow-split-2026-05-30.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-preview-flow\.ts/);
    assert.match(index, /tests\/prism-builder-preview-flow\.test\.ts/);
    assert.match(index, /reports\/m25\.40-prism-builder-preview-flow-split-2026-05-30\.zh\.md/);
    assert.match(index, /preview reset、source-before-execute、async execute、stale-run skip、result continuation/);
    assert.match(index, /catalog rerender decision、renderer helper calls、scroll restoration、Prism result rendering/);
    assert.match(index, /M25\.41 Prism Builder Preview Result Controller Split/);
    assert.ok(existsSync("reports/m25.41-prism-builder-preview-result-controller-split-2026-05-30.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-preview-result-controller\.ts/);
    assert.match(index, /tests\/prism-builder-preview-result-controller\.test\.ts/);
    assert.match(index, /reports\/m25\.41-prism-builder-preview-result-controller-split-2026-05-30\.zh\.md/);
    assert.match(index, /preview result callback\/state continuation/);
    assert.match(index, /catalog update ordering、field\/facet rerender decision、rerender-before-render branching/);
    assert.match(index, /M25\.42 Prism Builder Preview Catalog State Split/);
    assert.ok(existsSync("reports/m25.42-prism-builder-preview-catalog-state-split-2026-05-30.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-preview-catalog-state\.ts/);
    assert.match(index, /tests\/prism-builder-preview-catalog-state\.test\.ts/);
    assert.match(index, /reports\/m25\.42-prism-builder-preview-catalog-state-split-2026-05-30\.zh\.md/);
    assert.match(index, /field\/facet\/object catalog state container/);
    assert.match(index, /signature rerender decision、object scope fallback/);
    assert.match(index, /M25\.43 Prism Builder Host Workflow Split/);
    assert.ok(existsSync("reports/m25.43-prism-builder-host-workflow-split-2026-05-31.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-host-workflow\.ts/);
    assert.match(index, /tests\/prism-builder-host-workflow\.test\.ts/);
    assert.match(index, /reports\/m25\.43-prism-builder-host-workflow-split-2026-05-31\.zh\.md/);
    assert.match(index, /user preset update\/save-as\/delete 与 Markdown commit ordering/);
    assert.match(index, /prompt\/confirm abort、origin metadata、settings save、success\/error Notice/);
    assert.match(index, /M25\.44 CSS Owner-Pure Planning Audit/);
    assert.ok(existsSync("reports/m25.44-css-owner-pure-planning-audit-2026-05-31.zh.md"));
    assert.match(index, /scripts\/css-ownership-rules\.mjs/);
    assert.match(index, /scripts\/check-css-owner-pure-plan\.mjs/);
    assert.match(index, /docs\/ui-css-owner-pure-plan\.md/);
    assert.match(index, /tests\/css-owner-pure-plan\.test\.ts/);
    assert.match(index, /9 modules、8 mixed、0 owner-pure、596\/596 classified/);
    assert.match(index, /不移动 selector、不改变 `styles-src\/`、root `styles\.css`/);
    assert.match(index, /M25\.45 Prism Builder Form Renderer Split/);
    assert.ok(existsSync("reports/m25.45-prism-builder-form-renderer-split-2026-05-31.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-form-renderer\.ts/);
    assert.match(index, /tests\/prism-builder-form-renderer\.test\.ts/);
    assert.match(index, /reports\/m25\.45-prism-builder-form-renderer-split-2026-05-31\.zh\.md/);
    assert.match(index, /legacy section\/select\/text\/datalist DOM rendering/);
    assert.match(index, /Obsidian `Setting` 创建、params mutation、facet normalization、rerender 与 preview scheduling/);
    assert.match(index, /M25\.46 Prism Builder Catalog Option Read Split/);
    assert.ok(existsSync("reports/m25.46-prism-builder-catalog-option-read-split-2026-05-31.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-catalog-options\.ts/);
    assert.match(index, /tests\/prism-builder-catalog-options\.test\.ts/);
    assert.match(index, /reports\/m25\.46-prism-builder-catalog-option-read-split-2026-05-31\.zh\.md/);
    assert.match(index, /field catalog fallback reads、selected-field retention、field labels、default fields 与 visual-specific sort choices/);
    assert.match(index, /runtime object query、semantic metadata access、params normalization、option binding、rerender timing 与 preview scheduling/);
    assert.match(index, /M25\.47 Prism Builder Object Scope Refresh Split/);
    assert.ok(existsSync("reports/m25.47-prism-builder-object-scope-refresh-split-2026-05-31.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-object-scope-refresh\.ts/);
    assert.match(index, /tests\/prism-builder-object-scope-refresh\.test\.ts/);
    assert.match(index, /reports\/m25\.47-prism-builder-object-scope-refresh-split-2026-05-31\.zh\.md/);
    assert.match(index, /optional indexed object query fallback 与 catalog state apply/);
    assert.match(index, /runtime store binding、semantic definitions binding、conflict callback、option binding、rerender timing 与 preview scheduling/);
    assert.match(index, /M25\.48 Prism Builder Preset Binding Split/);
    assert.ok(existsSync("reports/m25.48-prism-builder-preset-binding-split-2026-05-31.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-preset-bindings\.ts/);
    assert.match(index, /tests\/prism-builder-preset-bindings\.test\.ts/);
    assert.match(index, /reports\/m25\.48-prism-builder-preset-binding-split-2026-05-31\.zh\.md/);
    assert.match(index, /app\/user preset option assembly、selection loading、clear-state transitions 与 source-label fallback/);
    assert.match(index, /runtime app package registry、settings-backed user presets、state apply、params normalization 与 scroll-preserving rerender/);
    assert.match(index, /M25\.49 UI CSS Browser Screenshot Baseline/);
    assert.ok(existsSync("reports/m25.49-ui-css-browser-screenshot-baseline-2026-05-31.zh.md"));
    assert.match(index, /docs\/ui-css-browser-screenshot-baseline\.md/);
    assert.match(index, /tests\/ui-css-browser-screenshot-baseline\.test\.ts/);
    assert.match(index, /reports\/plugin-ui-browser-baseline\/m25\.49-css-pane-prerequisite\//);
    assert.match(index, /Prism Builder desktop config、mobile config 与 mobile preview 三张 fixture 级 PNG、bytes 与 SHA-256/);
    assert.match(index, /default `npm run smoke:ui` 不产生截图/);
    assert.match(index, /M25\.50 CSS Plugin Shell Foundation Regroup/);
    assert.ok(existsSync("reports/m25.50-css-plugin-shell-foundation-regroup-2026-05-31.zh.md"));
    assert.match(index, /styles-src\/12-plugin-shell-foundation\.css/);
    assert.match(index, /tests\/css-plugin-shell-foundation-regroup\.test\.ts/);
    assert.match(index, /reports\/plugin-ui-browser-baseline\/m25\.50-plugin-shell-foundation-regroup\//);
    assert.match(index, /10 modules、8 mixed、1 owner-pure、596\/596 classified/);
    assert.match(index, /M25\.49\/M25\.50 三张 Prism Builder screenshots hashes 完全一致/);
    assert.match(index, /diagnostics-1-3-0-rc-19\.json/);
    assert.match(index, /另开 evidence-refresh\/release 切片/);
    assert.match(index, /不要在 CSS regroup 中复制旧 companion 伪造新证据/);
    assert.match(index, /M25\.51 CSS Shared Warning Bridge Regroup/);
    assert.ok(existsSync("reports/m25.51-css-shared-warning-bridge-regroup-2026-05-31.zh.md"));
    assert.match(index, /styles-src\/62-shared-warning-bridge\.css/);
    assert.match(index, /tests\/css-shared-warning-bridge-regroup\.test\.ts/);
    assert.match(index, /reports\/plugin-ui-browser-baseline\/m25\.51-shared-warning-bridge-regroup\//);
    assert.match(index, /11 modules、7 mixed、3 owner-pure、596\/596 classified/);
    assert.match(index, /root `styles\.css` byte-identical/);
    assert.match(index, /M25\.50\/M25\.51 三张 Prism Builder screenshots hashes 完全一致/);
    assert.match(index, /M25\.52 CSS App Label Bridge Regroup/);
    assert.ok(existsSync("reports/m25.52-css-app-label-bridge-regroup-2026-05-31.zh.md"));
    assert.match(index, /styles-src\/11-app-label-bridge\.css/);
    assert.match(index, /tests\/css-app-label-bridge-regroup\.test\.ts/);
    assert.match(index, /reports\/plugin-ui-browser-baseline\/m25\.52-app-label-bridge-regroup\//);
    assert.match(index, /12 modules、6 mixed、5 owner-pure、596\/596 classified/);
    assert.match(index, /DOM 审计确认该 selector 只用于 single-class node/);
    assert.match(index, /M25\.51\/M25\.52 三张 Prism Builder screenshots hashes 完全一致/);
    assert.match(index, /M25\.53 CSS Mixed-Module Bridge Audit/);
    assert.ok(existsSync("reports/m25.53-css-mixed-module-bridge-audit-2026-05-31.zh.md"));
    assert.ok(existsSync("reports/m25.53-css-mixed-module-bridge-audit-2026-05-31.json"));
    assert.match(index, /scripts\/audit-css-mixed-module-bridges\.mjs/);
    assert.match(index, /docs\/ui-css-mixed-module-bridge-audit\.md/);
    assert.match(index, /tests\/css-mixed-module-bridge-audit\.test\.ts/);
    assert.match(index, /12 modules、6 mixed、5 owner-pure、1 token-only、596\/596 classified/);
    assert.match(index, /不授权继续机械 selector move/);
    assert.match(index, /pane-shell \/ scroll-restoration boundary audit/);
    assert.match(index, /Runtime test-stability hardening/);
    assert.match(index, /tests\/contract-hot-swap\.test\.ts/);
    assert.match(index, /teardown 后异步 `IndexStore is not open` 波动/);
    assert.match(index, /M25\.58 已把 teardown 后异步 `IndexStore is not open` 波动收口为显式 shutdown ownership/);
    assert.match(index, /M25\.54 Prism Builder Pane Shell \/ Scroll Boundary/);
    assert.ok(existsSync("reports/m25.54-prism-builder-pane-shell-scroll-boundary-2026-05-31.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-pane-scroll-state\.ts/);
    assert.match(index, /tracked root `main\.js`/);
    assert.match(index, /docs\/prism-builder-pane-shell-scroll-boundary\.md/);
    assert.match(index, /tests\/prism-builder-pane-scroll-state\.test\.ts/);
    assert.match(index, /tests\/prism-builder-pane-shell-scroll-boundary\.test\.ts/);
    assert.match(index, /reports\/plugin-ui-browser-baseline\/m25\.54-pane-shell-scroll-boundary\//);
    assert.match(index, /outer content `scrollTop 160 -> 0` 丢失/);
    assert.match(index, /sticky mobile tabs 与 summary `top: 48px` offset/);
    assert.match(index, /plugin UI\/CSS source 进入 rc20 候选/);
    assert.match(index, /M25\.55 Prism Builder DOM Scroll Helper/);
    assert.ok(existsSync("reports/m25.55-prism-builder-dom-scroll-helper-2026-05-31.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-dom-scroll-state\.ts/);
    assert.match(index, /docs\/prism-builder-dom-scroll-helper-boundary\.md/);
    assert.match(index, /tests\/prism-builder-dom-scroll-state\.test\.ts/);
    assert.match(index, /tests\/prism-builder-dom-scroll-helper-boundary\.test\.ts/);
    assert.match(index, /reports\/plugin-ui-browser-baseline\/m25\.55-prism-builder-dom-scroll-helper\//);
    assert.match(index, /同步、animation-frame 与 zero-delay 三阶段恢复顺序/);
    assert.match(index, /三张 screenshots bytes\/SHA-256 与 M25\.54 完全一致/);
    assert.match(index, /plugin UI source 与 tracked root bundle 进入 rc20 候选/);
    assert.match(index, /M25\.56 Prism Builder Pane Shell Renderer/);
    assert.ok(existsSync("reports/m25.56-prism-builder-pane-shell-renderer-2026-05-31.zh.md"));
    assert.match(index, /src\/plugin\/prism-builder-pane-shell-renderer\.ts/);
    assert.match(index, /docs\/prism-builder-pane-shell-renderer-boundary\.md/);
    assert.match(index, /tests\/prism-builder-pane-shell-renderer\.test\.ts/);
    assert.match(index, /tests\/prism-builder-pane-shell-renderer-boundary\.test\.ts/);
    assert.match(index, /reports\/plugin-ui-browser-baseline\/m25\.56-prism-builder-pane-shell-renderer\//);
    assert.match(index, /Modal 继续拥有 lifecycle、pane transition、DOM scroll、three-stage restore、footer workflow 与 preview scheduling/);
    assert.match(index, /三张 screenshots bytes\/SHA-256 与 M25\.55 完全一致/);
    assert.match(index, /Builder shell 窄拆分在此暂停/);
    assert.match(index, /M25\.57 CSS App Profile Finance Source-Segment Proposal/);
    assert.ok(existsSync("reports/m25.57-css-app-profile-finance-source-segment-proposal-2026-05-31.zh.md"));
    assert.ok(existsSync("reports/m25.57-css-source-segment-proposal-2026-05-31.json"));
    assert.match(index, /scripts\/audit-css-source-segment-proposal\.mjs/);
    assert.match(index, /docs\/ui-css-app-profile-finance-source-segment-proposal\.md/);
    assert.match(index, /tests\/css-source-segment-proposal\.test\.ts/);
    assert.match(index, /8 个连续源码区段、129 条规则和 99 个 selector/);
    assert.match(index, /唯一 cross-owner 区段是 `living-status-segmented-override`/);
    assert.match(index, /下一步先补 wider affected-surface screenshot fixture/);
    assert.match(index, /M25\.58 Runtime Shutdown Lifecycle Hardening/);
    assert.ok(existsSync("reports/m25.58-runtime-shutdown-lifecycle-hardening-2026-05-31.zh.md"));
    assert.ok(existsSync("docs/runtime-shutdown-lifecycle-boundary.md"));
    assert.match(index, /runtime stopping barrier、initial scan 与 projection registration task tracking、in-flight vault event waiting、SourceIndexer stop、IndexedDB queued batch-write drain 和 snapshot second cancel/);
    assert.match(index, /聚焦回归 35\/35、hot-swap stress 8 x 24\/24、full suite 579\/579 pass/);
    assert.match(index, /M25\.59 UI CSS Affected-Surface Screenshot Prerequisite/);
    assert.ok(existsSync("reports/m25.59-ui-css-affected-surface-screenshot-prerequisite-2026-05-31.zh.md"));
    assert.ok(existsSync("docs/ui-css-affected-surface-screenshot-prerequisite.md"));
    assert.match(index, /capture:ui-affected-surfaces/);
    assert.match(index, /diary、profile explanation、compass、wallet、living-cost、finance 六类表面的 desktop\/mobile 12 张 PNG/);
    assert.match(index, /browser smoke 从 9\/9 扩展为 11\/11 pass/);
    assert.match(index, /满足 source-segment implementation 前置条件，但不移动 selector/);
    assert.match(index, /M25\.60 CSS App Profile Finance Source-Segment Split/);
    assert.ok(existsSync("reports/m25.60-css-app-profile-finance-source-segment-split-2026-05-31.zh.md"));
    assert.ok(existsSync("reports/m25.60-css-source-segment-implementation-2026-05-31.json"));
    assert.ok(existsSync("docs/ui-css-app-profile-finance-source-segment-implementation.md"));
    assert.match(index, /19 modules、6 mixed、12 owner-pure、1 token-only、596\/596 classified/);
    assert.match(index, /generated `styles\.css` byte-identical/);
    assert.match(index, /12 张 affected-surface screenshot hashes 与 M25\.59 完全一致/);
    assert.match(index, /全量测试 587\/587 pass/);
    assert.match(index, /M25\.61 Bundle Ownership Profile Audit/);
    assert.ok(existsSync("reports/m25.61-bundle-ownership-profile-2026-05-31.zh.md"));
    assert.ok(existsSync("reports/m25.61-bundle-ownership-profile-2026-05-31.json"));
    assert.ok(existsSync("docs/bundle-ownership-profile.md"));
    assert.match(index, /scripts\/audit-bundle-profile\.mjs/);
    assert.match(index, /tests\/bundle-profile\.test\.ts/);
    assert.match(index, /tracked\/generated bundle 同为 819578 bytes/);
    assert.match(index, /最大贡献为 `dependency:chart\.js`、`src\/apps`、`src\/view`/);
    assert.match(index, /只定位体积来源，不证明语义重复/);
    assert.match(index, /M25\.62 Chart\.js Bundle Boundary Audit/);
    assert.ok(existsSync("reports/m25.62-chartjs-bundle-boundary-audit-2026-05-31.zh.md"));
    assert.ok(existsSync("reports/m25.62-chartjs-bundle-boundary-2026-05-31.json"));
    assert.ok(existsSync("docs/chartjs-bundle-boundary.md"));
    assert.match(index, /scripts\/audit-chartjs-bundle-boundary\.mjs/);
    assert.match(index, /tests\/chartjs-bundle-boundary\.test\.ts/);
    assert.match(index, /唯一 runtime import owner、0 annotation imports、本地 threshold plugin、三类宏观 charts/);
    assert.match(index, /lazy local named-wrapper `15206` bytes 理论机会/);
    assert.match(index, /M25\.63 Chart\.js Lazy Named Wrapper/);
    assert.ok(existsSync("src/view/chart-engine.ts"));
    assert.ok(existsSync("reports/m25.63-chartjs-lazy-named-wrapper-2026-05-31.zh.md"));
    assert.ok(existsSync("reports/m25.63-bundle-ownership-profile-2026-05-31.json"));
    assert.ok(existsSync("reports/m25.63-chartjs-bundle-boundary-2026-05-31.json"));
    assert.match(index, /tracked\/generated `main\.js` 同为 804557 bytes/);
    assert.match(index, /`dependency:chart\.js` 降到 182569 bytes/);
    assert.match(index, /bundle budget 3\/3 pass/);
    assert.match(index, /ChartAdapter\.ensureChartEngine\(\)` 改为 `await import\("\.\/chart-engine"\)`/);
    assert.match(index, /SDK naming no-alias policy/);

    const m2563Profile = JSON.parse(readFileSync("reports/m25.63-bundle-ownership-profile-2026-05-31.json", "utf8")) as {
      status: string;
      bundle: { trackedBytes: number; trackedMatchesGenerated: boolean };
      owners: Array<{ owner: string; bytesInOutput: number }>;
    };
    assert.equal(m2563Profile.status, "pass");
    assert.equal(m2563Profile.bundle.trackedBytes, 804557);
    assert.equal(m2563Profile.bundle.trackedMatchesGenerated, true);
    assert.equal(m2563Profile.owners.find((owner) => owner.owner === "dependency:chart.js")?.bytesInOutput, 182569);

    const m2563Boundary = JSON.parse(readFileSync("reports/m25.63-chartjs-bundle-boundary-2026-05-31.json", "utf8")) as {
      currentBundle: { trackedBytes: number; chartJsOwnerBytes: number | null; status: string };
      boundary: { directChartJsImports: string[]; currentLazyNamedWrapperImplemented: boolean };
    };
    assert.equal(m2563Boundary.currentBundle.status, "pass");
    assert.equal(m2563Boundary.currentBundle.trackedBytes, 804557);
    assert.equal(m2563Boundary.currentBundle.chartJsOwnerBytes, 182569);
    assert.deepEqual(m2563Boundary.boundary.directChartJsImports, ["src/view/chart-engine.ts"]);
    assert.equal(m2563Boundary.boundary.currentLazyNamedWrapperImplemented, true);
    assert.match(report, /docs\/test-only evidence hygiene/);
    assert.match(report, /保持 `1\.3\.0-beta\.8`/);
    assert.match(report, /保持 `1\.0\.2`/);
  });
});
