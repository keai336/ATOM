import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerCodeBlockProcessors } from "../src/plugin/code-block-processors";
import type AtomPlugin from "../src/main";

describe("atom code block processors", () => {
  it("registers only atom block names for the public runtime surface", () => {
    const names: string[] = [];
    const plugin = {
      registerMarkdownCodeBlockProcessor(name: string) {
        names.push(name);
      }
    } as unknown as AtomPlugin;

    registerCodeBlockProcessors(plugin);

    assert.deepEqual(names.sort(), ["atom-query", "atom-script", "atom-view"]);
    assert.equal(names.includes("lifeos-view"), false);
    assert.equal(names.includes("lifeos-script"), false);
  });
});
