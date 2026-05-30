import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { prismBuilderFooterButtonSpecs } from "../src/plugin/prism-builder-footer";

describe("Prism builder footer helpers", () => {
  it("renders blank-builder actions without destructive preset controls", () => {
    assert.deepEqual(prismBuilderFooterButtonSpecs({ hasExistingBlock: false }), [
      { key: "saveAs", text: "另存为我的预设", className: "atom-prism-builder-secondary" },
      { key: "updateOrSave", text: "保存为我的预设", className: "atom-prism-builder-secondary" },
      { key: "submit", text: "插入视图", className: "mod-cta atom-prism-builder-submit" }
    ]);
  });

  it("renders active-preset and edit-mode labels in stable order", () => {
    assert.deepEqual(prismBuilderFooterButtonSpecs({
      activeUserPresetId: "user.expense",
      hasExistingBlock: true
    }), [
      { key: "saveAs", text: "另存为我的预设", className: "atom-prism-builder-secondary" },
      { key: "updateOrSave", text: "更新我的预设", className: "atom-prism-builder-secondary" },
      { key: "delete", text: "删除预设", className: "atom-prism-builder-secondary" },
      { key: "submit", text: "更新视图", className: "mod-cta atom-prism-builder-submit" }
    ]);
  });
});
