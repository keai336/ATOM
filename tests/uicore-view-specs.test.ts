import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { App } from "obsidian";
import { LifeOSUICore } from "../src/view/uicore";
import { exportFileName } from "../src/view/views/shared";
import { FakeElement } from "./test-utils";

describe("UICore view specs", () => {
  it("renders bounded list views with progressive fallback and source-open behavior", () => {
    const opened: Array<{ path: string; line?: number }> = [];
    const app = fakeApp(opened);
    const container = new FakeElement();
    const longTitle = "这是一条很长很长的中文列表标题用于验证不会依赖固定短文本才能渲染";

    LifeOSUICore.renderListView(container as never, {
      app,
      title: "共享列表",
      items: [
        { title: longTitle, sourcePath: "01 日记/2026-05-24.md", line: 12 },
        { title: "第二条", sourcePath: "01 日记/2026-05-25.md", line: 3 },
        { title: "第三条", sourcePath: "01 日记/2026-05-26.md", line: 4 }
      ],
      pageSize: 2,
      autoLoad: false,
      item: (item) => ({
        title: item.title,
        meta: ["元信息", "中文标签"],
        value: "42",
        sourcePath: item.sourcePath,
        line: item.line
      })
    });

    assert.ok(container.findByClass("atom-uicore-list-view"));
    assert.ok(container.findByClass("atom-uicore-bounded-list"));
    assert.equal(allByClass(container, "atom-uicore-list-row").length, 2);
    assert.match(container.textContent, /共享列表/);
    assert.match(container.textContent, new RegExp(longTitle));
    assert.doesNotMatch(container.textContent, /第三条/);

    const firstRow = allByClass(container, "atom-uicore-list-row")[0];
    assert.ok(firstRow?.classes.has("atom-source-openable"));
    firstRow?.click();
    assert.deepEqual(opened[0], { path: "01 日记/2026-05-24.md", line: 12 });

    const button = container.findByClass("atom-progressive-button");
    assert.ok(button);
    assert.match(container.textContent, /共享列表 2 \/ 3/);
    button.click();
    assert.equal(allByClass(container, "atom-uicore-list-row").length, 3);
    assert.match(container.textContent, /第三条/);
    assert.equal(button.style.display, "none");
  });

  it("renders record lists with transaction classes, tags, amount labels, and bounded loading", () => {
    const opened: Array<{ path: string; line?: number }> = [];
    const container = new FakeElement();
    const records = [
      { title: "订阅服务", amount: -19.9, date: "05/24", tags: ["订阅", "[[04 项目/Alpha|Alpha]]"], sourcePath: "01 日记/2026-05-24.md", line: 9 },
      { title: "退款", amount: 8, date: "05/25", tags: ["收入"], sourcePath: "01 日记/2026-05-25.md", line: 4 }
    ];

    LifeOSUICore.renderRecordList(container as never, {
      app: fakeApp(opened),
      title: "交易记录",
      items: records,
      pageSize: 1,
      displayText: (item) => item.title,
      date: (item) => item.date,
      tags: (item) => item.tags,
      amount: (item) => item.amount,
      source: (item) => ({ sourcePath: item.sourcePath, line: item.line })
    });

    assert.ok(container.findByClass("atom-record-list"));
    assert.ok(container.findByClass("atom-transaction-list"));
    assert.ok(container.findByClass("atom-uicore-bounded-list"));
    assert.equal(allByClass(container, "atom-record-row").length, 1);
    assert.match(container.textContent, /订阅服务/);
    assert.match(container.textContent, /-¥19\.90/);
    assert.match(container.textContent, /Alpha/);

    allByClass(container, "atom-record-row")[0]?.click();
    assert.deepEqual(opened[0], { path: "01 日记/2026-05-24.md", line: 9 });

    container.findByClass("atom-progressive-button")?.click();
    assert.equal(allByClass(container, "atom-record-row").length, 2);
    assert.match(container.textContent, /退款/);
  });

  it("renders timeline specs with bounded auto-load fallback and source evidence", () => {
    const opened: Array<{ path: string; line?: number }> = [];
    const container = new FakeElement();

    LifeOSUICore.renderTimeline(container as never, {
      app: fakeApp(opened),
      title: "事件时间线",
      items: [
        { title: "复盘会议", sourcePath: "02 事件/会议.md", line: 5, occurredAt: Date.parse("2026-05-24"), time: 2 },
        { title: "情绪记录", sourcePath: "01 日记/2026-05-25.md", line: 8, occurredAt: Date.parse("2026-05-25"), emotion: -1 }
      ],
      pageSize: 1,
      item: (item) => item
    });

    assert.ok(container.findByClass("atom-uicore-timeline"));
    assert.ok(container.findByClass("atom-uicore-bounded-list"));
    assert.ok(container.findByClass("atom-progressive-footer")?.classes.has("is-auto"));
    assert.equal(allByClass(container, "atom-timeline-item").length, 1);
    assert.match(container.textContent, /复盘会议/);
    assert.match(container.textContent, /R:/);

    allByClass(container, "atom-timeline-item")[0]?.click();
    assert.deepEqual(opened[0], { path: "02 事件/会议.md", line: 5 });

    container.findByClass("atom-progressive-button")?.click();
    assert.equal(allByClass(container, "atom-timeline-item").length, 2);
    assert.match(container.textContent, /情绪记录/);
  });

  it("renders compass lists through the shared bounded progressive primitive", () => {
    const container = new FakeElement();

    LifeOSUICore.renderCompassList(container as never, {
      label: "项目",
      items: ["健康", "学习"],
      pageSize: 1,
      autoLoad: false,
      renderItem: (list, item, index) => {
        const row = list.createDiv({ cls: "atom-rank-row" });
        row.createDiv({ cls: "atom-rank-index", text: String(index + 1) });
        row.createDiv({ cls: "atom-rank-name", text: item });
      }
    });

    assert.ok(container.findByClass("atom-uicore-compass-list"));
    assert.ok(container.findByClass("atom-uicore-bounded-list"));
    assert.ok(container.findByClass("atom-rank-list"));
    assert.equal(allByClass(container, "atom-rank-row").length, 1);
    assert.match(container.textContent, /项目 1 \/ 2/);
    container.findByClass("atom-progressive-button")?.click();
    assert.equal(allByClass(container, "atom-rank-row").length, 2);
    assert.match(container.textContent, /学习/);
  });

  it("renders rank lists as bounded progressive core lists", () => {
    const container = new FakeElement();

    LifeOSUICore.renderRankList(container as never, {
      label: "分类排行",
      rows: [
        { label: "餐饮", value: 120, money: -120, count: 3 },
        { label: "交通", value: 80, money: -80, count: 2 },
        { label: "收入", value: 50, money: 50, count: 1 }
      ],
      pageSize: 2,
      autoLoad: false
    });

    assert.ok(container.findByClass("atom-uicore-bounded-list"));
    assert.ok(container.findByClass("atom-rank-list"));
    assert.equal(allByClass(container, "atom-rank-row").length, 2);
    assert.match(container.textContent, /分类排行 2 \/ 3/);
    container.findByClass("atom-progressive-button")?.click();
    assert.equal(allByClass(container, "atom-rank-row").length, 3);
    assert.match(container.textContent, /收入/);
  });

  it("renders empty states inside bounded modules", () => {
    const container = new FakeElement();

    LifeOSUICore.renderBoundedList(container as never, {
      title: "空列表",
      items: [],
      emptyTitle: "没有项目",
      emptyDetail: "当前筛选条件下没有项目。",
      renderItem: () => undefined
    });

    assert.ok(container.findByClass("atom-uicore-bounded-list"));
    assert.ok(container.findByClass("atom-empty"));
    assert.match(container.textContent, /没有项目/);
    assert.match(container.textContent, /当前筛选条件下没有项目/);
  });

  it("uses atom-only naming for generated CSV exports", () => {
    const name = exportFileName("事件流");
    assert.match(name, /^atom-事件流-\d{4}-\d{2}-\d{2}\.csv$/);
    assert.doesNotMatch(name, /^lifeos-/);
  });
});

function fakeApp(opened: Array<{ path: string; line?: number }>): App {
  return {
    workspace: {
      openLinkText: async (path: string, _sourcePath: string, _newLeaf: boolean, openState?: { eState?: { line?: number } }) => {
        opened.push({ path, line: openState?.eState?.line });
      }
    }
  } as unknown as App;
}

function allByClass(root: FakeElement, className: string): FakeElement[] {
  const matches: FakeElement[] = [];
  const visit = (node: FakeElement) => {
    if (node.classes.has(className)) matches.push(node);
    for (const child of node.children) visit(child);
  };
  visit(root);
  return matches;
}
