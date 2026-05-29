import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseFrontmatter as parseFrontmatterDirect } from "../src/parser/frontmatter";
import { parseFrontmatter, snapshotFromMarkdown } from "../src/parser/markdown-parser";

describe("parser frontmatter", () => {
  it("keeps plain markdown as body with an empty frontmatter object", () => {
    const parsed = parseFrontmatterDirect("- [[钱包A]] 午餐 #记账\n  - -20\n");

    assert.deepEqual(parsed.frontmatter, {});
    assert.equal(parsed.body, "- [[钱包A]] 午餐 #记账\n  - -20\n");
    assert.equal(parsed.bodyStartLine, 1);
  });

  it("falls back to the original body when the closing fence is missing", () => {
    const content = "---\ntitle: Broken\n- [[钱包A]] 午餐 #记账\n";
    const parsed = parseFrontmatterDirect(content);

    assert.deepEqual(parsed.frontmatter, {});
    assert.equal(parsed.body, content);
    assert.equal(parsed.bodyStartLine, 1);
  });

  it("parses scalar, comma, inline array, and block list values without changing coercion", () => {
    const parsed = parseFrontmatterDirect(`---
title: "钱包"
aliases: 主钱包, 现金
tags: [wallet, 记账]
projects:
  - "装修"
  - 旅行
---
- body
`);

    assert.deepEqual(parsed.frontmatter, {
      title: "钱包",
      aliases: ["主钱包", "现金"],
      tags: ["wallet", "记账"],
      projects: ["装修", "旅行"]
    });
    assert.equal(parsed.body, "\n- body\n");
    assert.equal(parsed.bodyStartLine, 9);
  });

  it("keeps the markdown-parser export path and snapshot helper behavior stable", () => {
    const content = "---\nname: 华鼎装饰\nsupertags:\n  - project\n---\n";

    assert.deepEqual(parseFrontmatter(content), parseFrontmatterDirect(content));
    assert.deepEqual(snapshotFromMarkdown("Projects/华鼎装饰.md", content).frontmatter, {
      name: "华鼎装饰",
      supertags: ["project"]
    });
  });
});
