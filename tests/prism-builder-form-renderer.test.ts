import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  createPrismBuilderFormSection,
  renderPrismBuilderSelect,
  renderPrismBuilderText,
  renderPrismBuilderTextWithSuggestions,
  type PrismBuilderDropdownControl,
  type PrismBuilderSettingControl,
  type PrismBuilderSettingFactory,
  type PrismBuilderTextControl
} from "../src/plugin/prism-builder-form-renderer";
import { FakeElement, findByAttr } from "./test-utils";

describe("Prism Builder form renderer", () => {
  it("renders section titles and select options while forwarding changes", () => {
    const root = new FakeElement();
    const section = createPrismBuilderFormSection(root as unknown as HTMLElement, "数据与关联范围");
    const harness = createSettingHarness();
    const changes: string[] = [];

    renderPrismBuilderSelect(section, {
      label: "关联范围",
      value: "all",
      options: [["all", "全部记录"], ["current-file", "只看当前文件"]],
      onChange: (value) => changes.push(value)
    }, harness.factory);

    assert.equal(root.findByClass("atom-prism-builder-section-title")?.textContent, "数据与关联范围");
    assert.equal(harness.settings[0]?.name, "关联范围");
    assert.deepEqual(harness.settings[0]?.dropdown?.options, [["all", "全部记录"], ["current-file", "只看当前文件"]]);
    assert.equal(harness.settings[0]?.dropdown?.value, "all");
    harness.settings[0]?.dropdown?.change("current-file");
    assert.deepEqual(changes, ["current-file"]);
  });

  it("renders text controls while leaving state transitions to the caller", () => {
    const root = new FakeElement();
    const harness = createSettingHarness();
    const changes: string[] = [];

    renderPrismBuilderText(root as unknown as HTMLElement, {
      label: "标题",
      value: "旧标题",
      placeholder: "视图标题",
      onChange: (value) => changes.push(value)
    }, harness.factory);

    assert.equal(harness.settings[0]?.text?.value, "旧标题");
    assert.equal(harness.settings[0]?.text?.placeholder, "视图标题");
    harness.settings[0]?.text?.change(" 新标题 ");
    assert.deepEqual(changes, [" 新标题 "]);
  });

  it("renders datalist suggestions and forwards raw suggestion text", () => {
    const root = new FakeElement();
    const harness = createSettingHarness();
    const changes: string[] = [];

    renderPrismBuilderTextWithSuggestions(root as unknown as HTMLElement, {
      label: "指定页面",
      value: "[[钱包]]",
      placeholder: "[[目标笔记]] 或路径",
      listId: "atom-prism-target-scope-suggestions",
      suggestions: ["[[项目]]", { value: "[[钱包]]", label: "钱包 · Finance/Wallet" }],
      onChange: (value) => changes.push(value)
    }, harness.factory);

    assert.equal(harness.settings[0]?.text?.attributes.get("list"), "atom-prism-target-scope-suggestions");
    const list = findByAttr(root, "id", "atom-prism-target-scope-suggestions");
    assert.ok(list);
    assert.deepEqual(list.children.map((option) => option.attrs), [
      { value: "[[项目]]" },
      { value: "[[钱包]]", label: "钱包 · Finance/Wallet" }
    ]);
    harness.settings[0]?.text?.change(" [[项目]] ");
    assert.deepEqual(changes, [" [[项目]] "]);
  });

  it("keeps normalization and rerender scheduling explicit in Modal bindings", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const renderer = readFileSync("src/plugin/prism-builder-form-renderer.ts", "utf8");

    assert.match(modal, /createPrismBuilderFormSection\(container, title\)/);
    assert.match(modal, /renderPrismBuilderSelect\(container, \{ label, value, options, onChange \}/);
    assert.match(modal, /renderPrismBuilderText\(container/);
    assert.match(modal, /renderPrismBuilderTextWithSuggestions\(container/);
    assert.match(modal, /this\.setParam\(key, normalizePrismFacetStoredValue\(value\)\)/);
    assert.match(modal, /if \(rerender\) this\.renderPreservingScroll\(\)/);
    assert.match(modal, /else this\.schedulePreviewRefresh\(\)/);
    assert.doesNotMatch(renderer, /normalizePrismFacetStoredValue|renderPreservingScroll|schedulePreviewRefresh|setParam/);
  });
});

function createSettingHarness(): {
  factory: PrismBuilderSettingFactory;
  settings: FakeSetting[];
} {
  const settings: FakeSetting[] = [];
  return {
    settings,
    factory: () => {
      const setting = new FakeSetting();
      settings.push(setting);
      return setting;
    }
  };
}

class FakeSetting implements PrismBuilderSettingControl {
  name = "";
  dropdown?: FakeDropdown;
  text?: FakeText;

  setName(name: string): this {
    this.name = name;
    return this;
  }

  addDropdown(callback: (control: PrismBuilderDropdownControl) => void): this {
    this.dropdown = new FakeDropdown();
    callback(this.dropdown);
    return this;
  }

  addText(callback: (control: PrismBuilderTextControl) => void): this {
    this.text = new FakeText();
    callback(this.text);
    return this;
  }
}

class FakeDropdown implements PrismBuilderDropdownControl {
  readonly options: Array<[string, string]> = [];
  value = "";
  private callback?: (value: string) => void;

  addOption(value: string, label: string): this {
    this.options.push([value, label]);
    return this;
  }

  setValue(value: string): this {
    this.value = value;
    return this;
  }

  onChange(callback: (value: string) => void): this {
    this.callback = callback;
    return this;
  }

  change(value: string): void {
    this.value = value;
    this.callback?.(value);
  }
}

class FakeText implements PrismBuilderTextControl {
  readonly attributes = new Map<string, string>();
  readonly inputEl = {
    setAttr: (name: string, value: string): void => {
      this.attributes.set(name, value);
    }
  };
  value = "";
  placeholder = "";
  private callback?: (value: string) => void;

  setPlaceholder(value: string): this {
    this.placeholder = value;
    return this;
  }

  setValue(value: string): this {
    this.value = value;
    return this;
  }

  onChange(callback: (value: string) => void): this {
    this.callback = callback;
    return this;
  }

  change(value: string): void {
    this.value = value;
    this.callback?.(value);
  }
}
