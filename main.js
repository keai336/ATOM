/* LifeOS IndexedDB Runtime */
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => LifeOSPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian2 = require("obsidian");

// src/consumer/consumers.ts
var WalletConsumer = class {
  constructor(store) {
    this.store = store;
  }
  async collection() {
    return projectionDataset(this.store, "walletSummary");
  }
  async profile(walletId) {
    const object = (await this.store.queryObjects({ objectIds: [walletId] }))[0] ?? null;
    const projection = (await this.store.queryProjections({ namespace: "walletSummary", ownerId: walletId }))[0] ?? null;
    const links = object ? await this.store.queryLinks({ targetPath: object.sourcePath }) : [];
    const atoms = links.length ? await this.store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
    const extensions = atoms.length ? await this.store.queryExtensions({ ownerIds: atoms.map((atom) => atom.atomId) }) : [];
    return {
      kind: "wallet.profile",
      generatedAt: Date.now(),
      items: [{ object, projection, atoms, extensions }],
      source: projection ? "projection" : "query"
    };
  }
};
var PersonConsumer = class {
  constructor(store) {
    this.store = store;
  }
  collection() {
    return projectionDataset(this.store, "personSummary");
  }
  timeline(personId) {
    return profileTimeline(this.store, personId, "person.timeline");
  }
};
var ProjectConsumer = class {
  constructor(store) {
    this.store = store;
  }
  collection() {
    return projectionDataset(this.store, "projectSummary");
  }
};
var TaskConsumer = class {
  constructor(store) {
    this.store = store;
  }
  compass() {
    return projectionDataset(this.store, "taskSummary");
  }
};
var FinanceConsumer = class {
  constructor(store) {
    this.store = store;
  }
  dailySummary() {
    return projectionDataset(this.store, "financeDailySummary");
  }
};
var LivingCostConsumer = class {
  constructor(store) {
    this.store = store;
  }
  summary() {
    return projectionDataset(this.store, "livingCostSummary");
  }
};
var LifeOSConsumers = class {
  wallet;
  person;
  project;
  task;
  finance;
  livingCost;
  constructor(store) {
    this.wallet = new WalletConsumer(store);
    this.person = new PersonConsumer(store);
    this.project = new ProjectConsumer(store);
    this.task = new TaskConsumer(store);
    this.finance = new FinanceConsumer(store);
    this.livingCost = new LivingCostConsumer(store);
  }
};
async function projectionDataset(store, namespace) {
  const projections = await store.queryProjections({ namespace });
  return {
    kind: namespace,
    generatedAt: Date.now(),
    items: projections.map((projection) => projection.payload),
    source: "projection"
  };
}
async function profileTimeline(store, objectId, kind) {
  const object = (await store.queryObjects({ objectIds: [objectId] }))[0] ?? null;
  const links = object ? await store.queryLinks({ targetPath: object.sourcePath }) : [];
  const atoms = links.length ? await store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
  return {
    kind,
    generatedAt: Date.now(),
    items: atoms.sort((left, right) => (right.occurredAt ?? 0) - (left.occurredAt ?? 0)),
    source: "query"
  };
}

// src/constants.ts
var INDEX_SCHEMA_VERSION = 1;
var PARSER_VERSION = "0.1.0";
var CONTRACT_VERSIONS = {
  wallet: "1",
  livingCost: "1",
  source: "1",
  walletConfig: "1",
  projectConfig: "1",
  personConfig: "1",
  taskConfig: "1"
};
var PROJECTION_VERSIONS = {
  walletSummary: "1",
  personSummary: "1",
  projectSummary: "1",
  taskSummary: "1",
  financeDailySummary: "1",
  livingCostSummary: "1"
};
function contractFingerprint() {
  return Object.entries(CONTRACT_VERSIONS).map(([namespace, version]) => `${namespace}@${version}`).sort().join("|");
}

// src/diagnostics.ts
async function diagnosticsSnapshot(store, queue) {
  const stats = await store.stats();
  return {
    schemaVersion: INDEX_SCHEMA_VERSION,
    parserVersion: PARSER_VERSION,
    contractFingerprint: contractFingerprint(),
    ...stats,
    ...queue
  };
}

// src/projection/projection-engine.ts
var ProjectionRegistry = class {
  definitions = /* @__PURE__ */ new Map();
  register(definition) {
    this.definitions.set(definition.namespace, definition);
  }
  get(namespace) {
    return this.definitions.get(namespace);
  }
  list() {
    return Array.from(this.definitions.values());
  }
};
var ProjectionEngine = class {
  constructor(store, registry) {
    this.store = store;
    this.registry = registry;
  }
  async rebuildAll() {
    for (const definition of this.registry.list()) {
      await this.rebuildDefinition(definition);
    }
  }
  async recomputeDirty(limit = 50) {
    const dirty = await this.store.queryProjections({ dirty: true });
    const namespaces = new Set(dirty.slice(0, limit).map((record) => record.namespace));
    let count = 0;
    for (const namespace of namespaces) {
      const definition = this.registry.get(namespace);
      if (definition) {
        await this.rebuildDefinition(definition);
        count += 1;
      }
    }
    return count;
  }
  async markDirtyForFile(path) {
    await this.store.markProjectionDirty({ dependencies: [path] });
  }
  async rebuildDefinition(definition) {
    if (definition.objectType) {
      const objects = await this.store.queryObjects({ objectType: definition.objectType });
      for (const object of objects) {
        for (const projection of await definition.compute(this.store, object)) {
          await this.store.upsertProjection({ ...projection, dirty: false });
        }
      }
      return;
    }
    for (const projection of await definition.compute(this.store)) {
      await this.store.upsertProjection({ ...projection, dirty: false });
    }
  }
};
function projectionId(namespace, key) {
  return `${namespace}:${key}`;
}
function projectionVersion(namespace) {
  return `${namespace}@${PROJECTION_VERSIONS[namespace]}`;
}

// src/projection/builtin-projections.ts
function createDefaultProjectionRegistry() {
  const registry = new ProjectionRegistry();
  registry.register({
    namespace: "walletSummary",
    version: projectionVersion("walletSummary"),
    objectType: "wallet",
    compute: async (store, object) => object ? [await objectSummaryProjection(store, object, "walletSummary")] : []
  });
  registry.register({
    namespace: "personSummary",
    version: projectionVersion("personSummary"),
    objectType: "person",
    compute: async (store, object) => object ? [await objectSummaryProjection(store, object, "personSummary")] : []
  });
  registry.register({
    namespace: "projectSummary",
    version: projectionVersion("projectSummary"),
    objectType: "project",
    compute: async (store, object) => object ? [await objectSummaryProjection(store, object, "projectSummary")] : []
  });
  registry.register({
    namespace: "taskSummary",
    version: projectionVersion("taskSummary"),
    objectType: "task",
    compute: async (store, object) => object ? [await objectSummaryProjection(store, object, "taskSummary")] : []
  });
  registry.register({
    namespace: "financeDailySummary",
    version: projectionVersion("financeDailySummary"),
    compute: async (store) => {
      const walletExtensions = await store.queryExtensions({ namespace: "wallet" });
      const byDay = /* @__PURE__ */ new Map();
      for (const extension of walletExtensions) {
        const day = String(extension.payload.billDate ?? "undated");
        const amount = Number(extension.payload.amount ?? 0);
        byDay.set(day, (byDay.get(day) ?? 0) + amount);
      }
      return Array.from(byDay.entries()).map(([day, amount]) => ({
        projectionId: projectionId("financeDailySummary", day),
        namespace: "financeDailySummary",
        key: day,
        ownerType: "global",
        payload: { day, amount },
        dependencies: walletExtensions.map((extension) => String(extension.payload.sourcePath)).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("financeDailySummary")
      }));
    }
  });
  registry.register({
    namespace: "livingCostSummary",
    version: projectionVersion("livingCostSummary"),
    compute: async (store) => {
      const livingCost = await store.queryExtensions({ namespace: "livingCost" });
      return [{
        projectionId: projectionId("livingCostSummary", "global"),
        namespace: "livingCostSummary",
        key: "global",
        ownerType: "global",
        payload: {
          count: livingCost.length,
          totalDays: livingCost.reduce((sum, extension) => sum + Number(extension.payload.days ?? 0), 0)
        },
        dependencies: livingCost.map((extension) => String(extension.payload.sourcePath)).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("livingCostSummary")
      }];
    }
  });
  return registry;
}
async function objectSummaryProjection(store, object, namespace) {
  const links = await store.queryLinks({ targetPath: object.sourcePath });
  const atoms = links.length ? await store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
  const extensions = atoms.length ? await store.queryExtensions({ ownerIds: atoms.map((atom) => atom.atomId) }) : [];
  const walletExtensions = extensions.filter((extension) => extension.namespace === "wallet");
  const total = sumAmounts(walletExtensions);
  return {
    projectionId: projectionId(namespace, object.objectId),
    namespace,
    key: object.objectId,
    ownerType: "object",
    ownerId: object.objectId,
    payload: {
      objectId: object.objectId,
      objectType: object.objectType,
      name: object.name,
      sourcePath: object.sourcePath,
      atomCount: atoms.length,
      totalAmount: total,
      lastActivityAt: Math.max(0, ...atoms.map((atom) => atom.occurredAt ?? 0))
    },
    dependencies: [object.sourcePath, ...atoms.map((atom) => atom.sourcePath)],
    dirty: false,
    computedAt: Date.now(),
    version: namespaceVersion(namespace)
  };
}
function sumAmounts(extensions) {
  return extensions.reduce((sum, extension) => sum + Number(extension.payload.amount ?? 0), 0);
}
function namespaceVersion(namespace) {
  switch (namespace) {
    case "walletSummary":
      return projectionVersion("walletSummary");
    case "personSummary":
      return projectionVersion("personSummary");
    case "projectSummary":
      return projectionVersion("projectSummary");
    case "taskSummary":
      return projectionVersion("taskSummary");
    default:
      return `${namespace}@1`;
  }
}

// src/settings.ts
var import_obsidian = require("obsidian");
var DEFAULT_SETTINGS = {
  diaryScope: ["01 \u65E5\u8BB0"],
  eventScope: ["02 \u4E8B\u4EF6"],
  personScope: ["03 \u4EBA\u7269"],
  projectScope: ["04 \u9879\u76EE"],
  walletScope: ["\u94B1\u5305\u5408\u96C6.md", "\u8D26\u672C.md"],
  taskScope: ["04 \u9879\u76EE"],
  maxIndexBatchSize: 25,
  enableBackgroundIndex: true,
  debugMode: false
};
var LifeOSSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "LifeOS IndexedDB Runtime" });
    scopeSetting(containerEl, "Diary scope", this.plugin.settings.diaryScope, async (value) => {
      this.plugin.settings.diaryScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Event scope", this.plugin.settings.eventScope, async (value) => {
      this.plugin.settings.eventScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Person scope", this.plugin.settings.personScope, async (value) => {
      this.plugin.settings.personScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Project scope", this.plugin.settings.projectScope, async (value) => {
      this.plugin.settings.projectScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Wallet scope", this.plugin.settings.walletScope, async (value) => {
      this.plugin.settings.walletScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Task scope", this.plugin.settings.taskScope, async (value) => {
      this.plugin.settings.taskScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    new import_obsidian.Setting(containerEl).setName("Max index batch size").addText((text) => text.setValue(String(this.plugin.settings.maxIndexBatchSize)).onChange(async (value) => {
      this.plugin.settings.maxIndexBatchSize = Math.max(1, Number(value) || DEFAULT_SETTINGS.maxIndexBatchSize);
      await this.plugin.saveSettings();
    }));
    new import_obsidian.Setting(containerEl).setName("Enable background index").addToggle((toggle) => toggle.setValue(this.plugin.settings.enableBackgroundIndex).onChange(async (value) => {
      this.plugin.settings.enableBackgroundIndex = value;
      await this.plugin.saveSettings();
    }));
    new import_obsidian.Setting(containerEl).setName("Debug mode").addToggle((toggle) => toggle.setValue(this.plugin.settings.debugMode).onChange(async (value) => {
      this.plugin.settings.debugMode = value;
      await this.plugin.saveSettings();
    }));
  }
};
function scopeSetting(containerEl, name, value, onChange) {
  new import_obsidian.Setting(containerEl).setName(name).addText((text) => text.setValue(value.join(", ")).onChange(onChange));
}
function splitScope(value) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

// src/parser/hash.ts
async function stableHash(input) {
  const bytes = new TextEncoder().encode(input);
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  let hash = 2166136261;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
function stableHashSync(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

// src/contracts/contract-registry.ts
var ContractRegistry = class {
  definitions = [];
  register(definition) {
    this.definitions.push(definition);
  }
  apply(atoms, objects, context = { now: Date.now() }) {
    const extensions = [];
    for (const atom of atoms) {
      extensions.push(...this.applyRecord("atom", atom, context));
    }
    for (const object of objects) {
      extensions.push(...this.applyRecord("object", object, context));
    }
    return extensions;
  }
  fingerprint() {
    return this.definitions.map((definition) => `${definition.namespace}@${definition.version}`).sort().join("|");
  }
  list() {
    return [...this.definitions];
  }
  applyRecord(ownerType, record, context) {
    const ownerId = ownerType === "atom" ? record.atomId : record.objectId;
    return this.definitions.filter((definition) => definition.ownerType === ownerType && definition.appliesTo(record)).map((definition) => {
      try {
        const parsed = definition.parse(record);
        const payload = definition.normalize ? definition.normalize(parsed.payload) : parsed.payload;
        return {
          extensionId: `${ownerId}:${definition.namespace}:${definition.version}`,
          ownerType,
          ownerId,
          namespace: definition.namespace,
          version: definition.version,
          payload: {
            ...payload,
            sourcePath: record.sourcePath
          },
          warnings: parsed.warnings ?? [],
          sourceHash: record.sourceHash,
          updatedAt: context.now
        };
      } catch (error) {
        return {
          extensionId: `${ownerId}:${definition.namespace}:${definition.version}:${stableHashSync(String(error))}`,
          ownerType,
          ownerId,
          namespace: definition.namespace,
          version: definition.version,
          payload: { sourcePath: record.sourcePath },
          warnings: [{
            code: "contract_error",
            message: error instanceof Error ? error.message : String(error)
          }],
          sourceHash: record.sourceHash,
          updatedAt: context.now
        };
      }
    });
  }
};

// src/contracts/builtin-contracts.ts
function createDefaultContractRegistry() {
  const registry = new ContractRegistry();
  registry.register({
    namespace: "wallet",
    ownerType: "atom",
    version: CONTRACT_VERSIONS.wallet,
    appliesTo: (record) => record.atomType === "bill",
    parse: (record) => {
      const atom = record;
      const amount = typeof atom.value.amount === "number" ? atom.value.amount : null;
      const billDate = typeof atom.value.billDate === "string" ? atom.value.billDate : null;
      const installment = atom.rawText.match(/\bMULTI\s*:\s*([^\s;,，]+)/i)?.[1] ?? null;
      return {
        payload: {
          amount,
          billDate,
          occurredAt: atom.occurredAt ?? null,
          installment,
          links: atom.displayParts.filter((part) => part.type === "link").map((part) => part.target)
        }
      };
    }
  });
  registry.register({
    namespace: "livingCost",
    ownerType: "atom",
    version: CONTRACT_VERSIONS.livingCost,
    appliesTo: (record) => /\bLIFE\s*:/i.test(record.rawText),
    parse: (record) => {
      const atom = record;
      const match = atom.rawText.match(/\bLIFE\s*:\s*(\d+)(@@|@([^\s;,，]*))?/i);
      return {
        payload: {
          days: match ? Number(match[1]) : null,
          retired: match?.[2] === "@@",
          actual: match?.[3] ?? null
        }
      };
    }
  });
  registry.register({
    namespace: "source",
    ownerType: "atom",
    version: CONTRACT_VERSIONS.source,
    appliesTo: (record) => /\bSOURCE\s*:\s*\[\[/i.test(record.rawText),
    parse: (record) => {
      const source = record.rawText.match(/\bSOURCE\s*:\s*\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/i)?.[1] ?? null;
      return { payload: { source } };
    }
  });
  for (const definition of [
    ["walletConfig", "wallet", CONTRACT_VERSIONS.walletConfig],
    ["projectConfig", "project", CONTRACT_VERSIONS.projectConfig],
    ["personConfig", "person", CONTRACT_VERSIONS.personConfig],
    ["taskConfig", "task", CONTRACT_VERSIONS.taskConfig]
  ]) {
    registry.register({
      namespace: definition[0],
      ownerType: "object",
      version: definition[2],
      appliesTo: (record) => record.objectType === definition[1],
      parse: (record) => {
        const object = record;
        return {
          payload: {
            name: object.name,
            aliases: object.aliases,
            supertag: object.supertag,
            props: object.props
          }
        };
      }
    });
  }
  return registry;
}

// src/parser/registries.ts
var AtomTypeRegistry = class {
  definitions = /* @__PURE__ */ new Map();
  register(definition) {
    this.definitions.set(definition.type, definition);
  }
  resolve(text) {
    for (const definition of this.definitions.values()) {
      if (definition.matches(text)) return definition;
    }
    return {
      type: "event",
      matches: () => true,
      parseValue: () => ({})
    };
  }
  list() {
    return Array.from(this.definitions.values());
  }
};
var ObjectTypeRegistry = class {
  definitions = /* @__PURE__ */ new Map();
  register(definition) {
    this.definitions.set(definition.objectType, definition);
  }
  resolve(frontmatter) {
    const tags = frontmatterTags(frontmatter);
    for (const definition of this.definitions.values()) {
      if (definition.supertags.some((tag) => tags.includes(tag))) return definition;
    }
    return null;
  }
  list() {
    return Array.from(this.definitions.values());
  }
};
function createDefaultAtomRegistry() {
  const registry = new AtomTypeRegistry();
  registry.register({
    type: "bill",
    matches: (text) => /\bBILL\s*:/i.test(text) || /[+-]?\d+(?:\.\d+)?\s*(?:元|CNY|RMB)?/i.test(text),
    parseValue: (text) => {
      const amountMatch = text.match(/([+-]?\d+(?:\.\d+)?)\s*(?:元|CNY|RMB)?/i);
      const billMatch = text.match(/\bBILL\s*:\s*([\d-]{8,10})/i);
      return {
        amount: amountMatch ? Number(amountMatch[1]) : null,
        billDate: billMatch?.[1] ?? null
      };
    }
  });
  registry.register({
    type: "event",
    matches: () => true,
    parseValue: () => ({})
  });
  return registry;
}
function createDefaultObjectRegistry() {
  const registry = new ObjectTypeRegistry();
  registry.register({ objectType: "wallet", supertags: ["\u94B1\u5305"], version: "walletObject@1" });
  registry.register({ objectType: "person", supertags: ["\u4EBA\u7269", "\u4EBA"], version: "personObject@1" });
  registry.register({ objectType: "project", supertags: ["\u9879\u76EE"], version: "projectObject@1" });
  registry.register({ objectType: "task", supertags: ["\u4EFB\u52A1"], version: "taskObject@1" });
  return registry;
}
function frontmatterTags(frontmatter) {
  const raw = frontmatter.tags;
  if (Array.isArray(raw)) return raw.map(String).map(trimTag).filter(Boolean);
  if (typeof raw === "string") return raw.split(/[,\s]+/).map(trimTag).filter(Boolean);
  return [];
}
function trimTag(tag) {
  return tag.trim().replace(/^#/, "");
}

// src/parser/markdown-parser.ts
var MarkdownParserRuntime = class {
  atomRegistry;
  objectRegistry;
  constructor(options = {}) {
    this.atomRegistry = options.atomRegistry ?? createDefaultAtomRegistry();
    this.objectRegistry = options.objectRegistry ?? createDefaultObjectRegistry();
  }
  async parse(snapshot) {
    const contentHash = await stableHash(snapshot.content);
    const sourceFile = {
      path: snapshot.path,
      mtime: snapshot.stat.mtime,
      size: snapshot.stat.size,
      contentHash,
      indexedAt: Date.now(),
      parserVersion: PARSER_VERSION,
      contractFingerprint: contractFingerprint(),
      schemaVersion: INDEX_SCHEMA_VERSION,
      status: "indexed"
    };
    const object = this.parseObject(snapshot, contentHash);
    const { atoms, links, tags } = this.parseAtoms(snapshot, contentHash);
    return {
      sourceFile,
      objects: object ? [object] : [],
      atoms,
      links,
      tags
    };
  }
  parseObject(snapshot, sourceHash) {
    const definition = this.objectRegistry.resolve(snapshot.frontmatter);
    if (!definition) return null;
    const tags = frontmatterTags(snapshot.frontmatter);
    const name = String(snapshot.frontmatter.name ?? snapshot.frontmatter.title ?? snapshot.basename);
    const aliases = arrayFrom(snapshot.frontmatter.aliases);
    return {
      objectId: `${definition.objectType}:${stableHashSync(snapshot.path)}`,
      objectType: definition.objectType,
      supertag: tags.find((tag) => definition.supertags.includes(tag)) ?? definition.supertags[0],
      sourcePath: snapshot.path,
      name,
      aliases,
      props: { ...snapshot.frontmatter, objectProtocolVersion: definition.version },
      createdAt: timestampFrom(snapshot.frontmatter.created),
      updatedAt: timestampFrom(snapshot.frontmatter.updated),
      sourceHash
    };
  }
  parseAtoms(snapshot, sourceHash) {
    const atoms = [];
    const links = [];
    const tags = [];
    const lines = snapshot.content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const rawLine = lines[index];
      const listMatch = rawLine.match(/^\s*[-*]\s+(.*)$/);
      if (!listMatch) continue;
      const rawText = listMatch[1].trim();
      if (!rawText) continue;
      const blockMatch = rawText.match(/\s\^([A-Za-z0-9_-]+)\s*$/);
      const blockId = blockMatch?.[1];
      const withoutBlock = blockId ? rawText.replace(/\s\^[A-Za-z0-9_-]+\s*$/, "").trim() : rawText;
      const atomDefinition = this.atomRegistry.resolve(withoutBlock);
      const atomId = `atom:${stableHashSync(`${snapshot.path}:${blockId ?? index + 1}:${withoutBlock}:${PARSER_VERSION}`)}`;
      const displayParts = toDisplayParts(stripProtocolText(withoutBlock));
      const displayText = partsToText(displayParts);
      const atom = {
        atomId,
        atomType: atomDefinition.type,
        sourcePath: snapshot.path,
        blockId,
        line: index + 1,
        occurredAt: extractDate(withoutBlock, snapshot.path),
        text: withoutBlock,
        cleanText: stripProtocolText(withoutBlock),
        displayText,
        displayParts,
        value: atomDefinition.parseValue(withoutBlock),
        rawText,
        sourceHash,
        parserVersion: PARSER_VERSION
      };
      atoms.push(atom);
      links.push(...extractLinks(atomId, withoutBlock));
      tags.push(...extractTags(atomId, withoutBlock));
    }
    return { atoms, links, tags };
  }
};
function stripProtocolText(text) {
  return text.replace(/\bBILL\s*:\s*[\d-]{8,10}/gi, "").replace(/\bLIFE\s*:\s*\d+(?:@@|@[^\s;,，]*)?/gi, "").replace(/\bMULTI\s*:\s*[^\s;,，]+/gi, "").replace(/\bSOURCE\s*:\s*\[\[[^\]]+\]\]/gi, "").replace(/\s+/g, " ").trim();
}
function toDisplayParts(text) {
  const parts = [];
  const linkRegex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let lastIndex = 0;
  let match;
  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push({ type: "text", text: text.slice(lastIndex, match.index) });
    const target = match[1].trim();
    const alias = match[2]?.trim();
    parts.push({ type: "link", target, alias, text: alias ?? target });
    lastIndex = linkRegex.lastIndex;
  }
  if (lastIndex < text.length) parts.push({ type: "text", text: text.slice(lastIndex) });
  return parts.length ? parts : [{ type: "text", text }];
}
function partsToText(parts) {
  return parts.map((part) => part.type === "link" ? part.text : part.text).join("").replace(/\s+/g, " ").trim();
}
function extractLinks(atomId, text) {
  const links = [];
  const regex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match;
  let position = 0;
  while ((match = regex.exec(text)) !== null) {
    const targetName = match[1].trim();
    const alias = match[2]?.trim();
    const before = text.slice(Math.max(0, match.index - 16), match.index).toUpperCase();
    const role = before.includes("SOURCE:") ? "source" : position === 0 ? "object" : "unknown";
    links.push({
      id: `${atomId}:link:${position}`,
      atomId,
      targetPath: `${targetName}.md`,
      targetName,
      alias,
      role,
      position
    });
    position += 1;
  }
  return links;
}
function extractTags(atomId, text) {
  const tags = [];
  const regex = /(^|\s)#([\p{L}\p{N}_/-]+)/gu;
  let match;
  let position = 0;
  while ((match = regex.exec(text)) !== null) {
    tags.push({
      id: `${atomId}:tag:${position}`,
      atomId,
      tag: match[2],
      role: "content"
    });
    position += 1;
  }
  return tags;
}
function extractDate(text, path) {
  const match = text.match(/\b(\d{4}-\d{2}-\d{2})\b/) ?? path.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (!match) return void 0;
  const time = Date.parse(match[1]);
  return Number.isFinite(time) ? time : void 0;
}
function arrayFrom(value) {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.length > 0) return value.split(",").map((item) => item.trim()).filter(Boolean);
  return [];
}
function timestampFrom(value) {
  if (!value) return void 0;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : void 0;
}

// src/index/source-indexer.ts
var SourceIndexer = class {
  constructor(options) {
    this.options = options;
    this.parser = options.parser ?? new MarkdownParserRuntime();
    this.contracts = options.contracts ?? createDefaultContractRegistry();
  }
  parser;
  contracts;
  queue = /* @__PURE__ */ new Map();
  timer = null;
  running = false;
  state = {
    pending: 0,
    completed: 0,
    lastIndexDuration: 0,
    errors: [],
    warnings: []
  };
  queueState() {
    return { ...this.state, errors: [...this.state.errors], warnings: [...this.state.warnings] };
  }
  async fullRebuild() {
    const started = Date.now();
    await this.options.store.reset();
    if (!this.options.vault) {
      this.state.lastIndexDuration = Date.now() - started;
      return;
    }
    const files = this.options.vault.getMarkdownFiles();
    for (const file of files) this.queue.set(file.path, file);
    await this.drainQueue();
    await this.options.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
    await this.options.store.setMeta("parserVersion", PARSER_VERSION);
    await this.options.store.setMeta("contractFingerprint", contractFingerprint());
    await this.options.store.setMeta("lastFullIndexAt", Date.now());
    this.state.lastIndexDuration = Date.now() - started;
  }
  async scanVault() {
    if (!this.options.vault) return;
    const started = Date.now();
    const current = new Map(this.options.vault.getMarkdownFiles().map((file) => [file.path, file]));
    const existing = await this.options.store.listSourceFiles();
    for (const file of current.values()) {
      const previous = await this.options.store.getSourceFile(file.path);
      if (!previous || previous.status !== "indexed" || previous.mtime !== file.stat.mtime || previous.size !== file.stat.size) {
        this.queue.set(file.path, file);
      }
    }
    for (const record of existing) {
      if (record.status !== "deleted" && !current.has(record.path)) {
        await this.options.store.deleteFileIndex(record.path);
      }
    }
    await this.drainQueue();
    this.state.lastIndexDuration = Date.now() - started;
  }
  enqueueFile(file, debounceMs = 250) {
    this.queue.set(file.path, file);
    this.state.pending = this.queue.size;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.drainQueue();
    }, debounceMs);
  }
  async deleteFile(path) {
    await this.options.store.deleteFileIndex(path);
    await this.options.store.markProjectionDirty({ dependencies: [path] });
  }
  async reindexSnapshot(snapshot) {
    await this.indexSnapshot(snapshot);
  }
  async diagnostics() {
    const base = this.options.getDiagnosticsBase();
    return {
      ...base,
      queuePending: this.state.pending,
      queueCompleted: this.state.completed,
      lastIndexDuration: this.state.lastIndexDuration,
      errors: [...this.state.errors],
      warnings: [...this.state.warnings]
    };
  }
  async drainQueue() {
    if (this.running) return;
    this.running = true;
    const started = Date.now();
    try {
      while (this.queue.size > 0) {
        const batch = Array.from(this.queue.values()).slice(0, Math.max(1, this.options.batchSize));
        for (const item of batch) this.queue.delete(item.path);
        this.state.pending = this.queue.size;
        for (const item of batch) {
          try {
            const snapshot = await this.toSnapshot(item);
            const previous = await this.options.store.getSourceFile(snapshot.path);
            const hash = await stableHash(snapshot.content);
            if (previous && previous.contentHash === hash && previous.parserVersion === PARSER_VERSION && previous.contractFingerprint === contractFingerprint()) {
              continue;
            }
            await this.indexSnapshot(snapshot);
            this.state.completed += 1;
          } catch (error) {
            this.state.errors.push(error instanceof Error ? error.message : String(error));
          }
        }
        await nextTick();
      }
    } finally {
      this.state.lastIndexDuration = Date.now() - started;
      this.running = false;
    }
  }
  async indexSnapshot(snapshot) {
    const parsed = await this.parser.parse(snapshot);
    const extensions = this.contracts.apply(parsed.atoms, parsed.objects);
    const warnings = extensions.flatMap((extension) => extension.warnings.map((warning) => `${extension.namespace}:${warning.message}`));
    this.state.warnings.push(...warnings);
    await this.options.store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    await this.options.store.markProjectionDirty({ dependencies: [snapshot.path] });
  }
  async toSnapshot(item) {
    if ("content" in item) return item;
    if (!this.options.vault) throw new Error("Vault is required to read TFile content");
    const content = await this.options.vault.cachedRead(item);
    const metadata = this.options.metadataCache?.getFileCache(item)?.frontmatter ?? {};
    return {
      path: item.path,
      basename: item.basename,
      stat: {
        mtime: item.stat.mtime,
        size: item.stat.size
      },
      content,
      frontmatter: metadata
    };
  }
};
function nextTick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// src/index/index-store.ts
var STORE_NAMES = [
  "sourceFiles",
  "objects",
  "atoms",
  "atomLinks",
  "atomTags",
  "extensions",
  "projections",
  "meta"
];
function matchObject(record, query = {}) {
  return (!query.objectType || record.objectType === query.objectType) && (!query.supertag || record.supertag === query.supertag) && (!query.sourcePath || record.sourcePath === query.sourcePath) && (!query.objectIds || query.objectIds.includes(record.objectId));
}
function matchAtom(record, query = {}) {
  return (!query.atomType || record.atomType === query.atomType) && (!query.sourcePath || record.sourcePath === query.sourcePath) && (!query.atomIds || query.atomIds.includes(record.atomId)) && (query.occurredAfter === void 0 || (record.occurredAt ?? 0) >= query.occurredAfter) && (query.occurredBefore === void 0 || (record.occurredAt ?? Number.MAX_SAFE_INTEGER) <= query.occurredBefore);
}
function matchLink(record, query = {}) {
  return (!query.atomId || record.atomId === query.atomId) && (!query.atomIds || query.atomIds.includes(record.atomId)) && (!query.targetPath || record.targetPath === query.targetPath) && (!query.role || record.role === query.role);
}
function matchTag(record, query = {}) {
  return (!query.atomId || record.atomId === query.atomId) && (!query.tag || record.tag === query.tag) && (!query.role || record.role === query.role);
}
function matchExtension(record, query = {}) {
  return (!query.ownerType || record.ownerType === query.ownerType) && (!query.ownerId || record.ownerId === query.ownerId) && (!query.ownerIds || query.ownerIds.includes(record.ownerId)) && (!query.namespace || record.namespace === query.namespace) && (!query.version || record.version === query.version);
}
function matchProjection(record, query = {}) {
  return (!query.namespace || record.namespace === query.namespace) && (!query.key || record.key === query.key) && (!query.ownerId || record.ownerId === query.ownerId) && (query.dirty === void 0 || record.dirty === query.dirty);
}
function matchProjectionDirty(record, query) {
  const dependencyHit = !query.dependencies?.length || query.dependencies.some((dep) => record.dependencies.includes(dep));
  return (!query.namespace || record.namespace === query.namespace) && (!query.ownerId || record.ownerId === query.ownerId) && dependencyHit;
}

// src/index/indexeddb-index-store.ts
var IndexedDbIndexStore = class {
  constructor(vaultIndexId) {
    this.vaultIndexId = vaultIndexId;
  }
  db = null;
  async open() {
    if (this.db) return;
    const indexedDb = globalThis.indexedDB;
    if (!indexedDb) throw new Error("IndexedDB is not available");
    this.db = await new Promise((resolve, reject) => {
      const request = indexedDb.open(`lifeos-index-${this.vaultIndexId}`, INDEX_SCHEMA_VERSION);
      request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
      request.onsuccess = () => resolve(request.result);
      request.onupgradeneeded = () => {
        const db = request.result;
        ensureObjectStore(db, "sourceFiles", "path", [
          "mtime",
          "contentHash",
          "status"
        ]);
        ensureObjectStore(db, "objects", "objectId", [
          "objectType",
          "supertag",
          "sourcePath",
          "name"
        ]);
        ensureObjectStore(db, "atoms", "atomId", [
          "atomType",
          "sourcePath",
          "occurredAt",
          "sourceHash"
        ]);
        ensureObjectStore(db, "atomLinks", "id", [
          "atomId",
          "targetPath",
          "role"
        ]);
        ensureObjectStore(db, "atomTags", "id", [
          "atomId",
          "tag",
          "role"
        ]);
        ensureObjectStore(db, "extensions", "extensionId", [
          "ownerId",
          "ownerType",
          "namespace",
          "version"
        ]);
        ensureObjectStore(db, "projections", "projectionId", [
          "namespace",
          "key",
          "ownerId",
          "dirty"
        ]);
        ensureObjectStore(db, "meta", "key", []);
      };
    });
  }
  async close() {
    this.db?.close();
    this.db = null;
  }
  async reset() {
    const db = this.requireDb();
    await this.transaction(STORE_NAMES, "readwrite", (stores) => {
      for (const store of stores.values()) store.clear();
    });
    await this.setMeta("schemaVersion", db.version);
  }
  async getMeta(key) {
    const record = await this.get("meta", key);
    return record ? record.value : null;
  }
  async setMeta(key, value) {
    await this.put("meta", { key, value });
  }
  async upsertSourceFile(record) {
    await this.put("sourceFiles", record);
  }
  async getSourceFile(path) {
    return this.get("sourceFiles", path);
  }
  async listSourceFiles() {
    return this.all("sourceFiles");
  }
  async replaceFileIndex(sourcePath, data) {
    await this.transaction(["sourceFiles", "objects", "atoms", "atomLinks", "atomTags", "extensions"], "readwrite", (stores) => {
      deleteByPredicate(stores.get("objects"), (record) => record.sourcePath === sourcePath);
      const deletedAtomIds = /* @__PURE__ */ new Set();
      deleteByPredicate(stores.get("atoms"), (record) => {
        if (record.sourcePath !== sourcePath) return false;
        deletedAtomIds.add(record.atomId);
        return true;
      });
      deleteByPredicate(stores.get("atomLinks"), (record) => deletedAtomIds.has(record.atomId));
      deleteByPredicate(stores.get("atomTags"), (record) => deletedAtomIds.has(record.atomId));
      deleteByPredicate(stores.get("extensions"), (record) => deletedAtomIds.has(record.ownerId) || record.payload.sourcePath === sourcePath);
      stores.get("sourceFiles")?.put(data.sourceFile);
      for (const object of data.objects) stores.get("objects")?.put(object);
      for (const atom of data.atoms) stores.get("atoms")?.put(atom);
      for (const link of data.links) stores.get("atomLinks")?.put(link);
      for (const tag of data.tags) stores.get("atomTags")?.put(tag);
      for (const extension of data.extensions) stores.get("extensions")?.put(extension);
    });
  }
  async deleteFileIndex(sourcePath) {
    const deleted = {
      path: sourcePath,
      mtime: 0,
      size: 0,
      contentHash: "",
      indexedAt: Date.now(),
      parserVersion: "",
      contractFingerprint: "",
      schemaVersion: 0,
      status: "deleted"
    };
    await this.replaceFileIndex(sourcePath, {
      sourceFile: deleted,
      objects: [],
      atoms: [],
      links: [],
      tags: [],
      extensions: []
    });
  }
  async queryObjects(query = {}) {
    return (await this.all("objects")).filter((record) => matchObject(record, query));
  }
  async queryAtoms(query = {}) {
    return (await this.all("atoms")).filter((record) => matchAtom(record, query));
  }
  async queryLinks(query = {}) {
    return (await this.all("atomLinks")).filter((record) => matchLink(record, query));
  }
  async queryTags(query = {}) {
    return (await this.all("atomTags")).filter((record) => matchTag(record, query));
  }
  async queryExtensions(query = {}) {
    return (await this.all("extensions")).filter((record) => matchExtension(record, query));
  }
  async queryProjections(query = {}) {
    return (await this.all("projections")).filter((record) => matchProjection(record, query));
  }
  async upsertProjection(record) {
    await this.put("projections", record);
  }
  async markProjectionDirty(query) {
    const projections = await this.queryProjections({});
    await this.transaction(["projections"], "readwrite", (stores) => {
      const store = stores.get("projections");
      for (const projection of projections) {
        if (matchProjectionDirty(projection, query)) store?.put({ ...projection, dirty: true });
      }
    });
  }
  async stats() {
    const [sourceFiles, atoms, objects, extensions, projections] = await Promise.all([
      this.all("sourceFiles"),
      this.all("atoms"),
      this.all("objects"),
      this.all("extensions"),
      this.all("projections")
    ]);
    return {
      sourceFiles: sourceFiles.length,
      atoms: atoms.length,
      objects: objects.length,
      extensions: extensions.length,
      projections: projections.length,
      dirtyProjections: projections.filter((record) => record.dirty).length
    };
  }
  requireDb() {
    if (!this.db) throw new Error("IndexStore is not open");
    return this.db;
  }
  async get(storeName, key) {
    return this.request(this.requireDb().transaction(storeName, "readonly").objectStore(storeName).get(key)).then((result) => result ?? null);
  }
  async put(storeName, value) {
    await this.request(this.requireDb().transaction(storeName, "readwrite").objectStore(storeName).put(value));
  }
  async all(storeName) {
    return this.request(this.requireDb().transaction(storeName, "readonly").objectStore(storeName).getAll());
  }
  async request(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
    });
  }
  async transaction(storeNames, mode, run) {
    const tx = this.requireDb().transaction([...storeNames], mode);
    const stores = /* @__PURE__ */ new Map();
    for (const name of storeNames) stores.set(name, tx.objectStore(name));
    run(stores);
    await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  }
};
function ensureObjectStore(db, name, keyPath, indexes) {
  if (db.objectStoreNames.contains(name)) return;
  const store = db.createObjectStore(name, { keyPath });
  for (const indexName of indexes) {
    if (!store.indexNames.contains(indexName)) store.createIndex(indexName, indexName, { unique: false });
  }
}
function deleteByPredicate(store, predicate) {
  if (!store) return;
  const cursorRequest = store.openCursor();
  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (!cursor) return;
    if (predicate(cursor.value)) cursor.delete();
    cursor.continue();
  };
}

// src/index/memory-index-store.ts
var MemoryIndexStore = class {
  sourceFiles = /* @__PURE__ */ new Map();
  objects = /* @__PURE__ */ new Map();
  atoms = /* @__PURE__ */ new Map();
  atomLinks = /* @__PURE__ */ new Map();
  atomTags = /* @__PURE__ */ new Map();
  extensions = /* @__PURE__ */ new Map();
  projections = /* @__PURE__ */ new Map();
  meta = /* @__PURE__ */ new Map();
  async open() {
  }
  async close() {
  }
  async reset() {
    this.sourceFiles.clear();
    this.objects.clear();
    this.atoms.clear();
    this.atomLinks.clear();
    this.atomTags.clear();
    this.extensions.clear();
    this.projections.clear();
    this.meta.clear();
  }
  async getMeta(key) {
    return this.meta.has(key) ? this.meta.get(key) : null;
  }
  async setMeta(key, value) {
    this.meta.set(key, value);
  }
  async upsertSourceFile(record) {
    this.sourceFiles.set(record.path, record);
  }
  async getSourceFile(path) {
    return this.sourceFiles.get(path) ?? null;
  }
  async listSourceFiles() {
    return Array.from(this.sourceFiles.values());
  }
  async replaceFileIndex(sourcePath, data) {
    await this.deleteFileIndex(sourcePath);
    this.sourceFiles.set(data.sourceFile.path, data.sourceFile);
    for (const object of data.objects) this.objects.set(object.objectId, object);
    for (const atom of data.atoms) this.atoms.set(atom.atomId, atom);
    for (const link of data.links) this.atomLinks.set(link.id, link);
    for (const tag of data.tags) this.atomTags.set(tag.id, tag);
    for (const extension of data.extensions) this.extensions.set(extension.extensionId, extension);
  }
  async deleteFileIndex(sourcePath) {
    for (const [key, record] of this.objects) {
      if (record.sourcePath === sourcePath) this.objects.delete(key);
    }
    const deletedAtomIds = /* @__PURE__ */ new Set();
    for (const [key, record] of this.atoms) {
      if (record.sourcePath === sourcePath) {
        deletedAtomIds.add(record.atomId);
        this.atoms.delete(key);
      }
    }
    for (const [key, record] of this.atomLinks) {
      if (deletedAtomIds.has(record.atomId)) this.atomLinks.delete(key);
    }
    for (const [key, record] of this.atomTags) {
      if (deletedAtomIds.has(record.atomId)) this.atomTags.delete(key);
    }
    for (const [key, record] of this.extensions) {
      if (deletedAtomIds.has(record.ownerId) || record.payload.sourcePath === sourcePath) {
        this.extensions.delete(key);
      }
    }
    this.sourceFiles.set(sourcePath, {
      path: sourcePath,
      mtime: 0,
      size: 0,
      contentHash: "",
      indexedAt: Date.now(),
      parserVersion: "",
      contractFingerprint: "",
      schemaVersion: 0,
      status: "deleted"
    });
  }
  async queryObjects(query = {}) {
    return Array.from(this.objects.values()).filter((record) => matchObject(record, query));
  }
  async queryAtoms(query = {}) {
    return Array.from(this.atoms.values()).filter((record) => matchAtom(record, query));
  }
  async queryLinks(query = {}) {
    return Array.from(this.atomLinks.values()).filter((record) => matchLink(record, query));
  }
  async queryTags(query = {}) {
    return Array.from(this.atomTags.values()).filter((record) => matchTag(record, query));
  }
  async queryExtensions(query = {}) {
    return Array.from(this.extensions.values()).filter((record) => matchExtension(record, query));
  }
  async queryProjections(query = {}) {
    return Array.from(this.projections.values()).filter((record) => matchProjection(record, query));
  }
  async upsertProjection(record) {
    this.projections.set(record.projectionId, record);
  }
  async markProjectionDirty(query) {
    for (const [key, record] of this.projections) {
      if (matchProjectionDirty(record, query)) {
        this.projections.set(key, { ...record, dirty: true });
      }
    }
  }
  async stats() {
    return {
      sourceFiles: this.sourceFiles.size,
      atoms: this.atoms.size,
      objects: this.objects.size,
      extensions: this.extensions.size,
      projections: this.projections.size,
      dirtyProjections: Array.from(this.projections.values()).filter((record) => record.dirty).length
    };
  }
};

// src/index/store-factory.ts
async function createIndexStore(vaultIndexId) {
  if (globalThis.indexedDB) {
    try {
      const store2 = new IndexedDbIndexStore(vaultIndexId);
      await store2.open();
      return { store: store2, backend: "indexeddb" };
    } catch (error) {
      console.warn("LifeOS IndexedDB unavailable, falling back to memory store", error);
    }
  }
  const store = new MemoryIndexStore();
  await store.open();
  return { store, backend: "memory" };
}

// src/view/view-registry.ts
var ViewRegistry = class {
  renderers = /* @__PURE__ */ new Map();
  register(name, renderer) {
    this.renderers.set(name, renderer);
  }
  async render(name, container, context, params = {}) {
    const renderer = this.renderers.get(name);
    container.empty();
    if (!renderer) {
      container.createDiv({ text: `Unknown LifeOS view: ${name}` });
      return;
    }
    await renderer(container, context, params);
  }
};
function parseViewBlock(source) {
  const lines = source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const name = lines[0] ?? "diagnostics";
  const params = {};
  for (const line of lines.slice(1)) {
    const [key, ...rest] = line.split(":");
    if (key && rest.length) params[key.trim()] = rest.join(":").trim();
  }
  return { name, params };
}

// src/view/view-kit.ts
var ViewKit = class {
  static renderDisplayParts(container, parts, fallback = "") {
    container.empty();
    const safeParts = parts.length ? parts : [{ type: "text", text: fallback }];
    for (const part of safeParts) {
      if (part.type === "link") {
        container.createEl("a", {
          cls: "internal-link",
          text: part.text,
          attr: { "data-href": part.target, href: part.target }
        });
      } else {
        container.appendText(part.text);
      }
    }
  }
  static renderSourceRef(app, container, item) {
    const date = item.occurredAt ? formatDate(item.occurredAt) : pathDate(item.sourcePath);
    const ref = container.createEl("span", {
      cls: "lifeos-source-ref",
      text: `R:${date}`
    });
    ref.addEventListener("click", () => {
      void app.workspace.openLinkText(item.sourcePath, item.sourcePath, false, { eState: { line: item.line } });
    });
  }
  static renderMetricCards(container, metrics) {
    const wrap = container.createDiv({ cls: "lifeos-metrics" });
    for (const [label, value] of Object.entries(metrics)) {
      const card = wrap.createDiv({ cls: "lifeos-metric-card" });
      card.createDiv({ cls: "lifeos-metric-label", text: label });
      card.createDiv({ cls: "lifeos-metric-value", text: String(value) });
    }
  }
  static renderDataTable(container, dataset, columns) {
    const table = container.createEl("table", { cls: "lifeos-table" });
    const head = table.createEl("thead").createEl("tr");
    for (const column of columns) head.createEl("th", { text: column });
    const body = table.createEl("tbody");
    for (const item of dataset.items) {
      const row = body.createEl("tr");
      for (const column of columns) row.createEl("td", { text: String(item[column] ?? "") });
    }
  }
  static renderTimeline(app, container, atoms) {
    const timeline = container.createDiv({ cls: "lifeos-timeline" });
    for (const atom of atoms) {
      const item = timeline.createDiv({ cls: "lifeos-timeline-item" });
      const text = item.createDiv();
      this.renderDisplayParts(text, atom.displayParts, atom.displayText);
      this.renderSourceRef(app, item, atom);
    }
  }
  static renderTransactionList(app, container, atoms) {
    const tableDataset = {
      kind: "transactions",
      generatedAt: Date.now(),
      source: "query",
      items: atoms.map((atom) => ({
        date: atom.occurredAt ? formatDate(atom.occurredAt) : "",
        text: atom.displayText,
        amount: atom.value.amount ?? "",
        sourcePath: atom.sourcePath
      }))
    };
    this.renderDataTable(container, tableDataset, ["date", "text", "amount", "sourcePath"]);
    for (const atom of atoms) {
      const ref = container.createDiv();
      this.renderSourceRef(app, ref, atom);
    }
  }
  static renderFilterBar(container, onInput) {
    const bar = container.createDiv({ cls: "lifeos-filterbar" });
    const input = bar.createEl("input", {
      type: "search",
      placeholder: "Filter"
    });
    input.addEventListener("input", () => onInput(input.value));
  }
};
function formatDate(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function pathDate(path) {
  return path.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? path.split("/").pop()?.replace(/\.md$/i, "") ?? path;
}

// src/view/views.ts
function registerDefaultViews(registry, diagnostics) {
  registry.register("diagnostics", async (container) => {
    const snapshot = await diagnostics();
    container.addClass("lifeos-diagnostics");
    ViewKit.renderMetricCards(container, {
      schema: snapshot.schemaVersion,
      sources: snapshot.sourceFiles,
      atoms: snapshot.atoms,
      objects: snapshot.objects,
      extensions: snapshot.extensions,
      projections: snapshot.projections,
      dirty: snapshot.dirtyProjections,
      queue: snapshot.queuePending
    });
    const panel = container.createDiv({ cls: "lifeos-panel" });
    panel.createEl("div", { text: `parser ${snapshot.parserVersion}` });
    panel.createEl("div", { text: snapshot.contractFingerprint });
    panel.createEl("div", { text: `last index ${snapshot.lastIndexDuration}ms` });
    for (const warning of snapshot.warnings) panel.createEl("div", { text: warning });
    for (const error of snapshot.errors) panel.createEl("div", { text: error });
  });
  registry.register("wallet-collection", async (container, context) => {
    const dataset = await context.consumers.wallet.collection();
    ViewKit.renderFilterBar(container, (value) => {
      const filtered = {
        ...dataset,
        items: dataset.items.filter((item) => JSON.stringify(item).toLowerCase().includes(value.toLowerCase()))
      };
      table.empty();
      ViewKit.renderDataTable(table, filtered, ["name", "totalAmount", "atomCount", "sourcePath"]);
    });
    const table = container.createDiv();
    ViewKit.renderDataTable(table, dataset, ["name", "totalAmount", "atomCount", "sourcePath"]);
  });
  registry.register("wallet-profile", async (container, context, params) => {
    const walletId = params.id ?? "";
    const dataset = await context.consumers.wallet.profile(walletId);
    const profile = dataset.items[0];
    ViewKit.renderMetricCards(container, {
      atoms: profile.atoms?.length ?? 0,
      source: dataset.source
    });
    const atoms = Array.isArray(profile.atoms) ? profile.atoms : [];
    ViewKit.renderTransactionList(context.app, container, atoms);
  });
  registry.register("project-compass", async (container, context) => {
    const dataset = await context.consumers.project.collection();
    ViewKit.renderDataTable(container, dataset, ["name", "totalAmount", "atomCount", "sourcePath"]);
  });
  registry.register("person-compass", async (container, context) => {
    const dataset = await context.consumers.person.collection();
    ViewKit.renderDataTable(container, dataset, ["name", "atomCount", "lastActivityAt", "sourcePath"]);
  });
  registry.register("task-compass", async (container, context) => {
    const dataset = await context.consumers.task.compass();
    ViewKit.renderDataTable(container, dataset, ["name", "atomCount", "lastActivityAt", "sourcePath"]);
  });
}

// src/main.ts
var DIAGNOSTICS_VIEW_TYPE = "lifeos-index-diagnostics";
var LifeOSPlugin = class extends import_obsidian2.Plugin {
  settings = DEFAULT_SETTINGS;
  store;
  storeBackend = "memory";
  indexer;
  projectionEngine;
  consumers;
  views = new ViewRegistry();
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new LifeOSSettingTab(this.app, this));
    this.registerView(DIAGNOSTICS_VIEW_TYPE, (leaf) => new DiagnosticsView(leaf, this));
    this.addCommand({
      id: "lifeos-rebuild-index",
      name: "LifeOS: rebuild index",
      callback: async () => {
        await this.indexer.fullRebuild();
        await this.projectionEngine.rebuildAll();
        new import_obsidian2.Notice("LifeOS index rebuilt");
      }
    });
    this.addCommand({
      id: "lifeos-clear-index",
      name: "LifeOS: clear index",
      callback: async () => {
        await this.store.reset();
        new import_obsidian2.Notice("LifeOS index cleared");
      }
    });
    this.addCommand({
      id: "lifeos-reindex-current-file",
      name: "LifeOS: reindex current file",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file) return false;
        if (!checking) this.indexer.enqueueFile(file, 0);
        return true;
      }
    });
    this.addCommand({
      id: "lifeos-open-diagnostics",
      name: "LifeOS: open diagnostics",
      callback: () => this.openDiagnostics()
    });
    this.addCommand({
      id: "lifeos-export-diagnostics",
      name: "LifeOS: export diagnostics",
      callback: () => this.exportDiagnostics()
    });
    this.addCommand({
      id: "lifeos-insert-view-block",
      name: "LifeOS: insert view block",
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView);
        if (!view) return false;
        if (!checking) {
          const editor = view.editor;
          editor.replaceSelection("```lifeos-view\ndiagnostics\n```\n");
        }
        return true;
      }
    });
    this.registerMarkdownCodeBlockProcessor("lifeos-view", async (source, el) => {
      const block = parseViewBlock(source);
      await this.views.render(block.name, el, { app: this.app, consumers: this.consumers }, block.params);
    });
    this.registerEvent(this.app.vault.on("create", (file) => {
      if (file instanceof import_obsidian2.TFile && file.extension === "md" && this.settings.enableBackgroundIndex && this.indexer) this.indexer.enqueueFile(file);
    }));
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (file instanceof import_obsidian2.TFile && file.extension === "md" && this.settings.enableBackgroundIndex && this.indexer) this.indexer.enqueueFile(file);
    }));
    this.registerEvent(this.app.vault.on("delete", (file) => {
      if (file instanceof import_obsidian2.TFile && file.extension === "md" && this.indexer) void this.indexer.deleteFile(file.path);
    }));
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
      if (oldPath.endsWith(".md") && this.indexer) void this.indexer.deleteFile(oldPath);
      if (file instanceof import_obsidian2.TFile && file.extension === "md" && this.settings.enableBackgroundIndex && this.indexer) this.indexer.enqueueFile(file);
    }));
    this.app.workspace.onLayoutReady(() => {
      void this.initializeRuntime();
    });
  }
  async onunload() {
    await this.store?.close();
  }
  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  async runtimeDiagnostics() {
    const queue = this.indexer.queueState();
    return diagnosticsSnapshot(this.store, {
      queuePending: queue.pending,
      queueCompleted: queue.completed,
      lastIndexDuration: queue.lastIndexDuration,
      errors: queue.errors,
      warnings: queue.warnings
    });
  }
  async initializeRuntime() {
    const created = await createIndexStore(this.vaultIndexId());
    this.store = created.store;
    this.storeBackend = created.backend;
    await this.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
    await this.store.setMeta("parserVersion", PARSER_VERSION);
    await this.store.setMeta("contractFingerprint", contractFingerprint());
    this.consumers = new LifeOSConsumers(this.store);
    this.projectionEngine = new ProjectionEngine(this.store, createDefaultProjectionRegistry());
    this.indexer = new SourceIndexer({
      vault: this.app.vault,
      metadataCache: this.app.metadataCache,
      store: this.store,
      batchSize: this.settings.maxIndexBatchSize,
      getDiagnosticsBase: asyncBase(this)
    });
    registerDefaultViews(this.views, () => this.runtimeDiagnostics());
    if (this.settings.enableBackgroundIndex) {
      await this.indexer.scanVault();
      await this.projectionEngine.rebuildAll();
    }
  }
  vaultIndexId() {
    return btoa(unescape(encodeURIComponent(this.app.vault.getName()))).replace(/[^A-Za-z0-9_-]/g, "");
  }
  async openDiagnostics() {
    const leaf = this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: DIAGNOSTICS_VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }
  async exportDiagnostics() {
    const snapshot = await this.runtimeDiagnostics();
    const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
    const path = `lifeos-diagnostics-${stamp}.json`;
    await this.app.vault.adapter.write(path, JSON.stringify(snapshot, null, 2));
    new import_obsidian2.Notice(`LifeOS diagnostics exported: ${path}`);
  }
};
var DiagnosticsView = class extends import_obsidian2.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }
  getViewType() {
    return DIAGNOSTICS_VIEW_TYPE;
  }
  getDisplayText() {
    return "LifeOS diagnostics";
  }
  async onOpen() {
    await this.plugin.views.render("diagnostics", this.containerEl.children[1], {
      app: this.plugin.app,
      consumers: this.plugin.consumers
    });
  }
};
function asyncBase(plugin) {
  return () => ({
    schemaVersion: INDEX_SCHEMA_VERSION,
    parserVersion: PARSER_VERSION,
    contractFingerprint: contractFingerprint(),
    sourceFiles: 0,
    atoms: 0,
    objects: 0,
    extensions: 0,
    projections: 0,
    dirtyProjections: 0
  });
}
