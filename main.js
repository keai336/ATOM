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

// src/consumer/query-services.ts
var AtomQueryService = class {
  constructor(store) {
    this.store = store;
  }
  query(query = {}) {
    return this.store.queryAtoms(query);
  }
  async byType(atomType) {
    return this.store.queryAtoms({ atomType });
  }
  async byDateRange(start, end) {
    return this.store.queryAtoms({ occurredAfter: start, occurredBefore: end });
  }
  async byLinkedObject(targetPath) {
    const links = await this.store.queryLinks({ targetPath });
    return links.length ? this.store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
  }
  async byTag(tag) {
    const tags = await this.store.queryTags({ tag });
    return tags.length ? this.store.queryAtoms({ atomIds: tags.map((record) => record.atomId) }) : [];
  }
  async withExtensions(query = {}) {
    const atoms = await this.store.queryAtoms(query);
    const extensions = atoms.length ? await this.store.queryExtensions({ ownerType: "atom", ownerIds: atoms.map((atom) => atom.atomId) }) : [];
    const byOwner = groupBy(extensions, (extension) => extension.ownerId);
    return atoms.map((atom) => ({ atom, extensions: byOwner.get(atom.atomId) ?? [] }));
  }
};
var ObjectQueryService = class {
  constructor(store) {
    this.store = store;
  }
  query(query = {}) {
    return this.store.queryObjects(query);
  }
  byType(objectType) {
    return this.store.queryObjects({ objectType });
  }
  bySupertag(supertag) {
    return this.store.queryObjects({ supertag });
  }
  async byPath(sourcePath) {
    return (await this.store.queryObjects({ sourcePath }))[0] ?? null;
  }
  async withExtensions(query = {}) {
    const objects = await this.store.queryObjects(query);
    const extensions = objects.length ? await this.store.queryExtensions({ ownerType: "object", ownerIds: objects.map((object) => object.objectId) }) : [];
    const byOwner = groupBy(extensions, (extension) => extension.ownerId);
    return objects.map((object) => ({ object, extensions: byOwner.get(object.objectId) ?? [] }));
  }
};
function groupBy(items, key) {
  const map = /* @__PURE__ */ new Map();
  for (const item of items) {
    const value = key(item);
    map.set(value, [...map.get(value) ?? [], item]);
  }
  return map;
}

// src/consumer/consumers.ts
var WalletConsumer = class {
  constructor(store) {
    this.store = store;
    this.atoms = new AtomQueryService(store);
    this.objects = new ObjectQueryService(store);
  }
  atoms;
  objects;
  async collection() {
    const dataset = await projectionDataset(this.store, "walletSummary");
    const totalBalance = dataset.items.reduce((sum, item) => sum + Number(item.balance ?? item.totalAmount ?? 0), 0);
    return {
      ...dataset,
      metrics: { wallets: dataset.items.length, totalBalance }
    };
  }
  async profile(selector) {
    const object = await resolveObject(this.store, selector, "wallet");
    const projection = object ? (await this.store.queryProjections({ namespace: "walletSummary", ownerId: object.objectId }))[0] ?? null : null;
    const atoms = object ? await this.atoms.byLinkedObject(object.sourcePath) : [];
    const atomExtensions = atoms.length ? await this.store.queryExtensions({ ownerType: "atom", ownerIds: atoms.map((atom) => atom.atomId) }) : [];
    const objectExtensions = object ? await this.store.queryExtensions({ ownerType: "object", ownerId: object.objectId }) : [];
    const walletExtensions = atomExtensions.filter((extension) => extension.namespace === "wallet");
    const recentBills = atoms.filter((atom) => atom.atomType === "bill").sort(sortByRecent).slice(0, 20);
    return {
      kind: "wallet.profile",
      generatedAt: Date.now(),
      items: [{
        object,
        projection,
        config: objectExtensions.find((extension) => extension.namespace === "walletConfig")?.payload ?? {},
        kpis: walletKpis(walletExtensions),
        recentBills,
        transactions: atoms.filter((atom) => atom.atomType === "bill"),
        relatedEvents: atoms.filter((atom) => atom.atomType === "event"),
        extensions: [...objectExtensions, ...atomExtensions]
      }],
      source: projection ? "projection" : "query"
    };
  }
};
var PersonConsumer = class {
  constructor(store) {
    this.store = store;
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }
  objects;
  atoms;
  collection() {
    return projectionDataset(this.store, "personSummary");
  }
  async timeline(selector) {
    return profileTimeline(this.store, selector, "person.timeline", "person");
  }
  async profile(selector) {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "person.profile", "personConfig", "person");
  }
};
var ProjectConsumer = class {
  constructor(store) {
    this.store = store;
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }
  objects;
  atoms;
  collection() {
    return projectionDataset(this.store, "projectSummary");
  }
  async profile(selector) {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "project.profile", "projectConfig", "project");
  }
};
var TaskConsumer = class {
  constructor(store) {
    this.store = store;
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }
  objects;
  atoms;
  compass() {
    return projectionDataset(this.store, "taskSummary");
  }
  async profile(selector) {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "task.profile", "taskConfig", "task");
  }
};
var FinanceConsumer = class {
  constructor(store) {
    this.store = store;
  }
  dailySummary() {
    return projectionDataset(this.store, "financeDailySummary");
  }
  categoryBreakdown() {
    return projectionDataset(this.store, "financeCategorySummary");
  }
  async overview() {
    const walletExtensions = await this.nonTransferWalletExtensions();
    const amounts = walletExtensions.map((extension) => Number(extension.payload.amount ?? 0));
    const income = amounts.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0);
    const expense = amounts.filter((amount) => amount < 0).reduce((sum, amount) => sum + amount, 0);
    return {
      kind: "finance.overview",
      generatedAt: Date.now(),
      items: [{ income, expense, net: income + expense, count: amounts.length }],
      metrics: { income, expense, net: income + expense, count: amounts.length },
      source: "query"
    };
  }
  async nonTransferWalletExtensions() {
    const walletExtensions = await this.store.queryExtensions({ namespace: "wallet" });
    if (!walletExtensions.length) return [];
    const tags = await this.store.queryTags({});
    const transferAtomIds = new Set(tags.filter((tag) => tag.tag === "\u8F6C\u8D26").map((tag) => tag.atomId));
    return walletExtensions.filter((extension) => !transferAtomIds.has(extension.ownerId));
  }
};
var LivingCostConsumer = class {
  constructor(store) {
    this.store = store;
  }
  summary() {
    return projectionDataset(this.store, "livingCostSummary");
  }
  async items() {
    const extensions = await this.store.queryExtensions({ namespace: "livingCost" });
    return {
      kind: "livingCost.items",
      generatedAt: Date.now(),
      items: extensions.map((extension) => extension.payload),
      metrics: {
        count: extensions.length,
        totalDays: extensions.reduce((sum, extension) => sum + Number(extension.payload.days ?? 0), 0)
      },
      source: "query"
    };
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
async function profileTimeline(store, selector, kind, objectType) {
  const object = await resolveObject(store, selector, objectType);
  const links = object ? await store.queryLinks({ targetPath: object.sourcePath }) : [];
  const atoms = links.length ? await store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
  return {
    kind,
    generatedAt: Date.now(),
    items: atoms.sort((left, right) => (right.occurredAt ?? 0) - (left.occurredAt ?? 0)),
    source: "query"
  };
}
async function objectProfileDataset(store, objects, atoms, selector, kind, configNamespace, objectType) {
  const object = await resolveObject(store, selector, objectType);
  const projection = object ? (await store.queryProjections({ ownerId: object.objectId }))[0] ?? null : null;
  const relatedAtoms = object ? await atoms.byLinkedObject(object.sourcePath) : [];
  const atomExtensions = relatedAtoms.length ? await store.queryExtensions({ ownerType: "atom", ownerIds: relatedAtoms.map((atom) => atom.atomId) }) : [];
  const objectExtensions = object ? await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }) : [];
  const timeline = relatedAtoms.sort(sortByRecent);
  return {
    kind,
    generatedAt: Date.now(),
    items: [{
      object,
      projection,
      config: objectExtensions.find((extension) => extension.namespace === configNamespace)?.payload ?? {},
      timeline,
      transactions: timeline.filter((atom) => atom.atomType === "bill"),
      events: timeline.filter((atom) => atom.atomType === "event"),
      extensions: [...objectExtensions, ...atomExtensions]
    }],
    metrics: profileMetrics(object, timeline, atomExtensions),
    source: projection ? "projection" : "query"
  };
}
async function resolveObject(store, selector, objectType) {
  const normalized = normalizeSelector(selector);
  if (normalized.id) {
    const byId = (await store.queryObjects({ objectIds: [normalized.id] }))[0];
    if (byId && (!objectType || byId.objectType === objectType)) return byId;
  }
  for (const path of pathCandidates(normalized.path ?? normalized.id)) {
    const byPath = (await store.queryObjects({ sourcePath: path }))[0];
    if (byPath && (!objectType || byPath.objectType === objectType)) return byPath;
  }
  const name = normalized.name ?? normalized.id ?? normalized.path;
  if (!name) return null;
  const targetName = normalizeComparableName(name);
  const candidates = await store.queryObjects(objectType ? { objectType } : {});
  return candidates.find((object) => {
    const aliases = object.aliases.map(normalizeComparableName);
    return normalizeComparableName(object.name) === targetName || aliases.includes(targetName) || normalizeComparableName(basenameWithoutMd(object.sourcePath)) === targetName;
  }) ?? null;
}
function normalizeSelector(selector) {
  if (typeof selector === "string") {
    const value = selector.trim();
    return value ? { id: value, path: value, name: value } : {};
  }
  return {
    id: selector.id?.trim(),
    path: selector.path?.trim(),
    name: selector.name?.trim()
  };
}
function pathCandidates(value) {
  if (!value) return [];
  const normalized = value.replace(/\\/g, "/").replace(/^\/+/, "");
  return normalized.toLowerCase().endsWith(".md") ? [normalized] : [normalized, `${normalized}.md`];
}
function normalizeComparableName(value) {
  return basenameWithoutMd(value).trim().toLowerCase();
}
function basenameWithoutMd(value) {
  const normalized = value.replace(/\\/g, "/");
  const basename = normalized.split("/").filter(Boolean).pop() ?? normalized;
  return basename.replace(/\.md$/i, "");
}
function walletKpis(extensions) {
  const amounts = extensions.map((extension) => Number(extension.payload.amount ?? 0));
  const income = amounts.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0);
  const expense = amounts.filter((amount) => amount < 0).reduce((sum, amount) => sum + amount, 0);
  return { income, expense, net: income + expense, count: amounts.length };
}
function profileMetrics(object, atoms, extensions) {
  const wallet = walletKpis(extensions.filter((extension) => extension.namespace === "wallet"));
  const totalTime = atoms.reduce((sum, atom) => sum + Number(atom.value.time ?? 0), 0);
  const emotionValues = atoms.map((atom) => Number(atom.value.emotion ?? 0)).filter((value) => value !== 0);
  const averageEmotion = emotionValues.length ? emotionValues.reduce((sum, value) => sum + value, 0) / emotionValues.length : 0;
  return {
    object: object?.name ?? "",
    atoms: atoms.length,
    events: atoms.filter((atom) => atom.atomType === "event").length,
    transactions: atoms.filter((atom) => atom.atomType === "bill").length,
    totalTime,
    averageEmotion,
    net: wallet.net
  };
}
function sortByRecent(left, right) {
  return (right.occurredAt ?? 0) - (left.occurredAt ?? 0);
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
  financeCategorySummary: "1",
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
      const billingDate = typeof atom.value.billDate === "string" ? atom.value.billDate : null;
      const multiRule = atom.rawText.match(/\bMULTI\s*:\s*([^\s;,，]+)/i)?.[1] ?? null;
      const walletTarget = atom.displayParts.find((part) => part.type === "link")?.target ?? null;
      const repaymentRecords = parseRepaymentRecords(atom.rawText);
      return {
        payload: {
          amount,
          billingDate,
          billDate: billingDate,
          occurredAt: atom.occurredAt ?? null,
          multiRule,
          installment: multiRule,
          repaymentRecords,
          walletTarget,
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
          lifetime: match?.[2] === "@@",
          retired: match?.[2] === "@@",
          retiredDate: match?.[3]?.match(/^\d{4}-\d{2}-\d{2}$/) ? match[3] : null,
          actualDays: match?.[3] && !match[3].match(/^\d{4}-\d{2}-\d{2}$/) ? Number(match[3]) || null : null,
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
      const raw = record.rawText.match(/\bSOURCE\s*:\s*(\[\[[^\]]+\]\])/i)?.[1] ?? null;
      const source = raw?.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
      return {
        payload: {
          raw,
          evidenceLinks: source ? [{ target: source[1], label: source[2] ?? source[1] }] : []
        }
      };
    }
  });
  registry.register(objectConfigContract("walletConfig", "wallet", CONTRACT_VERSIONS.walletConfig, (object) => ({
    walletKind: readProp(object, ["\u7C7B\u578B", "walletType", "type"]),
    creditLimit: numberProp(object, ["\u4FE1\u7528\u989D\u5EA6", "creditLimit"]),
    billingDay: numberProp(object, ["\u8D26\u5355\u65E5", "billingDay"]),
    repaymentDay: numberProp(object, ["\u8FD8\u6B3E\u65E5", "repaymentDay"]),
    initialBalance: numberProp(object, ["\u521D\u59CB\u4F59\u989D", "initialBalance"])
  })));
  registry.register(objectConfigContract("projectConfig", "project", CONTRACT_VERSIONS.projectConfig, (object) => ({
    status: readProp(object, ["\u72B6\u6001", "status"]),
    goal: readProp(object, ["\u76EE\u6807", "goal"]),
    budget: numberProp(object, ["\u9884\u7B97", "budget"]),
    progress: numberProp(object, ["\u8FDB\u5EA6", "progress"])
  })));
  registry.register(objectConfigContract("personConfig", "person", CONTRACT_VERSIONS.personConfig, (object) => ({
    birthday: readProp(object, ["\u751F\u65E5", "birthday"]),
    relation: readProp(object, ["\u5173\u7CFB", "relation"]),
    importance: numberProp(object, ["\u91CD\u8981\u5EA6", "importance"])
  })));
  registry.register(objectConfigContract("taskConfig", "task", CONTRACT_VERSIONS.taskConfig, (object) => ({
    status: readProp(object, ["\u72B6\u6001", "status"]),
    dueDate: readProp(object, ["\u622A\u6B62\u65E5", "dueDate"]),
    priority: readProp(object, ["\u4F18\u5148\u7EA7", "priority"]),
    project: readProp(object, ["\u9879\u76EE", "project"])
  })));
  return registry;
}
function objectConfigContract(namespace, objectType, version, config) {
  return {
    namespace,
    ownerType: "object",
    version,
    appliesTo: (record) => record.objectType === objectType,
    parse: (record) => {
      const object = record;
      return {
        payload: {
          name: object.name,
          aliases: object.aliases,
          supertag: object.supertag,
          props: object.props,
          ...config(object)
        }
      };
    }
  };
}
function parseRepaymentRecords(text) {
  const matches = text.match(/\b(?:REPAY|还款)\s*:\s*[^\s;,，]+/gi) ?? [];
  return matches.map((item) => item.replace(/^\b(?:REPAY|还款)\s*:\s*/i, ""));
}
function readProp(object, keys) {
  for (const key of keys) {
    if (object.props[key] !== void 0) return object.props[key];
  }
  return null;
}
function numberProp(object, keys) {
  const value = readProp(object, keys);
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// src/indexer/IndexQueue.ts
var IndexQueue = class {
  constructor(batchSize) {
    this.batchSize = batchSize;
  }
  pending = /* @__PURE__ */ new Map();
  paused = false;
  running = false;
  completed = 0;
  failed = 0;
  enqueue(item) {
    this.pending.set(item.path, item);
  }
  enqueueMany(items) {
    for (const item of items) this.enqueue(item);
  }
  pause() {
    this.paused = true;
  }
  resume() {
    this.paused = false;
  }
  clear() {
    this.pending.clear();
  }
  state() {
    return {
      pending: this.pending.size,
      running: this.running,
      paused: this.paused,
      completed: this.completed,
      failed: this.failed
    };
  }
  async drain(worker) {
    if (this.running || this.paused) return;
    this.running = true;
    try {
      while (!this.paused && this.pending.size > 0) {
        const batch = Array.from(this.pending.values()).slice(0, Math.max(1, this.batchSize));
        for (const item of batch) this.pending.delete(item.path);
        for (const item of batch) {
          try {
            await worker(item);
            this.completed += 1;
          } catch (error) {
            this.failed += 1;
            throw error;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      this.running = false;
    }
  }
};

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

// src/parser/list-tree.ts
function extractMarkdownListTree(content) {
  const roots = [];
  const stack = [];
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const match = rawLine.match(/^(\s*)[-*]\s+(.*)$/);
    if (!match) continue;
    const indent = match[1].replace(/\t/g, "    ").length;
    const rawText = match[2].trim();
    const blockMatch = rawText.match(/\s\^([A-Za-z0-9_-]+)\s*$/);
    const node = {
      line: index + 1,
      indent,
      rawText,
      text: blockMatch ? rawText.replace(/\s\^[A-Za-z0-9_-]+\s*$/, "").trim() : rawText,
      blockId: blockMatch?.[1],
      children: []
    };
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent) {
      node.parent = parent;
      parent.children.push(node);
    } else {
      roots.push(node);
    }
    stack.push(node);
  }
  return roots;
}
function flattenListTree(nodes) {
  const result = [];
  const visit = (node) => {
    result.push(node);
    for (const child of node.children) visit(child);
  };
  for (const node of nodes) visit(node);
  return result;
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
    const roots = extractMarkdownListTree(snapshot.content);
    for (const node of flattenListTree(roots)) {
      const withoutBlock = node.text;
      if (!withoutBlock) continue;
      if (isValueLine(withoutBlock) || isProtocolOnlyLine(withoutBlock)) continue;
      const valueChild = node.children.find((child) => isValueLine(child.text));
      const protocolText = node.children.filter((child) => isProtocolOnlyLine(child.text)).map((child) => child.text).join(" ");
      const inheritedLinks = nearestAncestorLinks(node);
      const ownLinks = linkParts(withoutBlock);
      const hasJournalSignal = hasJournalTag(withoutBlock) || hasInlineMoney(withoutBlock);
      const hasEventSignal = !!valueChild && !hasJournalSignal;
      const defaultLeafEvent = !hasJournalSignal && !hasEventSignal && ownLinks.length > 0 && node.children.length === 0;
      if (!hasJournalSignal && !hasEventSignal && !defaultLeafEvent) continue;
      const rawForContracts = [withoutBlock, valueChild?.text, protocolText].filter(Boolean).join(" ");
      const atomType = hasJournalSignal ? "bill" : "event";
      const atomId = `atom:${stableHashSync(`${snapshot.path}:${node.blockId ?? node.line}:${withoutBlock}:${PARSER_VERSION}`)}`;
      const displayParts = toDisplayParts(displaySourceText(withoutBlock, atomType, node, inheritedLinks));
      const displayText = partsToText(displayParts);
      const value = atomType === "bill" ? parseBillValue(withoutBlock, valueChild?.text) : parseEventValue(valueChild?.text);
      const atom = {
        atomId,
        atomType,
        sourcePath: snapshot.path,
        blockId: node.blockId,
        line: node.line,
        occurredAt: extractDate(rawForContracts, snapshot.path),
        text: withoutBlock,
        cleanText: cleanSourceText(withoutBlock, atomType, node),
        displayText,
        displayParts,
        value,
        rawText: rawForContracts,
        sourceHash,
        parserVersion: PARSER_VERSION
      };
      atoms.push(atom);
      links.push(...extractLinks(atomId, rawForContracts, atomType, inheritedLinks));
      tags.push(...extractTags(atomId, inheritedTagText(node, withoutBlock)));
    }
    return { atoms, links, tags };
  }
};
function parseFrontmatter(content) {
  if (!content.startsWith("---")) return { frontmatter: {}, body: content };
  const end = content.indexOf("\n---", 3);
  if (end < 0) return { frontmatter: {}, body: content };
  const yaml = content.slice(3, end).trim();
  const frontmatter = {};
  for (const line of yaml.split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z0-9_\u4e00-\u9fa5-]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    if (value.startsWith("[") && value.endsWith("]")) {
      frontmatter[key] = value.slice(1, -1).split(",").map((item) => item.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    } else if (value.includes(",")) {
      frontmatter[key] = value.split(",").map((item) => item.trim()).filter(Boolean);
    } else {
      frontmatter[key] = value.replace(/^["']|["']$/g, "");
    }
  }
  return { frontmatter, body: content.slice(end + 4) };
}
function stripProtocolText(text) {
  return text.replace(/\bBILL\s*:\s*[\d-]{8,10}/gi, "").replace(/\bLIFE\s*:\s*\d+(?:@@|@[^\s;,，]*)?/gi, "").replace(/\bMULTI\s*:\s*[^\s;,，]+/gi, "").replace(/\bSOURCE\s*:\s*\[\[[^\]]+\]\]/gi, "").replace(/\s+/g, " ").trim();
}
function parseBillValue(text, valueText) {
  const source = `${text} ${valueText ?? ""}`;
  const amountMatch = valueText?.match(/([+-]?\d+(?:\.\d+)?)/) ?? source.match(/([+-]?\d+(?:\.\d+)?)\s*(?:元|CNY|RMB)/i) ?? source.replace(/\bBILL\s*:\s*[\d-]{8,10}/gi, "").match(/([+-]?\d+(?:\.\d+)?)/);
  const billMatch = source.match(/\bBILL\s*:\s*([\d-]{8,10})/i);
  return {
    amount: amountMatch ? Number(amountMatch[1]) : null,
    billDate: billMatch?.[1] ?? null
  };
}
function parseEventValue(valueText) {
  if (!valueText) return { money: 0, time: 0, emotion: 0, valueDefaulted: true };
  const numbers = valueText.match(/[+-]?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (numbers.length >= 2) return { money: 0, time: numbers[0], emotion: numbers[1], valueDefaulted: false };
  if (numbers.length === 1) return { money: 0, time: numbers[0], emotion: 0, valueDefaulted: false };
  return { money: 0, time: 0, emotion: 0, valueDefaulted: true };
}
function isValueLine(text) {
  return /^\s*[+-]?\d+(?:\.\d+)?(?:\s*,\s*[+-]?\d+(?:\.\d+)?)?\s*$/.test(text);
}
function isProtocolOnlyLine(text) {
  const withoutProtocols = stripProtocolText(text).trim();
  return withoutProtocols.length === 0 && /\b(?:BILL|LIFE|MULTI|SOURCE)\s*:/i.test(text);
}
function hasJournalTag(text) {
  return /(^|\s)#记账(?=\s|$|\[\[)/u.test(text);
}
function hasInlineMoney(text) {
  return /[+-]?\d+(?:\.\d+)?\s*(?:元|CNY|RMB)/i.test(text);
}
function inheritedTagText(node, text) {
  const parts = [text];
  let parent = node.parent;
  while (parent) {
    if (!hasJournalTag(parent.text)) parts.push(parent.text);
    parent = parent.parent;
  }
  return parts.join(" ");
}
function cleanSourceText(text, atomType, node) {
  const withoutTags = stripTags(stripProtocolText(text));
  const withoutLinks = atomType === "bill" ? removeWalletAndSourceLinks(withoutTags).replace(/\[\[[^\]]+\]\]/g, "") : withoutTags.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, "");
  const parent = node.parent;
  const parentLinks = parent ? linkParts(parent.text) : [];
  if (atomType === "event" && parent && !parentLinks.length && isLinkOnly(text)) {
    return normalizeText(`${stripTags(parent.text)} ${linkParts(text).map((link) => link.text).join(" ")}`);
  }
  return normalizeText(withoutLinks);
}
function displaySourceText(text, atomType, node, inheritedLinks) {
  const withoutTags = stripTags(stripProtocolText(text));
  if (atomType === "bill") return removeWalletAndSourceLinks(withoutTags);
  if (inheritedLinks.length && !linkParts(withoutTags).length) {
    return normalizeText(`${withoutTags} ${inheritedLinks.map((link) => `[[${link.target}|${link.text}]]`).join(" ")}`);
  }
  const parent = node.parent;
  if (parent && !linkParts(parent.text).length && isLinkOnly(text)) {
    return normalizeText(`${stripTags(parent.text)} ${text}`);
  }
  return withoutTags;
}
function stripTags(text) {
  return text.replace(/(^|\s)#[\p{L}\p{N}_/-]+/gu, " ");
}
function normalizeText(text) {
  return text.replace(/\s+/g, " ").trim();
}
function removeWalletAndSourceLinks(text) {
  let position = 0;
  return text.replace(/\bSOURCE\s*:\s*\[\[[^\]]+\]\]/gi, "").replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (match) => {
    position += 1;
    return position === 1 ? "" : match;
  });
}
function isLinkOnly(text) {
  return normalizeText(stripTags(text).replace(/\[\[[^\]]+\]\]/g, "")).length === 0 && linkParts(text).length > 0;
}
function nearestAncestorLinks(node) {
  let parent = node.parent;
  while (parent) {
    const links = linkParts(parent.text);
    if (links.length) return links;
    parent = parent.parent;
  }
  return [];
}
function linkParts(text) {
  const links = [];
  const regex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const target = match[1].trim();
    const alias = match[2]?.trim();
    links.push({ target, alias, text: alias ?? target.split("/").pop() ?? target });
  }
  return links;
}
function toDisplayParts(text) {
  const parts = [];
  const linkRegex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let lastIndex = 0;
  let match;
  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const textPart = text.slice(lastIndex, match.index);
      if (textPart.trim().length > 0) parts.push({ type: "text", text: textPart });
    }
    const target = match[1].trim();
    const alias = match[2]?.trim();
    parts.push({ type: "link", target, alias, text: alias ?? target });
    lastIndex = linkRegex.lastIndex;
  }
  if (lastIndex < text.length) {
    const textPart = text.slice(lastIndex);
    if (textPart.trim().length > 0) parts.push({ type: "text", text: textPart });
  }
  return parts.length ? parts : [{ type: "text", text }];
}
function partsToText(parts) {
  return parts.map((part) => part.type === "link" ? ` ${part.text} ` : part.text).join("").replace(/\s+/g, " ").trim();
}
function extractLinks(atomId, text, atomType, inheritedLinks = []) {
  const links = [];
  const regex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match;
  let position = 0;
  while ((match = regex.exec(text)) !== null) {
    const targetName = match[1].trim();
    const alias = match[2]?.trim();
    const before = text.slice(Math.max(0, match.index - 16), match.index).toUpperCase();
    const role = before.includes("SOURCE:") ? "source" : atomType === "bill" && position === 0 ? "wallet" : "object";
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
  for (const inherited of inheritedLinks) {
    if (links.some((link) => link.targetName === inherited.target)) continue;
    links.push({
      id: `${atomId}:link:${position}`,
      atomId,
      targetPath: `${inherited.target}.md`,
      targetName: inherited.target,
      alias: inherited.alias,
      role: "object",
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
    this.queue = new IndexQueue(options.batchSize);
  }
  parser;
  contracts;
  queue;
  timer = null;
  listeners = /* @__PURE__ */ new Set();
  state = {
    pending: 0,
    running: false,
    paused: false,
    completed: 0,
    failed: 0,
    lastIndexDuration: 0,
    errors: [],
    warnings: []
  };
  queueState() {
    return { ...this.state, errors: [...this.state.errors], warnings: [...this.state.warnings] };
  }
  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.queueState());
    return () => this.listeners.delete(listener);
  }
  pause() {
    this.queue.pause();
    this.syncQueueState();
  }
  resume() {
    this.queue.resume();
    this.syncQueueState();
    void this.drainQueue();
  }
  async fullRebuild() {
    const started = Date.now();
    await this.options.store.reset();
    if (!this.options.source) {
      this.state.lastIndexDuration = Date.now() - started;
      return;
    }
    this.queue.enqueueMany(this.options.source.listMarkdownFiles());
    this.syncQueueState();
    await this.drainQueue();
    await this.options.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
    await this.options.store.setMeta("parserVersion", PARSER_VERSION);
    await this.options.store.setMeta("contractFingerprint", contractFingerprint());
    await this.options.store.setMeta("lastFullIndexAt", Date.now());
    this.state.lastIndexDuration = Date.now() - started;
  }
  async scanVault() {
    if (!this.options.source) return;
    const started = Date.now();
    const current = new Map(this.options.source.listMarkdownFiles().map((file) => [file.path, file]));
    const existing = await this.options.store.listSourceFiles();
    for (const file of current.values()) {
      const previous = await this.options.store.getSourceFile(file.path);
      if (!previous || previous.status !== "indexed" || previous.mtime !== file.stat.mtime || previous.size !== file.stat.size) {
        this.queue.enqueue(file);
      }
    }
    for (const record of existing) {
      if (record.status !== "deleted" && !current.has(record.path)) {
        await this.options.store.deleteFileIndex(record.path);
      }
    }
    this.syncQueueState();
    await this.drainQueue();
    this.state.lastIndexDuration = Date.now() - started;
  }
  enqueueFile(file, debounceMs = 250) {
    this.queue.enqueue(file);
    this.syncQueueState();
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.drainQueue();
    }, debounceMs);
  }
  async deleteFile(path) {
    await this.options.store.deleteFileIndex(path);
    await this.options.store.markProjectionDirty({ dependencies: [path] });
    this.syncQueueState();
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
    const started = Date.now();
    try {
      await this.queue.drain(async (item) => {
        try {
          const snapshot = await this.toSnapshot(item);
          const previous = await this.options.store.getSourceFile(snapshot.path);
          const hash = await stableHash(snapshot.content);
          if (previous && previous.contentHash === hash && previous.parserVersion === PARSER_VERSION && previous.contractFingerprint === contractFingerprint()) {
            return;
          }
          await this.indexSnapshot(snapshot);
        } catch (error) {
          this.state.errors.push(error instanceof Error ? error.message : String(error));
        }
      });
    } finally {
      this.state.lastIndexDuration = Date.now() - started;
      this.syncQueueState();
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
    if (!this.options.source) throw new Error("SourceAdapter is required to read file content");
    return this.options.source.readFile(item.path);
  }
  syncQueueState() {
    const queueState = this.queue.state();
    this.state = {
      ...this.state,
      pending: queueState.pending,
      running: queueState.running,
      paused: queueState.paused,
      completed: queueState.completed,
      failed: queueState.failed
    };
    for (const listener of this.listeners) listener(this.queueState());
  }
};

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
      const rows = await financeRows(store);
      const byDay = /* @__PURE__ */ new Map();
      for (const row of rows.filter((item) => !item.isTransfer)) {
        byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.amount);
      }
      return Array.from(byDay.entries()).map(([day, amount]) => ({
        projectionId: projectionId("financeDailySummary", day),
        namespace: "financeDailySummary",
        key: day,
        ownerType: "global",
        payload: { day, amount },
        dependencies: rows.map((row) => row.sourcePath).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("financeDailySummary")
      }));
    }
  });
  registry.register({
    namespace: "financeCategorySummary",
    version: projectionVersion("financeCategorySummary"),
    compute: async (store) => {
      const rows = await financeRows(store);
      const byCategory = /* @__PURE__ */ new Map();
      for (const row of rows.filter((item) => !item.isTransfer)) {
        byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amount);
      }
      return Array.from(byCategory.entries()).map(([category, amount]) => ({
        projectionId: projectionId("financeCategorySummary", category),
        namespace: "financeCategorySummary",
        key: category,
        ownerType: "global",
        payload: { category, amount },
        dependencies: rows.map((row) => row.sourcePath).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("financeCategorySummary")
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
async function financeRows(store) {
  const walletExtensions = await store.queryExtensions({ namespace: "wallet" });
  const atoms = walletExtensions.length ? await store.queryAtoms({ atomIds: walletExtensions.map((extension) => extension.ownerId) }) : [];
  const tags = atoms.length ? await store.queryTags({}) : [];
  const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
  const tagsByAtom = /* @__PURE__ */ new Map();
  for (const tag of tags) {
    tagsByAtom.set(tag.atomId, [...tagsByAtom.get(tag.atomId) ?? [], tag.tag]);
  }
  return walletExtensions.map((extension) => {
    const atom = atomById.get(extension.ownerId);
    const atomTags = tagsByAtom.get(extension.ownerId) ?? [];
    return {
      atomId: extension.ownerId,
      amount: Number(extension.payload.amount ?? 0),
      day: String(extension.payload.billingDate ?? extension.payload.billDate ?? "undated"),
      category: atomTags.find((tag) => !["\u8BB0\u8D26", "\u8F6C\u8D26"].includes(tag)) ?? "uncategorized",
      sourcePath: String(extension.payload.sourcePath ?? atom?.sourcePath ?? ""),
      isTransfer: atomTags.includes("\u8F6C\u8D26")
    };
  });
}
async function objectSummaryProjection(store, object, namespace) {
  const links = await store.queryLinks({ targetPath: object.sourcePath });
  const atoms = links.length ? await store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
  const extensions = atoms.length ? await store.queryExtensions({ ownerIds: atoms.map((atom) => atom.atomId) }) : [];
  const walletExtensions = extensions.filter((extension) => extension.namespace === "wallet");
  const config = (await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }))[0]?.payload ?? {};
  const total = sumAmounts(walletExtensions);
  const creditLimit = Number(config.creditLimit ?? 0);
  const liabilities = Math.abs(Math.min(0, total));
  const availableCredit = creditLimit > 0 ? Math.max(0, creditLimit - liabilities) : null;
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
      balance: total + Number(config.initialBalance ?? 0),
      liabilities,
      creditLimit,
      availableCredit,
      futureBillCount: walletExtensions.filter((extension) => {
        const date = Date.parse(String(extension.payload.billingDate ?? extension.payload.billDate ?? ""));
        return Number.isFinite(date) && date > Date.now();
      }).length,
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

// src/source/ObsidianSourceAdapter.ts
var ObsidianSourceAdapter = class {
  constructor(app) {
    this.app = app;
  }
  listMarkdownFiles() {
    return this.app.vault.getMarkdownFiles().map(fileInfoFromTFile);
  }
  async readFile(path) {
    const file = this.findMarkdownFile(path);
    if (!file) throw new Error(`Markdown file not found: ${path}`);
    const content = await this.app.vault.cachedRead(file);
    const parsed = parseFrontmatter(content);
    return {
      path: file.path,
      basename: file.basename,
      stat: {
        mtime: file.stat.mtime,
        size: file.stat.size
      },
      content,
      frontmatter: this.app.metadataCache.getFileCache(file)?.frontmatter ?? parsed.frontmatter
    };
  }
  statFile(path) {
    const file = this.findMarkdownFile(path);
    return file ? fileInfoFromTFile(file) : null;
  }
  getCurrentFile() {
    const file = this.app.workspace.getActiveFile();
    return file ? fileInfoFromTFile(file) : null;
  }
  onVaultEvent(callback) {
    const refs = [
      this.app.vault.on("create", (file) => {
        const info = markdownInfo(file);
        if (info) callback({ type: "create", file: info });
      }),
      this.app.vault.on("modify", (file) => {
        const info = markdownInfo(file);
        if (info) callback({ type: "modify", file: info });
      }),
      this.app.vault.on("delete", (file) => {
        const info = markdownInfo(file);
        if (info) callback({ type: "delete", file: info });
      }),
      this.app.vault.on("rename", (file, oldPath) => {
        const info = markdownInfo(file);
        if (info || oldPath.endsWith(".md")) {
          callback({ type: "rename", file: info ?? fallbackInfo(oldPath), oldPath });
        }
      })
    ];
    return () => {
      for (const ref of refs) this.app.vault.offref(ref);
    };
  }
  findMarkdownFile(path) {
    const file = this.app.vault.getAbstractFileByPath(path);
    return isMarkdownFile(file) ? file : null;
  }
};
function fileInfoFromTFile(file) {
  return {
    path: file.path,
    basename: file.basename,
    extension: file.extension,
    stat: {
      mtime: file.stat.mtime,
      size: file.stat.size
    }
  };
}
function markdownInfo(file) {
  return isMarkdownFile(file) ? fileInfoFromTFile(file) : null;
}
function isMarkdownFile(file) {
  return !!file && "extension" in file && file.extension === "md";
}
function fallbackInfo(path) {
  return {
    path,
    basename: path.split("/").pop()?.replace(/\.md$/i, "") ?? path,
    extension: "md",
    stat: { mtime: 0, size: 0 }
  };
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
  let name = "diagnostics";
  const params = {};
  for (const line of lines) {
    const [key, ...rest] = line.split(":");
    if (key && rest.length) {
      params[key.trim()] = rest.join(":").trim();
    } else if (line) {
      name = line;
    }
  }
  if (params.type) name = params.type;
  return { name, params };
}

// src/view/filter-bar.ts
function applyFilterBar(items, state = {}) {
  const matchMode = state.matchMode ?? "and";
  const predicates = [];
  const search = searchPredicate(state.search);
  const tagFilter = chipsPredicate("tags", state.tags, matchMode);
  const linkFilter = chipsPredicate("links", state.links, matchMode);
  const dateFilter = datePredicate(state.startDate, state.endDate);
  if (search) predicates.push(search);
  if (tagFilter) predicates.push(tagFilter);
  if (linkFilter) predicates.push(linkFilter);
  if (dateFilter) predicates.push(dateFilter);
  const filtered = predicates.length ? items.filter((item) => predicates.every((predicate) => predicate(item))) : [...items];
  const sort = state.sort;
  if (!sort) return filtered;
  return filtered.sort((left, right) => compareValues(readSortValue(left, sort), readSortValue(right, sort), sort.direction));
}
function searchPredicate(search) {
  const needle = search?.trim().toLowerCase();
  if (!needle) return null;
  return (item) => [
    item.text,
    item.cleanText,
    item.displayText,
    JSON.stringify(item)
  ].some((value) => String(value ?? "").toLowerCase().includes(needle));
}
function chipsPredicate(field, chips, matchMode) {
  const normalized = normalizeList(chips);
  if (!normalized.length) return null;
  return (item) => {
    const values = new Set(normalizeList(item[field]));
    const checks = normalized.map((chip) => values.has(chip));
    return matchMode === "or" ? checks.some(Boolean) : checks.every(Boolean);
  };
}
function datePredicate(startDate, endDate) {
  const start = startDate ? startOfDay(startDate) : null;
  const end = endDate ? endOfDay(endDate) : null;
  if (start === null && end === null) return null;
  return (item) => {
    const value = itemDate(item);
    if (value === null) return false;
    return (start === null || value >= start) && (end === null || value <= end);
  };
}
function readSortValue(item, sort) {
  const raw = item[sort.key];
  if (sort.numeric) {
    const value = Number(raw ?? 0);
    return sort.absolute ? Math.abs(value) : value;
  }
  return String(raw ?? "");
}
function compareValues(left, right, direction) {
  const multiplier = direction === "asc" ? 1 : -1;
  if (typeof left === "number" && typeof right === "number") return (left - right) * multiplier;
  return String(left).localeCompare(String(right), "zh-CN") * multiplier;
}
function normalizeList(values) {
  return [...new Set((values ?? []).map((value) => String(value).replace(/^#/, "").replace(/\.md$/i, "").trim()).filter(Boolean))];
}
function itemDate(item) {
  if (typeof item.occurredAt === "number") return item.occurredAt;
  if (item.date instanceof Date) return item.date.getTime();
  if (typeof item.date === "number") return item.date;
  if (typeof item.date === "string") {
    const parsed = Date.parse(item.date);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}
function endOfDay(value) {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date.getTime();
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
  static renderFilterBar(container, itemsOrInput, onChange, state = {}) {
    const bar = container.createDiv({ cls: "lifeos-filterbar" });
    const input = bar.createEl("input", {
      type: "search",
      placeholder: "Filter"
    });
    input.value = state.search ?? "";
    input.addEventListener("input", () => {
      if (typeof itemsOrInput === "function") {
        itemsOrInput(input.value);
        return;
      }
      const next = { ...state, search: input.value };
      onChange?.(applyFilterBar(itemsOrInput, next), next);
    });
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
function registerDefaultViews(registry, diagnostics, actions = {}) {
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
      queue: snapshot.queuePending,
      failed: snapshot.queueFailed ?? 0
    });
    const panel = container.createDiv({ cls: "lifeos-panel" });
    panel.createEl("div", { text: `backend ${snapshot.storeBackend ?? "unknown"}` });
    panel.createEl("div", { text: `queue ${snapshot.queueRunning ? "running" : "idle"}${snapshot.queuePaused ? " paused" : ""}` });
    panel.createEl("div", { text: `parser ${snapshot.parserVersion}` });
    panel.createEl("div", { text: snapshot.contractFingerprint });
    panel.createEl("div", { text: `last index ${snapshot.lastIndexDuration}ms` });
    for (const warning of snapshot.warnings) panel.createEl("div", { text: warning });
    for (const error of snapshot.errors) panel.createEl("div", { text: error });
    const buttons = container.createDiv({ cls: "lifeos-filterbar" });
    buttons.createEl("button", { text: "Rebuild index" }).addEventListener("click", async () => {
      await actions.rebuild?.();
    });
    buttons.createEl("button", { text: "Clear index" }).addEventListener("click", async () => {
      await actions.clear?.();
    });
  });
  registry.register("legacy-compare", async (container, context) => {
    const [wallets, persons, projects, tasks] = await Promise.all([
      context.consumers.wallet.collection(),
      context.consumers.person.collection(),
      context.consumers.project.collection(),
      context.consumers.task.compass()
    ]);
    ViewKit.renderMetricCards(container, {
      wallets: wallets.items.length,
      persons: persons.items.length,
      projects: projects.items.length,
      tasks: tasks.items.length
    });
    container.createDiv({
      cls: "lifeos-panel",
      text: "Legacy DataviewJS comparison is manual in this alpha; indexed consumer counts are shown here without invoking 11 scripts."
    });
  });
  registry.register("wallet-collection", async (container, context) => {
    const dataset = await context.consumers.wallet.collection();
    ViewKit.renderFilterBar(container, dataset.items, (items) => {
      const filtered = { ...dataset, items };
      table.empty();
      ViewKit.renderDataTable(table, filtered, ["name", "totalAmount", "atomCount", "sourcePath"]);
    });
    const table = container.createDiv();
    ViewKit.renderDataTable(table, dataset, ["name", "totalAmount", "atomCount", "sourcePath"]);
  });
  registry.register("wallet-profile", async (container, context, params) => {
    const dataset = await context.consumers.wallet.profile(selectorFromParams(params));
    const profile = dataset.items[0];
    const transactions = Array.isArray(profile.transactions) ? profile.transactions : Array.isArray(profile.atoms) ? profile.atoms : [];
    ViewKit.renderMetricCards(container, {
      transactions: transactions.length,
      source: dataset.source
    });
    ViewKit.renderTransactionList(context.app, container, transactions);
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
  registry.register("person-profile", async (container, context, params) => {
    const dataset = await context.consumers.person.timeline(selectorFromParams(params));
    ViewKit.renderTimeline(context.app, container, dataset.items);
  });
  registry.register("project-profile", async (container, context, params) => {
    const dataset = await context.consumers.project.profile(selectorFromParams(params));
    const profile = dataset.items[0];
    ViewKit.renderMetricCards(container, {
      events: profile.events?.length ?? 0,
      transactions: profile.transactions?.length ?? 0,
      source: dataset.source
    });
    ViewKit.renderTimeline(context.app, container, profile.timeline ?? []);
  });
  registry.register("living-cost", async (container, context) => {
    const dataset = await context.consumers.livingCost.summary();
    ViewKit.renderDataTable(container, dataset, ["count", "totalDays"]);
  });
  registry.register("finance-analysis", async (container, context) => {
    const dataset = await context.consumers.finance.dailySummary();
    ViewKit.renderDataTable(container, dataset, ["day", "amount"]);
    const category = await context.consumers.finance.categoryBreakdown();
    ViewKit.renderDataTable(container, category, ["category", "amount"]);
  });
}
function selectorFromParams(params) {
  return {
    id: params.id,
    path: params.path ?? params.sourcePath,
    name: params.name
  };
}

// src/debug/legacy-compare.ts
async function compareLegacyAndIndexed(store, consumers) {
  const stats = await store.stats();
  const [wallets, persons, projects, tasks] = await Promise.all([
    consumers.wallet.collection(),
    consumers.person.collection(),
    consumers.project.collection(),
    consumers.task.compass()
  ]);
  return {
    indexed: {
      sources: stats.sourceFiles,
      atoms: stats.atoms,
      objects: stats.objects,
      extensions: stats.extensions,
      projections: stats.projections
    },
    consumers: {
      wallets: wallets.items.length,
      persons: persons.items.length,
      projects: projects.items.length,
      tasks: tasks.items.length
    },
    legacy: {
      available: false,
      note: "Legacy DataviewJS runs in Markdown context; this diagnostic records indexed counts for manual comparison without invoking 11 scripts."
    }
  };
}

// src/core/LifeOSRuntime.ts
var LifeOSRuntime = class {
  constructor(app, settings) {
    this.app = app;
    this.settings = settings;
    this.source = new ObsidianSourceAdapter(app);
  }
  store;
  storeBackend = "memory";
  indexer;
  projectionEngine;
  consumers;
  views = new ViewRegistry();
  source;
  started = false;
  unregisterVaultEvents = null;
  async start() {
    if (this.started) return;
    const created = await createIndexStore(this.settings.vaultIndexId);
    this.store = created.store;
    this.storeBackend = created.backend;
    await this.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
    await this.store.setMeta("parserVersion", PARSER_VERSION);
    await this.store.setMeta("contractFingerprint", contractFingerprint());
    await this.store.setMeta("storeBackend", this.storeBackend);
    this.consumers = new LifeOSConsumers(this.store);
    this.projectionEngine = new ProjectionEngine(this.store, createDefaultProjectionRegistry());
    this.indexer = new SourceIndexer({
      source: this.source,
      store: this.store,
      batchSize: this.settings.maxIndexBatchSize,
      getDiagnosticsBase: () => ({
        schemaVersion: INDEX_SCHEMA_VERSION,
        parserVersion: PARSER_VERSION,
        contractFingerprint: contractFingerprint(),
        sourceFiles: 0,
        atoms: 0,
        objects: 0,
        extensions: 0,
        projections: 0,
        dirtyProjections: 0,
        storeBackend: this.storeBackend
      })
    });
    registerDefaultViews(this.views, () => this.diagnostics(), {
      rebuild: () => this.rebuildAll(),
      clear: () => this.clearIndex()
    });
    this.unregisterVaultEvents = this.source.onVaultEvent((event) => this.handleVaultEvent(event));
    this.started = true;
    if (this.settings.enableBackgroundIndex) {
      await this.indexer.scanVault();
      await this.projectionEngine.rebuildAll();
    }
  }
  async stop() {
    this.unregisterVaultEvents?.();
    this.unregisterVaultEvents = null;
    await this.store?.close();
    this.started = false;
  }
  status() {
    return {
      started: this.started,
      backend: this.storeBackend,
      queue: this.indexer?.queueState() ?? null
    };
  }
  subscribe(listener) {
    return this.indexer.subscribe(listener);
  }
  async rebuildAll() {
    await this.indexer.fullRebuild();
    await this.projectionEngine.rebuildAll();
  }
  async clearIndex() {
    await this.store.reset();
  }
  async reindexCurrentFile() {
    const file = this.source.getCurrentFile();
    if (!file) return false;
    this.indexer.enqueueFile(file, 0);
    return true;
  }
  async diagnostics() {
    const queue = this.indexer.queueState();
    return diagnosticsSnapshot(this.store, {
      queuePending: queue.pending,
      queueCompleted: queue.completed,
      queueRunning: queue.running,
      queuePaused: queue.paused,
      queueFailed: queue.failed,
      lastIndexDuration: queue.lastIndexDuration,
      errors: queue.errors,
      warnings: queue.warnings,
      storeBackend: this.storeBackend
    });
  }
  async compareLegacy() {
    return compareLegacyAndIndexed(this.store, this.consumers);
  }
  handleVaultEvent(event) {
    if (event.type === "delete") {
      void this.indexer.deleteFile(event.file.path);
      return;
    }
    if (event.type === "rename") {
      void this.indexer.deleteFile(event.oldPath);
      if (this.settings.enableBackgroundIndex) this.indexer.enqueueFile(event.file);
      return;
    }
    if (this.settings.enableBackgroundIndex) this.indexer.enqueueFile(event.file);
  }
};

// src/settings/defaults.ts
var DEFAULT_SETTINGS = {
  diaryScope: ["01 \u65E5\u8BB0"],
  eventScope: ["02 \u4E8B\u4EF6"],
  personScope: ["03 \u4EBA\u7269"],
  projectScope: ["04 \u9879\u76EE"],
  walletScope: ["\u94B1\u5305\u5408\u96C6.md", "\u8D26\u672C.md"],
  taskScope: ["04 \u9879\u76EE"],
  maxIndexBatchSize: 25,
  enableBackgroundIndex: true,
  debugMode: false,
  enableLegacyViews: true,
  vaultIndexId: ""
};

// src/settings/SettingsTab.ts
var import_obsidian = require("obsidian");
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
    new import_obsidian.Setting(containerEl).setName("Enable legacy views").addToggle((toggle) => toggle.setValue(this.plugin.settings.enableLegacyViews).onChange(async (value) => {
      this.plugin.settings.enableLegacyViews = value;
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

// src/main.ts
var DIAGNOSTICS_VIEW_TYPE = "lifeos-index-diagnostics";
var LifeOSPlugin = class extends import_obsidian2.Plugin {
  settings = DEFAULT_SETTINGS;
  runtime;
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new LifeOSSettingTab(this.app, this));
    this.runtime = new LifeOSRuntime(this.app, this.settings);
    this.registerView(DIAGNOSTICS_VIEW_TYPE, (leaf) => new DiagnosticsView(leaf, this));
    this.addCommand({
      id: "lifeos-rebuild-index",
      name: "LifeOS: rebuild index",
      callback: async () => {
        await this.runtime.rebuildAll();
        new import_obsidian2.Notice("LifeOS index rebuilt");
      }
    });
    this.addCommand({
      id: "lifeos-clear-index",
      name: "LifeOS: clear index",
      callback: async () => {
        await this.runtime.clearIndex();
        new import_obsidian2.Notice("LifeOS index cleared");
      }
    });
    this.addCommand({
      id: "lifeos-reindex-current-file",
      name: "LifeOS: reindex current file",
      checkCallback: (checking) => {
        if (!this.app.workspace.getActiveFile()) return false;
        if (!checking) void this.runtime.reindexCurrentFile();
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
    for (const viewType of ["wallet-collection", "person-compass", "project-compass", "task-compass", "wallet-profile", "person-profile", "project-profile", "living-cost", "finance-analysis"]) {
      this.addCommand({
        id: `lifeos-insert-${viewType}`,
        name: `LifeOS: insert ${viewType} view`,
        checkCallback: (checking) => this.insertViewBlock(checking, viewType)
      });
    }
    this.registerMarkdownCodeBlockProcessor("lifeos-view", async (source, el) => {
      const block = parseViewBlock(source);
      await this.runtime.views.render(block.name, el, { app: this.app, consumers: this.runtime.consumers }, block.params);
    });
    this.app.workspace.onLayoutReady(() => {
      void this.runtime.start();
    });
  }
  async onunload() {
    await this.runtime?.stop();
  }
  async loadSettings() {
    const loaded = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    if (!this.settings.vaultIndexId) {
      this.settings.vaultIndexId = this.makeVaultIndexId();
      await this.saveSettings();
    }
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  insertViewBlock(checking, viewType) {
    const view = this.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView);
    if (!view) return false;
    if (!checking) view.editor.replaceSelection(`\`\`\`lifeos-view
type: ${viewType}
\`\`\`
`);
    return true;
  }
  async openDiagnostics() {
    const leaf = this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: DIAGNOSTICS_VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }
  async exportDiagnostics() {
    const snapshot = await this.runtime.diagnostics();
    const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
    const path = `lifeos-diagnostics-${stamp}.json`;
    await this.app.vault.adapter.write(path, JSON.stringify(snapshot, null, 2));
    new import_obsidian2.Notice(`LifeOS diagnostics exported: ${path}`);
  }
  makeVaultIndexId() {
    return btoa(unescape(encodeURIComponent(this.app.vault.getName()))).replace(/[^A-Za-z0-9_-]/g, "");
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
    await this.plugin.runtime.views.render("diagnostics", this.containerEl.children[1], {
      app: this.plugin.app,
      consumers: this.plugin.runtime.consumers
    });
  }
};
