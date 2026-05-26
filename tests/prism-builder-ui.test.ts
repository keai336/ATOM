import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Prism builder UI contract", () => {
  const builder = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
  const templateWizard = readFileSync("src/apps/template-wizard-renderer.ts", "utf8");
  const processors = readFileSync("src/plugin/code-block-processors.ts", "utf8");
  const commands = readFileSync("src/plugin/commands.ts", "utf8");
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
    assert.match(builder, /getFilters/);
    assert.match(builder, /setFilters/);
    assert.match(builder, /numericFieldSelectOptions/);
    assert.match(builder, /数值字段/);
  });

  it("surfaces sorting, evidence, and debounce controls for the Builder", () => {
    assert.match(builder, /排序依据/);
    assert.match(builder, /排序方向/);
    assert.match(builder, /来源显示/);
    assert.match(builder, /schedulePreviewRefresh/);
    assert.match(builder, /renderPreservingScroll/);
  });

  it("loads app presets into the builder and persists user presets", () => {
    assert.match(templateWizard, /presetEndpoint/);
    assert.match(templateWizard, /载入构建器/);
    assert.match(builder, /initialPresetId/);
    assert.match(builder, /USER_PRISM_PRESET_SCHEMA_V1/);
    assert.match(builder, /另存为我的预设/);
    assert.match(builder, /更新我的预设/);
    assert.match(builder, /删除预设/);
  });

  it("loads existing blocks for in-place editing", () => {
    assert.match(processors, /editPrism/);
    assert.match(processors, /import\("\.\/prism-builder-modal"\)/);
    assert.match(processors, /getSectionInfo/);
    assert.match(processors, /replaceRange/);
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
