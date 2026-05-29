import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../src/constants";
import { collectMarkdownSyntaxWarnings, MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";

describe("MarkdownParserRuntime contract", () => {
  it("parses bill atoms with wallet, billing date, source, tags, and protocol payload", async () => {
    const parsed = await parse("01 日记/2026-05-25 周一.md", `- [[现金钱包]] 午餐 #记账 #餐饮
  - -32.5
  - BILL:2026-05-25; LIFE:30; SOURCE:[[凭证/午餐]]
`);

    assert.equal(parsed.sourceFile.parserVersion, PARSER_VERSION);
    assert.equal(parsed.sourceFile.schemaVersion, INDEX_SCHEMA_VERSION);
    assert.equal(parsed.atoms.length, 1);

    const [atom] = parsed.atoms;
    assert.equal(atom.atomType, "bill");
    assert.equal(atom.parserVersion, PARSER_VERSION);
    assert.deepEqual(atom.value, { amount: -32.5, billDate: "2026-05-25" });
    assert.equal(atom.displayText, "午餐");
    assert.equal(atom.occurredAt, Date.parse("2026-05-25"));
    assert.match(atom.rawText, /LIFE:30/);
    assert.match(atom.rawText, /SOURCE:\[\[凭证\/午餐\]\]/);

    assert.deepEqual(parsed.links.map((link) => [link.targetName, link.role]), [
      ["现金钱包", "wallet"],
      ["凭证/午餐", "source"]
    ]);
    assert.deepEqual(parsed.tags.map((tag) => tag.tag), ["记账", "餐饮"]);
  });

  it("parses event focus and emotion values with object links and path date inference", async () => {
    const parsed = await parse("01 日记/2026-05-25 周一.md", `- 完成方案 [[04 项目/毕业设计]]
  - 2,-1
`);

    const [atom] = parsed.atoms;
    assert.equal(atom.atomType, "event");
    assert.deepEqual(atom.value, { money: 0, time: 2, emotion: -1, valueDefaulted: false });
    assert.equal(atom.cleanText, "完成方案");
    assert.equal(atom.occurredAt, Date.parse("2026-05-25"));
    assert.equal(parsed.links[0]?.role, "object");
    assert.equal(parsed.links[0]?.targetName, "04 项目/毕业设计");
  });

  it("defaults link-only event display text to the source file label", async () => {
    const parsed = await parse("02 事件/022 事/会议-0241.md", `- [[04 项目/毕业设计]]
  - 2,1
`);

    const [atom] = parsed.atoms;
    assert.equal(atom.atomType, "event");
    assert.equal(atom.cleanText, "会议-0241");
    assert.equal(atom.displayText, "会议-0241");
    assert.deepEqual(atom.value, { money: 0, time: 2, emotion: 1, valueDefaulted: false });
  });

  it("parses standalone frontmatter events with project links and directive tags", async () => {
    const parsed = await parse("02 事件/022 事/会议复盘.md", `---
tags:
  - 事件
项目:
  - "[[04 项目/毕业设计]]"
值: 2,1
创建时间: 2026-05-18 21:00
---
`);

    const [atom] = parsed.atoms;
    assert.equal(atom.atomType, "event");
    assert.equal(atom.line, -1);
    assert.equal(atom.cleanText, "会议复盘");
    assert.deepEqual(atom.value, { money: 0, time: 2, emotion: 1, valueDefaulted: false });
    assert.equal(parsed.links[0]?.targetName, "04 项目/毕业设计");
    assert.deepEqual(parsed.tags.map((tag) => [tag.tag, tag.role]), [["事件", "directive"]]);
  });

  it("parses frontmatter bills while preserving LIFE and repayment protocol text", async () => {
    const parsed = await parse("02 事件/021 账本/会员.md", "", {
      tags: ["记账"],
      关联: ["[[现金钱包]]"],
      值: -88,
      入账日: "2026-05-20",
      服务天数: 30,
      还款信息: "REPAY:2026-06-01@88"
    });

    const [atom] = parsed.atoms;
    assert.equal(atom.atomType, "bill");
    assert.equal(atom.line, -1);
    assert.deepEqual(atom.value, { amount: -88, billDate: "2026-05-20" });
    assert.match(atom.rawText, /LIFE:30/);
    assert.match(atom.rawText, /REPAY:2026-06-01@88/);
    assert.equal(parsed.links[0]?.role, "wallet");
    assert.equal(parsed.tags[0]?.tag, "记账");
  });

  it("keeps repayment protocol children on the parent bill and does not emit separate atoms", async () => {
    const parsed = await parse("01 日记/2026-05-25 周一.md", `- [[信用卡]] 分期消费 #记账 #贷款
  - -1200
  - REPAY:2026-06-20@400#2026-07-20@400#2026-08-20@400
`);

    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0]?.atomType, "bill");
    assert.match(parsed.atoms[0]?.rawText ?? "", /REPAY:2026-06-20@400/);
  });

  it("ignores ordinary notes, zero-value facts, and protocol-only lines", async () => {
    const parsed = await parse("Notes/random.md", `- 普通说明
- BILL:2026-05-25
- [[现金钱包]] 零值 #记账
  - 0
- 低信号事件
  - 0
`);

    assert.equal(parsed.atoms.length, 0);
    assert.equal(parsed.links.length, 0);
    assert.equal(parsed.tags.length, 0);
  });

  it("prefers explicit inline date tokens when the path has no date", async () => {
    const parsed = await parse("Inbox/today.md", `- 提交报告 @20260526 [[04 项目/毕业设计]]
  - 1
`);

    assert.equal(parsed.atoms[0]?.occurredAt, Date.parse("2026-05-26"));
  });

  it("handles extreme cases of empty or pure whitespace content without throwing errors", async () => {
    const parsed = await parse("Inbox/empty.md", "   \n\n   ");
    assert.equal(parsed.atoms.length, 0);
    assert.equal(parsed.links.length, 0);
    assert.equal(parsed.tags.length, 0);
    assert.equal(parsed.sourceFile.status, "indexed");
  });

  it("gracefully falls back when neither path nor content contains date", async () => {
    const parsed = await parse("Inbox/no-date.md", `- 任务 [[04 项目/毕业设计]]
  - 1
`);
    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0]?.occurredAt, undefined);
  });

  it("extracts multiple nested object links and attributes roles correctly", async () => {
    const parsed = await parse("01 日记/2026-05-25 周一.md", `- 会面 [[05 人际/导师]] 沟通 [[04 项目/毕业设计]] #会议
  - 2,1
`);
    assert.equal(parsed.atoms.length, 1);
    const targets = parsed.links.map((link) => [link.targetName, link.role]);
    assert.ok(targets.some(([name, role]) => name === "05 人际/导师" && role === "object"));
    assert.ok(targets.some(([name, role]) => name === "04 项目/毕业设计" && role === "object"));
    assert.deepEqual(parsed.tags.map(t => t.tag), ["会议"]);
  });

  it("handles malformed inline numeric value anomalies gracefully with filtering", async () => {
    const parsed = await parse("01 日记/2026-05-25 周一.md", `- 财务超常支出 [[信用卡]] #记账
  - invalid_number_text
  - BILL:2026-05-25;
`);
    assert.equal(parsed.atoms.length, 0); // 畸变数据安全过滤，防范产生垃圾索引
    assert.equal(parsed.links.length, 0);
    assert.equal(parsed.tags.length, 0);
  });

  it("gracefully ignores completely broken frontmatter formats and continues parsing list", async () => {
    const parsed = await parse("Inbox/broken-fm.md", `---
invalid_yaml_colon_without_space:value
---
- [[现金钱包]] 普通收入 #记账
  - 50
`);
    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0]?.value.amount, 50);
  });

  it("emits non-persistent syntax warnings for common skipped record shapes", () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-05-25 周一.md", `- [[现金钱包]] 午餐 #记账
  - BILL:2026-05-25
- 完成方案 [[04 项目/毕业设计]]
  - 30
  - 心情:5
- 复盘 [[04 项目/毕业设计]]
  - 20
  - 5
`);

    const warnings = collectMarkdownSyntaxWarnings(snapshot).join("\n");
    assert.match(warnings, /parser:bill-missing-amount/);
    assert.match(warnings, /parser:event-malformed-value-line/);
    assert.match(warnings, /parser:event-multiple-value-lines/);
  });
});

async function parse(path: string, content: string, frontmatter?: Record<string, unknown>) {
  return new MarkdownParserRuntime().parse(snapshotFromMarkdown(path, content, frontmatter));
}
