import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Prism builder UI contract", () => {
  const builder = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
  const templateWizard = readFileSync("src/apps/template-wizard-renderer.ts", "utf8");
  const processors = readFileSync("src/plugin/code-block-processors.ts", "utf8");
  const commands = readFileSync("src/plugin/commands.ts", "utf8");
  const builderState = readFileSync("src/plugin/prism-builder-state.ts", "utf8");
  const previewController = readFileSync("src/plugin/prism-builder-preview-controller.ts", "utf8");
  const facetInputs = readFileSync("src/plugin/prism-builder-facet-inputs.ts", "utf8");
  const conditionState = readFileSync("src/plugin/prism-builder-condition-state.ts", "utf8");
  const conditionEditor = readFileSync("src/plugin/prism-builder-condition-editor.ts", "utf8");
  const conditionRenderer = readFileSync("src/plugin/prism-builder-condition-renderer.ts", "utf8");
  const persistence = readFileSync("src/plugin/prism-builder-persistence.ts", "utf8");
  const footer = readFileSync("src/plugin/prism-builder-footer.ts", "utf8");
  const styles = readFileSync("styles.css", "utf8");

  it("offers a first-class prism recipe and command entry", () => {
    assert.match(templateWizard, /insert-prism-view/);
    assert.match(templateWizard, /打开棱镜构建器/);
    assert.match(commands, /atom-insert-prism-view/);
  });

  it("builds tag and link facets against live read-only previews", () => {
    assert.match(builder, /executePrism/);
    assert.match(builder, /serializePrismBlock/);
    assert.match(builder, /includeTags/);
    assert.match(builder, /includeLinks/);
    assert.match(builder, /atom-prism-builder-candidate/);
    assert.match(builder, /is-active/);
    assert.match(builder, /当前条件/);
  });

  it("surfaces value filters and selectable fields instead of hidden text-only params", () => {
    assert.match(builder, /字段条件/);
    assert.match(builder, /条件逻辑/);
    assert.match(builder, /任一满足 OR/);
    assert.match(builder, /添加 OR 分组/);
    assert.match(builder, /collectPrismFieldCatalog/);
    assert.match(builder, /prismFieldMetadataLabel/);
    assert.match(conditionState, /compilePrismBuilderConditions/);
    assert.match(conditionState, /parsePrismBuilderConditions/);
    assert.match(conditionState, /prismBuilderReadConditions/);
    assert.match(conditionState, /prismBuilderWriteConditions/);
    assert.match(builder, /prismBuilderReadConditions/);
    assert.match(builder, /prismBuilderWriteConditions/);
    assert.match(builder, /normalizePrismBuilderOperatorForField/);
    assert.match(builder, /renderConditionRow/);
    assert.match(builder, /renderPrismBuilderConditionRow/);
    assert.match(conditionRenderer, /atom-prism-builder-condition-range/);
    assert.match(conditionRenderer, /atom-prism-builder-condition-token-box/);
    assert.match(conditionRenderer, /atom-prism-builder-field-meta/);
    assert.match(conditionRenderer, /prismBuilderConditionDatalistValues/);
    assert.match(conditionRenderer, /onMultiValuesChange/);
    assert.match(conditionEditor, /prismFilterInputType/);
    assert.match(conditionEditor, /prismBuilderConditionValueOrFallback/);
    assert.match(conditionEditor, /prismBuilderConditionForOperator/);
    assert.match(builder, /prismBuilderConditionForOperator/);
    assert.match(builder, /getConditions/);
    assert.match(builder, /setConditions/);
    assert.match(builder, /numericFieldSelectOptions/);
    assert.match(builder, /数值字段/);
  });

  it("uses a fixed semantic summary and tokenized native-like facet inputs", () => {
    assert.match(builder, /renderSemanticSummary/);
    assert.match(builder, /atom-prism-builder-global-summary/);
    assert.match(builder, /atom-prism-builder-summary-groups/);
    assert.match(builder, /facetSummaryLabels/);
    assert.match(builder, /conditionSummaryLabels/);
    assert.match(builder, /未选择标签\/链接/);
    assert.match(builder, /无字段条件/);
    assert.match(builder, /atom-prism-builder-context-panel/);
    assert.match(builder, /atom-prism-builder-execution-flow/);
    assert.match(builder, /执行链路/);
    assert.match(builder, /renderPreviewSemantics/);
    assert.match(builder, /renderSemanticTrace/);
    assert.match(builder, /高级排查：样本解释/);
    assert.match(builder, /data-debug-surface/);
    assert.match(builder, /\.\.\.trace\.provenance/);
    assert.match(builder, /stage === "provenance"/);
    assert.match(builder, /return "解析"/);
    assert.match(builder, /traceSampleSize/);
    assert.match(builder, /atom-prism-builder-step-counts/);
    assert.match(builder, /atom-prism-builder-trace/);
    assert.match(builder, /semanticWarnings/);
    assert.match(builder, /常规角色默认不包含 SOURCE/);
    assert.match(builder, /renderFacetTokenInput/);
    assert.match(builder, /atom-prism-builder-token-box/);
    assert.match(builder, /prism-token-input/);
    assert.match(facetInputs, /parsePrismTagTokenText/);
    assert.match(facetInputs, /parsePrismLinkTokenText/);
    assert.match(builder, /linked-to-supertag/);
    assert.match(builder, /记录链接了某类对象/);
    assert.match(builder, /链接角色（高级）/);
    assert.match(builder, /高级项/);
    assert.match(builder, /和下方“包含链接”不是同一个条件/);
    assert.match(builder, /像 Obsidian 一样粘贴多个/);
    assert.match(builder, /builderFieldOptionLabel/);
    assert.match(builder, /\$\{name\} · \$\{fieldKindLabel\(option\.kind\)\}/);
    assert.match(builder, /fieldKindLabel/);
    assert.match(builder, /refreshObjectScopeSuggestions/);
    assert.match(builder, /applicationContracts\.semanticDefinitions/);
    assert.match(builder, /protocolTokenDefinitionsFromSemanticDefinitions/);
    assert.match(builder, /applicationContracts\.projectionFields/);
    assert.match(builder, /prismFieldMetadataFromProjectionFields/);
    assert.match(builder, /protocolTagSuggestions/);
    assert.match(builder, /tagSuggestionOptionLabel/);
    assert.match(builder, /renderFacetTokenSuggestions/);
    assert.match(builder, /prismBuilderAvailableFacetSuggestions/);
    assert.match(facetInputs, /prismBuilderFacetTokenUpdates/);
    assert.match(facetInputs, /prismBuilderSelectedFacetChips/);
    assert.match(builder, /atom-prism-builder-token-suggestions/);
    assert.match(builder, /ArrowDown/);
    assert.match(builder, /ArrowUp/);
    assert.match(builder, /commitActiveSuggestion/);
    assert.match(builder, /data-prism-token/);
    assert.match(builder, /facetSuggestionTokenText/);
    assert.match(builder, /key\.startsWith\("exclude"\)/);
    assert.match(builder, /协议标签/);
    assert.match(builder, /objectScopeSuggestionOptionLabel/);
    assert.match(builder, /owner:/);
    assert.match(builder, /semanticConflicts/);
    assert.match(builder, /semanticConflictMarker/);
    assert.match(builder, /语义冲突/);
    assert.match(builder, /object-supertag/);
    assert.match(builder, /protocol-alias/);
    assert.match(builder, /objectIdentityBasisLabel/);
    assert.match(builder, /linkSuggestionOptionLabel/);
    assert.match(builder, /建议选择带完整路径的候选项/);
    assert.match(styles, /\.atom-prism-builder-global-summary[\s\S]*position: sticky/);
    assert.match(styles, /\.atom-prism-builder-summary-groups[\s\S]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
    assert.match(styles, /\.atom-prism-builder-context-panel/);
    assert.match(styles, /\.atom-prism-builder-execution-flow/);
    assert.match(styles, /\.atom-prism-builder-step-counts/);
    assert.match(styles, /\.atom-prism-builder-trace/);
    assert.match(styles, /\.atom-prism-builder-trace-reason/);
    assert.match(styles, /\.atom-prism-builder-token-box[\s\S]*flex-wrap: wrap/);
    assert.match(styles, /\.atom-prism-builder-token-suggestions[\s\S]*grid-column: 2 \/ -1/);
    assert.match(styles, /\.atom-prism-builder-token-suggestion:hover/);
    assert.match(styles, /\.atom-prism-builder-token-suggestion\.is-active/);
    assert.match(styles, /\.atom-prism-builder-field-meta[\s\S]*grid-column: 1 \/ -1/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-prism-builder-summary-groups[\s\S]*grid-template-columns: minmax\(0, 1fr\)/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-prism-builder-token-row/);
  });

  it("surfaces sorting, evidence, and debounce controls for the Builder", () => {
    assert.match(builder, /排序依据/);
    assert.match(builder, /排序方向/);
    assert.match(builder, /来源显示/);
    assert.match(builder, /PrismBuilderPreviewController/);
    assert.match(builder, /schedulePreviewRefresh/);
    assert.match(previewController, /cancelScheduled/);
    assert.match(previewController, /isCurrent/);
    assert.match(builder, /renderPreservingScroll/);
  });

  it("loads app presets into the builder and persists user presets", () => {
    assert.match(templateWizard, /presetEndpoint/);
    assert.match(templateWizard, /载入构建器/);
    assert.match(builder, /initialPresetId/);
    assert.match(builder, /createInitialPrismBuilderState/);
    assert.match(builder, /prismBuilderStateFromAppPreset/);
    assert.match(builder, /prismBuilderStateFromUserPreset/);
    assert.match(builderState, /USER_PRISM_PRESET_SCHEMA_V1/);
    assert.match(builderState, /PRISM_BUILDER_DEFAULT_PARAMS/);
    assert.match(persistence, /prismBuilderUserPresetFromParams/);
    assert.match(persistence, /prismBuilderUpdatedUserPreset/);
    assert.match(persistence, /prismBuilderDeleteUserPreset/);
    assert.match(builder, /prismBuilderUserPresetFromParams/);
    assert.match(footer, /另存为我的预设/);
    assert.match(footer, /更新我的预设/);
    assert.match(footer, /删除预设/);
    assert.match(builder, /renderPrismBuilderFooter/);
  });

  it("loads existing blocks for in-place editing", () => {
    assert.match(processors, /editPrism/);
    assert.match(processors, /import\("\.\/prism-builder-modal"\)/);
    assert.match(processors, /getSectionInfo/);
    assert.match(processors, /replaceRange/);
    assert.match(persistence, /prismBuilderMarkdownFromParams/);
    assert.match(builder, /prismBuilderMarkdownFromParams/);
    assert.match(builder, /已更新棱镜视图/);
  });

  it("keeps the builder bounded and provides a compact mobile pane switch", () => {
    assert.match(styles, /\.atom-prism-builder-layout[\s\S]*grid-template-columns/);
    assert.match(styles, /\.atom-prism-builder-preview[\s\S]*overflow-y: auto/);
    assert.match(styles, /\.atom-workflow-shell-body[\s\S]*grid-template-columns: minmax\(260px, 340px\) minmax\(0, 1fr\)/);
    assert.match(styles, /\.atom-action-picker[\s\S]*max-height/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-prism-builder-mobile-tabs[\s\S]*display: flex/);
    assert.match(styles, /\.atom-prism-builder-layout\.is-config \.atom-prism-builder-preview/);
  });

  it("preserves internal Builder pane scroll across structural rerenders", () => {
    assert.match(builder, /interface PrismBuilderScrollState/);
    assert.match(builder, /captureScrollState\(\)/);
    assert.match(builder, /restoreScrollState\(scroll\)/);
    assert.ok(builder.includes('querySelector<HTMLElement>(".atom-prism-builder-config")?.scrollTop'));
    assert.ok(builder.includes('querySelector<HTMLElement>(".atom-prism-builder-preview")?.scrollTop'));
    assert.match(builder, /if \(config\) config\.scrollTop = scroll\.configTop/);
    assert.match(builder, /if \(preview\) preview\.scrollTop = scroll\.previewTop/);
    assert.doesNotMatch(builder, /if \(rerender\) this\.render\(\)/);
  });
});
