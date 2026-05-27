import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { App } from "obsidian";
import { registerWalletProfileView } from "../src/apps/collections/finance/wallet/views/wallet-profile";
import { registerProjectProfileView } from "../src/apps/project/views/project-profile";
import type { AtomRecord, DatasetDebugTrace, LifeOSDataset, ObjectRecord } from "../src/types";
import { ViewRegistry } from "../src/view/view-registry";
import { FakeElement } from "./test-utils";

describe("profile explanation UI", () => {
  it("keeps project profile inclusion explanations hidden unless debug mode is enabled", async () => {
    const registry = new ViewRegistry();
    registerProjectProfileView(registry);
    const container = new FakeElement();
    const debugContainer = new FakeElement();
    const atom = activityAtom("atom:bill", "项目付款", "bill");
    const object = profileObject("project", "项目", "华鼎装饰", "04 项目/华鼎装饰.md");
    const context = {
      app: fakeApp("04 项目/华鼎装饰.md"),
      consumers: {
        project: {
          profile: async () => profileDataset("project.profile", object, [atom], "object:华鼎装饰", "#记账 -> wallet/#记账")
        }
      }
    } as never;

    await registry.render("project-profile", container as never, context);

    assert.doesNotMatch(container.textContent, /解释 \/ 排查/);
    assert.equal(container.findByClass("atom-profile-explanation"), null);

    await registry.render("project-profile", debugContainer as never, context, { debug: "true" });

    assert.match(debugContainer.textContent, /解释 \/ 排查/);
    assert.match(debugContainer.textContent, /项目 · 华鼎装饰/);
    assert.match(debugContainer.textContent, /纳入范围/);
    assert.match(debugContainer.textContent, /object:华鼎装饰/);
    assert.match(debugContainer.textContent, /协议归属/);
    assert.match(debugContainer.textContent, /#记账 -> wallet\/#记账/);
    const explanation = debugContainer.findByClass("atom-profile-explanation");
    assert.ok(explanation);
    assert.equal(explanation.tagName, "details");
    assert.equal(explanation.getAttribute("open"), null);
    assert.equal(explanation.getAttribute("data-profile-explanation"), "collapsed");
    assert.ok(debugContainer.findByClass("atom-profile-explanation-toggle"));
    assert.ok(debugContainer.findByClass("atom-profile-explanation-summary"));
    assert.ok(debugContainer.findByClass("atom-profile-explanation-record"));
  });

  it("renders wallet profile explanations with wallet-specific link and protocol reasons in debug mode", async () => {
    const registry = new ViewRegistry();
    registerWalletProfileView(registry);
    const container = new FakeElement();
    const atom = activityAtom("atom:bill", "钱包付款", "bill");
    const object = profileObject("wallet", "钱包", "中国银行", "03 钱包/中国银行.md");

    await registry.render("wallet-profile", container as never, {
      app: fakeApp("03 钱包/中国银行.md"),
      consumers: {
        wallet: {
          profile: async () => walletProfileDataset(object, [atom], "wallet:中国银行", "BILL=2026-05-20 -> wallet/BILL")
        }
      }
    } as never, { debug: "true" });

    assert.match(container.textContent, /解释 \/ 排查/);
    assert.match(container.textContent, /钱包 · 中国银行/);
    assert.match(container.textContent, /wallet:中国银行/);
    assert.match(container.textContent, /BILL=2026-05-20 -> wallet\/BILL/);
    const explanation = container.findByClass("atom-profile-explanation");
    assert.ok(explanation);
    assert.equal(explanation.tagName, "details");
    assert.equal(explanation.getAttribute("open"), null);
    assert.ok(container.findByClass("atom-profile-explanation-step"));
    assert.ok(container.findByClass("atom-profile-explanation-reasons"));
  });
});

function profileDataset(
  kind: string,
  object: ObjectRecord,
  atoms: AtomRecord[],
  linkDetail: string,
  protocolDetail: string
): LifeOSDataset {
  return {
    kind,
    generatedAt: Date.now(),
    source: "query",
    items: [{
      object,
      config: { status: "进行中" },
      timeline: atoms,
      events: atoms.filter((atom) => atom.atomType === "event"),
      transactions: atoms.filter((atom) => atom.atomType === "bill")
    }],
    metrics: { atoms: atoms.length, totalTime: 0, net: -500 },
    debugTrace: trace(kind, object, atoms, linkDetail, protocolDetail)
  };
}

function walletProfileDataset(
  object: ObjectRecord,
  atoms: AtomRecord[],
  linkDetail: string,
  protocolDetail: string
): LifeOSDataset {
  return {
    kind: "wallet.profile",
    generatedAt: Date.now(),
    source: "query",
    items: [{
      object,
      summary: { currentBalance: 1000 },
      transactions: atoms,
      relatedEvents: [],
      upcomingBills: []
    }],
    metrics: { atoms: atoms.length, net: -500 },
    debugTrace: trace("wallet.profile", object, atoms, linkDetail, protocolDetail)
  };
}

function trace(
  kind: string,
  object: ObjectRecord,
  atoms: AtomRecord[],
  linkDetail: string,
  protocolDetail: string
): DatasetDebugTrace {
  return {
    kind: `${kind}.debugTrace`,
    generatedAt: Date.now(),
    source: "query",
    object: {
      objectId: object.objectId,
      objectType: object.objectType,
      name: object.name,
      sourcePath: object.sourcePath,
      supertag: object.supertag
    },
    steps: [
      { stage: "selector", label: "对象已解析", detail: object.sourcePath, count: 1 },
      { stage: "projection", label: "未命中 profile projection，使用 live query", detail: "query", count: 0 },
      { stage: "link-scope", label: "非 source 直接链接纳入", detail: linkDetail, count: atoms.length },
      { stage: "protocol", label: "协议 token owner", detail: protocolDetail, count: 1 }
    ],
    records: atoms.map((atom) => ({
      atomId: atom.atomId,
      atomType: atom.atomType,
      sourcePath: atom.sourcePath,
      line: atom.line,
      displayText: atom.displayText,
      included: true,
      reasons: [
        { stage: "link-scope", label: "直接链接匹配对象范围", detail: linkDetail, count: 1 },
        { stage: "protocol", label: "协议 token owner", detail: protocolDetail, count: 1 },
        { stage: "atom", label: `atomType = ${atom.atomType}`, detail: atom.displayText, count: 1 }
      ]
    }))
  };
}

function profileObject(objectType: string, supertag: string, name: string, sourcePath: string): ObjectRecord {
  return {
    objectId: `object:${objectType}:${name}`,
    objectType,
    supertag,
    name,
    sourcePath,
    aliases: [],
    props: {},
    createdAt: Date.parse("2026-05-20"),
    updatedAt: Date.parse("2026-05-20"),
    sourceHash: `hash:${objectType}:${name}`
  };
}

function activityAtom(atomId: string, displayText: string, atomType: string): AtomRecord {
  return {
    atomId,
    atomType,
    sourcePath: "01 日记/2026-05-20.md",
    line: 3,
    text: displayText,
    cleanText: displayText,
    displayText,
    displayParts: [{ type: "text", text: displayText }],
    occurredAt: Date.parse("2026-05-20"),
    value: atomType === "bill" ? { amount: -500 } : { time: 1, emotion: 0 },
    rawText: displayText,
    sourceHash: `hash:${atomId}`,
    parserVersion: "test"
  };
}

function fakeApp(path: string): App {
  return {
    workspace: {
      getActiveFile: () => ({ path }),
      openLinkText: async () => undefined
    }
  } as unknown as App;
}
