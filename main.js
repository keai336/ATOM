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
    return linkedAtomsForTargets(this.store, [targetPath]);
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
async function linkedAtomsForObject(store, object) {
  return linkedAtomsForTargets(store, objectTargetValues(object));
}
async function profileAtomsForObject(store, object) {
  const linkedAtoms = await linkedAtomsForObject(store, object);
  if (object.objectType === "wallet" || !linkedAtoms.length) return linkedAtoms;
  const linkedSourcePaths = new Set(linkedAtoms.map((atom) => atom.sourcePath).filter(Boolean));
  const allAtoms = await store.queryAtoms({});
  return allAtoms.filter((atom) => linkedSourcePaths.has(atom.sourcePath));
}
async function linkedAtomsForTargets(store, targets) {
  const targetSet = targetCandidates(targets);
  if (!targetSet.size) return [];
  const links = await linksForTargetCandidates(store, targetSet);
  const atomIds = Array.from(new Set(links.filter((link) => link.role !== "source" && linkMatchesTargetSet(link, targetSet)).map((link) => link.atomId)));
  return atomIds.length ? store.queryAtoms({ atomIds }) : [];
}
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
function objectTargetValues(object) {
  return [
    object.sourcePath,
    object.name,
    ...object.aliases,
    basenameWithoutMd(object.sourcePath)
  ];
}
function targetCandidates(values) {
  const candidates = /* @__PURE__ */ new Set();
  for (const value of values) {
    if (!value) continue;
    const raw = value.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.md$/i, "").trim();
    if (raw) candidates.add(raw);
    const normalized = normalizeTarget(value);
    if (normalized) candidates.add(normalized);
    const basename = basenameWithoutMd(value);
    if (basename) {
      candidates.add(basename);
      candidates.add(normalizeTarget(basename));
    }
  }
  return candidates;
}
function linkMatchesTargetSet(link, targets) {
  return [link.targetPath, link.targetName, link.alias].filter((value) => !!value).some((value) => targets.has(normalizeTarget(value)) || targets.has(normalizeTarget(basenameWithoutMd(value))));
}
async function linksForTargetCandidates(store, targets) {
  const candidates = [...targets];
  const rows = await Promise.all(candidates.flatMap((target) => [
    store.queryLinks({ targetPath: `${target}.md` }),
    store.queryLinks({ targetName: target }),
    store.queryLinks({ targetName: basenameWithoutMd(target) })
  ]));
  const byId = /* @__PURE__ */ new Map();
  for (const link of rows.flat()) byId.set(link.id, link);
  return [...byId.values()];
}
function normalizeTarget(value) {
  return value.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.md$/i, "").trim().toLowerCase();
}
function basenameWithoutMd(value) {
  const normalized = value.replace(/\\/g, "/");
  const basename = normalized.split("/").filter(Boolean).pop() ?? normalized;
  return basename.replace(/\.md$/i, "");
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
    const dataset = await liveObjectSummaryDataset(this.store, "walletSummary", "wallet");
    const totalBalance = dataset.items.reduce((sum18, item) => sum18 + Number(item.balance ?? item.totalAmount ?? 0), 0);
    const cashBalance = dataset.items.reduce((sum18, item) => {
      const explicit = Number(item.positiveBalance);
      if (Number.isFinite(explicit)) return sum18 + explicit;
      return sum18 + Math.max(0, Number(item.balance ?? item.totalAmount ?? 0));
    }, 0);
    const liabilities = dataset.items.reduce((sum18, item) => sum18 + Number(item.liabilities ?? 0), 0);
    const availableCredit = dataset.items.reduce((sum18, item) => sum18 + Number(item.availableCredit ?? 0), 0);
    const futureBillCount = dataset.items.reduce((sum18, item) => sum18 + Number(item.futureBillCount ?? 0), 0);
    const futureBills = await walletCollectionFutureBills(this.store);
    const futureInflow = futureBills.filter((bill) => bill.value > 0).reduce((sum18, bill) => sum18 + bill.value, 0);
    const futureOutflow = futureBills.filter((bill) => bill.value < 0).reduce((sum18, bill) => sum18 + bill.value, 0);
    return {
      ...dataset,
      cashBalance,
      futureBills,
      metrics: {
        wallets: dataset.items.length,
        totalBalance,
        cashBalance,
        liabilities,
        availableCredit,
        futureBillCount,
        futureInflow,
        futureOutflow
      }
    };
  }
  async profile(selector) {
    const object = await resolveObject(this.store, selector, "wallet");
    const projection = object ? (await this.store.queryProjections({ namespace: "walletSummary", ownerId: object.objectId }))[0] ?? null : null;
    const atoms = object ? await linkedAtomsForObject(this.store, object) : await atomsForSelector(this.store, selector);
    const atomExtensions = atoms.length ? await this.store.queryExtensions({ ownerType: "atom", ownerIds: atoms.map((atom) => atom.atomId) }) : [];
    const objectExtensions = object ? await this.store.queryExtensions({ ownerType: "object", ownerId: object.objectId }) : [];
    const walletExtensions = atomExtensions.filter((extension) => extension.namespace === "wallet");
    const config = objectExtensions.find((extension) => extension.namespace === "walletConfig")?.payload ?? {};
    const atomIds = atoms.map((atom) => atom.atomId);
    const [tags, links] = atomIds.length ? await Promise.all([
      this.store.queryTags({ atomIds }),
      this.store.queryLinks({ atomIds })
    ]) : [[], []];
    const tagsByAtom = groupBy2(tags, (tag) => tag.atomId);
    const linksByAtom = groupBy2(links, (link) => link.atomId);
    const atomsById = new Map(atoms.map((atom) => [atom.atomId, atom]));
    const repaymentBills = walletRepaymentBills(walletExtensions, atomsById, tagsByAtom, config);
    const summary = walletSummaryFromExtensions(walletExtensions, config, Date.now(), repaymentBills);
    const enrichedAtoms = atoms.map((atom) => ({
      ...atom,
      tags: (tagsByAtom.get(atom.atomId) ?? []).map((tag) => tag.tag),
      links: (linksByAtom.get(atom.atomId) ?? []).map((link) => link.targetName || link.targetPath),
      date: atom.occurredAt,
      amount: Number(atom.value.amount ?? 0),
      time: Number(atom.value.time ?? 0),
      emotion: Number(atom.value.emotion ?? 0)
    }));
    const recentBills = enrichedAtoms.filter((atom) => atom.atomType === "bill").sort(sortByRecent).slice(0, 20);
    return {
      kind: "wallet.profile",
      generatedAt: Date.now(),
      items: [{
        object,
        projection,
        config,
        kpis: walletKpis(walletExtensions),
        summary,
        repaymentBills,
        upcomingBills: repaymentBills.filter((bill) => Date.parse(String(bill.date)) >= startOfDay(/* @__PURE__ */ new Date()).getTime()).sort((left, right) => Date.parse(String(left.date)) - Date.parse(String(right.date))).slice(0, 20),
        recentBills,
        transactions: enrichedAtoms.filter((atom) => atom.atomType === "bill"),
        relatedEvents: enrichedAtoms.filter((atom) => atom.atomType === "event"),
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
    return liveObjectSummaryDataset(this.store, "personSummary", "person");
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
    return liveObjectSummaryDataset(this.store, "projectSummary", "project");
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
    return liveObjectSummaryDataset(this.store, "taskSummary", "task");
  }
  async profile(selector) {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "task.profile", "taskConfig", "task");
  }
};
var ObjectConsumer = class {
  constructor(store) {
    this.store = store;
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }
  objects;
  atoms;
  async profile(selector) {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "object.profile");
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
    const income = amounts.filter((amount) => amount > 0).reduce((sum18, amount) => sum18 + amount, 0);
    const expense = amounts.filter((amount) => amount < 0).reduce((sum18, amount) => sum18 + amount, 0);
    return {
      kind: "finance.overview",
      generatedAt: Date.now(),
      items: [{ income, expense, net: income + expense, count: amounts.length }],
      metrics: { income, expense, net: income + expense, count: amounts.length },
      source: "query"
    };
  }
  async analysisWindow(range = {}) {
    const rows = (await this.financeRows()).filter((row) => inDateWindow(row.day, range.startDate, range.endDate));
    const amounts = rows.map((row) => row.amount);
    const income = amounts.filter((amount) => amount > 0).reduce((sum18, amount) => sum18 + amount, 0);
    const expense = amounts.filter((amount) => amount < 0).reduce((sum18, amount) => sum18 + amount, 0);
    const byDay = /* @__PURE__ */ new Map();
    const byCategory = /* @__PURE__ */ new Map();
    const byAccount = /* @__PURE__ */ new Map();
    for (const row of rows) {
      byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.amount);
      byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amount);
      const accountKey = row.walletPath || row.method || "\u672A\u5F52\u5C5E\u8D26\u6237";
      const account = byAccount.get(accountKey) ?? {
        method: row.method || "\u672A\u5F52\u5C5E\u8D26\u6237",
        walletPath: row.walletPath,
        income: 0,
        expense: 0,
        net: 0,
        count: 0
      };
      if (row.amount > 0) account.income += row.amount;
      if (row.amount < 0) account.expense += row.amount;
      account.net += row.amount;
      account.count += 1;
      byAccount.set(accountKey, account);
    }
    return {
      overview: {
        kind: "finance.overview.window",
        generatedAt: Date.now(),
        items: [{ income, expense, net: income + expense, count: amounts.length, ...range }],
        metrics: { income, expense, net: income + expense, count: amounts.length },
        source: "query"
      },
      daily: {
        kind: "financeDailySummary.window",
        generatedAt: Date.now(),
        items: Array.from(byDay.entries()).sort(([left], [right]) => left.localeCompare(right)).map(([day, amount]) => ({ day, amount })),
        source: "query"
      },
      category: {
        kind: "financeCategorySummary.window",
        generatedAt: Date.now(),
        items: Array.from(byCategory.entries()).map(([category, amount]) => ({ category, amount })),
        source: "query"
      },
      account: {
        kind: "financeAccountSummary.window",
        generatedAt: Date.now(),
        items: Array.from(byAccount.values()).sort((left, right) => Math.abs(right.net) - Math.abs(left.net)),
        source: "query"
      },
      trend: {
        kind: "financeTrend.window",
        generatedAt: Date.now(),
        items: financeTrendItems(rows, range),
        source: "query"
      },
      transactions: {
        kind: "financeTransactions.window",
        generatedAt: Date.now(),
        items: rows.sort((left, right) => right.day.localeCompare(left.day) || Math.abs(right.amount) - Math.abs(left.amount)),
        metrics: { count: rows.length },
        source: "query"
      }
    };
  }
  async nonTransferWalletExtensions() {
    const walletExtensions = await this.store.queryExtensions({ namespace: "wallet" });
    if (!walletExtensions.length) return [];
    const tags = await this.store.queryTags({ atomIds: walletExtensions.map((extension) => extension.ownerId) });
    const transferAtomIds = new Set(tags.filter((tag) => tag.tag === "\u8F6C\u8D26").map((tag) => tag.atomId));
    return walletExtensions.filter((extension) => !transferAtomIds.has(extension.ownerId));
  }
  async financeRows() {
    const walletExtensions = await this.store.queryExtensions({ namespace: "wallet" });
    const atoms = walletExtensions.length ? await this.store.queryAtoms({ atomIds: walletExtensions.map((extension) => extension.ownerId) }) : [];
    const tags = atoms.length ? await this.store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
    const links = atoms.length ? await this.store.queryLinks({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
    const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
    const tagsByAtom = /* @__PURE__ */ new Map();
    for (const tag of tags) tagsByAtom.set(tag.atomId, [...tagsByAtom.get(tag.atomId) ?? [], tag.tag]);
    const linksByAtom = groupBy2(links, (link) => link.atomId);
    return walletExtensions.map((extension) => {
      const atom = atomById.get(extension.ownerId);
      const atomTags = tagsByAtom.get(extension.ownerId) ?? [];
      const walletLink = (linksByAtom.get(extension.ownerId) ?? []).find((link) => link.role === "wallet");
      const walletPath = walletLink?.targetPath ?? String(extension.payload.walletTarget ?? "");
      const amount = Number(extension.payload.amount ?? 0);
      return {
        atomId: extension.ownerId,
        amount,
        absAmount: Math.abs(amount),
        day: normalizeDateString(String(dateFromTimestamp(atom?.occurredAt) ?? extension.payload.billingDate ?? extension.payload.billDate ?? "")) || "undated",
        category: financeCategory(atomTags),
        method: walletLink?.targetName || basenameWithoutMd2(walletPath) || "\u672A\u5F52\u5C5E\u8D26\u6237",
        walletPath,
        sourcePath: atom?.sourcePath ?? "",
        line: atom?.line,
        occurredAt: atom?.occurredAt,
        displayText: atom?.displayText ?? atom?.cleanText ?? atom?.text ?? "",
        cleanText: atom?.cleanText ?? atom?.text ?? "",
        tags: atomTags,
        displayParts: atom?.displayParts ?? [],
        isTransfer: atomTags.includes("\u8F6C\u8D26")
      };
    }).filter((row) => !row.isTransfer);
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
    const atoms = extensions.length ? await this.store.queryAtoms({ atomIds: extensions.map((extension) => extension.ownerId) }) : [];
    const tags = atoms.length ? await this.store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
    const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
    const tagsByAtom = groupBy2(tags, (tag) => tag.atomId);
    const items = dedupeLivingCostItems(extensions.map((extension) => {
      const atom = atomById.get(extension.ownerId);
      return livingCostItem(extension.payload, atom, tagsByAtom.get(extension.ownerId)?.map((tag) => tag.tag) ?? []);
    }));
    return {
      kind: "livingCost.items",
      generatedAt: Date.now(),
      items,
      metrics: {
        count: items.length,
        activeCount: items.filter((item) => item.isActive).length,
        totalDays: items.reduce((sum18, item) => sum18 + Number(item.days ?? 0), 0),
        activeDailyCost: items.reduce((sum18, item) => sum18 + Number(item.todayCost ?? 0), 0)
      },
      source: "query"
    };
  }
};
var ActivityConsumer = class {
  constructor(store) {
    this.store = store;
  }
  async all() {
    return activityDataset(this.store, "activity.all", await this.store.queryAtoms({}));
  }
  async events() {
    return activityDataset(this.store, "activity.events", await this.store.queryAtoms({ atomType: "event" }));
  }
  async diary(sourcePath) {
    return activityDataset(this.store, "activity.diary", sourcePath ? await this.store.queryAtoms({ sourcePath }) : []);
  }
};
var LifeOSConsumers = class {
  wallet;
  person;
  project;
  task;
  object;
  finance;
  livingCost;
  activity;
  constructor(store) {
    this.wallet = new WalletConsumer(store);
    this.person = new PersonConsumer(store);
    this.project = new ProjectConsumer(store);
    this.task = new TaskConsumer(store);
    this.object = new ObjectConsumer(store);
    this.finance = new FinanceConsumer(store);
    this.livingCost = new LivingCostConsumer(store);
    this.activity = new ActivityConsumer(store);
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
  const atoms = object ? await profileAtomsForObject(store, object) : await atomsForSelector(store, selector);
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
  const relatedAtoms = object ? await profileAtomsForObject(store, object) : await atomsForSelector(store, selector);
  const atomExtensions = relatedAtoms.length ? await store.queryExtensions({ ownerType: "atom", ownerIds: relatedAtoms.map((atom) => atom.atomId) }) : [];
  const objectExtensions = object ? await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }) : [];
  const configKey = configNamespace ?? configNamespaceForObjectType(object?.objectType);
  const config = configKey ? objectExtensions.find((extension) => extension.namespace === configKey)?.payload ?? {} : {};
  const timeline = await enrichAtomsWithFacets(store, relatedAtoms.sort(sortByRecent));
  return {
    kind,
    generatedAt: Date.now(),
    items: [{
      object,
      projection,
      config,
      birthday: configKey === "personConfig" ? birthdayInfo(config) : null,
      timeline,
      transactions: timeline.filter((atom) => atom.atomType === "bill"),
      events: timeline.filter((atom) => atom.atomType === "event"),
      extensions: [...objectExtensions, ...atomExtensions]
    }],
    metrics: profileMetrics(object, timeline, atomExtensions),
    source: projection ? "projection" : "query"
  };
}
function configNamespaceForObjectType(objectType) {
  switch (objectType) {
    case "wallet":
      return "walletConfig";
    case "person":
      return "personConfig";
    case "project":
      return "projectConfig";
    case "task":
      return "taskConfig";
    default:
      return null;
  }
}
async function enrichAtomsWithFacets(store, atoms) {
  if (!atoms.length) return [];
  const atomIds = atoms.map((atom) => atom.atomId);
  const [tags, links] = await Promise.all([
    store.queryTags({ atomIds }),
    store.queryLinks({ atomIds })
  ]);
  const tagsByAtom = groupBy2(tags, (tag) => tag.atomId);
  const linksByAtom = groupBy2(links, (link) => link.atomId);
  return atoms.map((atom) => ({
    ...atom,
    tags: (tagsByAtom.get(atom.atomId) ?? []).map((tag) => tag.tag),
    links: (linksByAtom.get(atom.atomId) ?? []).map((link) => link.targetName || link.targetPath),
    date: atom.occurredAt
  }));
}
async function activityDataset(store, kind, atoms) {
  const items = (await enrichAtomsWithFacets(store, atoms.sort(sortByRecent))).map((atom) => ({
    ...atom,
    amount: Number(atom.value.amount ?? 0),
    time: Number(atom.value.time ?? 0),
    emotion: Number(atom.value.emotion ?? 0)
  }));
  const transactionItems = items.filter((atom) => atom.atomType === "bill" && !(atom.tags ?? []).includes("\u8F6C\u8D26"));
  const emotionValues = items.map((atom) => Number(atom.emotion ?? 0)).filter((value) => value !== 0);
  return {
    kind,
    generatedAt: Date.now(),
    items,
    metrics: {
      count: items.length,
      events: items.filter((atom) => atom.atomType === "event").length,
      transactions: transactionItems.length,
      totalTime: items.reduce((sum18, atom) => sum18 + Number(atom.time ?? 0), 0),
      net: transactionItems.reduce((sum18, atom) => sum18 + Number(atom.amount ?? 0), 0),
      emotionCount: emotionValues.length,
      averageEmotion: emotionValues.length ? emotionValues.reduce((sum18, value) => sum18 + value, 0) / emotionValues.length : 0
    },
    source: "query"
  };
}
async function liveObjectSummaryDataset(store, namespace, objectType) {
  const objects = await store.queryObjects({ objectType });
  if (!objects.length) return projectionDataset(store, namespace);
  const items = await Promise.all(objects.map((object) => liveObjectSummary(store, object)));
  return {
    kind: namespace,
    generatedAt: Date.now(),
    items,
    source: "query"
  };
}
async function liveObjectSummary(store, object) {
  const atoms = await profileAtomsForObject(store, object);
  const extensions = atoms.length ? await store.queryExtensions({ ownerType: "atom", ownerIds: atoms.map((atom) => atom.atomId) }) : [];
  const walletExtensions = extensions.filter((extension) => extension.namespace === "wallet");
  const config = (await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }))[0]?.payload ?? {};
  const tags = atoms.length ? await store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
  const atomIds = new Set(atoms.map((atom) => atom.atomId));
  const tagsByAtom = groupBy2(tags.filter((tag) => atomIds.has(tag.atomId)), (tag) => tag.atomId);
  const atomsById = new Map(atoms.map((atom) => [atom.atomId, atom]));
  const repaymentBills = walletRepaymentBills(walletExtensions, atomsById, tagsByAtom, config);
  const walletSummary = walletSummaryFromExtensions(walletExtensions, config, Date.now(), repaymentBills);
  const eventAtoms = atoms.filter((atom) => atom.atomType === "event");
  const billAtoms = atoms.filter((atom) => atom.atomType === "bill");
  const totalAmount = walletExtensions.reduce((sum18, extension) => sum18 + Number(extension.payload.amount ?? 0), 0);
  const totalTime = eventAtoms.reduce((sum18, atom) => sum18 + Number(atom.value.time ?? 0), 0);
  const emotionValues = eventAtoms.map((atom) => Number(atom.value.emotion ?? 0)).filter((value) => value !== 0);
  const averageEmotion = emotionValues.length ? emotionValues.reduce((sum18, value) => sum18 + value, 0) / emotionValues.length : 0;
  const creditLimit = Number(config.creditLimit ?? 0);
  const projectFields = object.objectType === "project" ? {
    status: String(config.status ?? "\u672A\u8BBE\u7F6E"),
    progress: finiteNumberOrNull(config.progress),
    budget: finiteNumberOrNull(config.budget)
  } : {};
  return {
    objectId: object.objectId,
    objectType: object.objectType,
    name: object.name,
    sourcePath: object.sourcePath,
    atomCount: atoms.length,
    eventCount: eventAtoms.length,
    transactionCount: billAtoms.length,
    totalTime,
    averageEmotion,
    totalAmount,
    balance: walletSummary.currentBalance,
    liabilities: Math.abs(walletSummary.debt),
    creditLimit,
    availableCredit: walletSummary.availableCredit,
    futureBillCount: repaymentBills.filter((bill) => Date.parse(String(bill.date)) >= startOfDay(/* @__PURE__ */ new Date()).getTime()).length,
    birthday: object.objectType === "person" ? birthdayInfo(config) : null,
    lastActivityAt: Math.max(0, ...atoms.map((atom) => atom.occurredAt ?? 0)),
    ...projectFields
  };
}
function finiteNumberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function livingCostItem(payload, atom, tags) {
  const today = startOfDay(/* @__PURE__ */ new Date());
  const start = atom?.occurredAt ? startOfDay(new Date(atom.occurredAt)) : null;
  const amount = Number(atom?.value.amount ?? 0);
  const cost = Math.abs(amount);
  const days = Number(payload.days ?? 0);
  const rawActualDays = payload.actualDays === null || payload.actualDays === void 0 ? null : Number(payload.actualDays);
  const declaredActualDays = Number.isFinite(rawActualDays) ? rawActualDays : null;
  const declaredRetiredDate = parseDateString(String(payload.retiredDate ?? ""));
  let actualDays = declaredActualDays;
  let retiredDate = declaredRetiredDate;
  if (retiredDate && start && actualDays === null) actualDays = Math.max(0, daysBetween(start, retiredDate));
  if (!retiredDate && start && actualDays !== null) retiredDate = addDays(start, actualDays);
  const hasRetirementPlan = actualDays !== null || !!retiredDate || payload.retired === true || payload.lifetime === true;
  const elapsed = start ? Math.max(0, daysBetween(start, today)) : 0;
  const isRetired = hasRetirementPlan && (retiredDate ? retiredDate.getTime() <= today.getTime() : actualDays !== null ? elapsed >= actualDays : payload.retired === true || payload.lifetime === true);
  const progressBaseDays = hasRetirementPlan && actualDays && actualDays > 0 ? actualDays : days;
  const dailyCost = days > 0 ? cost / days : 0;
  const actualDailyCost = hasRetirementPlan ? actualDays && actualDays > 0 ? cost / actualDays : 0 : elapsed > days && elapsed > 0 ? cost / elapsed : dailyCost;
  const isActive = !isRetired && elapsed >= 1 && cost > 0 && days > 0;
  const progressDays = isRetired ? actualDays ?? elapsed : elapsed;
  return {
    ...payload,
    atomId: atom?.atomId ?? "",
    name: atom?.displayText ?? atom?.cleanText ?? atom?.text ?? "\u672A\u547D\u540D\u751F\u6D3B\u6210\u672C",
    displayText: atom?.displayText ?? atom?.cleanText ?? atom?.text ?? "",
    sourcePath: atom?.sourcePath ?? "",
    line: atom?.line,
    occurredAt: atom?.occurredAt,
    amount,
    cost,
    tags,
    days,
    actualDays,
    retiredDate: retiredDate ? formatDateKey(retiredDate) : null,
    isLifetime: payload.lifetime === true,
    isRetired,
    isActive,
    elapsed,
    dailyCost,
    actualDailyCost,
    todayCost: isActive ? actualDailyCost : 0,
    progressBaseDays,
    progressDays,
    progress: progressBaseDays > 0 ? progressDays / progressBaseDays : 0,
    remaining: isRetired ? 0 : progressBaseDays - elapsed
  };
}
function dedupeLivingCostItems(items) {
  const seen = /* @__PURE__ */ new Set();
  return items.filter((item) => {
    const key = [
      item.sourcePath,
      item.displayText || item.name,
      Number(item.amount ?? 0),
      Number(item.days ?? 0)
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function parseDateString(value) {
  if (!value.trim()) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return startOfDay(parsed);
}
function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfDay(next);
}
function daysBetween(start, end) {
  return Math.floor((end.getTime() - start.getTime()) / 864e5);
}
async function atomsForSelector(store, selector) {
  const normalized = normalizeSelector(selector);
  return linkedAtomsForTargets(store, [normalized.path, normalized.name, normalized.id].filter((value) => !!value));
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
    return normalizeComparableName(object.name) === targetName || aliases.includes(targetName) || normalizeComparableName(basenameWithoutMd2(object.sourcePath)) === targetName;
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
  return basenameWithoutMd2(value).trim().toLowerCase();
}
function basenameWithoutMd2(value) {
  const normalized = value.replace(/\\/g, "/");
  const basename = normalized.split("/").filter(Boolean).pop() ?? normalized;
  return basename.replace(/\.md$/i, "");
}
function groupBy2(items, key) {
  const map = /* @__PURE__ */ new Map();
  for (const item of items) {
    const value = key(item);
    map.set(value, [...map.get(value) ?? [], item]);
  }
  return map;
}
function walletKpis(extensions) {
  const amounts = extensions.map((extension) => Number(extension.payload.amount ?? 0));
  const income = amounts.filter((amount) => amount > 0).reduce((sum18, amount) => sum18 + amount, 0);
  const expense = amounts.filter((amount) => amount < 0).reduce((sum18, amount) => sum18 + amount, 0);
  return { income, expense, net: income + expense, count: amounts.length };
}
function walletSummaryFromExtensions(extensions, config, now = Date.now(), repaymentBills = []) {
  const amounts = extensions.map((extension) => Number(extension.payload.amount ?? 0));
  const net = amounts.reduce((sum18, amount) => sum18 + amount, 0);
  const creditLimit = Number(config.creditLimit ?? 0);
  const currentBalance = net;
  const positiveBalance = Math.max(0, currentBalance);
  const debt = Math.min(0, currentBalance);
  let futureInflow = 0;
  let futureOutflow = 0;
  for (const bill of repaymentBills) {
    const date = Date.parse(bill.date);
    if (!Number.isFinite(date) || date < now) continue;
    const amount = Number(bill.value ?? 0);
    if (amount > 0) futureInflow += amount;
    else if (amount < 0) futureOutflow += amount;
  }
  return {
    positiveBalance,
    debt,
    currentBalance,
    netWorth: currentBalance,
    creditLimit,
    availableCredit: creditLimit + currentBalance,
    futureInflow,
    futureOutflow,
    billCount: repaymentBills.length
  };
}
function walletRepaymentBills(extensions, atomsById, tagsByAtom, config) {
  const bills = [];
  for (const extension of extensions) {
    const atom = atomsById.get(extension.ownerId);
    if (!atom) continue;
    const tags = tagsByAtom.get(atom.atomId)?.map((tag) => tag.tag) ?? [];
    const hasLoanTag = tags.includes("\u8D37\u6B3E");
    const explicit = parseManualRepaymentRecords(atom.rawText);
    const multiRule = typeof extension.payload.multiRule === "string" ? extension.payload.multiRule : null;
    if (!hasLoanTag && !explicit.length && !multiRule) continue;
    const baseDate = String(extension.payload.billingDate ?? extension.payload.billDate ?? dateFromTimestamp(atom.occurredAt) ?? "");
    const amount = Number(extension.payload.amount ?? atom.value.amount ?? 0);
    const firstRepaymentDate = calculateNextRepaymentDate(baseDate, repaymentTerms(config));
    const records = multiRule ? parseInstallmentRecords(multiRule, firstRepaymentDate, amount) : explicit.length ? explicit : hasLoanTag && amount < 0 ? [{ date: firstRepaymentDate, value: amount, type: "default" }] : [];
    for (const record of records) {
      if (!record.date || !Number.isFinite(record.value) || record.value === 0) continue;
      bills.push({
        atomId: atom.atomId,
        date: normalizeDateString(record.date),
        value: record.value,
        walletTarget: String(extension.payload.walletTarget ?? ""),
        sourcePath: atom.sourcePath,
        line: atom.line,
        description: atom.cleanText,
        displayText: atom.displayText,
        type: record.type
      });
    }
  }
  return bills.sort((left, right) => Date.parse(left.date) - Date.parse(right.date));
}
async function walletCollectionFutureBills(store) {
  const walletExtensions = await store.queryExtensions({ namespace: "wallet" });
  if (!walletExtensions.length) return [];
  const atomIds = walletExtensions.map((extension) => extension.ownerId);
  const atoms = await store.queryAtoms({ atomIds });
  const tags = await store.queryTags({ atomIds });
  const links = await store.queryLinks({ atomIds });
  const objects = await store.queryObjects({ objectType: "wallet" });
  const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
  const tagsByAtom = groupBy2(tags, (tag) => tag.atomId);
  const linksByAtom = groupBy2(links, (link) => link.atomId);
  const configByPath = /* @__PURE__ */ new Map();
  for (const object of objects) {
    const config = (await store.queryExtensions({ ownerType: "object", ownerId: object.objectId })).find((extension) => extension.namespace === "walletConfig")?.payload ?? {};
    configByPath.set(object.sourcePath, config);
    configByPath.set(object.name, config);
    for (const alias of object.aliases) configByPath.set(alias, config);
  }
  const extensionsByWallet = /* @__PURE__ */ new Map();
  for (const extension of walletExtensions) {
    const atomLinks = linksByAtom.get(extension.ownerId) ?? [];
    const walletLink = atomLinks.find((link) => link.role === "wallet");
    const walletPath = walletLink?.targetPath ?? String(extension.payload.walletTarget ?? "");
    extensionsByWallet.set(walletPath, [...extensionsByWallet.get(walletPath) ?? [], extension]);
  }
  const bills = [];
  for (const [walletPath, extensions] of extensionsByWallet) {
    const config = configByPath.get(walletPath) ?? configByPath.get(basenameWithoutMd2(walletPath)) ?? {};
    const repaymentBills = walletRepaymentBills(extensions, atomById, tagsByAtom, config);
    for (const bill of repaymentBills) {
      const date = Date.parse(bill.date);
      if (!Number.isFinite(date) || date < startOfDay(/* @__PURE__ */ new Date()).getTime()) continue;
      bills.push({
        atomId: bill.atomId,
        date: bill.date,
        value: bill.value,
        wallet: basenameWithoutMd2(walletPath || bill.walletTarget),
        walletPath: walletPath || bill.walletTarget,
        sourcePath: bill.sourcePath,
        line: bill.line,
        description: bill.description,
        displayText: bill.displayText,
        type: bill.type
      });
    }
  }
  return bills.sort((left, right) => Date.parse(left.date) - Date.parse(right.date));
}
function parseManualRepaymentRecords(text) {
  const explicit = text.match(/\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?/g) ?? [];
  const repayDirectives = text.match(/\b(?:REPAY|还款)\s*:\s*[^\s;,，]+/gi)?.map((item) => item.replace(/^\b(?:REPAY|还款)\s*:\s*/i, "")) ?? [];
  return [...explicit, ...repayDirectives.flatMap((item) => item.split("#"))].map((item) => {
    const [dateRaw, valueRaw] = item.split("@");
    return { date: normalizeDateString(dateRaw), value: Number(valueRaw ?? 0), type: "manual" };
  }).filter((record) => record.date && Number.isFinite(record.value));
}
function parseInstallmentRecords(rule, firstRepaymentDate, transactionValue) {
  const cleanRule = rule.replace(/^MULTI\s*:\s*/i, "");
  const parts = cleanRule.split(";");
  const [countRaw, totalRaw] = (parts[0] ?? "").split("@");
  const count = Number(countRaw);
  const total = totalRaw === void 0 ? transactionValue : Number(totalRaw);
  if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(total)) return [];
  let startDate = parseDate(firstRepaymentDate) ?? /* @__PURE__ */ new Date();
  for (const part of parts.slice(1)) {
    const [key, value] = part.split("=");
    if (key?.trim() === "\u5F00\u59CB\u65E5\u671F" && value) startDate = parseDate(value.trim()) ?? startDate;
  }
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(startDate);
    date.setMonth(startDate.getMonth() + index);
    const cents = index === 0 ? baseCents + remainder : baseCents;
    return { date: formatDateKey(date), value: Number((cents / 100).toFixed(2)), type: "installment" };
  });
}
function calculateNextRepaymentDate(dateValue, terms) {
  const input = parseDate(dateValue) ?? /* @__PURE__ */ new Date();
  const [startDay, closeDay, repaymentDay] = terms;
  let year = input.getFullYear();
  let month = input.getMonth();
  if (input.getDate() >= startDay) month += 1;
  const closeDate = new Date(year, month, closeDay);
  const repaymentDate = new Date(closeDate);
  repaymentDate.setDate(repaymentDay);
  if (repaymentDate.getTime() < closeDate.getTime()) repaymentDate.setMonth(repaymentDate.getMonth() + 1);
  return formatDateKey(repaymentDate);
}
function repaymentTerms(config) {
  const terms = Array.isArray(config.repaymentTerms) ? config.repaymentTerms.map(Number).filter(Number.isFinite) : [];
  if (terms.length >= 3) return [terms[0], terms[1], terms[2]];
  const billingDay = Number(config.billingDay ?? 14);
  const repaymentDay = Number(config.repaymentDay ?? terms[0] ?? 15);
  return [15, Number.isFinite(billingDay) ? billingDay : 14, Number.isFinite(repaymentDay) ? repaymentDay : 15];
}
function normalizeDateString(value) {
  const date = parseDate(value ?? "");
  return date ? formatDateKey(date) : "";
}
function parseDate(value) {
  if (!value) return null;
  const normalized = value.trim().replace(/\//g, "-").replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}
function dateFromTimestamp(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatDateKey(date);
}
function inDateWindow(day, startDate, endDate) {
  const date = parseDate(day);
  if (!date) return !startDate && !endDate;
  const start = parseDate(startDate ?? "");
  const end = parseDate(endDate ?? "");
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}
function financeCategory(tags) {
  return tags.find((tag) => !["\u8BB0\u8D26", "\u8F6C\u8D26"].includes(tag)) ?? "\u672A\u5206\u7C7B";
}
function financeTrendItems(rows, range) {
  const byDay = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const day = row.day || "undated";
    const bucket = byDay.get(day) ?? { day, income: 0, expense: 0, net: 0, count: 0 };
    if (row.amount > 0) bucket.income += row.amount;
    if (row.amount < 0) bucket.expense += row.amount;
    bucket.net += row.amount;
    bucket.count += 1;
    byDay.set(day, bucket);
  }
  const items = Array.from(byDay.values()).sort((left, right) => left.day.localeCompare(right.day));
  if (items.length || !range.startDate || !range.endDate) return items;
  return [];
}
function profileMetrics(object, atoms, extensions) {
  const wallet = walletKpis(extensions.filter((extension) => extension.namespace === "wallet"));
  const totalTime = atoms.reduce((sum18, atom) => sum18 + Number(atom.value.time ?? 0), 0);
  const emotionValues = atoms.map((atom) => Number(atom.value.emotion ?? 0)).filter((value) => value !== 0);
  const averageEmotion = emotionValues.length ? emotionValues.reduce((sum18, value) => sum18 + value, 0) / emotionValues.length : 0;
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
function birthdayInfo(config, todayInput = /* @__PURE__ */ new Date()) {
  const manualTarget = stringProp(config, ["\u4ECA\u5E74\u751F\u65E5", "TargetBirthday"]);
  const today = startOfDay(todayInput);
  if (manualTarget) {
    const target2 = parseDateLike(manualTarget, today.getFullYear());
    if (target2 && target2 >= today) return birthdayPayload(manualTarget, target2, today, false, true);
  }
  const birthday = stringProp(config, ["birthday", "\u751F\u65E5"]);
  if (!birthday) return null;
  const type = stringProp(config, ["\u751F\u65E5\u7C7B\u578B", "Type", "birthdayType"]);
  const isLunar = !!type && !["\u9633\u5386", "\u516C\u5386", "Solar", "solar"].includes(type);
  if (isLunar) {
    const next = nextLunarBirthday(birthday, today);
    return next ? birthdayPayload(birthday, next, today, true, false) : { original: birthday, error: "\u519C\u5386\u683C\u5F0F\u9519\u8BEF" };
  }
  const target = parseBirthdayDate(birthday, today.getFullYear());
  if (!target) return { original: birthday, error: "\u751F\u65E5\u683C\u5F0F\u9519\u8BEF" };
  if (target < today) target.setFullYear(today.getFullYear() + 1);
  return birthdayPayload(birthday, target, today, false, false);
}
function birthdayPayload(original, target, today, isLunar, isManual) {
  return {
    original,
    targetDate: formatDateKey(target),
    days: Math.ceil((target.getTime() - today.getTime()) / 864e5),
    isLunar,
    isManual
  };
}
function stringProp(config, keys) {
  for (const key of keys) {
    const value = config[key];
    if (value !== void 0 && value !== null && String(value).trim()) return String(value).trim();
  }
  return null;
}
function parseDateLike(value, currentYear) {
  const parts = value.match(/\d+/g)?.map(Number) ?? [];
  if (parts.length < 2) return null;
  const [year, month, day] = parts.length >= 3 ? parts : [currentYear, parts[0], parts[1]];
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}
function parseBirthdayDate(value, currentYear) {
  const parts = value.match(/\d+/g)?.map(Number) ?? [];
  if (parts.length < 2) return null;
  const month = parts[parts.length - 2];
  const day = parts[parts.length - 1];
  const date = new Date(currentYear, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}
function nextLunarBirthday(value, today) {
  const parts = value.match(/\d+/g)?.map(Number) ?? [];
  if (parts.length < 2) return null;
  const month = parts[parts.length - 2];
  const day = parts[parts.length - 1];
  const todayLunar = solar2Lunar(today);
  let targetYear = todayLunar.year;
  if (todayLunar.month > month || todayLunar.month === month && todayLunar.day > day) targetYear += 1;
  let target = lunar2Solar(targetYear, month, day);
  if (target < today) target = lunar2Solar(targetYear + 1, month, day);
  return target;
}
function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}
function formatDateKey(value) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
var LUNAR_INFO = [
  19416,
  19168,
  42352,
  21717,
  53856,
  55632,
  91476,
  22176,
  39632,
  21970,
  19168,
  42422,
  42192,
  53840,
  119381,
  46400,
  54944,
  44450,
  38320,
  84343,
  18800,
  42160,
  46261,
  27216,
  27968,
  109396,
  11104,
  38256,
  21234,
  18800,
  25958,
  54432,
  59984,
  28309,
  23248,
  11104,
  100067,
  37600,
  116951,
  51536,
  54432,
  120998,
  46416,
  22176,
  107956,
  9680,
  37584,
  53938,
  43344,
  46423,
  27808,
  46416,
  86869,
  19872,
  42448,
  83315,
  21200,
  43432,
  59728,
  27296,
  44710,
  43856,
  19296,
  43748,
  42352,
  21088,
  62051,
  55632,
  23383,
  22176,
  38608,
  19925,
  19152,
  42192,
  54484,
  53840,
  54616,
  46400,
  46496,
  103846,
  38320,
  18864,
  43380,
  42160,
  45690,
  27216,
  27968,
  44870,
  43872,
  38256,
  19189,
  18800,
  25776,
  29859,
  59984,
  27480,
  21952,
  43872,
  38613,
  37600,
  51552,
  55636,
  54432,
  55888,
  30034,
  22176,
  43959,
  9680,
  37584,
  51893,
  43344,
  46240,
  47780,
  44368,
  21977,
  19360,
  42416,
  86390,
  21168,
  43312,
  31060,
  27296,
  44368,
  23378,
  19296,
  42726,
  42208,
  53856,
  60005,
  54576,
  23200,
  30371,
  38608,
  19415,
  19152,
  42192,
  118966,
  53840,
  54560,
  56645,
  46496,
  22224,
  21938,
  18864,
  42359,
  42160,
  43600,
  111189,
  27936,
  44448
];
function leapMonth(year) {
  return LUNAR_INFO[year - 1900] & 15;
}
function monthDays(year, month) {
  return LUNAR_INFO[year - 1900] & 65536 >> month ? 30 : 29;
}
function leapDays(year) {
  return leapMonth(year) ? LUNAR_INFO[year - 1900] & 65536 ? 30 : 29 : 0;
}
function lunarYearDays(year) {
  let sum18 = 348;
  for (let mask = 32768; mask > 8; mask >>= 1) sum18 += LUNAR_INFO[year - 1900] & mask ? 1 : 0;
  return sum18 + leapDays(year);
}
function lunar2Solar(year, month, day) {
  let offset = 0;
  for (let current = 1900; current < year; current += 1) offset += lunarYearDays(current);
  const leap = leapMonth(year);
  for (let current = 1; current < month; current += 1) {
    offset += monthDays(year, current);
    if (current === leap) offset += leapDays(year);
  }
  offset += day - 1;
  const date = new Date(new Date(1900, 0, 31).getTime() + offset * 864e5 + 432e5);
  date.setHours(0, 0, 0, 0);
  return date;
}
function solar2Lunar(value) {
  let temp = 0;
  const baseDate = new Date(1900, 0, 31);
  let offset = Math.floor((value.getTime() - baseDate.getTime()) / 864e5);
  let index = 1900;
  for (; index < 2050 && offset > 0; index += 1) {
    temp = lunarYearDays(index);
    offset -= temp;
  }
  if (offset < 0) {
    offset += temp;
    index -= 1;
  }
  const year = index;
  const leap = leapMonth(index);
  let isLeap = false;
  for (index = 1; index < 13 && offset > 0; index += 1) {
    if (leap > 0 && index === leap + 1 && !isLeap) {
      index -= 1;
      isLeap = true;
      temp = leapDays(year);
    } else {
      temp = monthDays(year, index);
    }
    if (isLeap && index === leap + 1) isLeap = false;
    offset -= temp;
  }
  if (offset === 0 && leap > 0 && index === leap + 1) {
    if (isLeap) isLeap = false;
    else {
      isLeap = true;
      index -= 1;
    }
  }
  if (offset < 0) {
    offset += temp;
    index -= 1;
  }
  return { year, month: index, day: offset + 1 };
}

// src/constants.ts
var INDEX_SCHEMA_VERSION = 2;
var PARSER_VERSION = "0.1.13";
var CONTRACT_VERSIONS = {
  wallet: "2",
  livingCost: "2",
  source: "1",
  walletConfig: "3",
  projectConfig: "1",
  personConfig: "2",
  taskConfig: "1"
};
var PROJECTION_VERSIONS = {
  walletSummary: "8",
  personSummary: "7",
  projectSummary: "6",
  taskSummary: "6",
  financeDailySummary: "5",
  financeCategorySummary: "1",
  livingCostSummary: "6"
};
function contractFingerprint() {
  return Object.entries(CONTRACT_VERSIONS).map(([namespace, version]) => `${namespace}@${version}`).sort().join("|");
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
  definitions = /* @__PURE__ */ new Map();
  listeners = /* @__PURE__ */ new Set();
  fingerprintCache = null;
  register(definition) {
    this.definitions.set(definition.namespace, definition);
    this.invalidate({ type: "register", namespace: definition.namespace, definition });
  }
  unregister(namespace) {
    const definition = this.definitions.get(namespace);
    if (!definition) return false;
    this.definitions.delete(namespace);
    this.invalidate({ type: "unregister", namespace, definition });
    return true;
  }
  has(namespace) {
    return this.definitions.has(namespace);
  }
  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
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
    if (this.fingerprintCache) return this.fingerprintCache;
    this.fingerprintCache = [...this.definitions.values()].map((definition) => `${definition.namespace}@${definition.version}`).sort().join("|");
    return this.fingerprintCache;
  }
  list() {
    return [...this.definitions.values()];
  }
  applyRecord(ownerType, record, context) {
    const ownerId = ownerType === "atom" ? record.atomId : record.objectId;
    return [...this.definitions.values()].filter((definition) => definition.ownerType === ownerType && definition.appliesTo(record)).map((definition) => {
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
  invalidate(change) {
    this.fingerprintCache = null;
    for (const listener of this.listeners) listener(change, this);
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
      const walletTarget = atom.rawText.match(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/)?.[1] ?? null;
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
    creditLimit: numberProp(object, ["\u4FE1\u7528\u989D\u5EA6", "\u4FE1\u7528", "creditLimit"]),
    billingDay: numberProp(object, ["\u8D26\u5355\u65E5", "billingDay"]),
    repaymentDay: numberProp(object, ["\u8FD8\u6B3E\u65E5", "repaymentDay"]),
    repaymentTerms: repaymentTermsProp(object),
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
    birthdayType: readProp(object, ["\u751F\u65E5\u7C7B\u578B", "birthdayType", "Type"]),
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
function repaymentTermsProp(object) {
  const value = readProp(object, ["\u8FD8\u6B3E\u65E5", "repaymentTerms"]);
  const numbers = Array.isArray(value) ? value.map(Number).filter(Number.isFinite) : typeof value === "string" ? value.split(/[,，\s]+/).map(Number).filter(Number.isFinite) : Number.isFinite(Number(value)) ? [Number(value)] : [];
  if (numbers.length >= 3) return numbers.slice(0, 3);
  if (numbers.length === 1) return [15, 14, numbers[0]];
  return null;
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
    const frontmatterAtom = this.parseFrontmatterAtom(snapshot, sourceHash);
    if (frontmatterAtom) {
      atoms.push(frontmatterAtom.atom);
      links.push(...frontmatterAtom.links);
      tags.push(...frontmatterAtom.tags);
    }
    const roots = extractMarkdownListTree(parseFrontmatter(snapshot.content).body);
    for (const node of flattenListTree(roots)) {
      const withoutBlock = node.text;
      if (!withoutBlock) continue;
      if (isValueLine(withoutBlock) || isProtocolOnlyLine(withoutBlock)) continue;
      const valueChild = node.children.find((child) => isValueLine(child.text));
      const protocolText = node.children.filter((child) => isProtocolOnlyLine(child.text)).map((child) => child.text).join(" ");
      const inheritedLinks = nearestAncestorLinks(node);
      const ownLinks = linkParts(withoutBlock);
      const hasInlineMoneySignal = hasInlineCurrencyAmount(withoutBlock);
      const hasInheritedJournalSignal = ancestorHasJournalTag(node);
      const hasJournalSignal = hasJournalTag(withoutBlock) || hasInheritedJournalSignal || hasInlineMoneySignal;
      const hasEventSignal = !!valueChild && !hasJournalSignal;
      const hasLegacyInheritedNoteSignal = inheritedLinks.length > 0 && /<--/.test(withoutBlock);
      const defaultLinkedEvent = !hasJournalSignal && !hasEventSignal && (ownLinks.length > 0 || hasLegacyInheritedNoteSignal) && !hasCompleteEventChild(node) && !isSuppressedDetailEvent(node);
      if ((hasJournalTag(withoutBlock) || hasInheritedJournalSignal) && !valueChild && !hasInlineMoneySignal) continue;
      if (!hasJournalSignal && !hasEventSignal && !defaultLinkedEvent) continue;
      const rawForContracts = [withoutBlock, valueChild?.text, protocolText].filter(Boolean).join(" ");
      const atomType = hasJournalSignal ? "bill" : "event";
      const atomId = `atom:${stableHashSync(`${snapshot.path}:${node.blockId ?? node.line}:${withoutBlock}:${PARSER_VERSION}`)}`;
      const displayParts = toDisplayParts(displaySourceText(withoutBlock, atomType, node, inheritedLinks));
      const displayText = partsToText(displayParts);
      const value = atomType === "bill" ? parseBillValue(rawForContracts, valueChild?.text) : parseEventValue(valueChild?.text);
      if (atomType === "bill" && !hasNonZeroVector(value)) continue;
      if (atomType === "event" && valueChild && !hasNonZeroVector(value)) continue;
      const cleanText = cleanSourceText(withoutBlock, atomType, node);
      if (atomType === "event" && !cleanText && !displayText) continue;
      if (atomType === "event" && isLinkOnly(withoutBlock) && node.children.some((child) => /<--/.test(child.text))) continue;
      const atom = {
        atomId,
        atomType,
        sourcePath: snapshot.path,
        blockId: node.blockId,
        line: node.line,
        occurredAt: extractDate(rawForContracts, snapshot.path) ?? timestampFrom(readFrontmatter(snapshot.frontmatter, ["\u521B\u5EFA\u65F6\u95F4", "created", "createdAt"])),
        text: withoutBlock,
        cleanText,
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
  parseFrontmatterAtom(snapshot, sourceHash) {
    const frontmatter = snapshot.frontmatter;
    const rawValue = readFrontmatter(frontmatter, ["\u503C", "value"]);
    const related = arrayFromUnknown(readFrontmatter(frontmatter, ["\u5173\u8054", "related"]));
    const projects = arrayFromUnknown(readFrontmatter(frontmatter, ["\u9879\u76EE", "projects", "project"]));
    const rawCategoryTags = readFrontmatter(frontmatter, ["\u6807\u7B7E", "category", "categories"]);
    const categoryTags = arrayFromUnknown(rawCategoryTags).map(trimTag2).filter(Boolean);
    const hasStructuredFields = rawValue !== void 0 || rawCategoryTags !== void 0 || related.length > 0 || projects.length > 0;
    if (!hasStructuredFields) return null;
    const isJournal = frontmatterTags(frontmatter).includes("\u8BB0\u8D26");
    const numbers = numericValues(rawValue);
    if (isJournal && (numbers.length === 0 || numbers.every((number) => number === 0))) return null;
    const atomType = isJournal ? "bill" : "event";
    const created = readFrontmatter(frontmatter, ["\u521B\u5EFA\u65F6\u95F4", "created", "createdAt"]);
    const billingDate = readFrontmatter(frontmatter, ["\u5165\u8D26\u65E5", "billDate", "billingDate"]);
    const serviceDays = readFrontmatter(frontmatter, ["\u670D\u52A1\u5929\u6570", "lifeDays", "serviceDays"]);
    const repaymentInfo = readFrontmatter(frontmatter, ["\u8FD8\u6B3E\u4FE1\u606F", "repaymentInfo"]);
    const occurredAt = timestampFrom(billingDate) ?? timestampFrom(created) ?? extractDate("", snapshot.path);
    const linkText = [...related, ...projects].map(String).filter(Boolean).join(" ");
    const tagText = categoryTags.map((tag) => `#${tag}`).join(" ");
    const directives = [
      billingDate ? `BILL:${String(billingDate).slice(0, 10)}` : "",
      serviceDays ? `LIFE:${serviceDays}` : "",
      repaymentInfo ? String(repaymentInfo) : ""
    ].filter(Boolean).join(" ");
    const rawText = normalizeText([snapshot.basename, linkText, tagText, rawValue, directives].filter((part) => part !== void 0 && part !== null && String(part).trim()).map(String).join(" "));
    const atomId = `atom:${stableHashSync(`${snapshot.path}:-1:${snapshot.basename}:${PARSER_VERSION}`)}`;
    const value = atomType === "bill" ? { amount: numbers[0] ?? null, billDate: billingDate ? String(billingDate).slice(0, 10) : null } : { money: 0, time: numbers[0] ?? 0, emotion: numbers[1] ?? 0, valueDefaulted: numbers.length === 0 };
    const atom = {
      atomId,
      atomType,
      sourcePath: snapshot.path,
      line: -1,
      occurredAt,
      text: snapshot.basename,
      cleanText: snapshot.basename,
      displayText: snapshot.basename,
      displayParts: [{ type: "text", text: snapshot.basename }],
      value,
      rawText,
      sourceHash,
      parserVersion: PARSER_VERSION
    };
    const links = extractLinks(atomId, rawText, atomType);
    const tags = categoryTags.map((tag, position) => ({
      id: `${atomId}:tag:${position}`,
      atomId,
      tag,
      role: "content"
    }));
    return { atom, links, tags };
  }
};
function hasNonZeroVector(value) {
  return Number(value.amount ?? 0) !== 0 || Number(value.money ?? 0) !== 0 || Number(value.time ?? 0) !== 0 || Number(value.emotion ?? 0) !== 0;
}
function parseFrontmatter(content) {
  if (!content.startsWith("---")) return { frontmatter: {}, body: content };
  const end = content.indexOf("\n---", 3);
  if (end < 0) return { frontmatter: {}, body: content };
  const yaml = content.slice(3, end).trim();
  const frontmatter = {};
  const lines = yaml.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = line.match(/^([A-Za-z0-9_\u4e00-\u9fa5-]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    if (!value) {
      const items = [];
      while (index + 1 < lines.length) {
        const itemMatch = lines[index + 1].match(/^\s*-\s*(.+?)\s*$/);
        if (!itemMatch) break;
        items.push(unquoteYamlScalar(itemMatch[1]));
        index += 1;
      }
      frontmatter[key] = items;
    } else if (value.startsWith("[") && value.endsWith("]")) {
      frontmatter[key] = value.slice(1, -1).split(",").map((item) => unquoteYamlScalar(item.trim())).filter(Boolean);
    } else if (value.includes(",")) {
      frontmatter[key] = value.split(",").map((item) => unquoteYamlScalar(item.trim())).filter(Boolean);
    } else {
      frontmatter[key] = unquoteYamlScalar(value);
    }
  }
  return { frontmatter, body: content.slice(end + 4) };
}
function unquoteYamlScalar(value) {
  return value.replace(/^["']|["']$/g, "");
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
  const clean = stripTags(stripProtocolText(text)).replace(/\[\[.*?\]\]/g, "").replace(/[\[\]]/g, "").replace(/^[,，]\s*|\s*[,，]$/g, "").trim();
  return /^-?\d+(?:\.\d+)?(?:\s*[,，\s]\s*-?\d+(?:\.\d+)?){0,2}$/.test(clean);
}
function isProtocolOnlyLine(text) {
  const withoutProtocols = stripProtocolText(text).replace(/[;；,，]/g, " ").trim();
  return withoutProtocols.length === 0 && /\b(?:BILL|LIFE|MULTI|SOURCE)\s*:/i.test(text) || /^\s*(?:\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?)(?:#\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?)*\s*$/.test(text) || /^\s*(?:REPAY|还款)\s*:\s*[^\s;,，]+/i.test(text);
}
var INLINE_TAG_REGEX = /#[^\s#[\]]+/gu;
function inlineTagNames(text) {
  return [...String(text || "").matchAll(INLINE_TAG_REGEX)].map((match) => match[0].replace(/^#/, "").replace(/\[\[[\s\S]*$/, "").replace(/[\[\]]/g, "").trim()).filter(Boolean);
}
function hasJournalTag(text) {
  return inlineTagNames(text).includes("\u8BB0\u8D26");
}
function ancestorHasJournalTag(node) {
  let parent = node.parent;
  while (parent) {
    if (hasDirectValueChild(parent)) return false;
    if (hasJournalTag(parent.text)) return true;
    parent = parent.parent;
  }
  return false;
}
function hasInlineCurrencyAmount(text) {
  return /(?:^|\s)[+-]?\d+(?:\.\d+)?\s+(?:元|CNY|RMB)(?=\s|$|[;；,，])/i.test(stripProtocolText(text));
}
function inheritedTagText(node, text) {
  const parts = [text];
  let parent = node.parent;
  while (parent) {
    if (!hasJournalTag(parent.text) || !hasDirectValueChild(parent)) parts.push(parent.text);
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
  return text.replace(INLINE_TAG_REGEX, " ");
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
function semanticText(text) {
  return normalizeText(stripTags(stripProtocolText(text)).replace(/\[\[[^\]]+\]\]/g, ""));
}
function hasDirectValueChild(node) {
  return (node.children ?? []).some((child) => isValueLine(child.text));
}
function hasCompleteEventChild(node) {
  return (node.children ?? []).some((child) => !isValueLine(child.text) && hasDirectValueChild(child) && !hasJournalTag(child.text));
}
function isSuppressedDetailEvent(node) {
  const parent = node.parent;
  return !!parent && semanticText(parent.text).length > 0 && !hasCompleteEventChild(parent);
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
  const hasOwnLinks = links.length > 0;
  for (const inherited of inheritedLinks) {
    if (links.some((link) => link.targetName === inherited.target)) continue;
    links.push({
      id: `${atomId}:link:${position}`,
      atomId,
      targetPath: `${inherited.target}.md`,
      targetName: inherited.target,
      alias: inherited.alias,
      role: atomType === "bill" && !hasOwnLinks && position === 0 ? "wallet" : "object",
      position
    });
    position += 1;
  }
  return links;
}
function extractTags(atomId, text) {
  const tags = [];
  let position = 0;
  for (const tag of inlineTagNames(text)) {
    tags.push({
      id: `${atomId}:tag:${position}`,
      atomId,
      tag,
      role: "content"
    });
    position += 1;
  }
  return tags;
}
function extractDate(text, path) {
  const explicit = text.match(/(?:^|\s)@(\d{4}[-/]?\d{2}[-/]?\d{2}|\d{8})\b/);
  const match = explicit ? [explicit[0], normalizeDateToken(explicit[1])] : path.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (!match) return void 0;
  const time = Date.parse(match[1]);
  return Number.isFinite(time) ? time : void 0;
}
function normalizeDateToken(value) {
  const clean = value.replace(/\//g, "-");
  if (/^\d{8}$/.test(clean)) return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
  return clean;
}
function readFrontmatter(frontmatter, keys) {
  for (const key of keys) {
    if (frontmatter[key] !== void 0) return frontmatter[key];
  }
  return void 0;
}
function arrayFromUnknown(value) {
  if (value === void 0 || value === null || value === "") return [];
  if (Array.isArray(value)) return value;
  return [value];
}
function numericValues(value) {
  if (value === void 0 || value === null || value === "") return [];
  if (Array.isArray(value)) return value.map(Number).filter(Number.isFinite);
  if (typeof value === "number") return Number.isFinite(value) ? [value] : [];
  return String(value).replace(INLINE_TAG_REGEX, "").replace(/\[\[.*?\]\]/g, "").replace(/[\[\]]/g, "").split(/[,，\s]+/).map(Number).filter(Number.isFinite);
}
function arrayFrom(value) {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.length > 0) return value.split(",").map((item) => item.trim()).filter(Boolean);
  return [];
}
function trimTag2(tag) {
  return String(tag).trim().replace(/^#/, "");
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
    await this.options.store.setMeta("contractFingerprint", this.contractFingerprint());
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
      if (needsReindex(previous, file, this.contractFingerprint())) {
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
  async reindexAllKnownFiles() {
    if (!this.options.source) return;
    this.queue.enqueueMany(this.options.source.listMarkdownFiles());
    this.syncQueueState();
    await this.drainQueue();
  }
  async reindexSourcePaths(paths) {
    if (!this.options.source || paths.length === 0) return;
    const wanted = new Set(paths);
    const files = this.options.source.listMarkdownFiles().filter((file) => wanted.has(file.path));
    this.queue.enqueueMany(files);
    this.syncQueueState();
    await this.drainQueue();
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
          if (previous && previous.contentHash === hash && previous.parserVersion === PARSER_VERSION && previous.contractFingerprint === this.contractFingerprint()) {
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
      await this.options.afterDrain?.();
    }
  }
  async indexSnapshot(snapshot) {
    const parsed = await this.parser.parse(snapshot);
    const sourceFile = {
      ...parsed.sourceFile,
      contractFingerprint: this.contractFingerprint()
    };
    const extensions = this.contracts.apply(parsed.atoms, parsed.objects);
    const warnings = extensions.flatMap((extension) => extension.warnings.map((warning) => `${extension.namespace}:${warning.message}`));
    this.state.warnings.push(...warnings);
    await this.options.store.replaceFileIndex(snapshot.path, { ...parsed, sourceFile, extensions });
    await this.options.store.markProjectionDirty({ dependencies: [snapshot.path] });
  }
  contractFingerprint() {
    return this.contracts.fingerprint();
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
function needsReindex(previous, file, currentContractFingerprint) {
  return !previous || previous.status !== "indexed" || previous.mtime !== file.stat.mtime || previous.size !== file.stat.size || previous.parserVersion !== PARSER_VERSION || previous.contractFingerprint !== currentContractFingerprint || previous.schemaVersion !== INDEX_SCHEMA_VERSION;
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
  return (!query.atomId || record.atomId === query.atomId) && (!query.atomIds || query.atomIds.includes(record.atomId)) && (!query.targetPath || record.targetPath === query.targetPath) && (!query.targetName || record.targetName === query.targetName) && (!query.role || record.role === query.role);
}
function matchTag(record, query = {}) {
  return (!query.atomId || record.atomId === query.atomId) && (!query.atomIds || query.atomIds.includes(record.atomId)) && (!query.tag || record.tag === query.tag) && (!query.role || record.role === query.role);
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
        const tx = request.transaction;
        if (!tx) throw new Error("IndexedDB upgrade transaction unavailable");
        ensureObjectStore(db, tx, "sourceFiles", "path", [
          "mtime",
          "contentHash",
          "status"
        ]);
        ensureObjectStore(db, tx, "objects", "objectId", [
          "objectType",
          "supertag",
          "sourcePath",
          "name"
        ]);
        ensureObjectStore(db, tx, "atoms", "atomId", [
          "atomType",
          "sourcePath",
          "occurredAt",
          "sourceHash"
        ]);
        ensureObjectStore(db, tx, "atomLinks", "id", [
          "atomId",
          "targetPath",
          "targetName",
          "role"
        ]);
        ensureObjectStore(db, tx, "atomTags", "id", [
          "atomId",
          "tag",
          "role"
        ]);
        ensureObjectStore(db, tx, "extensions", "extensionId", [
          "ownerId",
          "ownerType",
          "namespace",
          "version"
        ]);
        ensureObjectStore(db, tx, "projections", "projectionId", [
          "namespace",
          "key",
          "ownerId",
          "dirty"
        ]);
        ensureObjectStore(db, tx, "meta", "key", []);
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
    await this.deleteFromStore("objects", (record) => record.sourcePath === sourcePath);
    const deletedAtomIds = /* @__PURE__ */ new Set();
    await this.deleteFromStore("atoms", (record) => {
      if (record.sourcePath !== sourcePath) return false;
      deletedAtomIds.add(record.atomId);
      return true;
    });
    await this.deleteFromStore("atomLinks", (record) => deletedAtomIds.has(record.atomId));
    await this.deleteFromStore("atomTags", (record) => deletedAtomIds.has(record.atomId));
    await this.deleteFromStore("extensions", (record) => deletedAtomIds.has(record.ownerId) || record.payload.sourcePath === sourcePath);
    await this.transaction(["sourceFiles", "objects", "atoms", "atomLinks", "atomTags", "extensions"], "readwrite", (stores) => {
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
    if (query.objectIds?.length) return (await this.getMany("objects", query.objectIds)).filter((record) => matchObject(record, query));
    const indexed = await this.firstIndexedQuery("objects", [
      ["sourcePath", query.sourcePath],
      ["objectType", query.objectType],
      ["supertag", query.supertag]
    ]);
    return indexed.filter((record) => matchObject(record, query));
  }
  async queryAtoms(query = {}) {
    if (query.atomIds?.length) return (await this.getMany("atoms", query.atomIds)).filter((record) => matchAtom(record, query));
    const indexed = await this.firstIndexedQuery("atoms", [
      ["sourcePath", query.sourcePath],
      ["atomType", query.atomType]
    ]);
    return indexed.filter((record) => matchAtom(record, query));
  }
  async queryLinks(query = {}) {
    if (query.atomIds?.length) return (await this.getManyByIndex("atomLinks", "atomId", query.atomIds)).filter((record) => matchLink(record, query));
    const indexed = await this.firstIndexedQuery("atomLinks", [
      ["atomId", query.atomId],
      ["targetPath", query.targetPath],
      ["targetName", query.targetName],
      ["role", query.role]
    ]);
    return indexed.filter((record) => matchLink(record, query));
  }
  async queryTags(query = {}) {
    if (query.atomIds?.length) return (await this.getManyByIndex("atomTags", "atomId", query.atomIds)).filter((record) => matchTag(record, query));
    const indexed = await this.firstIndexedQuery("atomTags", [
      ["atomId", query.atomId],
      ["tag", query.tag],
      ["role", query.role]
    ]);
    return indexed.filter((record) => matchTag(record, query));
  }
  async queryExtensions(query = {}) {
    if (query.ownerIds?.length) return (await this.getManyByIndex("extensions", "ownerId", query.ownerIds)).filter((record) => matchExtension(record, query));
    const indexed = await this.firstIndexedQuery("extensions", [
      ["ownerId", query.ownerId],
      ["namespace", query.namespace],
      ["ownerType", query.ownerType],
      ["version", query.version]
    ]);
    return indexed.filter((record) => matchExtension(record, query));
  }
  async queryProjections(query = {}) {
    const indexed = await this.firstIndexedQuery("projections", [
      ["ownerId", query.ownerId],
      ["namespace", query.namespace],
      ["key", query.key],
      ["dirty", query.dirty]
    ]);
    return indexed.filter((record) => matchProjection(record, query));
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
  async getMany(storeName, keys) {
    const rows = [];
    for (const key of keys) {
      const row = await this.get(storeName, key);
      if (row) rows.push(row);
    }
    return rows;
  }
  async put(storeName, value) {
    await this.request(this.requireDb().transaction(storeName, "readwrite").objectStore(storeName).put(value));
  }
  async all(storeName) {
    return this.request(this.requireDb().transaction(storeName, "readonly").objectStore(storeName).getAll());
  }
  async allByIndex(storeName, indexName, value) {
    const store = this.requireDb().transaction(storeName, "readonly").objectStore(storeName);
    if (!store.indexNames.contains(indexName)) return this.all(storeName);
    return this.request(store.index(indexName).getAll(value));
  }
  async getManyByIndex(storeName, indexName, values) {
    const rows = await Promise.all([...new Set(values)].map((value) => this.allByIndex(storeName, indexName, value)));
    return rows.flat();
  }
  async firstIndexedQuery(storeName, candidates) {
    const candidate = candidates.find(([, value]) => value !== void 0 && value !== null);
    if (!candidate) return this.all(storeName);
    return this.allByIndex(storeName, candidate[0], candidate[1]);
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
  async deleteFromStore(storeName, predicate) {
    const tx = this.requireDb().transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const cursorRequest = store.openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      if (predicate(cursor.value)) cursor.delete();
      cursor.continue();
    };
    await new Promise((resolve, reject) => {
      cursorRequest.onerror = () => reject(cursorRequest.error ?? new Error("IndexedDB cursor failed"));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  }
};
function ensureObjectStore(db, tx, name, keyPath, indexes) {
  const store = db.objectStoreNames.contains(name) ? tx.objectStore(name) : db.createObjectStore(name, { keyPath });
  for (const indexName of indexes) {
    if (!store.indexNames.contains(indexName)) store.createIndex(indexName, indexName, { unique: false });
  }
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
  unregister(namespace) {
    return this.definitions.delete(namespace);
  }
  has(namespace) {
    return this.definitions.has(namespace);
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
  async rebuildNamespace(namespace) {
    const definition = this.registry.get(namespace);
    if (!definition) return false;
    await this.rebuildDefinition(definition);
    return true;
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
      const atoms = livingCost.length ? await store.queryAtoms({ atomIds: livingCost.map((extension) => extension.ownerId) }) : [];
      const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
      const dedupedLivingCost = dedupeLivingCostExtensions(livingCost, atomById);
      const totalAmount = dedupedLivingCost.reduce((sum18, extension) => {
        const atom = atomById.get(extension.ownerId);
        return sum18 + Number(atom?.value.amount ?? 0);
      }, 0);
      const totalDays = dedupedLivingCost.reduce((sum18, extension) => sum18 + Number(extension.payload.days ?? 0), 0);
      return [{
        projectionId: projectionId("livingCostSummary", "global"),
        namespace: "livingCostSummary",
        key: "global",
        ownerType: "global",
        payload: {
          count: dedupedLivingCost.length,
          totalDays,
          totalAmount,
          dailyAverage: totalDays > 0 ? totalAmount / totalDays : 0
        },
        dependencies: dedupedLivingCost.map((extension) => String(extension.payload.sourcePath)).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("livingCostSummary")
      }];
    }
  });
  return registry;
}
function dedupeLivingCostExtensions(extensions, atomById) {
  const seen = /* @__PURE__ */ new Set();
  return extensions.filter((extension) => {
    const atom = atomById.get(extension.ownerId);
    const key = [
      atom?.sourcePath ?? "",
      atom?.displayText ?? atom?.cleanText ?? atom?.text ?? "",
      Number(atom?.value.amount ?? 0),
      Number(extension.payload.days ?? 0)
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
async function financeRows(store) {
  const walletExtensions = await store.queryExtensions({ namespace: "wallet" });
  const atoms = walletExtensions.length ? await store.queryAtoms({ atomIds: walletExtensions.map((extension) => extension.ownerId) }) : [];
  const tags = atoms.length ? await store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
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
      day: String(dateFromTimestamp2(atom?.occurredAt) ?? extension.payload.billingDate ?? extension.payload.billDate ?? "undated"),
      category: atomTags.find((tag) => !["\u8BB0\u8D26", "\u8F6C\u8D26"].includes(tag)) ?? "uncategorized",
      sourcePath: String(extension.payload.sourcePath ?? atom?.sourcePath ?? ""),
      isTransfer: atomTags.includes("\u8F6C\u8D26")
    };
  });
}
async function objectSummaryProjection(store, object, namespace) {
  const atoms = await profileAtomsForObject(store, object);
  const extensions = atoms.length ? await store.queryExtensions({ ownerIds: atoms.map((atom) => atom.atomId) }) : [];
  const walletExtensions = extensions.filter((extension) => extension.namespace === "wallet");
  const config = (await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }))[0]?.payload ?? {};
  const total = sumAmounts(walletExtensions);
  const eventAtoms = atoms.filter((atom) => atom.atomType === "event");
  const billAtoms = atoms.filter((atom) => atom.atomType === "bill");
  const totalTime = eventAtoms.reduce((sum18, atom) => sum18 + Number(atom.value.time ?? 0), 0);
  const emotionValues = eventAtoms.map((atom) => Number(atom.value.emotion ?? 0)).filter((value) => value !== 0);
  const averageEmotion = emotionValues.length ? emotionValues.reduce((sum18, value) => sum18 + value, 0) / emotionValues.length : 0;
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
      eventCount: eventAtoms.length,
      transactionCount: billAtoms.length,
      totalTime,
      averageEmotion,
      totalAmount: total,
      balance: total,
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
  return extensions.reduce((sum18, extension) => sum18 + Number(extension.payload.amount ?? 0), 0);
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
function dateFromTimestamp2(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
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
function saveFilterState(storage, key, state) {
  storage?.setItem(key, JSON.stringify(state));
}
function loadFilterState(storage, key) {
  if (!storage) return {};
  const raw = storage.getItem(key);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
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
  const start = startDate ? startOfDay2(startDate) : null;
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
function startOfDay2(value) {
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
var DEFAULT_PROGRESSIVE_PAGE_SIZE = 50;
var ViewKit = class {
  static renderDisplayParts(appOrContainer, containerOrParts, partsOrFallback, maybeFallback) {
    let app;
    let container;
    let parts;
    let fallback;
    const isDomElement = typeof HTMLElement !== "undefined" && appOrContainer instanceof HTMLElement;
    const isObsidianElementLike = appOrContainer !== null && typeof appOrContainer === "object" && "empty" in appOrContainer && typeof appOrContainer.createEl === "function";
    if (isDomElement || isObsidianElementLike) {
      app = null;
      container = appOrContainer;
      parts = containerOrParts;
      fallback = partsOrFallback ?? "";
    } else {
      app = appOrContainer;
      container = containerOrParts;
      parts = partsOrFallback ?? [];
      fallback = maybeFallback ?? "";
    }
    container.empty();
    const safeParts = parts.length ? parts : [{ type: "text", text: fallback || "\u672A\u547D\u540D\u8BB0\u5F55" }];
    for (const part of safeParts) {
      if (part.type === "link") {
        const link = container.createEl("a", {
          cls: "internal-link lifeos-display-link",
          text: part.text,
          attr: { "data-href": part.target, href: part.target }
        });
        if (app && part.target) {
          const target = part.target;
          link.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            void app.workspace.openLinkText(target, target, false);
          });
        }
      } else {
        container.appendText(part.text);
      }
    }
  }
  static renderSourceRef(app, container, item) {
    const date = item.occurredAt ? formatDate(item.occurredAt) : pathDate(item.sourcePath);
    const ref = container.createEl("button", {
      cls: "lifeos-source-ref",
      text: `\u6765\u6E90 ${date}`,
      attr: { type: "button", title: item.sourcePath }
    });
    this.bindSourceOpen(app, ref, item);
  }
  static bindSourceOpen(app, element, item) {
    const sourcePath = item.sourcePath;
    if (!sourcePath) return;
    element.addClass("lifeos-source-openable");
    const tag = element.tagName?.toLowerCase?.() ?? "";
    if (!["a", "button", "input", "select", "textarea"].includes(tag)) {
      element.setAttribute?.("role", "button");
      if (!element.hasAttribute?.("tabindex")) element.setAttribute?.("tabindex", "0");
    }
    const open = () => {
      void app.workspace.openLinkText(sourcePath, sourcePath, false, { eState: { line: item.line } });
    };
    element.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      open();
    });
    element.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      open();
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
  static renderEmptyState(container, title, detail = "") {
    const empty = container.createDiv({ cls: "lifeos-empty" });
    empty.createDiv({ cls: "lifeos-empty-title", text: title });
    if (detail) empty.createDiv({ cls: "lifeos-empty-detail", text: detail });
  }
  static renderModuleShell(container, options) {
    const shell = container.createDiv({ cls: "lifeos-module" });
    const header = shell.createDiv({ cls: "lifeos-module-header" });
    const titleWrap = header.createDiv({ cls: "lifeos-module-title-wrap" });
    const titleEl = titleWrap.createDiv({ cls: "lifeos-module-title", text: options.title });
    const metaEl = titleWrap.createDiv({ cls: "lifeos-module-meta" });
    if (options.actionLabel && options.onAction) {
      header.createEl("button", { cls: "lifeos-module-action", text: options.actionLabel }).addEventListener("click", options.onAction);
    }
    const body = shell.createDiv({ cls: "lifeos-module-body" });
    const setCount = (count = options.count, detail = options.detail) => {
      const meta = moduleMeta(count, detail, options.countSuffix);
      metaEl.textContent = meta;
      metaEl.style.display = meta ? "" : "none";
    };
    Object.assign(body, { shell, header, titleEl, metaEl, body, setCount });
    setCount(options.count, options.detail);
    return body;
  }
  static renderSegmentedControl(container, options) {
    container.empty();
    const bar = container.createDiv({
      cls: "lifeos-segmented",
      attr: { role: "tablist", "aria-label": options.ariaLabel ?? "\u89C6\u56FE\u7B5B\u9009" }
    });
    for (const item of options.options) {
      const active = item.key === options.value;
      const button = bar.createEl("button", {
        cls: `lifeos-segment${active ? " is-active" : ""}`,
        attr: {
          type: "button",
          role: "tab",
          "aria-selected": active ? "true" : "false",
          "data-value": item.key
        }
      });
      button.createEl("span", { text: item.label });
      if (item.count !== void 0) button.createEl("span", { cls: "lifeos-segment-count", text: String(item.count) });
      button.addEventListener("click", () => {
        if (!active) options.onChange(item.key);
      });
    }
  }
  static renderDataTable(container, dataset, columns, options = {}) {
    if (!dataset.items.length) {
      this.renderEmptyState(container, "\u6682\u65E0\u6570\u636E", "\u8BF7\u5148\u6267\u884C LifeOS: rebuild index\uFF0C\u6216\u68C0\u67E5\u9875\u9762 Frontmatter supertag \u4E0E\u8BB0\u5F55\u94FE\u63A5\u3002");
      return;
    }
    const normalized = columns.map((column) => typeof column === "string" ? { key: column, label: column } : column);
    const table = container.createEl("table", { cls: "lifeos-table" });
    const head = table.createEl("thead").createEl("tr");
    for (const column of normalized) head.createEl("th", { text: column.label });
    const body = table.createEl("tbody");
    for (const item of dataset.items) {
      const row = body.createEl("tr");
      const source = options.source?.(item);
      if (options.app && source?.sourcePath) {
        this.bindSourceOpen(options.app, row, source);
      }
      for (const column of normalized) {
        const value = column.format ? column.format(item[column.key], item) : String(item[column.key] ?? "");
        row.createEl("td", { cls: column.numeric ? "lifeos-number" : void 0, text: value });
      }
    }
  }
  static renderObjectCards(container, items, options = {}) {
    if (!items.length) {
      this.renderEmptyState(container, "\u6682\u65E0\u5BF9\u8C61", "\u7D22\u5F15\u91CC\u8FD8\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u5BF9\u8C61\u3002");
      return;
    }
    const grid = container.createDiv({ cls: "lifeos-card-grid" });
    for (const item of items) {
      const card = grid.createDiv({ cls: "lifeos-object-card" });
      card.createDiv({ cls: "lifeos-object-title", text: String(item[options.titleKey ?? "name"] ?? "\u672A\u547D\u540D") });
      const subtitle = options.subtitle?.(item);
      if (subtitle) card.createDiv({ cls: "lifeos-object-subtitle", text: subtitle });
      if (options.stats?.length) {
        const stats = card.createDiv({ cls: "lifeos-object-stats" });
        for (const stat of options.stats) {
          const statNode = stats.createDiv({ cls: "lifeos-object-stat" });
          statNode.createDiv({ cls: "lifeos-object-stat-value", text: stat.format ? stat.format(item[stat.key], item) : String(item[stat.key] ?? "") });
          statNode.createDiv({ cls: "lifeos-object-stat-label", text: stat.label });
        }
      }
    }
  }
  static renderRankList(container, options) {
    const rows = Array.isArray(options.rows) ? options.rows : [];
    if (!rows.length) {
      this.renderEmptyState(container, options.emptyText ?? "\u6682\u65E0\u6392\u884C", "\u5F53\u524D\u6570\u636E\u96C6\u4E2D\u6CA1\u6709\u53EF\u6392\u884C\u7684\u8BB0\u5F55\u3002");
      return;
    }
    const list = container.createDiv({ cls: "lifeos-rank-list" });
    const maxValue = Math.max(1, ...rows.map((row) => Math.abs(rankValue(row))));
    rows.forEach((row, index) => {
      const target = row.target ?? row.path ?? "";
      const label = row.label ?? row.name ?? (target || "\u672A\u547D\u540D");
      const value = rankValue(row);
      const pct = Math.max(4, Math.min(100, Math.abs(value) / maxValue * 100));
      const item = list.createDiv({ cls: "lifeos-rank-row" });
      item.createDiv({ cls: "lifeos-rank-index", text: String(index + 1) });
      const main = item.createDiv({ cls: "lifeos-rank-main" });
      if (target) {
        const link = main.createEl("a", {
          cls: "internal-link lifeos-rank-name",
          text: label,
          attr: { "data-href": target, href: target }
        });
        link.addEventListener("click", () => {
          void options.app?.workspace.openLinkText(target, target, false);
        });
      } else {
        main.createDiv({ cls: "lifeos-rank-name", text: label });
      }
      main.createDiv({ cls: "lifeos-rank-meta", text: options.formatMeta?.(row) ?? defaultRankMeta(row) });
      const side = item.createDiv({ cls: "lifeos-rank-side" });
      side.createDiv({ cls: "lifeos-rank-value", text: options.formatValue?.(value, row) ?? defaultRankValue(row) });
      const track = side.createDiv({ cls: "lifeos-rank-track" });
      track.createDiv({ cls: "lifeos-rank-bar", attr: { style: `width:${pct.toFixed(1)}%` } });
      const evidence = (row.evidence ?? []).slice(0, Math.max(1, options.maxEvidence ?? 2));
      if (evidence.length && options.app) {
        const evidenceHost = side.createDiv({ cls: "lifeos-rank-evidence" });
        for (const evidenceItem of evidence) {
          this.renderSourceRef(options.app, evidenceHost, typeof evidenceItem === "string" ? { sourcePath: evidenceItem } : evidenceItem);
        }
      }
    });
  }
  static renderDebugPanel(container, options = {}) {
    const rows = options.rows?.length ? [...options.rows] : defaultDebugRows(options.dataset, options.interaction);
    const body = this.renderModuleShell(container, {
      title: options.title ?? "Debug",
      count: rows.length,
      detail: "\u8BCA\u65AD\u4FE1\u606F"
    });
    body.addClass("lifeos-debug-body");
    for (const [key, value] of rows) {
      const row = body.createDiv({ cls: "lifeos-debug-row" });
      row.createDiv({ cls: "lifeos-debug-key", text: String(key) });
      row.createDiv({ cls: "lifeos-debug-value", text: sanitizeDebugValue(formatDebugValue(value)) });
    }
  }
  static renderTimeline(app, container, atoms, pageSize = DEFAULT_PROGRESSIVE_PAGE_SIZE) {
    const timeline = container.createDiv({ cls: "lifeos-timeline" });
    this.renderProgressiveList(container, {
      items: atoms,
      pageSize,
      label: "\u65F6\u95F4\u7EBF",
      list: timeline,
      emptyText: "\u6682\u65E0\u4E8B\u4EF6",
      emptyDetail: "\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u4E0B\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u4E8B\u4EF6\u3002",
      renderItem: (list, atom) => {
        const item = list.createDiv({ cls: "lifeos-timeline-item" });
        this.bindSourceOpen(app, item, atom);
        item.createDiv({ cls: "lifeos-timeline-date", text: atom.occurredAt ? formatDate(atom.occurredAt) : pathDate(atom.sourcePath) });
        const text = item.createDiv({ cls: "lifeos-timeline-text" });
        this.renderDisplayParts(app, text, atom.displayParts, atom.displayText);
        const evidence = item.createDiv({ cls: "lifeos-timeline-evidence" });
        this.renderSourceRef(app, evidence, atom);
      }
    });
  }
  static renderTransactionList(app, container, atoms, pageSize = DEFAULT_PROGRESSIVE_PAGE_SIZE) {
    if (!atoms.length) {
      this.renderEmptyState(container, "\u6682\u65E0\u4EA4\u6613", "\u5F53\u524D\u5BF9\u8C61\u8FD8\u6CA1\u6709\u5173\u8054\u5230\u8D26\u5355\u539F\u5B50\u3002");
      return;
    }
    const list = container.createDiv({ cls: "lifeos-transaction-list" });
    this.renderProgressiveList(container, {
      items: atoms,
      pageSize,
      label: "\u4EA4\u6613",
      list,
      renderItem: (target, atom) => {
        const amount = Number(atom.value.amount ?? 0);
        const row = target.createDiv({ cls: `lifeos-transaction-row${amount > 0 ? " is-income" : amount < 0 ? " is-expense" : ""}` });
        this.bindSourceOpen(app, row, atom);
        const main = row.createDiv({ cls: "lifeos-transaction-main" });
        const text = main.createDiv({ cls: "lifeos-transaction-text" });
        this.renderDisplayParts(app, text, atom.displayParts, atom.displayText);
        const meta = main.createDiv({ cls: "lifeos-transaction-meta" });
        meta.createEl("span", { text: atom.occurredAt ? formatDate(atom.occurredAt) : pathDate(atom.sourcePath) });
        this.renderSourceRef(app, meta, atom);
        row.createDiv({ cls: "lifeos-transaction-amount", text: formatMoney(amount) });
      }
    });
  }
  static atomsToCsv(atoms) {
    const columns = [
      ["date", (atom) => atom.occurredAt ? formatDate(atom.occurredAt) : ""],
      ["type", (atom) => atom.atomType],
      ["text", (atom) => atom.displayText || atom.cleanText || atom.text],
      ["amount", (atom) => atom.value.amount ?? ""],
      ["time", (atom) => atom.value.time ?? ""],
      ["emotion", (atom) => atom.value.emotion ?? ""],
      ["tags", (atom) => atomFacetList(atom, "tags").join(" | ")],
      ["links", (atom) => atomFacetList(atom, "links").join(" | ")],
      ["source", (atom) => atom.sourcePath],
      ["line", (atom) => atom.line ?? ""]
    ];
    return [
      columns.map(([label]) => csvCell(label)).join(","),
      ...atoms.map((atom) => columns.map(([, read]) => csvCell(read(atom))).join(","))
    ].join("\r\n");
  }
  static exportAtomsToCsv(atoms, fileName = "lifeos-export.csv") {
    const csv = this.atomsToCsv(atoms);
    triggerCsvDownload(csv, fileName);
    return csv;
  }
  static renderProgressiveRows(container, rows, renderRow, options = {}) {
    const pageSize = Math.max(1, Number(options.pageSize ?? DEFAULT_PROGRESSIVE_PAGE_SIZE) || DEFAULT_PROGRESSIVE_PAGE_SIZE);
    let rendered = 0;
    const footer = rows.length > pageSize ? container.createDiv({ cls: "lifeos-progressive-footer" }) : null;
    const status = footer?.createDiv({ cls: "lifeos-progressive-status" });
    const button = footer?.createEl("button", { cls: "lifeos-progressive-button", text: "\u52A0\u8F7D\u66F4\u591A" });
    const renderNext = () => {
      const next = rows.slice(rendered, rendered + pageSize);
      for (const row of next) renderRow(row);
      rendered += next.length;
      if (status) status.textContent = `${options.label ?? "\u5217\u8868"} ${Math.min(rendered, rows.length)} / ${rows.length}`;
      if (button && rendered >= rows.length) button.style.display = "none";
    };
    button?.addEventListener("click", renderNext);
    renderNext();
  }
  static renderProgressiveList(container, options) {
    const rows = Array.isArray(options.items) ? options.items : [];
    const pageSize = Math.max(1, Number(options.pageSize ?? DEFAULT_PROGRESSIVE_PAGE_SIZE) || DEFAULT_PROGRESSIVE_PAGE_SIZE);
    const list = options.list ?? container.createDiv({ cls: options.listClass ?? "lifeos-progressive-list" });
    let rendered = 0;
    if (!rows.length) {
      this.renderEmptyState(list, options.emptyText ?? "\u6682\u65E0\u8BB0\u5F55", options.emptyDetail ?? "\u5F53\u524D\u5217\u8868\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u8BB0\u5F55\u3002");
      return { renderNext: () => void 0, shown: () => 0, total: 0 };
    }
    const footerContainer = options.footerHost ?? container;
    const footer = rows.length > pageSize ? footerContainer.createDiv({ cls: "lifeos-progressive-footer" }) : null;
    const status = footer?.createDiv({ cls: "lifeos-progressive-status" });
    const button = footer?.createEl("button", { cls: "lifeos-progressive-button", text: "\u52A0\u8F7D\u66F4\u591A" });
    const renderNext = () => {
      const next = rows.slice(rendered, rendered + pageSize);
      next.forEach((row, offset) => options.renderItem(list, row, rendered + offset));
      rendered += next.length;
      if (status) status.textContent = `${options.label ?? "\u5217\u8868"} ${Math.min(rendered, rows.length)} / ${rows.length}`;
      if (button && rendered >= rows.length) button.style.display = "none";
    };
    button?.addEventListener("click", renderNext);
    renderNext();
    return { renderNext, shown: () => rendered, total: rows.length };
  }
  static renderFilterBar(container, itemsOrInput, onChange, state = {}, options = {}) {
    container.empty();
    const storage = options.storage ?? safeSessionStorage();
    const currentState = { ...state, ...options.storageKey ? loadFilterState(storage, options.storageKey) : {} };
    const isDatasetMode = Array.isArray(itemsOrInput);
    const sourceItems = isDatasetMode ? itemsOrInput : [];
    const collapsible = options.collapsible ?? isDatasetMode;
    let collapsed = collapsible ? options.collapsedByDefault ?? true : false;
    const bar = container.createDiv({ cls: `lifeos-filterbar${collapsed ? " is-collapsed" : ""}` });
    const summary = bar.createDiv({ cls: "lifeos-filterbar-summary" });
    const toggleButton = collapsible ? summary.createEl("button", {
      cls: "lifeos-filterbar-toggle",
      text: collapsed ? "\u7B5B\u9009" : "\u6536\u8D77",
      attr: { type: "button" }
    }) : null;
    const count = summary.createDiv({ cls: "lifeos-filterbar-count" });
    const content = bar.createDiv({ cls: "lifeos-filterbar-content" });
    const input = content.createEl("input", {
      type: "search",
      placeholder: options.placeholder ?? "\u641C\u7D22"
    });
    input.value = currentState.search ?? "";
    const facetHost = isDatasetMode && options.facets !== false ? content.createDiv({ cls: "lifeos-filterbar-facets" }) : null;
    const controls = content.createDiv({ cls: "lifeos-filterbar-controls" });
    let matchModeButton = null;
    if (facetHost) {
      matchModeButton = controls.createEl("button", {
        cls: "lifeos-filterbar-mode",
        text: (currentState.matchMode ?? "and").toUpperCase(),
        attr: { type: "button", title: "\u5207\u6362\u6807\u7B7E/\u94FE\u63A5\u5339\u914D\u6A21\u5F0F" }
      });
    }
    const clearButton = controls.createEl("button", {
      cls: "lifeos-filterbar-clear",
      text: "\u6E05\u9664",
      attr: { type: "button" }
    });
    const setCollapsed = () => {
      bar.toggleClass("is-collapsed", collapsed);
      content.style.display = collapsed ? "none" : "";
      if (toggleButton) toggleButton.textContent = collapsed ? "\u7B5B\u9009" : "\u6536\u8D77";
    };
    toggleButton?.addEventListener("click", () => {
      collapsed = !collapsed;
      setCollapsed();
    });
    setCollapsed();
    const emit = () => {
      if (options.storageKey) saveFilterState(storage, options.storageKey, currentState);
      if (typeof itemsOrInput === "function") {
        itemsOrInput(input.value);
        count.textContent = input.value ? "\u5DF2\u7B5B\u9009" : "\u5168\u90E8";
        return;
      }
      const visible = applyFilterBar(itemsOrInput, currentState);
      count.textContent = `${visible.length} / ${itemsOrInput.length}`;
      onChange?.(visible, { ...currentState });
    };
    const rerenderFacets = () => {
      if (!facetHost) return;
      facetHost.empty();
      const policy = options.facetPolicy ?? {};
      const maxChips = policy.maxVisible ?? options.maxFacetChips ?? 8;
      if (policy.tags !== false) {
        renderFacetGroup(facetHost, "\u6807\u7B7E", "tags", collectFacetValues(sourceItems, "tags", facetPolicyFor("tags", policy)), currentState, emit, maxChipsFor("tags", policy, maxChips));
      }
      if (policy.links !== false) {
        renderFacetGroup(facetHost, "\u94FE\u63A5", "links", collectFacetValues(sourceItems, "links", facetPolicyFor("links", policy)), currentState, emit, maxChipsFor("links", policy, maxChips));
      }
    };
    input.addEventListener("input", () => {
      currentState.search = input.value;
      emit();
    });
    matchModeButton?.addEventListener("click", () => {
      currentState.matchMode = (currentState.matchMode ?? "and") === "and" ? "or" : "and";
      matchModeButton.textContent = currentState.matchMode.toUpperCase();
      emit();
    });
    clearButton.addEventListener("click", () => {
      input.value = "";
      delete currentState.search;
      delete currentState.tags;
      delete currentState.links;
      delete currentState.startDate;
      delete currentState.endDate;
      delete currentState.sort;
      currentState.matchMode = "and";
      if (matchModeButton) matchModeButton.textContent = "AND";
      for (const field of Array.from(content.querySelectorAll?.("input, select") ?? [])) {
        if ("value" in field) field.value = "";
      }
      rerenderFacets();
      emit();
    });
    if (options.dateRange) {
      const start = content.createEl("input", { type: "date", attr: { "aria-label": "\u5F00\u59CB\u65E5\u671F" } });
      const end = content.createEl("input", { type: "date", attr: { "aria-label": "\u7ED3\u675F\u65E5\u671F" } });
      start.value = currentState.startDate ?? "";
      end.value = currentState.endDate ?? "";
      start.addEventListener("input", () => {
        currentState.startDate = start.value;
        emit();
      });
      end.addEventListener("input", () => {
        currentState.endDate = end.value;
        emit();
      });
    }
    if (options.sortFields?.length) {
      const sortSelect = content.createEl("select", { attr: { "aria-label": "\u6392\u5E8F" } });
      sortSelect.createEl("option", { text: "\u9ED8\u8BA4", attr: { value: "" } });
      for (const field of options.sortFields) {
        sortSelect.createEl("option", { text: field.label, attr: { value: field.key } });
      }
      sortSelect.value = currentState.sort?.key ?? "";
      sortSelect.addEventListener("change", () => {
        const field = options.sortFields?.find((item) => item.key === sortSelect.value);
        if (field) {
          currentState.sort = {
            key: field.key,
            direction: field.direction ?? "desc",
            numeric: field.numeric,
            absolute: field.absolute
          };
        } else {
          delete currentState.sort;
        }
        emit();
      });
    }
    rerenderFacets();
    if (options.emitInitial) emit();
    else if (isDatasetMode) count.textContent = `${sourceItems.length} / ${sourceItems.length}`;
    else count.textContent = input.value ? "\u5DF2\u7B5B\u9009" : "\u5168\u90E8";
  }
};
function renderFacetGroup(container, label, field, values, state, emit, maxChips = 24) {
  if (!values.length) return;
  const group = container.createDiv({ cls: "lifeos-filterbar-facet-group" });
  group.createDiv({ cls: "lifeos-filterbar-facet-label", text: label });
  const selected = new Set(state[field] ?? []);
  const visibleValues = visibleFacetValues(values, selected, maxChips);
  for (const value of visibleValues) {
    const active = selected.has(value);
    const chip = group.createEl("button", {
      cls: `lifeos-filterbar-chip${active ? " is-active" : ""}`,
      text: value,
      attr: { type: "button" }
    });
    chip.addEventListener("click", () => {
      const next = new Set(state[field] ?? []);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      const values2 = [...next];
      if (values2.length) state[field] = values2;
      else delete state[field];
      chip.toggleClass?.("is-active", next.has(value));
      emit();
    });
  }
  const hiddenCount = Math.max(0, values.length - visibleValues.length);
  if (hiddenCount > 0) group.createDiv({ cls: "lifeos-filterbar-more", text: `+${hiddenCount}` });
}
function visibleFacetValues(values, selected, maxChips) {
  const limit = Math.max(1, maxChips);
  const visible = new Set(values.slice(0, limit));
  for (const value of selected) {
    if (values.includes(value)) visible.add(value);
  }
  return [...visible].sort((left, right) => values.indexOf(left) - values.indexOf(right));
}
function facetPolicyFor(field, policy) {
  const scoped = policy[field];
  return {
    ...policy,
    ...scoped && typeof scoped === "object" ? scoped : {}
  };
}
function maxChipsFor(field, policy, fallback) {
  const scoped = policy[field];
  return scoped && typeof scoped === "object" && scoped.maxVisible ? scoped.maxVisible : fallback;
}
function collectFacetValues(items, field, policy = {}) {
  const counts = /* @__PURE__ */ new Map();
  const excluded = new Set((policy.excludeValues ?? []).map(normalizeFacetValue).filter(Boolean));
  for (const item of items) {
    const values = Array.isArray(item[field]) ? item[field] ?? [] : [];
    for (const raw of values) {
      const value = normalizeFacetValue(raw);
      if (!value) continue;
      if (excluded.has(value)) continue;
      if (policy.excludePathLike && isPathLikeFacet(value)) continue;
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "zh-CN")).map(([value]) => value);
}
function normalizeFacetValue(value) {
  return String(value ?? "").replace(/^#/, "").replace(/\.md$/i, "").trim();
}
function isPathLikeFacet(value) {
  return /[\\/]/.test(value) || /\.md$/i.test(value) || /^\d{2}\s/.test(value);
}
function safeSessionStorage() {
  try {
    return globalThis.sessionStorage;
  } catch {
    return void 0;
  }
}
function moduleMeta(count, detail, countSuffix = " \u6761") {
  return [
    count === void 0 ? "" : `${count}${countSuffix}`,
    detail ?? ""
  ].filter(Boolean).join(" \xB7 ");
}
function rankValue(row) {
  return Number(row.value ?? row.count ?? row.money ?? row.time ?? 0) || 0;
}
function defaultRankMeta(row) {
  if (row.meta) return row.meta;
  const parts = [];
  if (row.count !== void 0) parts.push(`${row.count} \u6B21`);
  if (row.money !== void 0) parts.push(formatMoney(row.money));
  if (row.time !== void 0) parts.push(`${formatSignedNumber(row.time)}h`);
  return parts.join(" \xB7 ");
}
function defaultRankValue(row) {
  if (row.money !== void 0) return formatMoney(row.money);
  if (row.time !== void 0) return formatSignedNumber(row.time);
  return formatSignedNumber(rankValue(row));
}
function defaultDebugRows(dataset, interaction) {
  const rows = [];
  if (dataset) {
    rows.push(["kind", dataset.kind ?? ""]);
    rows.push(["source", dataset.source ?? ""]);
    rows.push(["items", Array.isArray(dataset.items) ? dataset.items.length : 0]);
    rows.push(["metrics", dataset.metrics ?? {}]);
    rows.push(["warnings", Array.isArray(dataset.warnings) ? dataset.warnings.length : 0]);
    rows.push(["errors", Array.isArray(dataset.errors) ? dataset.errors.length : 0]);
  }
  if (interaction !== void 0) rows.push(["interaction", interaction]);
  return rows.length ? rows : [["status", "no debug rows"]];
}
function formatDebugValue(value) {
  if (typeof value === "string") return value;
  if (value === void 0) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
function sanitizeDebugValue(value) {
  return value.replace(/[A-Za-z]:[\\/][^\n\r\t"]+/g, "\u672C\u5730\u8DEF\u5F84").replace(/\\\\[^\\/\s"]+\\[^\n\r\t"]+/g, "\u672C\u5730\u8DEF\u5F84");
}
function formatDate(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function formatMoney(value) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return "";
  return `${amount < 0 ? "-" : ""}\xA5${Math.abs(amount).toFixed(2)}`;
}
function formatSignedNumber(value) {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return "";
  return number.toFixed(Number.isInteger(number) ? 0 : 2);
}
function formatTimestamp(value) {
  const number = Number(value ?? 0);
  return number > 0 ? formatDate(number) : "";
}
function pathDate(path) {
  return path.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? path.split("/").pop()?.replace(/\.md$/i, "") ?? path;
}
function atomFacetList(atom, key) {
  const value = atom[key];
  return Array.isArray(value) ? value.map((item) => String(item ?? "")).filter(Boolean) : [];
}
function csvCell(value) {
  const text = value === null || value === void 0 ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}
function triggerCsvDownload(csv, fileName) {
  try {
    if (typeof document === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") return;
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = sanitizeFileName(fileName);
    link.style.display = "none";
    document.body?.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  } catch {
  }
}
function sanitizeFileName(value) {
  const name = value.trim() || "lifeos-export.csv";
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_");
}

// src/view/uicore.ts
var LifeOSUICore = class _LifeOSUICore {
  static async renderPageStack(container, spec) {
    const stack = container.createDiv({ cls: `lifeos-uicore-page-stack ${spec.className ?? ""}`.trim() });
    for (const module2 of spec.modules) {
      const priority = module2.priority ?? "secondary";
      const classes = ["lifeos-uicore-layout-module", `is-${priority}`, module2.className].filter(Boolean).join(" ");
      const host = stack.createDiv({ cls: classes });
      if (module2.key) host.dataset.lifeosModule = module2.key;
      if (module2.title) host.createDiv({ cls: "lifeos-uicore-layout-title", text: module2.title });
      await module2.render(host);
    }
  }
  static renderBoundedList(container, spec) {
    const body = ViewKit.renderModuleShell(container, {
      title: spec.title,
      count: spec.count ?? spec.items.length,
      detail: spec.detail,
      actionLabel: spec.actionLabel,
      onAction: spec.onAction
    });
    addClasses(body, "lifeos-uicore-bounded-list", spec.className);
    if (!spec.items.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "\u6682\u65E0\u6570\u636E", spec.emptyDetail ?? "\u5F53\u524D\u6CA1\u6709\u53EF\u663E\u793A\u7684\u8BB0\u5F55\u3002");
      return;
    }
    ViewKit.renderProgressiveList(body, {
      items: spec.items,
      pageSize: spec.pageSize ?? 20,
      label: spec.title,
      listClass: spec.listClass ?? "lifeos-uicore-list",
      renderItem: spec.renderItem
    });
  }
  static renderChartShell(container, spec) {
    const body = ViewKit.renderModuleShell(container, {
      title: spec.title,
      count: spec.count,
      detail: spec.detail
    });
    addClasses(body, "lifeos-uicore-chart-shell", spec.priority ? `is-${spec.priority}` : void 0, spec.className);
    if (spec.height) body.style.minHeight = `${spec.height}px`;
    return body;
  }
  static renderDivergingBarChart(container, spec) {
    const rows = [...spec.rows].filter((row) => Number.isFinite(row.value) && row.value !== 0).sort((left, right) => Math.abs(right.value) - Math.abs(left.value)).slice(0, spec.maxRows ?? 12);
    const body = _LifeOSUICore.renderChartShell(container, {
      title: spec.title,
      count: spec.count ?? rows.length,
      detail: spec.detail,
      height: spec.height ?? 260,
      priority: spec.priority,
      className: spec.className
    });
    if (!rows.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "\u6682\u65E0\u56FE\u8868\u6570\u636E", spec.emptyDetail ?? "\u5F53\u524D\u7A97\u53E3\u5185\u6CA1\u6709\u53EF\u7ED8\u5236\u7684\u8BB0\u5F55\u3002");
      return;
    }
    if (!canRenderSvg()) {
      renderDivergingBarFallback(body, rows, spec.valueLabel);
      return;
    }
    const svg = document.createElementNS(SVG_NS, "svg");
    const width = 760;
    const rowHeight = 28;
    const height = 44 + rows.length * rowHeight;
    const axisX = 300;
    const maxValue = Math.max(1, ...rows.map((row) => Math.abs(row.value)));
    svg.setAttribute("class", spec.className ?? "lifeos-finance-chart");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", spec.title);
    svg.appendChild(svgLine(axisX, 18, axisX, height - 14, { class: "lifeos-finance-axis" }));
    rows.forEach((row, index) => {
      const y = 32 + index * rowHeight;
      const positive = row.value >= 0;
      const barWidth = Math.max(4, Math.abs(row.value) / maxValue * 390);
      const x = positive ? axisX : axisX - barWidth;
      svg.appendChild(svgText(axisX - 10, y + 5, truncateLabel(row.label, 24), {
        class: "lifeos-finance-label",
        "text-anchor": "end"
      }));
      const bar = document.createElementNS(SVG_NS, "rect");
      bar.setAttribute("class", `lifeos-finance-bar ${positive ? "is-income" : "is-expense"}`);
      bar.setAttribute("x", String(x));
      bar.setAttribute("y", String(y - 10));
      bar.setAttribute("width", String(barWidth));
      bar.setAttribute("height", "18");
      bar.setAttribute("rx", "3");
      const title = document.createElementNS(SVG_NS, "title");
      title.textContent = [row.label, spec.valueLabel(row.value), row.meta].filter(Boolean).join(" \xB7 ");
      bar.appendChild(title);
      if (row.target && spec.onOpenTarget) {
        bar.setAttribute("tabindex", "0");
        bar.setAttribute("role", "button");
        bar.addEventListener("click", () => spec.onOpenTarget?.(row));
      }
      svg.appendChild(bar);
      svg.appendChild(svgText(positive ? x + barWidth + 8 : x - 8, y + 5, spec.valueLabel(row.value), {
        class: `lifeos-finance-value ${positive ? "is-income" : "is-expense"}`,
        "text-anchor": positive ? "start" : "end"
      }));
    });
    body.appendChild(svg);
  }
  static renderLineChart(container, spec) {
    const points = spec.points.filter((point) => spec.series.some((series) => Number.isFinite(point.values[series.key])));
    const body = _LifeOSUICore.renderChartShell(container, {
      title: spec.title,
      count: spec.count ?? points.length,
      detail: spec.detail,
      height: spec.height ?? 290,
      priority: spec.priority,
      className: spec.className
    });
    spec.renderControls?.(body);
    if (!points.length || !spec.series.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "\u6682\u65E0\u8D8B\u52BF\u6570\u636E", spec.emptyDetail ?? "\u5F53\u524D\u7A97\u53E3\u5185\u6CA1\u6709\u53EF\u7ED8\u5236\u7684\u8D8B\u52BF\u8BB0\u5F55\u3002");
      return;
    }
    if (!canRenderSvg()) {
      renderLineChartFallback(body, points, spec);
      return;
    }
    const width = 760;
    const height = 260;
    const padding = { left: 56, right: 24, top: 22, bottom: 36 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;
    const allValues = points.flatMap((point) => spec.series.map((series) => Number(point.values[series.key] ?? 0)));
    const scale = spec.scale ?? "diverging";
    const maxValue = Math.max(1, ...allValues.map((value) => scale === "positive" ? value : Math.abs(value)));
    const x = (index) => padding.left + index / Math.max(1, points.length - 1) * chartWidth;
    const y = (value) => scale === "positive" ? padding.top + (maxValue - Math.max(0, value)) / maxValue * chartHeight : padding.top + (maxValue - value) / (maxValue * 2) * chartHeight;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", spec.svgClassName ?? "lifeos-finance-trend-svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", spec.title);
    const axisValues = scale === "positive" ? [0, maxValue / 2, maxValue] : [-maxValue, 0, maxValue];
    for (const value of axisValues) {
      const lineY = y(value);
      svg.appendChild(svgLine(padding.left, lineY, width - padding.right, lineY, {
        class: spec.gridLineClassName?.(value) ?? (value === 0 ? "lifeos-finance-gridline is-zero" : "lifeos-finance-gridline")
      }));
      svg.appendChild(svgText(padding.left - 8, lineY + 4, spec.valueLabel(value), {
        class: spec.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "end"
      }));
    }
    for (const series of spec.series) {
      const line = points.map((point, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(Number(point.values[series.key] ?? 0)).toFixed(1)}`).join(" ");
      svg.appendChild(svgPath(line, { class: series.className ?? `lifeos-finance-trend-line is-${series.key}` }));
      points.forEach((point, index) => {
        const value = Number(point.values[series.key] ?? 0);
        const circle = svgCircle(x(index), y(value), series.radius ?? (series.key === "net" ? 4 : 3), {
          class: series.pointClassName ?? `lifeos-finance-trend-point is-${series.key}`
        });
        const title = document.createElementNS(SVG_NS, "title");
        title.textContent = spec.pointLabel?.(point, series) ?? `${point.label ?? point.key} ${series.label} ${spec.valueLabel(value)}`;
        circle.appendChild(title);
        svg.appendChild(circle);
      });
    }
    const labelEvery = Math.max(1, Math.ceil(points.length / 6));
    points.forEach((point, index) => {
      if (index % labelEvery !== 0 && index !== points.length - 1) return;
      svg.appendChild(svgText(x(index), height - 10, (point.label ?? point.key).slice(5), {
        class: spec.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "middle"
      }));
    });
    body.appendChild(svg);
    if (spec.legend !== false) renderLineChartLegend(body, spec.series);
  }
  static renderDualAxisLineChart(container, spec) {
    const points = spec.points.filter((point) => Number.isFinite(point.leftValue) || Number.isFinite(point.rightValue));
    const body = _LifeOSUICore.renderChartShell(container, {
      title: spec.title,
      count: spec.count ?? points.length,
      detail: spec.detail,
      height: spec.height ?? 290,
      priority: spec.priority,
      className: spec.className
    });
    if (!points.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "\u6682\u65E0\u8D8B\u52BF\u6570\u636E", spec.emptyDetail ?? "\u5F53\u524D\u7A97\u53E3\u5185\u6CA1\u6709\u53EF\u7ED8\u5236\u7684\u8D8B\u52BF\u8BB0\u5F55\u3002");
      return body;
    }
    if (!canRenderSvg()) {
      renderDualAxisLineChartFallback(body, points, spec);
      return body;
    }
    const width = 760;
    const height = 260;
    const padding = { left: 52, right: 58, top: 22, bottom: 38 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;
    const leftDomain = spec.leftAxis.domain ?? symmetricDomain(points.map((point) => point.leftValue));
    const rightDomain = spec.rightAxis.domain ?? symmetricDomain(points.map((point) => point.rightValue));
    const x = (index) => padding.left + (points.length <= 1 ? 0.5 : index / (points.length - 1)) * chartWidth;
    const y = (value, domain) => {
      const span = Math.max(1, domain.max - domain.min);
      return padding.top + (domain.max - value) / span * chartHeight;
    };
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", spec.svgClassName ?? "lifeos-dual-axis-line-svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", spec.title);
    for (const value of spec.leftAxis.ticks ?? [leftDomain.min, 0, leftDomain.max]) {
      const lineY = y(value, leftDomain);
      svg.appendChild(svgLine(padding.left, lineY, width - padding.right, lineY, {
        class: spec.gridLineClassName?.(value) ?? (value === 0 ? "lifeos-finance-gridline is-zero" : "lifeos-finance-gridline")
      }));
      svg.appendChild(svgText(padding.left - 10, lineY + 4, spec.leftAxis.valueLabel(value), {
        class: spec.leftAxis.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "end"
      }));
    }
    for (const value of spec.rightAxis.ticks ?? [rightDomain.min, 0, rightDomain.max]) {
      const lineY = y(value, rightDomain);
      svg.appendChild(svgText(width - padding.right + 8, lineY + 4, spec.rightAxis.valueLabel(value), {
        class: spec.rightAxis.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "start"
      }));
    }
    const labelEvery = Math.max(1, Math.floor(points.length / 8));
    points.forEach((point, index) => {
      if (index % labelEvery !== 0 && index !== points.length - 1) return;
      svg.appendChild(svgText(x(index), height - 12, (point.label ?? point.key).slice(5), {
        class: spec.leftAxis.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "middle"
      }));
    });
    const pathFor = (axis) => points.map((point, index) => {
      const value = axis === "left" ? point.leftValue : point.rightValue;
      const domain = axis === "left" ? leftDomain : rightDomain;
      return `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(value, domain).toFixed(1)}`;
    }).join(" ");
    svg.appendChild(svgPath(pathFor("left"), {
      class: spec.leftAxis.lineClassName ?? "lifeos-dual-axis-line is-left"
    }));
    svg.appendChild(svgPath(pathFor("right"), {
      class: spec.rightAxis.lineClassName ?? "lifeos-dual-axis-line is-right"
    }));
    points.forEach((point, index) => {
      for (const axis of ["left", "right"]) {
        const axisSpec = axis === "left" ? spec.leftAxis : spec.rightAxis;
        const domain = axis === "left" ? leftDomain : rightDomain;
        const value = axis === "left" ? point.leftValue : point.rightValue;
        const circle = svgCircle(x(index), y(value, domain), axisSpec.radius ?? 4, {
          class: axisSpec.pointClassName ?? `lifeos-dual-axis-point is-${axis}`
        });
        const title = document.createElementNS(SVG_NS, "title");
        title.textContent = spec.pointLabel?.(point, axis) ?? `${point.label ?? point.key} ${axisSpec.label} ${axisSpec.valueLabel(value)}`;
        circle.appendChild(title);
        svg.appendChild(circle);
      }
    });
    body.appendChild(svg);
    if (spec.legend !== false) renderDualAxisLegend(body, spec);
    return body;
  }
  static renderHeatmapCell(container, spec) {
    const value = Number(spec.value ?? 0);
    const hasData = spec.hasData ?? value !== 0;
    const classes = [
      "lifeos-uicore-heatmap-cell",
      spec.className ?? "lifeos-heatmap-cell",
      hasData ? "has-data" : "",
      value < 0 ? "is-negative" : "",
      spec.empty ? "is-empty" : "",
      spec.outside ? "is-outside" : ""
    ].filter(Boolean).join(" ");
    const cell = container.createDiv({ cls: classes });
    if (spec.background) cell.style.background = spec.background;
    if (spec.title) cell.title = spec.title;
    const labels = Array.isArray(spec.label) ? spec.label : [spec.label];
    for (const label of labels) {
      cell.createDiv({ cls: spec.labelClassName ?? "lifeos-uicore-heatmap-cell-label", text: label });
    }
    if (hasData && spec.valueLabel) {
      cell.createDiv({ cls: spec.valueClassName ?? "lifeos-uicore-heatmap-cell-value", text: spec.valueLabel });
    }
    if (hasData && spec.onClick) cell.addEventListener("click", spec.onClick);
    return cell;
  }
  static renderGradientLegend(container, items, className) {
    const legend = container.createDiv({ cls: `lifeos-uicore-gradient-legend ${className ?? ""}`.trim() });
    for (const itemSpec of items) {
      const item = legend.createDiv({ cls: `lifeos-uicore-gradient-legend-item ${itemSpec.className ?? ""}`.trim() });
      item.createDiv({ text: itemSpec.minValue ?? "0" });
      item.createDiv({ cls: `lifeos-uicore-gradient-legend-bar ${itemSpec.gradientClassName}` });
      item.createDiv({ text: `${itemSpec.label} ${itemSpec.maxValue}` });
    }
    return legend;
  }
  static renderRoster(container, spec) {
    const body = ViewKit.renderModuleShell(container, {
      title: spec.title,
      count: spec.items.length,
      detail: "roster"
    });
    body.addClass("lifeos-uicore-roster");
    const filterHost = body.createDiv({ cls: "lifeos-roster-filter" });
    const listHost = body.createDiv({ cls: "lifeos-roster-list" });
    const renderRows = (visible) => renderRosterRows(listHost, visible, spec);
    ViewKit.renderFilterBar(filterHost, spec.items, (visible) => renderRows(visible), {
      matchMode: spec.filters?.matchMode === "or" ? "or" : "and"
    }, {
      placeholder: spec.placeholder,
      storageKey: spec.storageKey,
      emitInitial: true,
      sortFields: spec.sort,
      maxFacetChips: facetMaxVisible(spec.filters),
      facetPolicy: {
        tags: spec.filters?.tags !== false && spec.filters?.tags?.enabled !== false,
        links: spec.filters?.links !== false && spec.filters?.links?.enabled !== false,
        maxVisible: facetMaxVisible(spec.filters),
        excludeValues: [
          ...facetExcludeValues(spec.filters?.tags),
          ...facetExcludeValues(spec.filters?.links)
        ],
        excludePathLike: facetExcludePathLike(spec.filters)
      }
    });
  }
};
function renderRosterRows(container, rows, spec) {
  container.empty();
  const tableHost = container.createDiv({ cls: "lifeos-roster-table" });
  ViewKit.renderDataTable(tableHost, { kind: "uicore.roster", generatedAt: Date.now(), source: "query", items: rows }, spec.columns, {
    app: spec.app,
    source: (item) => rosterSource(item, spec)
  });
  const cards = container.createDiv({ cls: "lifeos-roster-cards" });
  if (!rows.length) {
    ViewKit.renderEmptyState(cards, "\u6682\u65E0\u6570\u636E", "\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u4E0B\u6CA1\u6709\u53EF\u663E\u793A\u7684\u8BB0\u5F55\u3002");
    return;
  }
  ViewKit.renderProgressiveList(cards, {
    items: rows,
    pageSize: spec.pageSize ?? 20,
    label: spec.title,
    listClass: "lifeos-roster-card-list",
    renderItem: (list, item) => renderMobileCard(list, item, spec.mobileCard, spec.app, rosterSource(item, spec))
  });
}
function renderMobileCard(container, item, spec, app, source) {
  const card = container.createDiv({ cls: "lifeos-roster-card" });
  if (app && source?.sourcePath) {
    ViewKit.bindSourceOpen(app, card, { sourcePath: source.sourcePath, line: source.line });
  }
  card.createDiv({ cls: "lifeos-roster-card-title", text: spec.title(item) });
  const subtitle = spec.subtitle?.(item);
  if (subtitle) card.createDiv({ cls: "lifeos-roster-card-subtitle", text: subtitle });
  if (spec.stats?.length) {
    const stats = card.createDiv({ cls: "lifeos-roster-card-stats" });
    for (const stat of spec.stats) {
      const row = stats.createDiv({ cls: "lifeos-roster-card-stat" });
      row.createDiv({ cls: "lifeos-roster-card-stat-label", text: stat.label });
      row.createDiv({ cls: "lifeos-roster-card-stat-value", text: stat.value(item) });
    }
  }
}
function rosterSource(item, spec) {
  const sourcePath = spec.sourcePath?.(item) ?? spec.mobileCard.sourcePath?.(item) ?? stringValue(item.sourcePath);
  if (!sourcePath) return void 0;
  const line = spec.sourceLine?.(item) ?? spec.mobileCard.sourceLine?.(item) ?? numberValue(item.line);
  return { sourcePath, line };
}
function stringValue(value) {
  const text = String(value ?? "").trim();
  return text || void 0;
}
function numberValue(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function facetMaxVisible(policy) {
  const tags = facetConfig(policy?.tags)?.maxVisible;
  const links = facetConfig(policy?.links)?.maxVisible;
  return tags ?? links;
}
function facetExcludeValues(value) {
  return facetConfig(value)?.excludeValues ?? [];
}
function facetExcludePathLike(policy) {
  const tagPolicy = facetConfig(policy?.tags)?.excludePathLike;
  const linkPolicy = facetConfig(policy?.links)?.excludePathLike;
  return tagPolicy === true || linkPolicy === true;
}
function facetConfig(value) {
  return value && typeof value === "object" ? value : void 0;
}
function addClasses(element, ...values) {
  for (const value of values) {
    for (const token of String(value ?? "").split(/\s+/).filter(Boolean)) {
      element.addClass(token);
    }
  }
}
var SVG_NS = "http://www.w3.org/2000/svg";
function canRenderSvg() {
  return typeof document !== "undefined" && typeof document.createElementNS === "function";
}
function renderDivergingBarFallback(container, rows, valueLabel) {
  const list = container.createDiv({ cls: "lifeos-cost-trend-fallback lifeos-uicore-chart-fallback" });
  for (const row of rows) list.createDiv({ text: `${row.label} ${valueLabel(row.value)}${row.meta ? ` \xB7 ${row.meta}` : ""}` });
}
function renderLineChartFallback(container, points, spec) {
  const list = container.createDiv({ cls: "lifeos-cost-trend-fallback lifeos-uicore-chart-fallback" });
  for (const point of points) {
    const values = spec.series.map((series) => `${series.label} ${spec.valueLabel(Number(point.values[series.key] ?? 0))}`).join(" \xB7 ");
    list.createDiv({ text: `${point.label ?? point.key} ${values}` });
  }
  if (spec.legend !== false) renderLineChartLegend(container, spec.series);
}
function renderLineChartLegend(container, series) {
  const legend = container.createDiv({ cls: "lifeos-finance-legend" });
  for (const itemSpec of series) {
    const item = legend.createDiv({ cls: `lifeos-finance-legend-item is-${itemSpec.key}` });
    item.createDiv({ cls: "lifeos-finance-legend-line" });
    item.createDiv({ text: itemSpec.label });
  }
}
function renderDualAxisLineChartFallback(container, points, spec) {
  const list = container.createDiv({ cls: "lifeos-cost-trend-fallback lifeos-uicore-chart-fallback" });
  for (const point of points.slice(-60)) {
    list.createDiv({
      text: `${point.label ?? point.key} ${spec.leftAxis.label} ${spec.leftAxis.valueLabel(point.leftValue)} \xB7 ${spec.rightAxis.label} ${spec.rightAxis.valueLabel(point.rightValue)}`
    });
  }
  if (spec.legend !== false) renderDualAxisLegend(container, spec);
}
function renderDualAxisLegend(container, spec) {
  const legend = container.createDiv({ cls: "lifeos-finance-legend lifeos-dual-axis-legend" });
  const left = legend.createDiv({ cls: "lifeos-finance-legend-item is-left" });
  left.createDiv({ cls: "lifeos-finance-legend-line" });
  left.createDiv({ text: spec.leftAxis.label });
  const right = legend.createDiv({ cls: "lifeos-finance-legend-item is-right" });
  right.createDiv({ cls: "lifeos-finance-legend-line" });
  right.createDiv({ text: spec.rightAxis.label });
}
function symmetricDomain(values) {
  const maxAbs = Math.max(1, ...values.filter(Number.isFinite).map((value) => Math.abs(value)));
  return { min: -maxAbs, max: maxAbs };
}
function svgLine(x1, y1, x2, y2, attrs) {
  const line = document.createElementNS(SVG_NS, "line");
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(x2));
  line.setAttribute("y2", String(y2));
  applySvgAttrs(line, attrs);
  return line;
}
function svgPath(d, attrs) {
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", d);
  applySvgAttrs(path, attrs);
  return path;
}
function svgCircle(cx, cy, r, attrs) {
  const circle = document.createElementNS(SVG_NS, "circle");
  circle.setAttribute("cx", String(cx));
  circle.setAttribute("cy", String(cy));
  circle.setAttribute("r", String(r));
  applySvgAttrs(circle, attrs);
  return circle;
}
function svgText(x, y, text, attrs) {
  const node = document.createElementNS(SVG_NS, "text");
  node.setAttribute("x", String(x));
  node.setAttribute("y", String(y));
  node.setAttribute("font-size", "11");
  node.textContent = text;
  applySvgAttrs(node, attrs);
  return node;
}
function applySvgAttrs(node, attrs) {
  for (const [key, value] of Object.entries(attrs)) {
    if (value) node.setAttribute(key, value);
  }
}
function truncateLabel(value, max) {
  return value.length > max ? `${value.slice(0, Math.max(1, max - 1))}...` : value;
}

// src/view/view-registry.ts
var ViewRegistry = class {
  renderers = /* @__PURE__ */ new Map();
  register(name, renderer) {
    this.renderers.set(name, renderer);
  }
  unregister(name) {
    this.renderers.delete(name);
  }
  has(name) {
    return this.renderers.has(name);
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
var LifeOSViewExtensionRegistry = class {
  constructor(registry) {
    this.registry = registry;
  }
  registrations = /* @__PURE__ */ new Map();
  register(name, renderer, options = {}) {
    const id = normalizeViewName(name);
    if (!id) throw new Error("LifeOS view extension id is required.");
    registerLifeOSView(this.registry, id, renderer);
    this.registrations.set(id, {
      id,
      description: options.description,
      source: "extension"
    });
    return () => this.unregister(id);
  }
  unregister(name) {
    const id = normalizeViewName(name);
    this.registrations.delete(id);
    this.registry.unregister(id);
  }
  list() {
    return [...this.registrations.values()].sort((left, right) => left.id.localeCompare(right.id));
  }
  has(name) {
    return this.registrations.has(normalizeViewName(name));
  }
};
function registerLifeOSView(registry, name, renderer) {
  registry.register(name, async (container, context, params) => {
    await renderer({
      app: context.app,
      consumers: context.consumers,
      ui: LifeOSUICore,
      container,
      params,
      openSource: (path, line) => openSource(context.app, path, line)
    });
  });
}
function normalizeViewName(name) {
  return String(name || "").trim().toLowerCase();
}
async function openSource(app, path, line) {
  await app.workspace.openLinkText(path, path, false, line === void 0 ? void 0 : { eState: { line } });
}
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

// src/view/views/shared.ts
var shared_exports = {};
__export(shared_exports, {
  LifeOSUICore: () => LifeOSUICore,
  ViewKit: () => ViewKit,
  activityFilterAtoms: () => activityFilterAtoms,
  addDays: () => addDays2,
  atomsToViewItems: () => atomsToViewItems,
  averageNonZero: () => averageNonZero,
  compactSubtitle: () => compactSubtitle,
  configEntries: () => configEntries,
  currentFilePath: () => currentFilePath,
  dateToTime: () => dateToTime,
  dayKey: () => dayKey,
  exportFileName: () => exportFileName,
  financeCategoryToViewItem: () => financeCategoryToViewItem,
  financeDailyToViewItem: () => financeDailyToViewItem,
  formatBirthday: () => formatBirthday,
  formatConfigValue: () => formatConfigValue,
  formatMoney: () => formatMoney,
  formatShortDate: () => formatShortDate,
  formatSignedNumber: () => formatSignedNumber,
  formatTimestamp: () => formatTimestamp,
  groupActivityByDay: () => groupActivityByDay,
  isDebugEnabled: () => isDebugEnabled,
  livingCostToViewItem: () => livingCostToViewItem,
  objectSummaryFilterItem: () => objectSummaryFilterItem,
  objectSummarySortFields: () => objectSummarySortFields,
  objectToViewItem: () => objectToViewItem,
  objectTypeLabel: () => objectTypeLabel2,
  parseDayKey: () => parseDayKey,
  pathBaseName: () => pathBaseName,
  rankRows: () => rankRows,
  renderBarChartModule: () => renderBarChartModule,
  renderConfigModule: () => renderConfigModule,
  renderDebugPanelIfRequested: () => renderDebugPanelIfRequested,
  renderDistributionRows: () => renderDistributionRows,
  renderFilterableAggregate: () => renderFilterableAggregate,
  renderFilterableTimelineSection: () => renderFilterableTimelineSection,
  renderFilterableTransactionSection: () => renderFilterableTransactionSection,
  renderObjectIdentityModule: () => renderObjectIdentityModule,
  renderProfileActivitySections: () => renderProfileActivitySections,
  renderProjectRankLists: () => renderProjectRankLists,
  renderRankModule: () => renderRankModule,
  renderTimelineModule: () => renderTimelineModule,
  renderTransactionModule: () => renderTransactionModule,
  selectorFromParams: () => selectorFromParams,
  startOfLocalDay: () => startOfLocalDay,
  sum: () => sum
});

// src/view/view-items.ts
function atomToViewItem(atom, context = {}) {
  const displayParts = filterPartsForView(atom.displayParts ?? [], context);
  const displayText = displayPartsToText(displayParts) || atom.displayText;
  return {
    ...atom,
    displayParts,
    displayText,
    date: atom.date ?? atom.occurredAt,
    amount: Number(atom.amount ?? atom.value?.amount ?? 0),
    time: Number(atom.time ?? atom.value?.time ?? 0),
    emotion: Number(atom.emotion ?? atom.value?.emotion ?? 0),
    tags: normalizeStringList(atom.tags),
    links: normalizeStringList(atom.links)
  };
}
function atomsToViewItems(atoms, context = {}) {
  return atoms.map((atom) => atomToViewItem(atom, context));
}
function filterPartsForView(parts, context = {}) {
  const hidden = new Set(normalizeStringList(context.hideSelfLinks));
  if (!hidden.size) return parts;
  return parts.filter((part) => {
    if (part.type !== "link") return true;
    const candidates = normalizeStringList([part.target, part.alias, part.text]);
    return !candidates.some((candidate) => hidden.has(candidate));
  });
}
function objectToViewItem(item) {
  const status = String(item.status ?? "").trim();
  const objectType = objectTypeLabel(item.objectType);
  const sourcePath = String(item.sourcePath ?? "").trim();
  const baseTags = [objectType, status];
  if (Array.isArray(item.tags)) {
    for (const tag of item.tags) baseTags.push(String(tag));
  }
  return {
    ...item,
    displayText: compactText([
      item.name,
      status,
      sourcePath,
      item.atomCount,
      item.totalAmount
    ]),
    cleanText: compactText([
      item.name,
      status,
      sourcePath,
      objectType,
      item.atomCount,
      item.eventCount,
      item.transactionCount,
      item.totalAmount
    ]),
    tags: normalizeStringList(baseTags),
    links: normalizeStringList([item.name, sourcePath])
  };
}
function financeDailyToViewItem(item, formatAmount) {
  const amount = Number(item.amount ?? 0);
  const day = String(item.day ?? "");
  return {
    ...item,
    date: day,
    displayText: compactText([day, formatAmount(amount)]),
    cleanText: compactText([day, formatAmount(amount)]),
    tags: amountTags(amount),
    links: normalizeStringList([day])
  };
}
function financeCategoryToViewItem(item, formatAmount) {
  const amount = Number(item.amount ?? 0);
  const category = String(item.category ?? "\u672A\u5206\u7C7B");
  return {
    ...item,
    displayText: compactText([category, formatAmount(amount)]),
    cleanText: compactText([category, formatAmount(amount)]),
    tags: normalizeStringList([category, ...amountTags(amount)]),
    links: normalizeStringList([category])
  };
}
function livingCostToViewItem(item) {
  return {
    ...item,
    date: typeof item.occurredAt === "number" ? item.occurredAt : void 0,
    displayText: compactText([item.name, item.displayText, ...Array.isArray(item.tags) ? item.tags : []]),
    cleanText: compactText([item.name, item.displayText, item.sourcePath]),
    tags: normalizeStringList(item.tags),
    links: normalizeStringList([item.sourcePath])
  };
}
function amountTags(amount) {
  if (amount > 0) return ["\u6536\u5165"];
  if (amount < 0) return ["\u652F\u51FA"];
  return ["\u96F6\u989D"];
}
function normalizeStringList(values) {
  const list = Array.isArray(values) ? values : values === void 0 || values === null ? [] : [values];
  return [...new Set(list.map((value) => String(value).replace(/^#/, "").replace(/\.md$/i, "").trim()).filter(Boolean))];
}
function displayPartsToText(parts) {
  return parts.map((part) => part.type === "link" ? part.text : part.text).join("").trim();
}
function compactText(values) {
  return values.map((value) => String(value ?? "").trim()).filter(Boolean).join(" ");
}
function objectTypeLabel(type) {
  switch (type) {
    case "wallet":
      return "\u94B1\u5305";
    case "person":
      return "\u4EBA\u7269";
    case "project":
      return "\u9879\u76EE";
    case "task":
      return "\u4EFB\u52A1";
    default:
      return "\u5BF9\u8C61";
  }
}

// src/view/views/shared.ts
function renderObjectIdentityModule(container, context, profile, title) {
  const object = profile.object;
  const body = ViewKit.renderModuleShell(container, {
    title,
    count: profile.timeline?.length ?? 0,
    detail: object ? `${objectTypeLabel2(object.objectType)} \xB7 ${object.supertag || "\u672A\u6807\u8BB0"}` : "\u6309\u9009\u62E9\u5668\u5339\u914D"
  });
  const head = body.createDiv({ cls: "lifeos-object-profile-head" });
  const main = head.createDiv({ cls: "lifeos-object-profile-main" });
  main.createDiv({ cls: "lifeos-object-profile-title", text: object?.name ?? "\u672A\u547D\u540D\u5BF9\u8C61" });
  main.createDiv({ cls: "lifeos-object-profile-meta", text: object?.sourcePath ?? "\u65E0\u5BF9\u8C61\u6E90\u6587\u4EF6" });
  if (object?.sourcePath) {
    const source = head.createDiv({ cls: "lifeos-object-profile-source" });
    ViewKit.renderSourceRef(context.app, source, {
      sourcePath: object.sourcePath,
      occurredAt: profile.timeline?.[0]?.occurredAt
    });
  }
}
function renderConfigModule(container, profile, title) {
  const entries = configEntries(profile.config);
  const body = ViewKit.renderModuleShell(container, {
    title,
    count: entries.length,
    detail: "\u5BF9\u8C61 Frontmatter \u4E0E\u5951\u7EA6\u5B57\u6BB5"
  });
  if (!entries.length) {
    ViewKit.renderEmptyState(body, "\u6682\u65E0\u5BF9\u8C61\u5C5E\u6027", "\u5F53\u524D\u5BF9\u8C61\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u5951\u7EA6\u5B57\u6BB5\u3002");
    return;
  }
  const grid = body.createDiv({ cls: "lifeos-property-grid" });
  for (const [key, value] of entries) {
    const row = grid.createDiv({ cls: "lifeos-property-row" });
    row.createDiv({ cls: "lifeos-property-key", text: key });
    row.createDiv({ cls: "lifeos-property-value", text: value });
  }
}
function renderProfileActivitySections(container, context, profile, options) {
  const activity = atomsToViewItems(profile.timeline ?? [], {
    hideSelfLinks: [profile.object?.sourcePath, profile.object?.name]
  });
  const host = container.createDiv({ cls: "lifeos-profile-activity" });
  host.createDiv({ cls: "lifeos-section-title", text: options.title });
  const identity = profile.object?.sourcePath ?? profile.object?.name ?? "unknown";
  const events = activity.filter((atom) => atom.atomType === "event");
  const transactions = activity.filter((atom) => atom.atomType === "bill");
  renderFilterableTimelineSection(host, context, {
    title: "\u4E8B\u4EF6\u65F6\u95F4\u7EBF",
    emptyTitle: options.emptyTitle,
    items: events,
    storageKey: `${options.kind}:${identity}:events`,
    placeholder: `${options.filterPlaceholder} \xB7 \u4E8B\u4EF6`
  });
  renderFilterableTransactionSection(host, context, {
    title: "\u4EA4\u6613\u5217\u8868",
    items: transactions,
    storageKey: `${options.kind}:${identity}:transactions`,
    placeholder: `${options.filterPlaceholder} \xB7 \u4EA4\u6613`
  });
}
function activityFilterAtoms(items) {
  return atomsToViewItems(items);
}
function pathBaseName(path) {
  return String(path).replace(/\\/g, "/").split("/").pop()?.replace(/\.md$/i, "") ?? path;
}
function startOfLocalDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}
function configEntries(config) {
  const hidden = /* @__PURE__ */ new Set(["props"]);
  return Object.entries(config ?? {}).filter(([key, value]) => !hidden.has(key) && value !== null && value !== void 0 && value !== "").map(([key, value]) => [key, formatConfigValue(value)]).filter(([, value]) => value !== "");
}
function formatConfigValue(value) {
  if (Array.isArray(value)) return value.map(formatConfigValue).filter(Boolean).join(", ");
  if (typeof value === "boolean") return value ? "\u662F" : "\u5426";
  if (typeof value === "object" && value !== null) return JSON.stringify(value);
  return String(value ?? "");
}
function objectTypeLabel2(type) {
  switch (type) {
    case "wallet":
      return "\u94B1\u5305";
    case "person":
      return "\u4EBA\u7269";
    case "project":
      return "\u9879\u76EE";
    case "task":
      return "\u4EFB\u52A1";
    default:
      return "\u5BF9\u8C61";
  }
}
function renderFilterableAggregate(container, items, storageKey, placeholder, render) {
  const filterHost = container.createDiv();
  const body = container.createDiv({ cls: "lifeos-aggregate-body" });
  ViewKit.renderFilterBar(filterHost, items, (visible) => {
    body.empty();
    render(body, visible);
  }, {}, {
    placeholder,
    storageKey,
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "occurredAt", label: "\u6309\u65E5\u671F", numeric: true, direction: "desc" },
      { key: "time", label: "\u6309\u65F6\u95F4", numeric: true, direction: "desc" },
      { key: "emotion", label: "\u6309\u60C5\u7EEA", numeric: true, absolute: true, direction: "desc" },
      { key: "amount", label: "\u6309\u91D1\u989D", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}
function addDays2(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}
function parseDayKey(day) {
  const parsed = /* @__PURE__ */ new Date(`${day}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
function renderBarChartModule(container, context, options) {
  LifeOSUICore.renderDivergingBarChart(container, {
    title: options.title,
    detail: options.detail,
    height: 260,
    className: options.className,
    rows: options.rows,
    valueLabel: options.valueLabel,
    onOpenTarget: (row) => {
      if (!row.target) return;
      void context.app.workspace.openLinkText(row.target, row.target, false, { eState: { line: row.line } });
    }
  });
}
function renderProjectRankLists(container, context, items) {
  const grid = container.createDiv({ cls: "lifeos-rank-grid" });
  renderRankModule(grid, context, "\u6295\u5165\u6392\u884C", rankRows(items, "totalTime", {
    valueAsTime: true,
    meta: (item) => `${Number(item.eventCount ?? 0)} \u4E2A\u4E8B\u4EF6`
  }));
  renderRankModule(grid, context, "\u8D44\u91D1\u6392\u884C", rankRows(items, "totalAmount", {
    valueAsMoney: true,
    absolute: true,
    meta: (item) => `${Number(item.transactionCount ?? 0)} \u7B14\u4EA4\u6613`
  }));
  renderRankModule(grid, context, "\u8FDB\u5EA6\u6392\u884C", rankRows(items, "progress", {
    meta: (item) => String(item.status ?? "\u672A\u8BBE\u7F6E")
  }));
}
function renderRankModule(container, context, title, rows) {
  const body = ViewKit.renderModuleShell(container, {
    title,
    count: rows.length,
    detail: "\u6309\u5F53\u524D\u7D22\u5F15\u805A\u5408"
  });
  ViewKit.renderRankList(body, { app: context.app, rows });
}
function rankRows(items, key, options = {}) {
  return [...items].map((item) => {
    const raw = Number(item[key] ?? 0);
    const value = Number.isFinite(raw) ? raw : 0;
    return {
      label: String(item.name ?? item.sourcePath ?? "\u672A\u547D\u540D"),
      target: String(item.sourcePath ?? ""),
      value: options.absolute ? Math.abs(value) : value,
      money: options.valueAsMoney ? value : void 0,
      time: options.valueAsTime ? value : void 0,
      count: options.valueAsMoney || options.valueAsTime ? void 0 : value,
      meta: options.meta?.(item),
      evidence: String(item.sourcePath ?? "") ? [String(item.sourcePath)] : []
    };
  }).sort((left, right) => Math.abs(Number(right.value ?? 0)) - Math.abs(Number(left.value ?? 0))).slice(0, 10);
}
function renderFilterableTimelineSection(container, context, options) {
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  let visible = options.items;
  const renderBody = () => {
    body.empty();
    LifeOSUICore.renderBoundedList(body, {
      title: options.title,
      items: visible,
      detail: "\u72EC\u7ACB\u7B5B\u9009\u72B6\u6001",
      listClass: "lifeos-profile-timeline-list",
      pageSize: 50,
      emptyTitle: options.emptyTitle,
      emptyDetail: "\u5F53\u524D\u4E8B\u4EF6\u7B5B\u9009\u6761\u4EF6\u4E0B\u6CA1\u6709\u5339\u914D\u8BB0\u5F55\u3002",
      renderItem: (list, atom) => ViewKit.renderTimeline(context.app, list, [atom])
    });
  };
  ViewKit.renderFilterBar(filterHost, options.items, (items) => {
    visible = items;
    renderBody();
  }, {}, {
    placeholder: options.placeholder,
    storageKey: options.storageKey,
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "occurredAt", label: "\u6309\u65E5\u671F", numeric: true, direction: "desc" },
      { key: "time", label: "\u6309\u65F6\u95F4", numeric: true, direction: "desc" },
      { key: "emotion", label: "\u6309\u60C5\u7EEA", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}
function renderFilterableTransactionSection(container, context, options) {
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const segmentHost = shell.createDiv();
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  let segment = "all";
  let visible = options.items;
  const renderBody = () => {
    segmentHost.empty();
    const income = visible.filter((atom) => Number(atom.value.amount ?? 0) > 0);
    const expense = visible.filter((atom) => Number(atom.value.amount ?? 0) < 0);
    ViewKit.renderSegmentedControl(segmentHost, {
      value: segment,
      ariaLabel: `${options.title}\u65B9\u5411\u7B5B\u9009`,
      options: [
        { key: "all", label: "\u5168\u90E8", count: visible.length },
        { key: "income", label: "\u6536\u5165", count: income.length },
        { key: "expense", label: "\u652F\u51FA", count: expense.length }
      ],
      onChange: (next) => {
        segment = next;
        renderBody();
      }
    });
    body.empty();
    if (segment === "income") {
      renderTransactionModule(context, body, "\u6536\u5165\u4EA4\u6613", income);
      return;
    }
    if (segment === "expense") {
      renderTransactionModule(context, body, "\u652F\u51FA\u4EA4\u6613", expense);
      return;
    }
    renderTransactionModule(context, body, options.title, visible);
  };
  ViewKit.renderFilterBar(filterHost, options.items, (items) => {
    visible = items;
    renderBody();
  }, {}, {
    placeholder: options.placeholder,
    storageKey: options.storageKey,
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "occurredAt", label: "\u6309\u65E5\u671F", numeric: true, direction: "desc" },
      { key: "amount", label: "\u6309\u91D1\u989D", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}
function renderTimelineModule(context, container, title, atoms) {
  LifeOSUICore.renderBoundedList(container, {
    title,
    items: atoms,
    detail: "\u6309\u6700\u8FD1\u6D3B\u52A8\u6392\u5E8F",
    actionLabel: "\u5BFC\u51FA CSV",
    onAction: () => ViewKit.exportAtomsToCsv(atoms, exportFileName(title)),
    listClass: "lifeos-profile-timeline-list",
    pageSize: 50,
    emptyTitle: "\u6682\u65E0\u4E8B\u4EF6",
    emptyDetail: "\u5F53\u524D\u5BF9\u8C61\u8FD8\u6CA1\u6709\u5173\u8054\u4E8B\u4EF6\u3002",
    renderItem: (list, atom) => ViewKit.renderTimeline(context.app, list, [atom])
  });
}
function renderTransactionModule(context, container, title, atoms) {
  const total = atoms.reduce((sum18, atom) => sum18 + Number(atom.value.amount ?? 0), 0);
  LifeOSUICore.renderBoundedList(container, {
    title,
    items: atoms,
    detail: `\u5408\u8BA1 ${formatMoney(total)}`,
    actionLabel: "\u5BFC\u51FA CSV",
    onAction: () => ViewKit.exportAtomsToCsv(atoms, exportFileName(title)),
    listClass: "lifeos-profile-transaction-list",
    pageSize: 50,
    emptyTitle: "\u6682\u65E0\u4EA4\u6613",
    emptyDetail: "\u5F53\u524D\u5BF9\u8C61\u8FD8\u6CA1\u6709\u5173\u8054\u4EA4\u6613\u3002",
    renderItem: (list, atom) => ViewKit.renderTransactionList(context.app, list, [atom])
  });
}
function renderDistributionRows(container, entries, total, className) {
  if (!entries.length) {
    ViewKit.renderEmptyState(container, "\u6682\u65E0\u5206\u5E03\u6570\u636E", "\u5F53\u524D\u96C6\u5408\u8FD8\u6CA1\u6709\u53EF\u7EDF\u8BA1\u7684\u72B6\u6001\u6216\u8FDB\u5EA6\u3002");
    return;
  }
  const list = container.createDiv({ cls: "lifeos-distribution-list" });
  for (const [label, count] of entries) {
    const percent = total > 0 ? count / total * 100 : 0;
    const row = list.createDiv({ cls: `lifeos-distribution-row ${className(label)}` });
    row.createDiv({ cls: "lifeos-distribution-label", text: label });
    row.createDiv({ cls: "lifeos-distribution-count", text: `${count} \xB7 ${percent.toFixed(0)}%` });
    const track = row.createDiv({ cls: "lifeos-distribution-track" });
    track.createDiv({
      cls: "lifeos-distribution-bar",
      attr: { style: `width:${Math.max(4, percent).toFixed(1)}%` }
    });
  }
}
function formatShortDate(value) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return `${String(parsed.getMonth() + 1).padStart(2, "0")}/${String(parsed.getDate()).padStart(2, "0")}`;
}
function dateToTime(value) {
  if (!value) return void 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : void 0;
}
function selectorFromParams(params, fallbackPath) {
  return {
    id: params.id,
    path: params.path ?? params.sourcePath ?? fallbackPath,
    name: params.name
  };
}
function currentFilePath(context) {
  return context.app.workspace?.getActiveFile?.()?.path;
}
function renderDebugPanelIfRequested(container, params, dataset, title) {
  if (!isDebugEnabled(params.debug)) return;
  ViewKit.renderDebugPanel(container, {
    title,
    dataset,
    interaction: params
  });
}
function isDebugEnabled(value) {
  return /^(1|true|yes|on)$/i.test(String(value ?? "").trim());
}
var objectSummaryFilterItem = objectToViewItem;
function objectSummarySortFields() {
  return [
    { key: "lastActivityAt", label: "\u6309\u6700\u8FD1\u6D3B\u52A8", numeric: true, direction: "desc" },
    { key: "atomCount", label: "\u6309\u5173\u8054\u539F\u5B50", numeric: true, direction: "desc" },
    { key: "eventCount", label: "\u6309\u4E8B\u4EF6", numeric: true, direction: "desc" },
    { key: "transactionCount", label: "\u6309\u4EA4\u6613", numeric: true, direction: "desc" },
    { key: "totalAmount", label: "\u6309\u6536\u652F", numeric: true, absolute: true, direction: "desc" }
  ];
}
function compactSubtitle(values) {
  return values.map((value) => value.trim()).filter(Boolean).join(" \xB7 ");
}
function formatBirthday(value) {
  if (!value || typeof value !== "object") return "\u672A\u8BBE\u7F6E";
  const info = value;
  if (info.error) return String(info.error);
  if (info.days === void 0) return "\u672A\u8BBE\u7F6E";
  const suffix = info.isLunar ? " \u519C\u5386" : "";
  return `${info.days} \u5929 (${String(info.targetDate ?? "")}${suffix})`;
}
function sum(items, key) {
  return items.reduce((total, item) => total + Number(item[key] ?? 0), 0);
}
function averageNonZero(items, key) {
  const values = items.map((item) => Number(item[key] ?? 0)).filter((value) => value !== 0);
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;
}
function groupActivityByDay(items) {
  const buckets = /* @__PURE__ */ new Map();
  for (const item of items) {
    const day = dayKey(item.occurredAt);
    if (!day) continue;
    buckets.set(day, [...buckets.get(day) ?? [], item]);
  }
  return [...buckets.entries()].map(([day, rows]) => ({
    day,
    count: rows.length,
    totalTime: sum(rows, "time"),
    net: sum(rows, "amount"),
    averageEmotion: averageNonZero(rows, "emotion"),
    items: rows
  })).sort((left, right) => right.day.localeCompare(left.day));
}
function dayKey(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  const date = new Date(number);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function exportFileName(title) {
  return `lifeos-${title}-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv`;
}

// src/view/views/calendar-heatmap.ts
var {
  ViewKit: ViewKit2,
  LifeOSUICore: LifeOSUICore2,
  formatMoney: formatMoney2,
  formatSignedNumber: formatSignedNumber3,
  formatTimestamp: formatTimestamp3,
  atomsToViewItems: atomsToViewItems2,
  financeCategoryToViewItem: financeCategoryToViewItem3,
  financeDailyToViewItem: financeDailyToViewItem3,
  livingCostToViewItem: livingCostToViewItem3,
  objectToViewItem: objectToViewItem2,
  activityFilterAtoms: activityFilterAtoms2,
  averageNonZero: averageNonZero2,
  addDays: addDays3,
  compactSubtitle: compactSubtitle2,
  currentFilePath: currentFilePath2,
  dateToTime: dateToTime2,
  dayKey: dayKey2,
  exportFileName: exportFileName2,
  formatBirthday: formatBirthday2,
  formatConfigValue: formatConfigValue2,
  formatShortDate: formatShortDate2,
  groupActivityByDay: groupActivityByDay2,
  isDebugEnabled: isDebugEnabled2,
  objectSummaryFilterItem: objectSummaryFilterItem2,
  objectSummarySortFields: objectSummarySortFields2,
  objectTypeLabel: objectTypeLabel3,
  parseDayKey: parseDayKey2,
  pathBaseName: pathBaseName2,
  rankRows: rankRows2,
  renderBarChartModule: renderBarChartModule2,
  renderConfigModule: renderConfigModule2,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested2,
  renderDistributionRows: renderDistributionRows2,
  renderFilterableAggregate: renderFilterableAggregate2,
  renderFilterableTimelineSection: renderFilterableTimelineSection2,
  renderFilterableTransactionSection: renderFilterableTransactionSection2,
  renderObjectIdentityModule: renderObjectIdentityModule2,
  renderProfileActivitySections: renderProfileActivitySections2,
  renderRankModule: renderRankModule2,
  renderTimelineModule: renderTimelineModule2,
  renderTransactionModule: renderTransactionModule2,
  selectorFromParams: selectorFromParams2,
  startOfLocalDay: startOfLocalDay2,
  sum: sum2,
  renderProjectRankLists: renderProjectRankLists2
} = shared_exports;
function registerCalendarHeatmapView(registry) {
  registry.register("calendar-heatmap", async (container, context) => {
    const dataset = await context.consumers.activity.all();
    const items = activityFilterAtoms2(dataset.items);
    renderFilterableAggregate2(container, items, "calendar-heatmap", "\u7B5B\u9009\u65E5\u5386\u539F\u5B50", (body, visible) => {
      renderCalendarHeatmap(body, context, visible);
    });
  });
}
function renderCalendarHeatmap(container, context, items) {
  const byDay = groupActivityByDay2(items);
  ViewKit2.renderMetricCards(container, {
    \u5929\u6570: byDay.length,
    \u539F\u5B50: items.length,
    \u65F6\u95F4: formatSignedNumber3(sum2(items, "time")),
    \u51C0\u503C: formatMoney2(sum2(items, "amount"))
  });
  const body = LifeOSUICore2.renderChartShell(container, {
    title: "\u65E5\u5386\u70ED\u529B",
    count: byDay.length,
    detail: "\u8303\u56F4/\u7C92\u5EA6\u5BFC\u822A \xB7 \u51C0\u503C\u4E0E\u4E13\u6CE8\u53CC\u70ED\u529B"
  });
  if (!byDay.length) {
    ViewKit2.renderEmptyState(body, "\u6682\u65E0\u65E5\u5386\u6570\u636E", "\u5F53\u524D\u7B5B\u9009\u8303\u56F4\u5185\u6CA1\u6709\u5E26\u65E5\u671F\u7684\u539F\u5B50\u3002");
    return;
  }
  const latest = byDay.reduce((max, day) => Math.max(max, Date.parse(`${day.day}T00:00:00`)), 0);
  const state = {
    scope: "month",
    grain: "day",
    mode: "all",
    cursor: new Date(latest || Date.now())
  };
  const controls = body.createDiv({ cls: "lifeos-calendar-controls" });
  const stage = body.createDiv({ cls: "lifeos-calendar-stage" });
  const render = () => {
    normalizeCalendarState(state);
    controls.empty();
    stage.empty();
    renderCalendarControls(controls, state, render);
    renderCalendarNavigator(controls, state, render);
    const period = calendarPeriod(state);
    const visibleDays = byDay.filter((day) => isDayInPeriod(day.day, period));
    if (!visibleDays.length) {
      ViewKit2.renderEmptyState(stage, "\u5F53\u524D\u8303\u56F4\u6682\u65E0\u8BB0\u5F55", `${calendarPeriodLabel(state)} \u5185\u6CA1\u6709\u5339\u914D\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u7684\u539F\u5B50\u3002`);
      return;
    }
    renderCalendarStats(stage, visibleDays, period);
    if (state.mode === "all" || state.mode === "net") {
      renderCalendarHeatmapSection(stage, context, "\u51C0\u503C\u70ED\u529B\u56FE", "net", state, visibleDays);
    }
    if (state.mode === "all" || state.mode === "time") {
      renderCalendarHeatmapSection(stage, context, "\u4E13\u6CE8\u70ED\u529B\u56FE", "time", state, visibleDays);
    }
  };
  render();
  const recent = [...items].sort((left, right) => (right.occurredAt ?? 0) - (left.occurredAt ?? 0)).slice(0, 20);
  renderTimelineModule2(context, container, "\u70ED\u529B\u6765\u6E90", recent);
}
function renderCalendarControls(container, state, render) {
  const scopeHost = container.createDiv();
  const grainHost = container.createDiv();
  const modeHost = container.createDiv();
  ViewKit2.renderSegmentedControl(scopeHost, {
    value: state.scope,
    ariaLabel: "\u65E5\u5386\u70ED\u529B\u8303\u56F4",
    options: [
      { key: "month", label: "\u6708" },
      { key: "week", label: "\u5468" },
      { key: "year", label: "\u5E74" }
    ],
    onChange: (value) => {
      state.scope = value;
      render();
    }
  });
  ViewKit2.renderSegmentedControl(grainHost, {
    value: state.grain,
    ariaLabel: "\u65E5\u5386\u70ED\u529B\u7C92\u5EA6",
    options: calendarGrainOptions(state.scope),
    onChange: (value) => {
      state.grain = value;
      render();
    }
  });
  ViewKit2.renderSegmentedControl(modeHost, {
    value: state.mode,
    ariaLabel: "\u65E5\u5386\u70ED\u529B\u6A21\u5F0F",
    options: [
      { key: "all", label: "\u5168\u90E8" },
      { key: "net", label: "\u51C0\u503C" },
      { key: "time", label: "\u4E13\u6CE8" }
    ],
    onChange: (value) => {
      state.mode = value;
      render();
    }
  });
}
function renderCalendarNavigator(container, state, render) {
  const nav = container.createDiv({ cls: "lifeos-calendar-nav" });
  nav.createEl("button", { text: "\u4E0A\u4E00" }).addEventListener("click", () => {
    state.cursor = shiftCalendarCursor(state.cursor, state.scope, -1);
    render();
  });
  nav.createDiv({ cls: "lifeos-calendar-nav-label", text: calendarPeriodLabel(state) });
  nav.createEl("button", { text: "\u4E0B\u4E00" }).addEventListener("click", () => {
    state.cursor = shiftCalendarCursor(state.cursor, state.scope, 1);
    render();
  });
}
function renderCalendarStats(container, days, period) {
  const stats = container.createDiv({ cls: "lifeos-calendar-stats" });
  stats.createDiv({ text: `${formatDayKey(period.start)} \u81F3 ${formatDayKey(period.end)}` });
  stats.createDiv({ text: `${days.length} \u5929\u6709\u8BB0\u5F55` });
  stats.createDiv({ text: `\u51C0\u503C ${formatMoney2(days.reduce((total, day) => total + day.net, 0))}` });
  stats.createDiv({ text: `\u4E13\u6CE8 ${formatSignedNumber3(days.reduce((total, day) => total + day.totalTime, 0))}` });
}
function renderCalendarHeatmapSection(container, context, title, series, state, days) {
  const total = days.reduce((sum18, day) => sum18 + calendarSeriesValue(day, series), 0);
  const body = LifeOSUICore2.renderChartShell(container, {
    title,
    count: days.filter((day) => calendarSeriesValue(day, series) !== 0).length,
    detail: `${calendarScopeLabel(state.scope)} \xB7 ${calendarGrainLabel(state.grain)} \xB7 \u5408\u8BA1 ${formatCalendarSeriesValue(total, series)}`
  });
  const grain = effectiveCalendarGrain(state);
  if (grain === "day" && state.scope === "month") {
    renderCalendarMonthGrid(body, context, days, series, state.cursor);
  } else if (grain === "day" && state.scope === "week") {
    renderCalendarWeekGrid(body, context, days, series, state.cursor);
  } else if (grain === "day") {
    renderCalendarYearGrid(body, context, days, series, state.cursor.getFullYear());
  } else {
    renderCalendarBars(body, days, series, state);
  }
  renderCalendarLegend(body, days, series);
}
function renderCalendarMonthGrid(container, context, days, series, cursor) {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxCalendarAbs(days, series);
  const grid = container.createDiv({ cls: "lifeos-calendar-month-grid" });
  for (const label of ["\u4E00", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D", "\u65E5"]) {
    grid.createDiv({ cls: "lifeos-calendar-dow", text: label });
  }
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const startOffset = (first.getDay() + 6) % 7;
  for (let i = 0; i < startOffset; i++) grid.createDiv({ cls: "lifeos-calendar-cell is-empty" });
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  for (let date = 1; date <= daysInMonth; date++) {
    const key = formatDayKey(new Date(cursor.getFullYear(), cursor.getMonth(), date));
    renderCalendarDayCell(grid, context, key, dayMap.get(key), series, maxAbs, String(date));
  }
}
function renderCalendarWeekGrid(container, context, days, series, cursor) {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxCalendarAbs(days, series);
  const grid = container.createDiv({ cls: "lifeos-calendar-week-grid" });
  const start = startOfIsoWeek(cursor);
  for (let offset = 0; offset < 7; offset++) {
    const date = addDays3(start, offset);
    const key = formatDayKey(date);
    const label = `${["\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D", "\u5468\u65E5"][offset]}
${date.getMonth() + 1}/${date.getDate()}`;
    renderCalendarDayCell(grid, context, key, dayMap.get(key), series, maxAbs, label);
  }
}
function renderCalendarYearGrid(container, context, days, series, year) {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxCalendarAbs(days, series);
  const wrap = container.createDiv({ cls: "lifeos-calendar-year-wrap" });
  const monthLabels = wrap.createDiv({ cls: "lifeos-calendar-year-months" });
  for (let month = 0; month < 12; month++) monthLabels.createDiv({ text: `${month + 1}\u6708` });
  const grid = wrap.createDiv({ cls: "lifeos-calendar-year-grid" });
  const start = startOfIsoWeek(new Date(year, 0, 1));
  const end = new Date(year, 11, 31);
  for (let week = 0; week < 54; week++) {
    const column = grid.createDiv({ cls: "lifeos-calendar-year-column" });
    for (let offset = 0; offset < 7; offset++) {
      const date = addDays3(start, week * 7 + offset);
      const key = formatDayKey(date);
      if (date.getFullYear() !== year || date > end) {
        column.createDiv({ cls: "lifeos-calendar-year-cell is-outside" });
        continue;
      }
      renderCalendarDayCell(column, context, key, dayMap.get(key), series, maxAbs, String(date.getDate()), "lifeos-calendar-year-cell");
    }
  }
}
function renderCalendarBars(container, days, series, state) {
  const grain = effectiveCalendarGrain(state);
  const rows = aggregateCalendarDays(days, grain, series);
  const maxAbs = Math.max(1, ...rows.map((row) => Math.abs(row.value)));
  const chart = container.createDiv({ cls: `lifeos-calendar-bars is-${series}` });
  for (const row of rows) {
    const column = chart.createDiv({ cls: "lifeos-calendar-bar-column" });
    const track = column.createDiv({ cls: "lifeos-calendar-bar-track" });
    const fill = track.createDiv({ cls: `lifeos-calendar-bar-fill ${row.value < 0 ? "is-negative" : "is-positive"}` });
    fill.style.height = `${Math.max(4, Math.min(100, Math.abs(row.value) / maxAbs * 100)).toFixed(1)}%`;
    fill.style.background = calendarHeatColor(series, row.value, maxAbs);
    column.createDiv({ cls: "lifeos-calendar-bar-value", text: formatCalendarSeriesValue(row.value, series) });
    column.createDiv({ cls: "lifeos-calendar-bar-label", text: row.label });
  }
}
function renderCalendarDayCell(container, context, dayKey18, bucket, series, maxAbs, label, cellClass = "lifeos-calendar-cell") {
  const value = bucket ? calendarSeriesValue(bucket, series) : 0;
  LifeOSUICore2.renderHeatmapCell(container, {
    label: label.includes("\n") ? label.split("\n") : [label],
    value,
    valueLabel: bucket && value !== 0 ? formatCalendarSeriesValue(value, series) : void 0,
    background: calendarHeatColor(series, value, maxAbs),
    title: bucket ? calendarTooltip(bucket, series) : `${dayKey18}: \u65E0\u8BB0\u5F55`,
    className: cellClass,
    labelClassName: "lifeos-uicore-heatmap-cell-label lifeos-calendar-cell-label",
    valueClassName: "lifeos-uicore-heatmap-cell-value lifeos-calendar-cell-value",
    hasData: Boolean(bucket && value !== 0),
    onClick: bucket && value !== 0 ? () => openCalendarBucketSource(context.app, bucket, series) : void 0
  });
}
function renderCalendarLegend(container, days, series) {
  if (series === "net") {
    const maxIncome = Math.max(0, ...days.map((day) => day.net));
    const maxExpense = Math.max(0, ...days.map((day) => Math.abs(Math.min(0, day.net))));
    LifeOSUICore2.renderGradientLegend(container, [
      {
        label: "\u652F\u51FA",
        maxValue: formatMoney2(-maxExpense),
        gradientClassName: "lifeos-calendar-gradient-expense lifeos-uicore-gradient-expense",
        className: "lifeos-calendar-legend-item"
      },
      {
        label: "\u6536\u5165",
        maxValue: formatMoney2(maxIncome),
        gradientClassName: "lifeos-calendar-gradient-income lifeos-uicore-gradient-income",
        className: "lifeos-calendar-legend-item"
      }
    ], "lifeos-calendar-legend");
    return;
  }
  LifeOSUICore2.renderGradientLegend(container, [
    {
      label: "\u4E13\u6CE8",
      maxValue: formatSignedNumber3(Math.max(0, ...days.map((day) => day.totalTime))),
      gradientClassName: "lifeos-calendar-gradient-time lifeos-uicore-gradient-time",
      className: "lifeos-calendar-legend-item"
    }
  ], "lifeos-calendar-legend");
}
function calendarGrainOptions(scope) {
  if (scope === "year") return [{ key: "day", label: "\u65E5" }, { key: "week", label: "\u5468" }, { key: "month", label: "\u6708" }];
  if (scope === "month") return [{ key: "day", label: "\u65E5" }, { key: "week", label: "\u5468" }];
  return [{ key: "day", label: "\u65E5" }];
}
function normalizeCalendarState(state) {
  const allowed = new Set(calendarGrainOptions(state.scope).map((option) => option.key));
  if (!allowed.has(state.grain)) state.grain = "day";
}
function effectiveCalendarGrain(state) {
  normalizeCalendarState(state);
  return state.grain;
}
function shiftCalendarCursor(cursor, scope, amount) {
  if (scope === "year") return new Date(cursor.getFullYear() + amount, cursor.getMonth(), 1);
  if (scope === "week") return addDays3(cursor, amount * 7);
  return new Date(cursor.getFullYear(), cursor.getMonth() + amount, 1);
}
function calendarPeriod(state) {
  if (state.scope === "year") {
    return {
      start: new Date(state.cursor.getFullYear(), 0, 1),
      end: new Date(state.cursor.getFullYear(), 11, 31, 23, 59, 59, 999)
    };
  }
  if (state.scope === "week") {
    const start = startOfIsoWeek(state.cursor);
    return { start, end: endOfDay2(addDays3(start, 6)) };
  }
  return {
    start: new Date(state.cursor.getFullYear(), state.cursor.getMonth(), 1),
    end: new Date(state.cursor.getFullYear(), state.cursor.getMonth() + 1, 0, 23, 59, 59, 999)
  };
}
function calendarPeriodLabel(state) {
  if (state.scope === "year") return `${state.cursor.getFullYear()}\u5E74`;
  if (state.scope === "week") {
    const week = getIsoWeek(state.cursor);
    return `${week.year}\u5E74 \u7B2C${week.week}\u5468`;
  }
  return `${state.cursor.getFullYear()}\u5E74${state.cursor.getMonth() + 1}\u6708`;
}
function calendarScopeLabel(scope) {
  if (scope === "year") return "\u5E74";
  if (scope === "week") return "\u5468";
  return "\u6708";
}
function calendarGrainLabel(grain) {
  if (grain === "month") return "\u6708\u7C92\u5EA6";
  if (grain === "week") return "\u5468\u7C92\u5EA6";
  return "\u65E5\u7C92\u5EA6";
}
function isDayInPeriod(day, period) {
  const date = parseDayKey2(day);
  return Boolean(date && date >= period.start && date <= period.end);
}
function calendarSeriesValue(day, series) {
  return series === "time" ? day.totalTime : day.net;
}
function maxCalendarAbs(days, series) {
  return Math.max(1, ...days.map((day) => Math.abs(calendarSeriesValue(day, series))));
}
function calendarHeatColor(series, value, maxAbs) {
  if (!value) return "var(--background-secondary)";
  const pct = Math.max(12, Math.min(70, 12 + Math.abs(value) / Math.max(1, maxAbs) * 58));
  const color = series === "time" ? "var(--color-blue)" : value > 0 ? "var(--color-green)" : "var(--color-red)";
  return `color-mix(in srgb, ${color} ${pct.toFixed(1)}%, var(--background-secondary))`;
}
function formatCalendarSeriesValue(value, series) {
  return series === "time" ? formatSignedNumber3(value) : formatMoney2(value);
}
function calendarTooltip(bucket, series) {
  const value = calendarSeriesValue(bucket, series);
  const samples = bucket.items.filter((item) => Math.abs(series === "time" ? item.time : item.amount) > 0).slice(0, 3).map((item) => item.displayText || item.cleanText || item.text).filter(Boolean);
  return [
    `${bucket.day}: ${formatCalendarSeriesValue(value, series)}`,
    `${bucket.count} \u6761\u8BB0\u5F55`,
    ...samples.map((sample) => `- ${sample}`)
  ].join("\n");
}
function openCalendarBucketSource(app, bucket, series) {
  const source = bucket.items.find((item) => Math.abs(series === "time" ? item.time : item.amount) > 0) ?? bucket.items[0];
  if (!source?.sourcePath) return;
  void app.workspace.openLinkText(source.sourcePath, source.sourcePath, false, { eState: { line: source.line } });
}
function aggregateCalendarDays(days, grain, series) {
  const rows = /* @__PURE__ */ new Map();
  for (const day of days) {
    const date = parseDayKey2(day.day);
    if (!date) continue;
    const key = grain === "month" ? day.day.slice(0, 7) : isoWeekKey(date);
    const label = grain === "month" ? `${date.getMonth() + 1}\u6708` : isoWeekKey(date).split("-")[1];
    const current = rows.get(key) ?? { label, value: 0 };
    current.value += calendarSeriesValue(day, series);
    rows.set(key, current);
  }
  return [...rows.entries()].map(([key, row]) => ({ key, ...row })).sort((left, right) => left.key.localeCompare(right.key));
}
function startOfIsoWeek(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - (copy.getDay() + 6) % 7);
  return copy;
}
function endOfDay2(date) {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}
function getIsoWeek(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() + 3 - (copy.getDay() + 6) % 7);
  const year = copy.getFullYear();
  const firstThursday = new Date(year, 0, 4);
  const week = 1 + Math.round(((copy.getTime() - firstThursday.getTime()) / 864e5 - 3 + (firstThursday.getDay() + 6) % 7) / 7);
  return { year, week };
}
function isoWeekKey(date) {
  const week = getIsoWeek(date);
  return `${week.year}-W${String(week.week).padStart(2, "0")}`;
}
function formatDayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// src/view/views/diagnostics.ts
var {
  ViewKit: ViewKit3,
  LifeOSUICore: LifeOSUICore3,
  formatMoney: formatMoney3,
  formatSignedNumber: formatSignedNumber4,
  formatTimestamp: formatTimestamp4,
  atomsToViewItems: atomsToViewItems3,
  financeCategoryToViewItem: financeCategoryToViewItem4,
  financeDailyToViewItem: financeDailyToViewItem4,
  livingCostToViewItem: livingCostToViewItem4,
  objectToViewItem: objectToViewItem3,
  activityFilterAtoms: activityFilterAtoms3,
  averageNonZero: averageNonZero3,
  addDays: addDays4,
  compactSubtitle: compactSubtitle3,
  currentFilePath: currentFilePath3,
  dateToTime: dateToTime3,
  dayKey: dayKey3,
  exportFileName: exportFileName3,
  formatBirthday: formatBirthday3,
  formatConfigValue: formatConfigValue3,
  formatShortDate: formatShortDate3,
  groupActivityByDay: groupActivityByDay3,
  isDebugEnabled: isDebugEnabled3,
  objectSummaryFilterItem: objectSummaryFilterItem3,
  objectSummarySortFields: objectSummarySortFields3,
  objectTypeLabel: objectTypeLabel4,
  parseDayKey: parseDayKey3,
  pathBaseName: pathBaseName3,
  rankRows: rankRows3,
  renderBarChartModule: renderBarChartModule3,
  renderConfigModule: renderConfigModule3,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested3,
  renderDistributionRows: renderDistributionRows3,
  renderFilterableAggregate: renderFilterableAggregate3,
  renderFilterableTimelineSection: renderFilterableTimelineSection3,
  renderFilterableTransactionSection: renderFilterableTransactionSection3,
  renderObjectIdentityModule: renderObjectIdentityModule3,
  renderProfileActivitySections: renderProfileActivitySections3,
  renderRankModule: renderRankModule3,
  renderTimelineModule: renderTimelineModule3,
  renderTransactionModule: renderTransactionModule3,
  selectorFromParams: selectorFromParams3,
  startOfLocalDay: startOfLocalDay3,
  sum: sum3,
  renderProjectRankLists: renderProjectRankLists3
} = shared_exports;
function registerDiagnosticsViews(registry, diagnostics, actions = {}) {
  registry.register("diagnostics", async (container) => {
    const snapshot = await diagnostics();
    container.addClass("lifeos-diagnostics");
    ViewKit3.renderMetricCards(container, {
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
    ViewKit3.renderMetricCards(container, {
      \u94B1\u5305: wallets.items.length,
      \u4EBA\u7269: persons.items.length,
      \u9879\u76EE: projects.items.length,
      \u4EFB\u52A1: tasks.items.length
    });
    container.createDiv({
      cls: "lifeos-panel",
      text: "\u5F53\u524D\u9875\u663E\u793A IndexedDB consumer \u7ED3\u679C\u3002\u65E7 JS ViewCore \u5BF9\u7167\u8BF7\u770B reports \u4E0B\u7684 viewcore parity \u62A5\u544A\u3002"
    });
  });
}

// src/view/views/diary-profile.ts
var {
  ViewKit: ViewKit4,
  LifeOSUICore: LifeOSUICore4,
  formatMoney: formatMoney4,
  formatSignedNumber: formatSignedNumber5,
  formatTimestamp: formatTimestamp5,
  atomsToViewItems: atomsToViewItems4,
  financeCategoryToViewItem: financeCategoryToViewItem5,
  financeDailyToViewItem: financeDailyToViewItem5,
  livingCostToViewItem: livingCostToViewItem5,
  objectToViewItem: objectToViewItem4,
  activityFilterAtoms: activityFilterAtoms4,
  averageNonZero: averageNonZero4,
  addDays: addDays5,
  compactSubtitle: compactSubtitle4,
  currentFilePath: currentFilePath4,
  dateToTime: dateToTime4,
  dayKey: dayKey4,
  exportFileName: exportFileName4,
  formatBirthday: formatBirthday4,
  formatConfigValue: formatConfigValue4,
  formatShortDate: formatShortDate4,
  groupActivityByDay: groupActivityByDay4,
  isDebugEnabled: isDebugEnabled4,
  objectSummaryFilterItem: objectSummaryFilterItem4,
  objectSummarySortFields: objectSummarySortFields4,
  objectTypeLabel: objectTypeLabel5,
  parseDayKey: parseDayKey4,
  pathBaseName: pathBaseName4,
  rankRows: rankRows4,
  renderBarChartModule: renderBarChartModule4,
  renderConfigModule: renderConfigModule4,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested4,
  renderDistributionRows: renderDistributionRows4,
  renderFilterableAggregate: renderFilterableAggregate4,
  renderFilterableTimelineSection: renderFilterableTimelineSection4,
  renderFilterableTransactionSection: renderFilterableTransactionSection4,
  renderObjectIdentityModule: renderObjectIdentityModule4,
  renderProfileActivitySections: renderProfileActivitySections4,
  renderRankModule: renderRankModule4,
  renderTimelineModule: renderTimelineModule4,
  renderTransactionModule: renderTransactionModule4,
  selectorFromParams: selectorFromParams4,
  startOfLocalDay: startOfLocalDay4,
  sum: sum4,
  renderProjectRankLists: renderProjectRankLists4
} = shared_exports;
function registerDiaryProfileView(registry) {
  registry.register("diary-profile", async (container, context, params) => {
    const sourcePath = params.path ?? currentFilePath4(context) ?? "";
    if (!sourcePath) {
      ViewKit4.renderEmptyState(container, "\u672A\u5339\u914D\u5230\u65E5\u8BB0\u6587\u4EF6", "\u8BF7\u5728\u65E5\u8BB0\u6587\u4EF6\u4E2D\u4F7F\u7528\u8BE5\u89C6\u56FE\uFF0C\u6216\u663E\u5F0F\u4F20\u5165 path\u3002");
      return;
    }
    const [dataset, allActivity, livingCost] = await Promise.all([
      context.consumers.activity.diary(sourcePath),
      context.consumers.activity.all(),
      context.consumers.livingCost.items()
    ]);
    const items = activityFilterAtoms4(dataset.items);
    const allItems = activityFilterAtoms4(allActivity.items);
    renderDiaryProfile(context, container, sourcePath, items, allItems, livingCost.items);
    renderDebugPanelIfRequested4(container, params, dataset, "DiaryProfile Debug");
  });
}
function renderDiaryProfile(context, container, sourcePath, items, allItems, livingItems) {
  const diaryDay = diaryDayKey(sourcePath, items);
  renderDiaryRelatedStrip(context, container, sourcePath, diaryDay, items, allItems);
  const filterHost = container.createDiv();
  const dashboard = container.createDiv({ cls: "lifeos-diary-dashboard" });
  const columns = container.createDiv({ cls: "lifeos-diary-columns" });
  const storageKey = `diary-profile:${sourcePath}`;
  const renderVisible = (visible) => {
    dashboard.empty();
    columns.empty();
    renderDiaryDashboard(dashboard, visible, livingItems, diaryDay);
    renderDiaryColumns(context, columns, visible);
  };
  ViewKit4.renderFilterBar(filterHost, items, (visible) => {
    renderVisible(visible);
  }, {}, {
    placeholder: "\u7B5B\u9009\u65E5\u8BB0\u8BB0\u5F55",
    storageKey,
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "occurredAt", label: "\u6309\u65E5\u671F", numeric: true, direction: "desc" },
      { key: "time", label: "\u6309\u65F6\u95F4", numeric: true, direction: "desc" },
      { key: "emotion", label: "\u6309\u60C5\u7EEA", numeric: true, absolute: true, direction: "desc" },
      { key: "amount", label: "\u6309\u91D1\u989D", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}
function renderDiaryRelatedStrip(context, container, sourcePath, diaryDay, items, allItems) {
  const related = /* @__PURE__ */ new Map();
  if (diaryDay) {
    for (const item of allItems) {
      if (item.sourcePath === sourcePath || dayKey4(item.occurredAt) !== diaryDay) continue;
      related.set(`source:${item.sourcePath}`, {
        label: pathBaseName4(item.sourcePath),
        target: item.sourcePath,
        kind: "\u6765\u6E90"
      });
    }
  }
  for (const item of items) {
    for (const link of item.links ?? []) {
      const target = String(link ?? "").trim();
      if (!target || target === pathBaseName4(sourcePath) || target === sourcePath) continue;
      related.set(`link:${target}`, {
        label: pathBaseName4(target),
        target,
        kind: "\u5173\u8054"
      });
    }
  }
  const strip = container.createDiv({ cls: "lifeos-diary-related" });
  strip.createDiv({ cls: "lifeos-diary-related-label", text: diaryDay ? `\u4ECA\u65E5\u5173\u8054 ${diaryDay}` : "\u4ECA\u65E5\u5173\u8054" });
  const list = strip.createDiv({ cls: "lifeos-diary-related-list" });
  const rows = [...related.values()].slice(0, 24);
  if (!rows.length) {
    list.createDiv({ cls: "lifeos-diary-related-empty", text: "\u6682\u65E0\u5173\u8054\u6587\u4EF6" });
    return;
  }
  for (const row of rows) {
    const link = list.createEl("button", {
      cls: "lifeos-diary-related-item",
      text: `${row.kind} \xB7 ${row.label}`
    });
    link.addEventListener("click", () => {
      void context.app.workspace.openLinkText(row.target, row.target, false);
    });
  }
}
function renderDiaryDashboard(container, items, livingItems, diaryDay) {
  const events = items.filter((atom) => atom.atomType === "event");
  const bills = items.filter((atom) => atom.atomType === "bill");
  const transfer = (atom) => (atom.tags ?? []).includes("\u8F6C\u8D26");
  const expenses = bills.filter((atom) => atom.amount < 0 && !transfer(atom));
  const income = bills.filter((atom) => atom.amount > 0 && !transfer(atom));
  const net = sum4(income, "amount") + sum4(expenses, "amount");
  const living = diaryLivingCost(livingItems, diaryDay);
  renderDiaryKpi(container, "\u4E13\u6CE8\u6295\u5165", formatSignedNumber5(sum4(events, "time")), `${events.length} \u6761\u4E8B\u4EF6`);
  renderDiaryKpi(container, "\u60C5\u7EEA\u5747\u503C", formatSignedNumber5(averageNonZero4(events, "emotion")), `${events.filter((atom) => atom.emotion !== 0).length} \u6761\u60C5\u7EEA`);
  renderDiaryKpi(container, "\u4ECA\u65E5\u652F\u51FA", formatMoney4(sum4(expenses, "amount")), `${expenses.length} \u6761\u652F\u51FA`);
  renderDiaryKpi(container, "\u51C0\u6536\u652F", formatMoney4(net), `${income.length} \u6536\u5165 / ${expenses.length} \u652F\u51FA`);
  renderDiaryKpi(container, "\u65E5\u5747\u6210\u672C", formatMoney4(living.daily), living.detail, living.tooltip);
}
function renderDiaryKpi(container, label, value, detail, tooltip = "") {
  const card = container.createDiv({ cls: "lifeos-diary-kpi", attr: tooltip ? { title: tooltip } : void 0 });
  card.createDiv({ cls: "lifeos-diary-kpi-value", text: value });
  card.createDiv({ cls: "lifeos-diary-kpi-label", text: label });
  card.createDiv({ cls: "lifeos-diary-kpi-detail", text: detail });
}
function renderDiaryColumns(context, container, items) {
  const events = items.filter((atom) => atom.atomType === "event");
  const bills = items.filter((atom) => atom.atomType === "bill");
  const left = container.createDiv({ cls: "lifeos-diary-column" });
  const right = container.createDiv({ cls: "lifeos-diary-column" });
  renderTimelineModule4(context, left, "\u65E5\u8BB0\u4E8B\u4EF6", events);
  renderTransactionModule4(context, right, "\u65E5\u8BB0\u8D26\u5355", bills);
}
function diaryLivingCost(items, diaryDay) {
  const asOf = diaryDay ? parseDayKey4(diaryDay) : /* @__PURE__ */ new Date();
  const day = asOf ?? /* @__PURE__ */ new Date();
  const active = items.map((item) => livingCostAtDate(item, day)).filter((item) => !!item);
  const daily = active.reduce((sum18, item) => sum18 + item.daily, 0);
  const tooltip = active.length ? active.sort((left, right) => right.daily - left.daily).map((item) => `${item.name} ${formatMoney4(item.daily)}/\u5929 ${item.elapsed}/${item.days}\u5929`).join("\n") : "\u6682\u65E0\u5728\u5F79\u751F\u6D3B\u6210\u672C\u9879";
  return {
    daily,
    detail: active.length ? `\u5728\u5F79 ${active.length} \u9879` : "\u6682\u65E0\u5728\u5F79\u9879\u76EE",
    tooltip
  };
}
function livingCostAtDate(item, asOf) {
  const startMs = Number(item.occurredAt ?? 0);
  const start = Number.isFinite(startMs) && startMs > 0 ? startOfLocalDay4(new Date(startMs)) : null;
  const cost = Number(item.cost ?? Math.abs(Number(item.amount ?? 0)));
  const days = Number(item.days ?? 0);
  if (!start || !Number.isFinite(cost) || cost <= 0 || !Number.isFinite(days) || days <= 0) return null;
  const current = startOfLocalDay4(asOf);
  if (current < start) return null;
  const retiredDate = typeof item.retiredDate === "string" && item.retiredDate ? parseDayKey4(item.retiredDate) : null;
  const rawActualDays = item.actualDays === null || item.actualDays === void 0 ? null : Number(item.actualDays);
  const actualDays = Number.isFinite(rawActualDays) && rawActualDays !== null ? rawActualDays : null;
  const elapsed = Math.max(0, Math.floor((current.getTime() - start.getTime()) / 864e5));
  const isRetired = retiredDate ? current >= retiredDate : actualDays !== null ? elapsed >= actualDays : false;
  if (isRetired) return null;
  const denominator = actualDays && actualDays > 0 ? actualDays : elapsed > days && elapsed > 0 ? elapsed : days;
  return {
    name: String(item.name ?? item.displayText ?? "\u751F\u6D3B\u6210\u672C"),
    daily: denominator > 0 ? cost / denominator : 0,
    elapsed,
    days: denominator
  };
}
function diaryDayKey(sourcePath, items) {
  const pathMatch = sourcePath.match(/(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (pathMatch) return `${pathMatch[1]}-${pathMatch[2]}-${pathMatch[3]}`;
  const firstDated = items.find((item) => item.occurredAt);
  return firstDated ? dayKey4(firstDated.occurredAt) : null;
}

// src/view/views/emotion-chart.ts
var {
  ViewKit: ViewKit5,
  LifeOSUICore: LifeOSUICore5,
  formatMoney: formatMoney5,
  formatSignedNumber: formatSignedNumber6,
  formatTimestamp: formatTimestamp6,
  atomsToViewItems: atomsToViewItems5,
  financeCategoryToViewItem: financeCategoryToViewItem6,
  financeDailyToViewItem: financeDailyToViewItem6,
  livingCostToViewItem: livingCostToViewItem6,
  objectToViewItem: objectToViewItem5,
  activityFilterAtoms: activityFilterAtoms5,
  averageNonZero: averageNonZero5,
  addDays: addDays6,
  compactSubtitle: compactSubtitle5,
  currentFilePath: currentFilePath5,
  dateToTime: dateToTime5,
  dayKey: dayKey5,
  exportFileName: exportFileName5,
  formatBirthday: formatBirthday5,
  formatConfigValue: formatConfigValue5,
  formatShortDate: formatShortDate5,
  groupActivityByDay: groupActivityByDay5,
  isDebugEnabled: isDebugEnabled5,
  objectSummaryFilterItem: objectSummaryFilterItem5,
  objectSummarySortFields: objectSummarySortFields5,
  objectTypeLabel: objectTypeLabel6,
  parseDayKey: parseDayKey5,
  pathBaseName: pathBaseName5,
  rankRows: rankRows5,
  renderBarChartModule: renderBarChartModule5,
  renderConfigModule: renderConfigModule5,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested5,
  renderDistributionRows: renderDistributionRows5,
  renderFilterableAggregate: renderFilterableAggregate5,
  renderFilterableTimelineSection: renderFilterableTimelineSection5,
  renderFilterableTransactionSection: renderFilterableTransactionSection5,
  renderObjectIdentityModule: renderObjectIdentityModule5,
  renderProfileActivitySections: renderProfileActivitySections5,
  renderRankModule: renderRankModule5,
  renderTimelineModule: renderTimelineModule5,
  renderTransactionModule: renderTransactionModule5,
  selectorFromParams: selectorFromParams5,
  startOfLocalDay: startOfLocalDay5,
  sum: sum5,
  renderProjectRankLists: renderProjectRankLists5
} = shared_exports;
function registerEmotionChartView(registry) {
  registry.register("emotion-chart", async (container, context) => {
    const dataset = await context.consumers.activity.events();
    const items = activityFilterAtoms5(dataset.items).filter((atom) => Number(atom.emotion ?? 0) !== 0);
    renderFilterableAggregate5(container, items, "emotion-chart", "\u7B5B\u9009\u60C5\u7EEA\u8BB0\u5F55", (body, visible) => {
      renderEmotionTrend(body, context, visible);
    });
  });
}
function renderEmotionTrend(container, context, items) {
  const byDay = groupActivityByDay5(items);
  const series = buildEmotionSeries(byDay);
  ViewKit5.renderMetricCards(container, {
    \u8BB0\u5F55: items.length,
    \u5929\u6570: byDay.length,
    \u60C5\u7EEA\u5747\u503C: formatSignedNumber6(averageNonZero5(items, "emotion")),
    \u603B\u65F6\u957F: formatSignedNumber6(sum5(items, "time"))
  });
  if (!byDay.length) {
    LifeOSUICore5.renderDualAxisLineChart(container, {
      title: "\u60C5\u7EEA\u8D8B\u52BF",
      count: 0,
      detail: "\u5F53\u65E5\u60C5\u7EEA\u4E0E E-I \u7D2F\u79EF",
      points: [],
      leftAxis: { label: "\u5F53\u65E5\u60C5\u7EEA", valueLabel: formatSignedNumber6 },
      rightAxis: { label: "E-I \u7D2F\u79EF\u8BC4\u5206", valueLabel: formatSignedNumber6 },
      emptyTitle: "\u6682\u65E0\u60C5\u7EEA\u8BB0\u5F55",
      emptyDetail: "\u5F53\u524D\u7B5B\u9009\u8303\u56F4\u5185\u6CA1\u6709\u975E\u96F6\u60C5\u7EEA\u503C\u3002"
    });
    return;
  }
  const body = LifeOSUICore5.renderDualAxisLineChart(container, {
    title: "\u60C5\u7EEA\u8D8B\u52BF",
    count: byDay.length,
    detail: "\u5F53\u65E5\u60C5\u7EEA\u4E0E E-I \u7D2F\u79EF",
    className: "lifeos-emotion-chart",
    svgClassName: "lifeos-emotion-svg",
    points: series.map((point) => ({
      key: point.day,
      label: point.day,
      leftValue: point.average,
      rightValue: point.cumulative,
      meta: { count: point.count }
    })),
    leftAxis: {
      label: "\u5F53\u65E5\u60C5\u7EEA",
      valueLabel: formatSignedNumber6,
      domain: { min: -3, max: 3 },
      ticks: [-3, -2, -1, 0, 1, 2, 3],
      lineClassName: "lifeos-emotion-line is-daily",
      pointClassName: "lifeos-emotion-point is-daily",
      axisLabelClassName: "lifeos-emotion-axis is-daily",
      radius: 5
    },
    rightAxis: {
      label: "E-I \u7D2F\u79EF\u8BC4\u5206",
      valueLabel: formatSignedNumber6,
      lineClassName: "lifeos-emotion-line is-ei",
      pointClassName: "lifeos-emotion-point is-ei",
      axisLabelClassName: "lifeos-emotion-axis is-ei",
      radius: 4
    },
    gridLineClassName: (value) => value === 0 ? "lifeos-emotion-gridline is-zero" : "lifeos-emotion-gridline",
    pointLabel: (point, axis) => axis === "left" ? `${point.label ?? point.key} \u5F53\u65E5\u60C5\u7EEA ${formatSignedNumber6(point.leftValue)} (${Number(point.meta?.count ?? 0)} \u6761)` : `${point.label ?? point.key} E-I \u7D2F\u79EF\u8BC4\u5206 ${formatSignedNumber6(point.rightValue)}`
  });
  renderEmotionSummary(body, series);
  renderTimelineModule5(context, container, "\u60C5\u7EEA\u6765\u6E90", items.slice(0, 20));
}
function buildEmotionSeries(days) {
  let cumulative = 0;
  return [...days].sort((left, right) => left.day.localeCompare(right.day)).map((day) => {
    cumulative += sum5(day.items, "emotion");
    return {
      day: day.day,
      average: day.averageEmotion,
      count: day.count,
      cumulative,
      items: day.items
    };
  });
}
function renderEmotionSummary(container, points) {
  const averages = points.map((point) => point.average);
  const current = points.at(-1)?.cumulative ?? 0;
  const summary = container.createDiv({ cls: "lifeos-emotion-summary" });
  renderEmotionStat(summary, "\u60C5\u7EEA\u8BB0\u5F55\u6570", String(points.reduce((total, point) => total + point.count, 0)), "");
  renderEmotionStat(summary, "\u5F53\u524D E-I", formatSignedNumber6(current), current >= 0 ? "is-positive" : "is-negative");
  renderEmotionStat(summary, "\u6700\u9AD8\u60C5\u7EEA", formatSignedNumber6(Math.max(...averages)), "is-positive");
  renderEmotionStat(summary, "\u6700\u4F4E\u60C5\u7EEA", formatSignedNumber6(Math.min(...averages)), "is-negative");
}
function renderEmotionStat(container, label, value, cls) {
  const stat = container.createDiv({ cls: `lifeos-emotion-stat ${cls}`.trim() });
  stat.createDiv({ cls: "lifeos-emotion-stat-value", text: value });
  stat.createDiv({ cls: "lifeos-emotion-stat-label", text: label });
}

// src/view/views/event-stream.ts
var {
  ViewKit: ViewKit6,
  LifeOSUICore: LifeOSUICore6,
  formatMoney: formatMoney6,
  formatSignedNumber: formatSignedNumber7,
  formatTimestamp: formatTimestamp7,
  atomsToViewItems: atomsToViewItems6,
  financeCategoryToViewItem: financeCategoryToViewItem7,
  financeDailyToViewItem: financeDailyToViewItem7,
  livingCostToViewItem: livingCostToViewItem7,
  objectToViewItem: objectToViewItem6,
  activityFilterAtoms: activityFilterAtoms6,
  averageNonZero: averageNonZero6,
  addDays: addDays7,
  compactSubtitle: compactSubtitle6,
  currentFilePath: currentFilePath6,
  dateToTime: dateToTime6,
  dayKey: dayKey6,
  exportFileName: exportFileName6,
  formatBirthday: formatBirthday6,
  formatConfigValue: formatConfigValue6,
  formatShortDate: formatShortDate6,
  groupActivityByDay: groupActivityByDay6,
  isDebugEnabled: isDebugEnabled6,
  objectSummaryFilterItem: objectSummaryFilterItem6,
  objectSummarySortFields: objectSummarySortFields6,
  objectTypeLabel: objectTypeLabel7,
  parseDayKey: parseDayKey6,
  pathBaseName: pathBaseName6,
  rankRows: rankRows6,
  renderBarChartModule: renderBarChartModule6,
  renderConfigModule: renderConfigModule6,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested6,
  renderDistributionRows: renderDistributionRows6,
  renderFilterableAggregate: renderFilterableAggregate6,
  renderFilterableTimelineSection: renderFilterableTimelineSection6,
  renderFilterableTransactionSection: renderFilterableTransactionSection6,
  renderObjectIdentityModule: renderObjectIdentityModule6,
  renderProfileActivitySections: renderProfileActivitySections6,
  renderRankModule: renderRankModule6,
  renderTimelineModule: renderTimelineModule6,
  renderTransactionModule: renderTransactionModule6,
  selectorFromParams: selectorFromParams6,
  startOfLocalDay: startOfLocalDay6,
  sum: sum6,
  renderProjectRankLists: renderProjectRankLists6
} = shared_exports;
function registerEventStreamView(registry) {
  registry.register("event-stream", async (container, context) => {
    const dataset = await context.consumers.activity.events();
    const items = activityFilterAtoms6(dataset.items);
    ViewKit6.renderMetricCards(container, {
      \u4E8B\u4EF6: items.length,
      \u603B\u65F6\u957F: formatSignedNumber7(sum6(items, "time")),
      \u60C5\u7EEA\u5747\u503C: formatSignedNumber7(averageNonZero6(items, "emotion")),
      \u6765\u6E90\u6587\u4EF6: new Set(items.map((atom) => atom.sourcePath)).size
    });
    renderFilterableTimelineSection6(container, context, {
      title: "\u4E8B\u4EF6\u6D41",
      emptyTitle: "\u6682\u65E0\u4E8B\u4EF6",
      items,
      storageKey: "event-stream:events",
      placeholder: "\u7B5B\u9009\u4E8B\u4EF6"
    });
  });
}

// src/view/views/finance-analysis.ts
var {
  ViewKit: ViewKit7,
  LifeOSUICore: LifeOSUICore7,
  formatMoney: formatMoney7,
  formatSignedNumber: formatSignedNumber8,
  formatTimestamp: formatTimestamp8,
  atomsToViewItems: atomsToViewItems7,
  financeCategoryToViewItem: financeCategoryToViewItem8,
  financeDailyToViewItem: financeDailyToViewItem8,
  livingCostToViewItem: livingCostToViewItem8,
  objectToViewItem: objectToViewItem7,
  activityFilterAtoms: activityFilterAtoms7,
  averageNonZero: averageNonZero7,
  addDays: addDays8,
  compactSubtitle: compactSubtitle7,
  currentFilePath: currentFilePath7,
  dateToTime: dateToTime7,
  dayKey: dayKey7,
  exportFileName: exportFileName7,
  formatBirthday: formatBirthday7,
  formatConfigValue: formatConfigValue7,
  formatShortDate: formatShortDate7,
  groupActivityByDay: groupActivityByDay7,
  isDebugEnabled: isDebugEnabled7,
  objectSummaryFilterItem: objectSummaryFilterItem7,
  objectSummarySortFields: objectSummarySortFields7,
  objectTypeLabel: objectTypeLabel8,
  parseDayKey: parseDayKey7,
  pathBaseName: pathBaseName7,
  rankRows: rankRows7,
  renderBarChartModule: renderBarChartModule7,
  renderConfigModule: renderConfigModule7,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested7,
  renderDistributionRows: renderDistributionRows7,
  renderFilterableAggregate: renderFilterableAggregate7,
  renderFilterableTimelineSection: renderFilterableTimelineSection7,
  renderFilterableTransactionSection: renderFilterableTransactionSection7,
  renderObjectIdentityModule: renderObjectIdentityModule7,
  renderProfileActivitySections: renderProfileActivitySections7,
  renderRankModule: renderRankModule7,
  renderTimelineModule: renderTimelineModule7,
  renderTransactionModule: renderTransactionModule7,
  selectorFromParams: selectorFromParams7,
  startOfLocalDay: startOfLocalDay7,
  sum: sum7,
  renderProjectRankLists: renderProjectRankLists7
} = shared_exports;
function registerFinanceAnalysisView(registry) {
  registry.register("finance-analysis", async (container, context) => {
    const window2 = defaultFinanceWindow();
    const analysis = await context.consumers.finance.analysisWindow(window2);
    const overview = analysis.overview;
    await LifeOSUICore7.renderPageStack(container, {
      modules: [
        {
          key: "finance-metrics",
          priority: "primary",
          render: (host) => {
            host.createDiv({ cls: "lifeos-view-meta", text: `\u7EDF\u8BA1\u7A97\u53E3 ${window2.startDate} ~ ${window2.endDate}` });
            ViewKit7.renderMetricCards(host, {
              \u6536\u5165: formatMoney7(overview.metrics?.income ?? 0),
              \u652F\u51FA: formatMoney7(overview.metrics?.expense ?? 0),
              \u51C0\u6D41\u91CF: formatMoney7(overview.metrics?.net ?? 0),
              \u4EA4\u6613\u6570: String(overview.metrics?.count ?? 0)
            });
          }
        },
        { key: "finance-dashboard", priority: "primary", render: (host) => renderFinanceDashboard(host, context, analysis) },
        { key: "finance-category", priority: "secondary", render: (host) => renderFinanceCategoryBreakdown(host, context, analysis.category, window2) },
        { key: "finance-daily", priority: "secondary", render: (host) => renderFinanceDailySummary(host, analysis.daily, window2) }
      ]
    });
  });
}
function renderFinanceDashboard(container, context, analysis) {
  const grid = container.createDiv({ cls: "lifeos-chart-grid lifeos-finance-dashboard" });
  renderFinanceTrendChart(grid, analysis.trend.items);
  renderBarChartModule7(grid, context, {
    title: "\u5206\u7C7B\u6536\u652F\u56FE",
    detail: "\u6309\u91D1\u989D\u7EDD\u5BF9\u503C\u6392\u5E8F",
    rows: analysis.category.items.map((item) => ({
      label: String(item.category ?? "\u672A\u5206\u7C7B"),
      value: Number(item.amount ?? 0),
      meta: Number(item.amount ?? 0) >= 0 ? "\u6536\u5165\u5206\u7C7B" : "\u652F\u51FA\u5206\u7C7B"
    })),
    valueLabel: formatMoney7,
    className: "lifeos-finance-chart is-category"
  });
  renderBarChartModule7(grid, context, {
    title: "\u8D26\u6237\u73B0\u91D1\u6D41",
    detail: "\u70B9\u51FB\u8D26\u6237\u6253\u5F00\u94B1\u5305\u5BF9\u8C61",
    rows: analysis.account.items.map((item) => ({
      label: String(item.method ?? "\u672A\u5F52\u5C5E\u8D26\u6237"),
      value: Number(item.net ?? 0),
      meta: `\u6536\u5165 ${formatMoney7(item.income ?? 0)} \xB7 \u652F\u51FA ${formatMoney7(item.expense ?? 0)} \xB7 ${Number(item.count ?? 0)} \u7B14`,
      target: String(item.walletPath ?? "")
    })),
    valueLabel: formatMoney7,
    className: "lifeos-finance-chart is-account"
  });
  const topRows = analysis.transactions.items.slice(0, 10).map((item) => ({
    label: String(item.displayText ?? item.cleanText ?? item.day ?? "\u4EA4\u6613"),
    value: Number(item.amount ?? 0),
    meta: `${String(item.day ?? "")} \xB7 ${String(item.method ?? "")}`,
    target: String(item.sourcePath ?? ""),
    line: typeof item.line === "number" ? item.line : void 0,
    occurredAt: typeof item.occurredAt === "number" ? item.occurredAt : void 0
  }));
  renderBarChartModule7(grid, context, {
    title: "TOP \u4EA4\u6613",
    detail: "\u70B9\u51FB\u6253\u5F00\u6765\u6E90\u8BB0\u5F55",
    rows: topRows,
    valueLabel: formatMoney7,
    className: "lifeos-finance-chart is-top"
  });
}
function renderFinanceTrendChart(container, rows) {
  const points = rows.filter((row) => row.day && row.day !== "undated").map((row) => ({
    key: String(row.day),
    label: String(row.day),
    values: {
      income: Number(row.income ?? 0),
      expense: Number(row.expense ?? 0),
      net: Number(row.net ?? 0)
    },
    meta: { count: Number(row.count ?? 0) }
  }));
  LifeOSUICore7.renderLineChart(container, {
    title: "\u73B0\u91D1\u6D41\u8D8B\u52BF",
    count: points.length,
    detail: "\u6536\u5165/\u652F\u51FA/\u51C0\u6D41\u91CF \xB7 hover \u67E5\u770B\u6BCF\u65E5\u503C",
    height: 290,
    className: "lifeos-finance-trend",
    svgClassName: "lifeos-finance-trend-svg",
    points,
    series: [
      { key: "income", label: "\u6536\u5165" },
      { key: "expense", label: "\u652F\u51FA" },
      { key: "net", label: "\u51C0\u6D41\u91CF", radius: 4 }
    ],
    valueLabel: formatMoney7,
    emptyTitle: "\u6682\u65E0\u8D8B\u52BF\u6570\u636E",
    emptyDetail: "\u5F53\u524D\u7A97\u53E3\u5185\u6CA1\u6709\u5E26\u65E5\u671F\u7684\u8D22\u52A1\u8BB0\u5F55\u3002",
    pointLabel: (point, series) => `${point.label ?? point.key} ${financeTrendLabel(series.key)} ${formatMoney7(point.values[series.key] ?? 0)} \xB7 ${Number(point.meta?.count ?? 0)} \u7B14`
  });
}
function financeTrendLabel(key) {
  if (key === "income") return "\u6536\u5165";
  if (key === "expense") return "\u652F\u51FA";
  return "\u51C0\u6D41\u91CF";
}
function defaultFinanceWindow(today = /* @__PURE__ */ new Date()) {
  const end = new Date(today);
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - 30);
  return { startDate: dateInputValue(start), endDate: dateInputValue(end) };
}
function dateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function renderFinanceDailySummary(container, dataset, window2) {
  const rows = dataset.items.map((item) => financeDailyToViewItem8(item, formatMoney7));
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  const renderRows = (visible) => {
    body.empty();
    const total = visible.reduce((sum18, item) => sum18 + Number(item.amount ?? 0), 0);
    const moduleBody = ViewKit7.renderModuleShell(body, {
      title: "\u65E5\u6C47\u603B",
      count: visible.length,
      detail: `${window2 ? `${window2.startDate} ~ ${window2.endDate} \xB7 ` : ""}\u7B5B\u9009\u5408\u8BA1 ${formatMoney7(total)}`
    });
    const tableHost = moduleBody.createDiv({ cls: "lifeos-table-scroll" });
    ViewKit7.renderDataTable(tableHost, { ...dataset, items: visible }, [
      { key: "day", label: "\u65E5\u671F" },
      { key: "amount", label: "\u91D1\u989D", format: formatMoney7, numeric: true }
    ]);
  };
  ViewKit7.renderFilterBar(filterHost, rows, (visible) => renderRows(visible), {
    startDate: window2?.startDate,
    endDate: window2?.endDate
  }, {
    placeholder: "\u7B5B\u9009\u65E5\u671F\u6216\u91D1\u989D",
    storageKey: window2 ? `finance-analysis:daily:${window2.startDate}:${window2.endDate}` : "finance-analysis:daily",
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "day", label: "\u6309\u65E5\u671F", direction: "desc" },
      { key: "amount", label: "\u6309\u91D1\u989D", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}
function renderFinanceCategoryBreakdown(container, context, dataset, window2) {
  const rows = dataset.items.map((item) => financeCategoryToViewItem8(item, formatMoney7));
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  const renderRows = (visible) => {
    body.empty();
    const total = visible.reduce((sum18, item) => sum18 + Number(item.amount ?? 0), 0);
    const moduleBody = ViewKit7.renderModuleShell(body, {
      title: "\u5206\u7C7B\u6392\u884C",
      count: visible.length,
      detail: `${window2 ? `${window2.startDate} ~ ${window2.endDate} \xB7 ` : ""}\u7B5B\u9009\u5408\u8BA1 ${formatMoney7(total)}`
    });
    const rankRows18 = visible.map((item) => ({
      label: String(item.category ?? "\u672A\u5206\u7C7B"),
      value: Math.abs(Number(item.amount ?? 0)),
      money: Number(item.amount ?? 0),
      meta: Number(item.amount ?? 0) >= 0 ? "\u6536\u5165\u5206\u7C7B" : "\u652F\u51FA\u5206\u7C7B"
    })).sort((left, right) => Math.abs(Number(right.money ?? 0)) - Math.abs(Number(left.money ?? 0)));
    ViewKit7.renderRankList(moduleBody, { app: context.app, rows: rankRows18 });
    const tableHost = moduleBody.createDiv({ cls: "lifeos-table-scroll" });
    ViewKit7.renderDataTable(tableHost, { ...dataset, items: visible }, [
      { key: "category", label: "\u5206\u7C7B" },
      { key: "amount", label: "\u91D1\u989D", format: formatMoney7, numeric: true }
    ]);
  };
  ViewKit7.renderFilterBar(filterHost, rows, (visible) => renderRows(visible), {}, {
    placeholder: "\u7B5B\u9009\u5206\u7C7B",
    storageKey: "finance-analysis:category",
    emitInitial: true,
    sortFields: [
      { key: "category", label: "\u6309\u5206\u7C7B", direction: "asc" },
      { key: "amount", label: "\u6309\u91D1\u989D", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}

// src/view/views/living-cost.ts
var {
  ViewKit: ViewKit8,
  LifeOSUICore: LifeOSUICore8,
  formatMoney: formatMoney8,
  formatSignedNumber: formatSignedNumber9,
  formatTimestamp: formatTimestamp9,
  atomsToViewItems: atomsToViewItems8,
  financeCategoryToViewItem: financeCategoryToViewItem9,
  financeDailyToViewItem: financeDailyToViewItem9,
  livingCostToViewItem: livingCostToViewItem9,
  objectToViewItem: objectToViewItem8,
  activityFilterAtoms: activityFilterAtoms8,
  averageNonZero: averageNonZero8,
  addDays: addDays9,
  compactSubtitle: compactSubtitle8,
  currentFilePath: currentFilePath8,
  dateToTime: dateToTime8,
  dayKey: dayKey8,
  exportFileName: exportFileName8,
  formatBirthday: formatBirthday8,
  formatConfigValue: formatConfigValue8,
  formatShortDate: formatShortDate8,
  groupActivityByDay: groupActivityByDay8,
  isDebugEnabled: isDebugEnabled8,
  objectSummaryFilterItem: objectSummaryFilterItem8,
  objectSummarySortFields: objectSummarySortFields8,
  objectTypeLabel: objectTypeLabel9,
  parseDayKey: parseDayKey8,
  pathBaseName: pathBaseName8,
  rankRows: rankRows8,
  renderBarChartModule: renderBarChartModule8,
  renderConfigModule: renderConfigModule8,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested8,
  renderDistributionRows: renderDistributionRows8,
  renderFilterableAggregate: renderFilterableAggregate8,
  renderFilterableTimelineSection: renderFilterableTimelineSection8,
  renderFilterableTransactionSection: renderFilterableTransactionSection8,
  renderObjectIdentityModule: renderObjectIdentityModule8,
  renderProfileActivitySections: renderProfileActivitySections8,
  renderRankModule: renderRankModule8,
  renderTimelineModule: renderTimelineModule8,
  renderTransactionModule: renderTransactionModule8,
  selectorFromParams: selectorFromParams8,
  startOfLocalDay: startOfLocalDay8,
  sum: sum8,
  renderProjectRankLists: renderProjectRankLists8
} = shared_exports;
function registerLivingCostView(registry) {
  registry.register("living-cost", async (container, context) => {
    const dataset = await context.consumers.livingCost.summary();
    const item = dataset.items[0] ?? {};
    const items = await context.consumers.livingCost.items();
    const livingItems = items.items;
    await LifeOSUICore8.renderPageStack(container, {
      modules: [
        {
          key: "living-metrics",
          priority: "primary",
          render: (host) => {
            ViewKit8.renderMetricCards(host, {
              \u9879\u76EE\u6570: String(item.count ?? 0),
              \u8986\u76D6\u5929\u6570: String(item.totalDays ?? 0),
              \u603B\u91D1\u989D: formatMoney8(item.totalAmount ?? 0),
              \u65E5\u5747: formatMoney8(item.dailyAverage ?? 0),
              \u5728\u5F79\u65E5\u5747: `${formatMoney8(items.metrics?.activeDailyCost ?? 0)}/\u5929`
            });
            renderLivingCostLifecycleDistribution(host, livingItems);
          }
        },
        { key: "living-trends", priority: "primary", render: (host) => renderLivingCostTrendOnly(host, livingItems) },
        { key: "living-details", priority: "secondary", render: (host) => renderLivingCostDetailSection(host, context, livingItems) }
      ]
    });
  });
}
function renderLivingCostTrendOnly(container, items) {
  renderLivingCostTrendModule(container, items);
}
function renderLivingCostLifecycleDistribution(container, items) {
  const grid = container.createDiv({ cls: "lifeos-distribution-grid" });
  const lifecycleBody = ViewKit8.renderModuleShell(grid, {
    title: "\u751F\u547D\u5468\u671F\u72B6\u6001",
    count: items.length,
    detail: "\u5728\u5F79/\u9000\u5F79/\u672A\u5F00\u59CB"
  });
  const counts = /* @__PURE__ */ new Map();
  for (const item of items) {
    const status = item.isActive ? "\u5728\u5F79" : item.isRetired ? "\u5DF2\u9000\u5F79" : "\u672A\u5F00\u59CB";
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  renderDistributionRows8(lifecycleBody, [...counts.entries()], items.length, livingCostStatusClassName);
}
function renderLivingCostTrendModule(container, items) {
  const host = container.createDiv();
  let mode = "week";
  const render = () => {
    host.empty();
    const trend = buildLivingCostTrend(items, mode);
    const hasValue = trend.some((point) => point.expected !== 0 || point.actual !== 0);
    LifeOSUICore8.renderLineChart(host, {
      title: "\u6210\u672C\u8D8B\u52BF",
      count: items.length,
      detail: "\u9884\u671F/\u5B9E\u9645\u65E5\u5747 \xB7 \u5468/\u6708/\u5E74",
      height: 310,
      className: "lifeos-living-cost-trend",
      svgClassName: "lifeos-cost-trend-svg",
      gridLineClassName: () => "lifeos-cost-trend-gridline",
      axisLabelClassName: "lifeos-cost-trend-axis",
      scale: "positive",
      legend: false,
      points: hasValue ? trend.map((point) => ({
        key: point.label,
        label: point.label,
        values: { expected: point.expected, actual: point.actual }
      })) : [],
      series: [
        { key: "expected", label: "\u9884\u671F", className: "lifeos-cost-trend-line is-expected", pointClassName: "lifeos-cost-trend-point is-expected", radius: 4 },
        { key: "actual", label: "\u5B9E\u9645", className: "lifeos-cost-trend-line is-actual", pointClassName: "lifeos-cost-trend-point is-actual", radius: 4 }
      ],
      valueLabel: formatMoney8,
      emptyTitle: "\u6682\u65E0\u8D8B\u52BF\u6570\u636E",
      emptyDetail: "\u5F53\u524D LIFE \u6761\u76EE\u7F3A\u5C11\u53EF\u8BA1\u7B97\u7684\u5F00\u59CB\u65E5\u671F\u3001\u91D1\u989D\u6216\u670D\u5F79\u5929\u6570\u3002",
      pointLabel: (point, series) => `${point.label ?? point.key} ${series.label} ${formatMoney8(point.values[series.key] ?? 0)}/\u5929`,
      renderControls: (body) => {
        ViewKit8.renderSegmentedControl(body.createDiv(), {
          value: mode,
          ariaLabel: "\u751F\u6D3B\u6210\u672C\u8D8B\u52BF\u5468\u671F",
          options: [
            { key: "week", label: "\u5468" },
            { key: "month", label: "\u6708" },
            { key: "year", label: "\u5E74" }
          ],
          onChange: (next) => {
            mode = next;
            render();
          }
        });
        const legend = body.createDiv({ cls: "lifeos-cost-trend-legend" });
        legend.createDiv({ cls: "lifeos-cost-trend-legend-item is-expected", text: "\u9884\u671F" });
        legend.createDiv({ cls: "lifeos-cost-trend-legend-item is-actual", text: "\u5B9E\u9645" });
      }
    });
  };
  render();
}
function buildLivingCostTrend(items, mode) {
  const today = startOfLocalDay8(/* @__PURE__ */ new Date());
  const trendItems = items.map(normalizeLivingCostTrendItem).filter((item) => !!item);
  const ranges = [];
  if (mode === "week") {
    for (let index = 11; index >= 0; index -= 1) {
      const end = addDays9(today, -index * 7);
      const start = addDays9(end, -6);
      ranges.push({ label: `${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`, start, end });
    }
  } else {
    const months = mode === "month" ? 6 : 12;
    for (let index = months - 1; index >= 0; index -= 1) {
      const cursor = new Date(today);
      cursor.setMonth(today.getMonth() - index);
      const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const end = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
      ranges.push({ label: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`, start, end });
    }
  }
  return ranges.map((range) => ({
    label: range.label,
    expected: trendItems.reduce((total, item) => total + livingCostPeriodAverage(item, range.start, range.end, false, today), 0),
    actual: trendItems.reduce((total, item) => total + livingCostPeriodAverage(item, range.start, range.end, true, today), 0)
  }));
}
function normalizeLivingCostTrendItem(item) {
  const startMs = Number(item.occurredAt ?? 0);
  const start = Number.isFinite(startMs) && startMs > 0 ? startOfLocalDay8(new Date(startMs)) : null;
  const cost = Number(item.cost ?? Math.abs(Number(item.amount ?? 0)));
  const days = Number(item.days ?? 0);
  if (!start || !Number.isFinite(cost) || cost <= 0 || !Number.isFinite(days) || days <= 0) return null;
  const rawActualDays = item.actualDays === null || item.actualDays === void 0 ? null : Number(item.actualDays);
  const actualDays = Number.isFinite(rawActualDays) && rawActualDays !== null && rawActualDays > 0 ? rawActualDays : null;
  const declaredRetiredDate = typeof item.retiredDate === "string" && item.retiredDate ? parseDayKey8(item.retiredDate) : null;
  return {
    start,
    cost,
    days,
    actualDays,
    retiredDate: declaredRetiredDate ?? (actualDays ? addDays9(start, actualDays) : null)
  };
}
function livingCostPeriodAverage(item, periodStart, periodEnd, useActual, today) {
  const activeStart = addDays9(item.start, 1);
  const hasRetirementPlan = item.actualDays !== null || !!item.retiredDate;
  const activeEnd = hasRetirementPlan ? item.retiredDate ?? addDays9(item.start, item.actualDays ?? item.days) : today;
  const expectedRate = item.cost / item.days;
  let rate = expectedRate;
  if (useActual) {
    if (hasRetirementPlan) {
      rate = item.actualDays && item.actualDays > 0 ? item.cost / item.actualDays : 0;
    } else {
      const reference = periodEnd < today ? periodEnd : today;
      const elapsedAtEnd = Math.max(0, Math.floor((startOfLocalDay8(reference).getTime() - item.start.getTime()) / 864e5));
      rate = elapsedAtEnd > item.days && elapsedAtEnd > 0 ? item.cost / elapsedAtEnd : expectedRate;
    }
  }
  const overlapStart = Math.max(activeStart.getTime(), startOfLocalDay8(periodStart).getTime());
  const overlapEnd = Math.min(startOfLocalDay8(activeEnd).getTime(), startOfLocalDay8(periodEnd).getTime());
  const overlapDays = Math.max(0, Math.floor((overlapEnd - overlapStart) / 864e5) + 1);
  if (overlapDays <= 0) return 0;
  const periodDays = Math.max(1, Math.floor((startOfLocalDay8(periodEnd).getTime() - startOfLocalDay8(periodStart).getTime()) / 864e5) + 1);
  return overlapDays / periodDays * rate;
}
function renderLivingCostDetailSection(container, context, items) {
  const normalized = items.map(livingCostToViewItem9);
  const allTags = [...new Set(normalized.flatMap((item) => item.tags))].filter(Boolean).sort((left, right) => left.localeCompare(right, "zh-CN")).slice(0, 8);
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const statusHost = shell.createDiv({ cls: "lifeos-living-status-switch" });
  const segmentHost = shell.createDiv();
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  let status = "active";
  let tag = "all";
  let filterVisible = normalized;
  const statusMatches = (item) => {
    if (status === "active") return !!item.isActive;
    if (status === "retired") return !!item.isRetired;
    if (status === "pending") return !item.isActive && !item.isRetired;
    return true;
  };
  const tagMatches = (item) => tag === "all" || item.tags.includes(tag);
  const renderStatusSegments = () => {
    ViewKit8.renderSegmentedControl(statusHost, {
      value: status,
      ariaLabel: "\u751F\u6D3B\u6210\u672C\u751F\u547D\u5468\u671F\u7B5B\u9009",
      options: [
        { key: "all", label: "\u5168\u90E8", count: filterVisible.length },
        { key: "active", label: "\u5728\u5F79", count: filterVisible.filter((item) => item.isActive).length },
        { key: "retired", label: "\u5DF2\u9000\u5F79", count: filterVisible.filter((item) => item.isRetired).length },
        { key: "pending", label: "\u672A\u5F00\u59CB", count: filterVisible.filter((item) => !item.isActive && !item.isRetired).length }
      ],
      onChange: (next) => {
        status = next;
        renderStatusSegments();
        renderSegments();
        renderBody();
      }
    });
  };
  const renderSegments = () => {
    const statusVisible = filterVisible.filter(statusMatches);
    ViewKit8.renderSegmentedControl(segmentHost, {
      value: tag,
      ariaLabel: "\u751F\u6D3B\u6210\u672C\u6807\u7B7E\u7B5B\u9009",
      options: [
        { key: "all", label: "\u5168\u90E8\u6807\u7B7E", count: statusVisible.length },
        ...allTags.map((tagName) => ({
          key: tagName,
          label: tagName,
          count: statusVisible.filter((item) => item.tags.includes(tagName)).length
        }))
      ],
      onChange: (next) => {
        tag = next;
        renderSegments();
        renderBody();
      }
    });
  };
  const renderBody = () => {
    body.empty();
    const visible = filterVisible.filter(statusMatches).filter(tagMatches);
    const active = visible.filter((item) => item.isActive).length;
    const retired = visible.filter((item) => item.isRetired).length;
    const totalTodayCost = visible.reduce((sum18, item) => sum18 + Number(item.todayCost ?? 0), 0);
    LifeOSUICore8.renderBoundedList(body, {
      title: "\u6210\u672C\u9879\u76EE\u660E\u7EC6",
      items: visible,
      detail: `${active} \u9879\u5728\u5F79 \xB7 ${retired} \u9879\u9000\u5F79 \xB7 ${formatMoney8(totalTodayCost)}/\u5929`,
      listClass: "lifeos-cost-list",
      pageSize: 20,
      emptyTitle: "\u6682\u65E0\u751F\u6D3B\u6210\u672C",
      emptyDetail: "\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u4E0B\u6CA1\u6709\u5339\u914D\u7684 LIFE \u6210\u672C\u6761\u76EE\u3002",
      renderItem: (list, item) => renderLivingCostRow(context, list, item)
    });
  };
  renderStatusSegments();
  renderSegments();
  ViewKit8.renderFilterBar(filterHost, normalized, (visible) => {
    filterVisible = visible;
    renderStatusSegments();
    renderSegments();
    renderBody();
  }, {}, {
    placeholder: "\u7B5B\u9009\u6210\u672C\u3001\u6765\u6E90\u6216\u6807\u7B7E",
    storageKey: "living-cost:details",
    dateRange: true,
    emitInitial: true,
    facetPolicy: { links: false, tags: { maxVisible: 6, excludePathLike: true } },
    sortFields: [
      { key: "todayCost", label: "\u6309\u65E5\u5747", numeric: true, absolute: true, direction: "desc" },
      { key: "cost", label: "\u6309\u603B\u4EF7", numeric: true, absolute: true, direction: "desc" },
      { key: "occurredAt", label: "\u6309\u5F00\u59CB", numeric: true, direction: "desc" },
      { key: "progress", label: "\u6309\u8FDB\u5EA6", numeric: true, direction: "desc" }
    ]
  });
}
function renderLivingCostRow(context, container, item) {
  const row = container.createDiv({ cls: "lifeos-cost-row" });
  const sourcePath = String(item.sourcePath ?? "");
  if (sourcePath) {
    ViewKit8.bindSourceOpen(context.app, row, {
      sourcePath,
      line: typeof item.line === "number" ? item.line : void 0
    });
  }
  const main = row.createDiv({ cls: "lifeos-cost-main" });
  main.createDiv({ cls: "lifeos-cost-title", text: String(item.name ?? "\u672A\u547D\u540D\u751F\u6D3B\u6210\u672C") });
  const elapsed = Number(item.elapsed ?? 0);
  const baseDays = Number(item.progressBaseDays ?? item.days ?? 0);
  const remaining = Number(item.remaining ?? 0);
  main.createDiv({
    cls: "lifeos-cost-meta",
    text: `${elapsed}/${baseDays} \u5929 \xB7 \u5269\u4F59 ${Math.max(0, Math.ceil(remaining))} \u5929`
  });
  const progressTrack = main.createDiv({ cls: "lifeos-cost-progress" });
  progressTrack.createDiv({
    cls: "lifeos-cost-progress-bar",
    attr: { style: `width:${Math.max(4, Math.min(100, Number(item.progress ?? 0) * 100)).toFixed(1)}%` }
  });
  const side = row.createDiv({ cls: "lifeos-cost-side" });
  side.createDiv({ cls: "lifeos-cost-daily", text: `${formatMoney8(item.todayCost ?? item.actualDailyCost ?? item.dailyCost ?? 0)}/\u5929` });
  if (sourcePath) {
    ViewKit8.renderSourceRef(context.app, side, {
      sourcePath,
      line: typeof item.line === "number" ? item.line : void 0,
      occurredAt: typeof item.occurredAt === "number" ? item.occurredAt : void 0
    });
  }
}
function livingCostStatusClassName(label) {
  if (label === "\u5728\u5F79") return "is-active";
  if (label === "\u5DF2\u9000\u5F79") return "is-paused";
  return "is-muted";
}

// src/view/views/object-profile.ts
var {
  ViewKit: ViewKit9,
  LifeOSUICore: LifeOSUICore9,
  formatMoney: formatMoney9,
  formatSignedNumber: formatSignedNumber10,
  formatTimestamp: formatTimestamp10,
  atomsToViewItems: atomsToViewItems9,
  financeCategoryToViewItem: financeCategoryToViewItem10,
  financeDailyToViewItem: financeDailyToViewItem10,
  livingCostToViewItem: livingCostToViewItem10,
  objectToViewItem: objectToViewItem9,
  activityFilterAtoms: activityFilterAtoms9,
  averageNonZero: averageNonZero9,
  addDays: addDays10,
  compactSubtitle: compactSubtitle9,
  currentFilePath: currentFilePath9,
  dateToTime: dateToTime9,
  dayKey: dayKey9,
  exportFileName: exportFileName9,
  formatBirthday: formatBirthday9,
  formatConfigValue: formatConfigValue9,
  formatShortDate: formatShortDate9,
  groupActivityByDay: groupActivityByDay9,
  isDebugEnabled: isDebugEnabled9,
  objectSummaryFilterItem: objectSummaryFilterItem9,
  objectSummarySortFields: objectSummarySortFields9,
  objectTypeLabel: objectTypeLabel10,
  parseDayKey: parseDayKey9,
  pathBaseName: pathBaseName9,
  rankRows: rankRows9,
  renderBarChartModule: renderBarChartModule9,
  renderConfigModule: renderConfigModule9,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested9,
  renderDistributionRows: renderDistributionRows9,
  renderFilterableAggregate: renderFilterableAggregate9,
  renderFilterableTimelineSection: renderFilterableTimelineSection9,
  renderFilterableTransactionSection: renderFilterableTransactionSection9,
  renderObjectIdentityModule: renderObjectIdentityModule9,
  renderProfileActivitySections: renderProfileActivitySections9,
  renderRankModule: renderRankModule9,
  renderTimelineModule: renderTimelineModule9,
  renderTransactionModule: renderTransactionModule9,
  selectorFromParams: selectorFromParams9,
  startOfLocalDay: startOfLocalDay9,
  sum: sum9,
  renderProjectRankLists: renderProjectRankLists9
} = shared_exports;
function registerObjectProfileView(registry) {
  registry.register("object-profile", async (container, context, params) => {
    const dataset = await context.consumers.object.profile(selectorFromParams9(params, currentFilePath9(context)));
    const profile = dataset.items[0];
    if (!profile.object && !(profile.timeline ?? []).length) {
      ViewKit9.renderEmptyState(container, "\u672A\u5339\u914D\u5230\u5BF9\u8C61", "\u8BF7\u5728\u5BF9\u8C61\u9875\u4F7F\u7528\u8BE5\u89C6\u56FE\uFF0C\u6216\u5728 lifeos-view \u4E2D\u663E\u5F0F\u63D0\u4F9B path/name\u3002");
      return;
    }
    ViewKit9.renderMetricCards(container, {
      \u7C7B\u578B: objectTypeLabel10(profile.object?.objectType),
      \u539F\u5B50: dataset.metrics?.atoms ?? profile.timeline?.length ?? 0,
      \u4E8B\u4EF6: profile.events?.length ?? 0,
      \u4EA4\u6613: profile.transactions?.length ?? 0,
      \u603B\u65F6\u957F: formatSignedNumber10(dataset.metrics?.totalTime ?? 0),
      \u51C0\u989D: formatMoney9(dataset.metrics?.net ?? 0)
    });
    renderObjectIdentityModule9(container, context, profile, "\u5BF9\u8C61\u753B\u50CF");
    renderConfigModule9(container, profile, "\u5BF9\u8C61\u5C5E\u6027");
    renderProfileActivitySections9(container, context, profile, {
      kind: "object-profile",
      title: "\u5BF9\u8C61\u6D3B\u52A8",
      emptyTitle: "\u6682\u65E0\u5BF9\u8C61\u6D3B\u52A8",
      filterPlaceholder: "\u7B5B\u9009\u5BF9\u8C61\u4E8B\u4EF6\u6216\u4EA4\u6613"
    });
    renderDebugPanelIfRequested9(container, params, dataset, "ObjectProfile Debug");
  });
}

// src/view/views/person-compass.ts
var {
  ViewKit: ViewKit10,
  LifeOSUICore: LifeOSUICore10,
  formatMoney: formatMoney10,
  formatSignedNumber: formatSignedNumber11,
  formatTimestamp: formatTimestamp11,
  atomsToViewItems: atomsToViewItems10,
  financeCategoryToViewItem: financeCategoryToViewItem11,
  financeDailyToViewItem: financeDailyToViewItem11,
  livingCostToViewItem: livingCostToViewItem11,
  objectToViewItem: objectToViewItem10,
  activityFilterAtoms: activityFilterAtoms10,
  averageNonZero: averageNonZero10,
  addDays: addDays11,
  compactSubtitle: compactSubtitle10,
  currentFilePath: currentFilePath10,
  dateToTime: dateToTime10,
  dayKey: dayKey10,
  exportFileName: exportFileName10,
  formatBirthday: formatBirthday10,
  formatConfigValue: formatConfigValue10,
  formatShortDate: formatShortDate10,
  groupActivityByDay: groupActivityByDay10,
  isDebugEnabled: isDebugEnabled10,
  objectSummaryFilterItem: objectSummaryFilterItem10,
  objectSummarySortFields: objectSummarySortFields10,
  objectTypeLabel: objectTypeLabel11,
  parseDayKey: parseDayKey10,
  pathBaseName: pathBaseName10,
  rankRows: rankRows10,
  renderBarChartModule: renderBarChartModule10,
  renderConfigModule: renderConfigModule10,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested10,
  renderDistributionRows: renderDistributionRows10,
  renderFilterableAggregate: renderFilterableAggregate10,
  renderFilterableTimelineSection: renderFilterableTimelineSection10,
  renderFilterableTransactionSection: renderFilterableTransactionSection10,
  renderObjectIdentityModule: renderObjectIdentityModule10,
  renderProfileActivitySections: renderProfileActivitySections10,
  renderRankModule: renderRankModule10,
  renderTimelineModule: renderTimelineModule10,
  renderTransactionModule: renderTransactionModule10,
  selectorFromParams: selectorFromParams10,
  startOfLocalDay: startOfLocalDay10,
  sum: sum10,
  renderProjectRankLists: renderProjectRankLists10
} = shared_exports;
function registerPersonCompassView(registry) {
  registry.register("person-compass", async (container, context) => {
    const dataset = await context.consumers.person.collection();
    const items = dataset.items;
    ViewKit10.renderMetricCards(container, {
      \u4EBA\u7269\u6570: items.length,
      \u4E92\u52A8\u539F\u5B50: sum10(items, "atomCount"),
      \u603B\u65F6\u957F: formatSignedNumber11(sum10(items, "totalTime"))
    });
    renderBirthdayRadar(container, context, items);
    renderPersonRankLists(container, context, items);
    const rosterItems = items.map(objectSummaryFilterItem10);
    LifeOSUICore10.renderRoster(container, {
      title: "\u4EBA\u7269\u8BE6\u60C5",
      items: rosterItems,
      columns: personRosterColumns(),
      mobileCard: {
        title: (item) => String(item.name ?? "\u672A\u547D\u540D\u4EBA\u7269"),
        subtitle: (item) => personRosterSubtitle(item),
        stats: [
          { label: "\u4E92\u52A8", value: (item) => String(item.atomCount ?? 0) },
          { label: "\u65F6\u957F", value: (item) => formatSignedNumber11(item.totalTime) },
          { label: "\u60C5\u611F", value: (item) => formatSignedNumber11(item.averageEmotion) },
          { label: "\u6700\u8FD1", value: (item) => formatTimestamp11(item.lastActivityAt) }
        ]
      },
      filters: { links: false, tags: { maxVisible: 8, excludePathLike: true } },
      sort: objectSummarySortFields10(),
      pageSize: 20,
      storageKey: "person-compass",
      placeholder: "\u7B5B\u9009\u4EBA\u7269\u6216\u4E1A\u52A1\u6807\u7B7E"
    });
  });
}
function renderPersonRankLists(container, context, items) {
  const grid = container.createDiv({ cls: "lifeos-rank-grid" });
  renderRankModule10(grid, context, "\u4E92\u52A8\u65F6\u957F\u6392\u884C", rankRows10(items, "totalTime", {
    valueAsTime: true,
    meta: (item) => `${Number(item.atomCount ?? 0)} \u6761\u4E92\u52A8`
  }));
  renderRankModule10(grid, context, "\u60C5\u7EEA\u6392\u884C", rankRows10(items, "averageEmotion", {
    absolute: true,
    meta: (item) => `\u6700\u8FD1 ${formatTimestamp11(item.lastActivityAt)}`
  }));
}
function personRosterColumns() {
  return [
    { key: "name", label: "\u4EBA\u7269" },
    { key: "atomCount", label: "\u4E92\u52A8" },
    { key: "totalTime", label: "\u65F6\u957F", format: formatSignedNumber11, numeric: true },
    { key: "averageEmotion", label: "\u60C5\u611F", format: formatSignedNumber11, numeric: true },
    { key: "lastActivityAt", label: "\u6700\u8FD1", format: formatTimestamp11 },
    { key: "birthday", label: "\u751F\u65E5", format: formatBirthday10 }
  ];
}
function personRosterSubtitle(item) {
  const birthday = formatBirthday10(item.birthday);
  if (birthday !== "\u672A\u8BBE\u7F6E") return `\u751F\u65E5 ${birthday}`;
  const interactionCount = Number(item.atomCount ?? 0);
  return interactionCount > 0 ? `${interactionCount} \u6B21\u4E92\u52A8` : String(item.objectType ?? "person");
}
function renderBirthdayRadar(container, context, items, limit = 30) {
  const upcoming = items.map((item) => {
    const birthday = item.birthday && typeof item.birthday === "object" ? item.birthday : null;
    const days = Number(birthday?.days);
    return birthday && !birthday.error && Number.isFinite(days) ? { item, birthday, days } : null;
  }).filter((entry) => !!entry).sort((left, right) => left.days - right.days);
  const top = upcoming.slice(0, Math.max(1, limit));
  const body = ViewKit10.renderModuleShell(container, {
    title: "\u751F\u65E5\u96F7\u8FBE",
    count: top.length,
    detail: upcoming.length ? `Top ${top.length}/${upcoming.length}` : "\u8FD1\u671F\u751F\u65E5"
  });
  if (!upcoming.length) {
    ViewKit10.renderEmptyState(body, "\u8FD1\u671F\u6CA1\u6709\u751F\u65E5\u8BB0\u5F55", "\u4EBA\u7269\u5BF9\u8C61\u7F3A\u5C11\u751F\u65E5\u5B57\u6BB5\uFF0C\u6216\u751F\u65E5\u683C\u5F0F\u6682\u4E0D\u53EF\u8BC6\u522B\u3002");
    return;
  }
  const list = body.createDiv({ cls: "lifeos-birthday-list" });
  for (const entry of top) {
    const { item, birthday, days } = entry;
    const urgency = birthdayUrgency(days);
    const targetDate = String(birthday.targetDate ?? "");
    const original = String(birthday.original ?? "");
    const targetLabel = targetDate.match(/\d{4}-\d{2}-\d{2}/) ? targetDate.slice(5) : targetDate;
    const progress = Math.max(0, Math.min(100, (90 - days) / 90 * 100));
    const card = list.createDiv({ cls: `lifeos-birthday-card is-${urgency}` });
    card.createDiv({ cls: "lifeos-birthday-countdown", text: days <= 0 ? "\u4ECA\u5929" : `D-${days}` });
    const main = card.createDiv({ cls: "lifeos-birthday-main" });
    const title = main.createDiv({ cls: "lifeos-birthday-title" });
    const sourcePath = String(item.sourcePath ?? "");
    const link = title.createEl("a", {
      cls: "internal-link lifeos-birthday-name",
      text: String(item.name ?? (sourcePath || "\u672A\u547D\u540D\u4EBA\u7269")),
      attr: { "data-href": sourcePath, href: sourcePath }
    });
    link.addEventListener("click", () => {
      if (sourcePath) void context.app.workspace.openLinkText(sourcePath, sourcePath, false);
    });
    if (birthday.isLunar) title.createDiv({ cls: "lifeos-birthday-badge", text: "\u519C" });
    main.createDiv({
      cls: "lifeos-birthday-meta",
      text: birthday.isLunar ? `\u519C\u5386 ${original} -> ${targetLabel} \xB7 \u8FD8\u6709 ${days} \u5929` : `${original || targetLabel} \xB7 \u8FD8\u6709 ${days} \u5929`
    });
    const progressTrack = main.createDiv({ cls: "lifeos-birthday-progress" });
    progressTrack.createDiv({
      cls: "lifeos-birthday-progress-bar",
      attr: { style: `width:${progress.toFixed(1)}%` }
    });
  }
}
function birthdayUrgency(days) {
  if (days <= 3) return "critical";
  if (days <= 7) return "urgent";
  if (days <= 30) return "soon";
  if (days <= 90) return "normal";
  return "distant";
}

// src/view/views/person-profile.ts
var {
  ViewKit: ViewKit11,
  LifeOSUICore: LifeOSUICore11,
  formatMoney: formatMoney11,
  formatSignedNumber: formatSignedNumber12,
  formatTimestamp: formatTimestamp12,
  atomsToViewItems: atomsToViewItems11,
  financeCategoryToViewItem: financeCategoryToViewItem12,
  financeDailyToViewItem: financeDailyToViewItem12,
  livingCostToViewItem: livingCostToViewItem12,
  objectToViewItem: objectToViewItem11,
  activityFilterAtoms: activityFilterAtoms11,
  averageNonZero: averageNonZero11,
  addDays: addDays12,
  compactSubtitle: compactSubtitle11,
  currentFilePath: currentFilePath11,
  dateToTime: dateToTime11,
  dayKey: dayKey11,
  exportFileName: exportFileName11,
  formatBirthday: formatBirthday11,
  formatConfigValue: formatConfigValue11,
  formatShortDate: formatShortDate11,
  groupActivityByDay: groupActivityByDay11,
  isDebugEnabled: isDebugEnabled11,
  objectSummaryFilterItem: objectSummaryFilterItem11,
  objectSummarySortFields: objectSummarySortFields11,
  objectTypeLabel: objectTypeLabel12,
  parseDayKey: parseDayKey11,
  pathBaseName: pathBaseName11,
  rankRows: rankRows11,
  renderBarChartModule: renderBarChartModule11,
  renderConfigModule: renderConfigModule11,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested11,
  renderDistributionRows: renderDistributionRows11,
  renderFilterableAggregate: renderFilterableAggregate11,
  renderFilterableTimelineSection: renderFilterableTimelineSection11,
  renderFilterableTransactionSection: renderFilterableTransactionSection11,
  renderObjectIdentityModule: renderObjectIdentityModule11,
  renderProfileActivitySections: renderProfileActivitySections11,
  renderRankModule: renderRankModule11,
  renderTimelineModule: renderTimelineModule11,
  renderTransactionModule: renderTransactionModule11,
  selectorFromParams: selectorFromParams11,
  startOfLocalDay: startOfLocalDay11,
  sum: sum11,
  renderProjectRankLists: renderProjectRankLists11
} = shared_exports;
function registerPersonProfileView(registry) {
  registry.register("person-profile", async (container, context, params) => {
    const dataset = await context.consumers.person.profile(selectorFromParams11(params, currentFilePath11(context)));
    const profile = dataset.items[0];
    if (!profile.object && !(profile.timeline ?? []).length) {
      ViewKit11.renderEmptyState(container, "\u672A\u5339\u914D\u5230\u4EBA\u7269\u5BF9\u8C61", "\u8BF7\u5728\u4EBA\u7269\u5BF9\u8C61\u9875\u4F7F\u7528\u8BE5\u89C6\u56FE\uFF0C\u6216\u5728 lifeos-view \u4E2D\u663E\u5F0F\u63D0\u4F9B path/name\u3002");
      return;
    }
    ViewKit11.renderMetricCards(container, {
      \u4E8B\u4EF6: profile.events?.length ?? 0,
      \u4EA4\u6613: profile.transactions?.length ?? 0,
      \u603B\u65F6\u957F: formatSignedNumber12(dataset.metrics?.totalTime ?? 0),
      \u60C5\u611F\u5747\u503C: formatSignedNumber12(dataset.metrics?.averageEmotion ?? 0),
      \u751F\u65E5\u5012\u6570: formatBirthday11(profile.birthday)
    });
    renderProfileActivitySections11(container, context, profile, {
      kind: "person-profile",
      title: "\u5F80\u6765\u6D3B\u52A8",
      emptyTitle: "\u6682\u65E0\u5F80\u6765\u8BB0\u5F55",
      filterPlaceholder: "\u7B5B\u9009\u4EBA\u7269\u4E8B\u4EF6\u6216\u4EA4\u6613"
    });
    renderDebugPanelIfRequested11(container, params, dataset, "PersonProfile Debug");
  });
}

// src/view/views/project-compass.ts
var {
  ViewKit: ViewKit12,
  LifeOSUICore: LifeOSUICore12,
  formatMoney: formatMoney12,
  formatSignedNumber: formatSignedNumber13,
  formatTimestamp: formatTimestamp13,
  atomsToViewItems: atomsToViewItems12,
  financeCategoryToViewItem: financeCategoryToViewItem13,
  financeDailyToViewItem: financeDailyToViewItem13,
  livingCostToViewItem: livingCostToViewItem13,
  objectToViewItem: objectToViewItem12,
  activityFilterAtoms: activityFilterAtoms12,
  averageNonZero: averageNonZero12,
  addDays: addDays13,
  compactSubtitle: compactSubtitle12,
  currentFilePath: currentFilePath12,
  dateToTime: dateToTime12,
  dayKey: dayKey12,
  exportFileName: exportFileName12,
  formatBirthday: formatBirthday12,
  formatConfigValue: formatConfigValue12,
  formatShortDate: formatShortDate12,
  groupActivityByDay: groupActivityByDay12,
  isDebugEnabled: isDebugEnabled12,
  objectSummaryFilterItem: objectSummaryFilterItem12,
  objectSummarySortFields: objectSummarySortFields12,
  objectTypeLabel: objectTypeLabel13,
  parseDayKey: parseDayKey12,
  pathBaseName: pathBaseName12,
  rankRows: rankRows12,
  renderBarChartModule: renderBarChartModule12,
  renderConfigModule: renderConfigModule12,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested12,
  renderFilterableAggregate: renderFilterableAggregate12,
  renderFilterableTimelineSection: renderFilterableTimelineSection12,
  renderFilterableTransactionSection: renderFilterableTransactionSection12,
  renderObjectIdentityModule: renderObjectIdentityModule12,
  renderProfileActivitySections: renderProfileActivitySections12,
  renderRankModule: renderRankModule12,
  renderTimelineModule: renderTimelineModule12,
  renderTransactionModule: renderTransactionModule12,
  selectorFromParams: selectorFromParams12,
  startOfLocalDay: startOfLocalDay12,
  sum: sum12,
  renderProjectRankLists: renderProjectRankLists12
} = shared_exports;
function registerProjectCompassView(registry) {
  registry.register("project-compass", async (container, context) => {
    const dataset = await context.consumers.project.collection();
    const items = dataset.items;
    ViewKit12.renderMetricCards(container, {
      \u9879\u76EE\u6570: items.length,
      \u5173\u8054\u539F\u5B50: sum12(items, "atomCount"),
      \u9879\u76EE\u6536\u652F: formatMoney12(sum12(items, "totalAmount"))
    });
    renderProjectDistributions(container, items);
    renderProjectRankLists12(container, context, items);
    const rosterItems = items.map(objectSummaryFilterItem12);
    LifeOSUICore12.renderRoster(container, {
      title: "\u9879\u76EE\u8BE6\u60C5",
      items: rosterItems,
      columns: projectRosterColumns(),
      mobileCard: {
        title: (item) => String(item.name ?? "\u672A\u547D\u540D\u9879\u76EE"),
        subtitle: (item) => projectRosterSubtitle(item),
        stats: [
          { label: "\u72B6\u6001", value: (item) => String(item.status ?? "\u672A\u8BBE\u7F6E") },
          { label: "\u8FDB\u5EA6", value: (item) => formatProjectProgress(item.progress) },
          { label: "\u5173\u8054\u539F\u5B50", value: (item) => String(item.atomCount ?? 0) },
          { label: "\u6536\u652F", value: (item) => formatMoney12(item.totalAmount) }
        ]
      },
      filters: { links: false, tags: { maxVisible: 8, excludePathLike: true } },
      sort: objectSummarySortFields12(),
      pageSize: 20,
      storageKey: "project-compass",
      placeholder: "\u7B5B\u9009\u9879\u76EE\u3001\u72B6\u6001\u6216\u4E1A\u52A1\u6807\u7B7E"
    });
  });
}
function renderProjectDistributions(container, items) {
  const grid = container.createDiv({ cls: "lifeos-distribution-grid" });
  renderStatusDistribution(grid, items);
  renderProgressDistribution(grid, items);
}
function renderStatusDistribution(container, items) {
  const body = ViewKit12.renderModuleShell(container, {
    title: "\u72B6\u6001\u5206\u5E03",
    count: items.length,
    detail: "\u6309\u9879\u76EE\u72B6\u6001\u6C47\u603B"
  });
  const counts = /* @__PURE__ */ new Map();
  for (const item of items) {
    const status = String(item.status ?? "\u672A\u8BBE\u7F6E").trim() || "\u672A\u8BBE\u7F6E";
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  renderDistributionRows12(body, [...counts.entries()].sort((left, right) => right[1] - left[1]), items.length, statusClassName);
}
function renderProgressDistribution(container, items) {
  const body = ViewKit12.renderModuleShell(container, {
    title: "\u8FDB\u5EA6\u5206\u5E03",
    count: items.length,
    detail: "\u6309\u9879\u76EE\u8FDB\u5EA6\u5206\u6BB5"
  });
  const buckets = /* @__PURE__ */ new Map([
    ["100%+", 0],
    ["80-99%", 0],
    ["50-79%", 0],
    ["1-49%", 0],
    ["\u672A\u8BBE\u7F6E", 0]
  ]);
  for (const item of items) {
    const progress = projectProgressValue(item.progress);
    const bucket = progress === null ? "\u672A\u8BBE\u7F6E" : progress >= 100 ? "100%+" : progress >= 80 ? "80-99%" : progress >= 50 ? "50-79%" : progress > 0 ? "1-49%" : "\u672A\u8BBE\u7F6E";
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
  }
  renderDistributionRows12(body, [...buckets.entries()].filter(([, count]) => count > 0), items.length, progressClassName);
}
function renderDistributionRows12(container, entries, total, className) {
  if (!entries.length) {
    ViewKit12.renderEmptyState(container, "\u6682\u65E0\u5206\u5E03\u6570\u636E", "\u5F53\u524D\u96C6\u5408\u8FD8\u6CA1\u6709\u53EF\u7EDF\u8BA1\u7684\u72B6\u6001\u6216\u8FDB\u5EA6\u3002");
    return;
  }
  const list = container.createDiv({ cls: "lifeos-distribution-list" });
  for (const [label, count] of entries) {
    const percent = total > 0 ? count / total * 100 : 0;
    const row = list.createDiv({ cls: `lifeos-distribution-row ${className(label)}` });
    row.createDiv({ cls: "lifeos-distribution-label", text: label });
    row.createDiv({ cls: "lifeos-distribution-count", text: `${count} \xB7 ${percent.toFixed(0)}%` });
    const track = row.createDiv({ cls: "lifeos-distribution-track" });
    track.createDiv({
      cls: "lifeos-distribution-bar",
      attr: { style: `width:${Math.max(4, percent).toFixed(1)}%` }
    });
  }
}
function statusClassName(status) {
  if (/完成|done/i.test(status)) return "is-done";
  if (/搁置|暂停|归档|paused/i.test(status)) return "is-paused";
  if (/规划|计划|planned/i.test(status)) return "is-planned";
  return "is-active";
}
function progressClassName(label) {
  if (label === "100%+") return "is-done";
  if (label === "80-99%") return "is-warning";
  if (label === "\u672A\u8BBE\u7F6E") return "is-muted";
  return "is-active";
}
function formatProjectProgress(value) {
  const progress = projectProgressValue(value);
  return progress === null ? "\u672A\u8BBE\u7F6E" : `${formatSignedNumber13(progress)}%`;
}
function projectProgressValue(value) {
  if (value === null || value === void 0 || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function projectRosterColumns() {
  return [
    { key: "name", label: "\u9879\u76EE" },
    { key: "status", label: "\u72B6\u6001" },
    { key: "progress", label: "\u8FDB\u5EA6", format: formatProjectProgress },
    { key: "atomCount", label: "\u5173\u8054\u539F\u5B50" },
    { key: "eventCount", label: "\u4E8B\u4EF6" },
    { key: "transactionCount", label: "\u4EA4\u6613" },
    { key: "totalAmount", label: "\u6536\u652F", format: formatMoney12, numeric: true },
    { key: "lastActivityAt", label: "\u6700\u8FD1\u6D3B\u52A8", format: formatTimestamp13 }
  ];
}
function projectRosterSubtitle(item) {
  const status = String(item.status ?? "").trim();
  const progress = formatProjectProgress(item.progress);
  return compactSubtitle12([status || "\u672A\u8BBE\u7F6E\u72B6\u6001", progress]);
}

// src/view/views/project-profile.ts
var {
  ViewKit: ViewKit13,
  LifeOSUICore: LifeOSUICore13,
  formatMoney: formatMoney13,
  formatSignedNumber: formatSignedNumber14,
  formatTimestamp: formatTimestamp14,
  atomsToViewItems: atomsToViewItems13,
  financeCategoryToViewItem: financeCategoryToViewItem14,
  financeDailyToViewItem: financeDailyToViewItem14,
  livingCostToViewItem: livingCostToViewItem14,
  objectToViewItem: objectToViewItem13,
  activityFilterAtoms: activityFilterAtoms13,
  averageNonZero: averageNonZero13,
  addDays: addDays14,
  compactSubtitle: compactSubtitle13,
  currentFilePath: currentFilePath13,
  dateToTime: dateToTime13,
  dayKey: dayKey13,
  exportFileName: exportFileName13,
  formatBirthday: formatBirthday13,
  formatConfigValue: formatConfigValue13,
  formatShortDate: formatShortDate13,
  groupActivityByDay: groupActivityByDay13,
  isDebugEnabled: isDebugEnabled13,
  objectSummaryFilterItem: objectSummaryFilterItem13,
  objectSummarySortFields: objectSummarySortFields13,
  objectTypeLabel: objectTypeLabel14,
  parseDayKey: parseDayKey13,
  pathBaseName: pathBaseName13,
  rankRows: rankRows13,
  renderBarChartModule: renderBarChartModule13,
  renderConfigModule: renderConfigModule13,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested13,
  renderDistributionRows: renderDistributionRows13,
  renderFilterableAggregate: renderFilterableAggregate13,
  renderFilterableTimelineSection: renderFilterableTimelineSection13,
  renderFilterableTransactionSection: renderFilterableTransactionSection13,
  renderObjectIdentityModule: renderObjectIdentityModule13,
  renderProfileActivitySections: renderProfileActivitySections13,
  renderRankModule: renderRankModule13,
  renderTimelineModule: renderTimelineModule13,
  renderTransactionModule: renderTransactionModule13,
  selectorFromParams: selectorFromParams13,
  startOfLocalDay: startOfLocalDay13,
  sum: sum13,
  renderProjectRankLists: renderProjectRankLists13
} = shared_exports;
function registerProjectProfileView(registry) {
  registry.register("project-profile", async (container, context, params) => {
    const dataset = await context.consumers.project.profile(selectorFromParams13(params, currentFilePath13(context)));
    const profile = dataset.items[0];
    if (!profile.object && !(profile.timeline ?? []).length) {
      ViewKit13.renderEmptyState(container, "\u672A\u5339\u914D\u5230\u9879\u76EE\u5BF9\u8C61", "\u8BF7\u5728\u9879\u76EE\u5BF9\u8C61\u9875\u4F7F\u7528\u8BE5\u89C6\u56FE\uFF0C\u6216\u5728 lifeos-view \u4E2D\u663E\u5F0F\u63D0\u4F9B path/name\u3002");
      return;
    }
    ViewKit13.renderMetricCards(container, {
      \u4E8B\u4EF6: profile.events?.length ?? 0,
      \u4EA4\u6613: profile.transactions?.length ?? 0,
      \u603B\u65F6\u957F: formatSignedNumber14(dataset.metrics?.totalTime ?? 0),
      \u51C0\u989D: formatMoney13(dataset.metrics?.net ?? 0),
      \u72B6\u6001: String(profile.config?.status ?? profile.config?.["\u72B6\u6001"] ?? "\u672A\u8BBE\u7F6E"),
      \u9884\u7B97: formatMoney13(profile.config?.budget ?? profile.config?.["\u9884\u7B97"] ?? 0),
      \u8FDB\u5EA6: `${formatSignedNumber14(profile.config?.progress ?? profile.config?.["\u8FDB\u5EA6"] ?? 0)}%`
    });
    renderProfileActivitySections13(container, context, profile, {
      kind: "project-profile",
      title: "\u9879\u76EE\u6D3B\u52A8",
      emptyTitle: "\u6682\u65E0\u9879\u76EE\u6D3B\u52A8",
      filterPlaceholder: "\u7B5B\u9009\u9879\u76EE\u4E8B\u4EF6\u6216\u4EA4\u6613"
    });
    renderDebugPanelIfRequested13(container, params, dataset, "ProjectProfile Debug");
  });
}

// src/view/views/task-compass.ts
var {
  ViewKit: ViewKit14,
  LifeOSUICore: LifeOSUICore14,
  formatMoney: formatMoney14,
  formatSignedNumber: formatSignedNumber15,
  formatTimestamp: formatTimestamp15,
  atomsToViewItems: atomsToViewItems14,
  financeCategoryToViewItem: financeCategoryToViewItem15,
  financeDailyToViewItem: financeDailyToViewItem15,
  livingCostToViewItem: livingCostToViewItem15,
  objectToViewItem: objectToViewItem14,
  activityFilterAtoms: activityFilterAtoms14,
  averageNonZero: averageNonZero14,
  addDays: addDays15,
  compactSubtitle: compactSubtitle14,
  currentFilePath: currentFilePath14,
  dateToTime: dateToTime14,
  dayKey: dayKey14,
  exportFileName: exportFileName14,
  formatBirthday: formatBirthday14,
  formatConfigValue: formatConfigValue14,
  formatShortDate: formatShortDate14,
  groupActivityByDay: groupActivityByDay14,
  isDebugEnabled: isDebugEnabled14,
  objectSummaryFilterItem: objectSummaryFilterItem14,
  objectSummarySortFields: objectSummarySortFields14,
  objectTypeLabel: objectTypeLabel15,
  parseDayKey: parseDayKey14,
  pathBaseName: pathBaseName14,
  rankRows: rankRows14,
  renderBarChartModule: renderBarChartModule14,
  renderConfigModule: renderConfigModule14,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested14,
  renderDistributionRows: renderDistributionRows14,
  renderFilterableAggregate: renderFilterableAggregate14,
  renderFilterableTimelineSection: renderFilterableTimelineSection14,
  renderFilterableTransactionSection: renderFilterableTransactionSection14,
  renderObjectIdentityModule: renderObjectIdentityModule14,
  renderProfileActivitySections: renderProfileActivitySections14,
  renderRankModule: renderRankModule14,
  renderTimelineModule: renderTimelineModule14,
  renderTransactionModule: renderTransactionModule14,
  selectorFromParams: selectorFromParams14,
  startOfLocalDay: startOfLocalDay14,
  sum: sum14,
  renderProjectRankLists: renderProjectRankLists14
} = shared_exports;
function registerTaskCompassView(registry) {
  registry.register("task-compass", async (container, context) => {
    const dataset = await context.consumers.task.compass();
    const items = dataset.items;
    ViewKit14.renderMetricCards(container, {
      \u4EFB\u52A1\u6570: items.length,
      \u5173\u8054\u539F\u5B50: sum14(items, "atomCount"),
      \u6700\u8FD1\u6D3B\u52A8: formatTimestamp15(Math.max(0, ...items.map((item) => Number(item.lastActivityAt ?? 0))))
    });
    renderTaskRankLists(container, context, items);
    const rosterItems = items.map(objectSummaryFilterItem14);
    LifeOSUICore14.renderRoster(container, {
      title: "\u4EFB\u52A1\u8BE6\u60C5",
      items: rosterItems,
      columns: taskRosterColumns(),
      mobileCard: {
        title: (item) => String(item.name ?? "\u672A\u547D\u540D\u4EFB\u52A1"),
        subtitle: (item) => taskRosterSubtitle(item),
        stats: [
          { label: "\u5173\u8054\u539F\u5B50", value: (item) => String(item.atomCount ?? 0) },
          { label: "\u4E8B\u4EF6", value: (item) => String(item.eventCount ?? 0) },
          { label: "\u4EA4\u6613", value: (item) => String(item.transactionCount ?? 0) },
          { label: "\u6700\u8FD1", value: (item) => formatTimestamp15(item.lastActivityAt) }
        ]
      },
      filters: { links: false, tags: { maxVisible: 8, excludePathLike: true } },
      sort: objectSummarySortFields14(),
      pageSize: 20,
      storageKey: "task-compass",
      placeholder: "\u7B5B\u9009\u4EFB\u52A1\u3001\u72B6\u6001\u6216\u4E1A\u52A1\u6807\u7B7E"
    });
  });
}
function renderTaskRankLists(container, context, items) {
  const grid = container.createDiv({ cls: "lifeos-rank-grid" });
  renderRankModule14(grid, context, "\u4EFB\u52A1\u6D3B\u52A8\u6392\u884C", rankRows14(items, "atomCount", {
    meta: (item) => `\u6700\u8FD1 ${formatTimestamp15(item.lastActivityAt)}`
  }));
}
function taskRosterColumns() {
  return [
    { key: "name", label: "\u540D\u79F0" },
    { key: "status", label: "\u72B6\u6001" },
    { key: "atomCount", label: "\u5173\u8054\u539F\u5B50" },
    { key: "eventCount", label: "\u4E8B\u4EF6" },
    { key: "transactionCount", label: "\u4EA4\u6613" },
    { key: "lastActivityAt", label: "\u6700\u8FD1\u6D3B\u52A8", format: formatTimestamp15 }
  ];
}
function taskRosterSubtitle(item) {
  const status = String(item.status ?? "").trim();
  const dueDate = String(item.dueDate ?? item.deadline ?? "").trim();
  return compactSubtitle14([status || "\u672A\u8BBE\u7F6E\u72B6\u6001", dueDate ? `\u622A\u6B62 ${dueDate}` : ""]);
}

// src/view/views/task-profile.ts
var {
  ViewKit: ViewKit15,
  LifeOSUICore: LifeOSUICore15,
  formatMoney: formatMoney15,
  formatSignedNumber: formatSignedNumber16,
  formatTimestamp: formatTimestamp16,
  atomsToViewItems: atomsToViewItems15,
  financeCategoryToViewItem: financeCategoryToViewItem16,
  financeDailyToViewItem: financeDailyToViewItem16,
  livingCostToViewItem: livingCostToViewItem16,
  objectToViewItem: objectToViewItem15,
  activityFilterAtoms: activityFilterAtoms15,
  averageNonZero: averageNonZero15,
  addDays: addDays16,
  compactSubtitle: compactSubtitle15,
  currentFilePath: currentFilePath15,
  dateToTime: dateToTime15,
  dayKey: dayKey15,
  exportFileName: exportFileName15,
  formatBirthday: formatBirthday15,
  formatConfigValue: formatConfigValue15,
  formatShortDate: formatShortDate15,
  groupActivityByDay: groupActivityByDay15,
  isDebugEnabled: isDebugEnabled15,
  objectSummaryFilterItem: objectSummaryFilterItem15,
  objectSummarySortFields: objectSummarySortFields15,
  objectTypeLabel: objectTypeLabel16,
  parseDayKey: parseDayKey15,
  pathBaseName: pathBaseName15,
  rankRows: rankRows15,
  renderBarChartModule: renderBarChartModule15,
  renderConfigModule: renderConfigModule15,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested15,
  renderDistributionRows: renderDistributionRows15,
  renderFilterableAggregate: renderFilterableAggregate15,
  renderFilterableTimelineSection: renderFilterableTimelineSection15,
  renderFilterableTransactionSection: renderFilterableTransactionSection15,
  renderObjectIdentityModule: renderObjectIdentityModule15,
  renderProfileActivitySections: renderProfileActivitySections15,
  renderRankModule: renderRankModule15,
  renderTimelineModule: renderTimelineModule15,
  renderTransactionModule: renderTransactionModule15,
  selectorFromParams: selectorFromParams15,
  startOfLocalDay: startOfLocalDay15,
  sum: sum15,
  renderProjectRankLists: renderProjectRankLists15
} = shared_exports;
function registerTaskProfileView(registry) {
  registry.register("task-profile", async (container, context, params) => {
    const dataset = await context.consumers.task.profile(selectorFromParams15(params, currentFilePath15(context)));
    const profile = dataset.items[0];
    if (!profile.object && !(profile.timeline ?? []).length) {
      ViewKit15.renderEmptyState(container, "\u672A\u5339\u914D\u5230\u4EFB\u52A1\u5BF9\u8C61", "\u8BF7\u5728\u4EFB\u52A1\u5BF9\u8C61\u9875\u4F7F\u7528\u8BE5\u89C6\u56FE\uFF0C\u6216\u5728 lifeos-view \u4E2D\u663E\u5F0F\u63D0\u4F9B path/name\u3002");
      return;
    }
    ViewKit15.renderMetricCards(container, {
      \u4E8B\u4EF6: profile.events?.length ?? 0,
      \u4EA4\u6613: profile.transactions?.length ?? 0,
      \u603B\u65F6\u957F: formatSignedNumber16(dataset.metrics?.totalTime ?? 0),
      \u51C0\u989D: formatMoney15(dataset.metrics?.net ?? 0),
      \u72B6\u6001: String(profile.config?.status ?? "\u672A\u8BBE\u7F6E"),
      \u622A\u6B62: String(profile.config?.dueDate ?? "\u672A\u8BBE\u7F6E"),
      \u4F18\u5148\u7EA7: String(profile.config?.priority ?? "\u672A\u8BBE\u7F6E")
    });
    renderObjectIdentityModule15(container, context, profile, "\u4EFB\u52A1\u753B\u50CF");
    renderConfigModule15(container, profile, "\u4EFB\u52A1\u5C5E\u6027");
    renderProfileActivitySections15(container, context, profile, {
      kind: "task-profile",
      title: "\u4EFB\u52A1\u6D3B\u52A8",
      emptyTitle: "\u6682\u65E0\u4EFB\u52A1\u6D3B\u52A8",
      filterPlaceholder: "\u7B5B\u9009\u4EFB\u52A1\u4E8B\u4EF6\u6216\u4EA4\u6613"
    });
    renderDebugPanelIfRequested15(container, params, dataset, "TaskProfile Debug");
  });
}

// src/view/views/wallet-collection.ts
var {
  ViewKit: ViewKit16,
  LifeOSUICore: LifeOSUICore16,
  formatMoney: formatMoney16,
  formatSignedNumber: formatSignedNumber17,
  formatTimestamp: formatTimestamp17,
  atomsToViewItems: atomsToViewItems16,
  financeCategoryToViewItem: financeCategoryToViewItem17,
  financeDailyToViewItem: financeDailyToViewItem17,
  livingCostToViewItem: livingCostToViewItem17,
  objectToViewItem: objectToViewItem16,
  activityFilterAtoms: activityFilterAtoms16,
  averageNonZero: averageNonZero16,
  addDays: addDays17,
  compactSubtitle: compactSubtitle16,
  currentFilePath: currentFilePath16,
  dateToTime: dateToTime16,
  dayKey: dayKey16,
  exportFileName: exportFileName16,
  formatBirthday: formatBirthday16,
  formatConfigValue: formatConfigValue16,
  formatShortDate: formatShortDate16,
  groupActivityByDay: groupActivityByDay16,
  isDebugEnabled: isDebugEnabled16,
  objectSummaryFilterItem: objectSummaryFilterItem16,
  objectSummarySortFields: objectSummarySortFields16,
  objectTypeLabel: objectTypeLabel17,
  parseDayKey: parseDayKey16,
  pathBaseName: pathBaseName16,
  rankRows: rankRows16,
  renderBarChartModule: renderBarChartModule16,
  renderConfigModule: renderConfigModule16,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested16,
  renderDistributionRows: renderDistributionRows16,
  renderFilterableAggregate: renderFilterableAggregate16,
  renderFilterableTimelineSection: renderFilterableTimelineSection16,
  renderFilterableTransactionSection: renderFilterableTransactionSection16,
  renderObjectIdentityModule: renderObjectIdentityModule16,
  renderProfileActivitySections: renderProfileActivitySections16,
  renderRankModule: renderRankModule16,
  renderTimelineModule: renderTimelineModule16,
  renderTransactionModule: renderTransactionModule16,
  selectorFromParams: selectorFromParams16,
  startOfLocalDay: startOfLocalDay16,
  sum: sum16,
  renderProjectRankLists: renderProjectRankLists16
} = shared_exports;
function registerWalletCollectionView(registry) {
  registry.register("wallet-collection", async (container, context) => {
    const dataset = await context.consumers.wallet.collection();
    const items = dataset.items;
    ViewKit16.renderMetricCards(container, {
      \u94B1\u5305\u6570: items.length,
      \u603B\u4F59\u989D: formatMoney16(dataset.metrics?.totalBalance ?? 0),
      \u8D1F\u503A: formatMoney16(-Number(dataset.metrics?.liabilities ?? 0)),
      \u53EF\u7528\u4FE1\u7528: formatMoney16(dataset.metrics?.availableCredit ?? 0),
      \u672A\u6765\u8D26\u5355: String(dataset.metrics?.futureBillCount ?? 0)
    });
    renderWalletDashboard(container, context, items, dataset);
    renderCashFlowPrediction(container, items, dataset);
    const rosterItems = items.map(objectSummaryFilterItem16);
    LifeOSUICore16.renderRoster(container, {
      title: "\u94B1\u5305\u8BE6\u60C5",
      items: rosterItems,
      columns: walletRosterColumns(),
      mobileCard: {
        title: (item) => String(item.name ?? "\u672A\u547D\u540D\u94B1\u5305"),
        subtitle: (item) => walletRosterSubtitle(item),
        stats: [
          { label: "\u4F59\u989D", value: (item) => formatMoney16(item.balance) },
          { label: "\u8D1F\u503A", value: (item) => formatMoney16(-Number(item.liabilities ?? 0)) },
          { label: "\u53EF\u7528\u4FE1\u7528", value: (item) => formatMoney16(item.availableCredit) },
          { label: "\u5173\u8054\u539F\u5B50", value: (item) => String(item.atomCount ?? 0) }
        ]
      },
      filters: { links: false, tags: { maxVisible: 8, excludePathLike: true } },
      sort: walletRosterSortFields(),
      pageSize: 20,
      storageKey: "wallet-collection",
      placeholder: "\u7B5B\u9009\u94B1\u5305\u6216\u4E1A\u52A1\u6807\u7B7E"
    });
  });
}
function renderWalletDashboard(container, context, items, dataset) {
  const grid = container.createDiv({ cls: "lifeos-chart-grid lifeos-wallet-dashboard" });
  const assetRows = items.map((item) => ({
    label: String(item.name ?? "\u672A\u547D\u540D\u94B1\u5305"),
    value: Number(item.balance ?? 0),
    meta: `\u8D1F\u503A ${formatMoney16(-Number(item.liabilities ?? 0))} \xB7 \u53EF\u7528 ${formatMoney16(item.availableCredit ?? 0)}`,
    target: String(item.sourcePath ?? "")
  }));
  renderBarChartModule16(grid, context, {
    title: "\u94B1\u5305\u8D44\u4EA7\u5206\u5E03",
    detail: `\u73B0\u91D1\u53E3\u5F84 ${formatMoney16(dataset.cashBalance ?? 0)}`,
    rows: assetRows,
    valueLabel: formatMoney16,
    className: "lifeos-finance-chart is-wallet"
  });
  const debtRows = items.map((item) => ({
    label: String(item.name ?? "\u672A\u547D\u540D\u94B1\u5305"),
    value: -Number(item.liabilities ?? 0),
    meta: `\u672A\u6765\u8D26\u5355 ${Number(item.futureBillCount ?? 0)} \u7B14`,
    target: String(item.sourcePath ?? "")
  })).filter((row) => row.value !== 0);
  renderBarChartModule16(grid, context, {
    title: "\u8D1F\u503A\u4E0E\u6388\u4FE1",
    detail: debtRows.length ? "\u6309\u8D1F\u503A\u7EDD\u5BF9\u503C\u6392\u5E8F" : "\u6682\u65E0\u8D1F\u503A",
    rows: debtRows,
    valueLabel: formatMoney16,
    className: "lifeos-finance-chart is-debt"
  });
  const billRows = [...dataset.futureBills ?? []].sort((left, right) => String(left.date ?? "").localeCompare(String(right.date ?? ""))).slice(0, 12).map((bill) => ({
    label: `${formatShortDate16(bill.date)} ${bill.wallet ?? "\u94B1\u5305"}`,
    value: Number(bill.value ?? 0),
    meta: String(bill.displayText ?? bill.description ?? ""),
    target: String(bill.sourcePath ?? ""),
    line: bill.line,
    occurredAt: dateToTime16(bill.date)
  }));
  renderBarChartModule16(grid, context, {
    title: "\u672A\u6765\u73B0\u91D1\u6D41",
    detail: `${billRows.length} \u7B14\u8FD1\u671F\u8D26\u5355`,
    rows: billRows,
    valueLabel: formatMoney16,
    className: "lifeos-finance-chart is-cashflow"
  });
}
function renderCashFlowPrediction(container, items, dataset) {
  const cashBalance = Number(dataset.cashBalance ?? dataset.metrics?.cashBalance ?? dataset.metrics?.totalBalance ?? 0);
  const positiveBalance = items.reduce((sum18, item) => {
    const bal = Number(item.balance ?? 0);
    return bal > 0 ? sum18 + bal : sum18;
  }, 0);
  const startBalance = cashBalance || positiveBalance;
  const futureBills = [...dataset.futureBills ?? []].filter((bill) => bill.date).sort((left, right) => String(left.date ?? "").localeCompare(String(right.date ?? "")));
  const totalFutureOutflow = futureBills.reduce((sum18, bill) => {
    const v = Number(bill.value ?? 0);
    return v < 0 ? sum18 + Math.abs(v) : sum18;
  }, 0);
  const billSpanDays = futureBills.length > 1 ? Math.max(1, Math.ceil((Date.parse(String(futureBills[futureBills.length - 1].date)) - Date.parse(String(futureBills[0].date))) / 864e5)) : 30;
  const estimatedDailyConsumption = totalFutureOutflow > 0 ? totalFutureOutflow / billSpanDays : 20;
  const predictionDays = 180;
  const today = /* @__PURE__ */ new Date();
  today.setHours(0, 0, 0, 0);
  const billsByDay = /* @__PURE__ */ new Map();
  for (const bill of futureBills) {
    const day = String(bill.date ?? "").slice(0, 10);
    if (day) billsByDay.set(day, (billsByDay.get(day) ?? 0) + Number(bill.value ?? 0));
  }
  const points = [];
  let balance = startBalance;
  let zeroDay = null;
  for (let offset = 0; offset <= predictionDays; offset += 1) {
    const date = new Date(today);
    date.setDate(date.getDate() + offset);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    if (offset > 0) {
      balance -= estimatedDailyConsumption;
      const dayBill = billsByDay.get(key);
      if (dayBill !== void 0) balance += dayBill;
    }
    if (offset % 7 === 0 || offset === predictionDays || zeroDay === null && balance <= 0) {
      points.push({
        key,
        label: key,
        values: { balance: Math.round(balance * 100) / 100 }
      });
    }
    if (zeroDay === null && balance <= 0) zeroDay = key;
  }
  const zeroLabel = zeroDay ? `\u2757 \u9884\u8BA1 ${zeroDay} \u8017\u5C3D` : `${predictionDays} \u5929\u540E\u4F59\u989D ${formatMoney16(balance)}`;
  LifeOSUICore16.renderLineChart(container, {
    title: "\u73B0\u91D1\u6D41\u9884\u6D4B",
    count: points.length,
    detail: `\u65E5\u5747\u6D88\u8017 ${formatMoney16(estimatedDailyConsumption)} \xB7 ${zeroLabel}`,
    height: 340,
    className: "lifeos-finance-trend lifeos-cashflow-prediction",
    svgClassName: "lifeos-finance-trend-svg",
    scale: "diverging",
    points,
    series: [
      { key: "balance", label: "\u9884\u6D4B\u4F59\u989D", radius: 3, className: "lifeos-finance-trend-line is-net", pointClassName: "lifeos-finance-trend-point is-net" }
    ],
    valueLabel: formatMoney16,
    emptyTitle: "\u6682\u65E0\u9884\u6D4B\u6570\u636E",
    emptyDetail: "\u5F53\u524D\u6CA1\u6709\u53EF\u7528\u4E8E\u9884\u6D4B\u7684\u94B1\u5305\u4F59\u989D\u6570\u636E\u3002",
    pointLabel: (point, series) => `${point.label ?? point.key} ${series.label} ${formatMoney16(point.values[series.key] ?? 0)}`
  });
}
function walletRosterColumns() {
  return [
    { key: "name", label: "\u94B1\u5305" },
    { key: "balance", label: "\u4F59\u989D", format: formatMoney16, numeric: true },
    { key: "liabilities", label: "\u8D1F\u503A", format: (value) => formatMoney16(-Number(value ?? 0)), numeric: true },
    { key: "availableCredit", label: "\u53EF\u7528\u4FE1\u7528", format: formatMoney16, numeric: true },
    { key: "futureBillCount", label: "\u672A\u6765\u8D26\u5355" },
    { key: "atomCount", label: "\u5173\u8054\u539F\u5B50" }
  ];
}
function walletRosterSortFields() {
  return [
    { key: "balance", label: "\u6309\u4F59\u989D", numeric: true, absolute: true, direction: "desc" },
    { key: "liabilities", label: "\u6309\u8D1F\u503A", numeric: true, absolute: true, direction: "desc" },
    { key: "availableCredit", label: "\u6309\u53EF\u7528\u4FE1\u7528", numeric: true, absolute: true, direction: "desc" },
    { key: "atomCount", label: "\u6309\u5173\u8054\u539F\u5B50", numeric: true, direction: "desc" }
  ];
}
function walletRosterSubtitle(item) {
  const futureBillCount = Number(item.futureBillCount ?? 0);
  if (futureBillCount > 0) return `${futureBillCount} \u4E2A\u672A\u6765\u8D26\u5355`;
  const transactionCount = Number(item.transactionCount ?? 0);
  if (transactionCount > 0) return `${transactionCount} \u7B14\u4EA4\u6613`;
  return String(item.objectType ?? "wallet");
}

// src/view/views/wallet-profile.ts
var {
  ViewKit: ViewKit17,
  LifeOSUICore: LifeOSUICore17,
  formatMoney: formatMoney17,
  formatSignedNumber: formatSignedNumber18,
  formatTimestamp: formatTimestamp18,
  atomsToViewItems: atomsToViewItems17,
  financeCategoryToViewItem: financeCategoryToViewItem18,
  financeDailyToViewItem: financeDailyToViewItem18,
  livingCostToViewItem: livingCostToViewItem18,
  objectToViewItem: objectToViewItem17,
  activityFilterAtoms: activityFilterAtoms17,
  averageNonZero: averageNonZero17,
  addDays: addDays18,
  compactSubtitle: compactSubtitle17,
  currentFilePath: currentFilePath17,
  dateToTime: dateToTime17,
  dayKey: dayKey17,
  exportFileName: exportFileName17,
  formatBirthday: formatBirthday17,
  formatConfigValue: formatConfigValue17,
  formatShortDate: formatShortDate17,
  groupActivityByDay: groupActivityByDay17,
  isDebugEnabled: isDebugEnabled17,
  objectSummaryFilterItem: objectSummaryFilterItem17,
  objectSummarySortFields: objectSummarySortFields17,
  objectTypeLabel: objectTypeLabel18,
  parseDayKey: parseDayKey17,
  pathBaseName: pathBaseName17,
  rankRows: rankRows17,
  renderBarChartModule: renderBarChartModule17,
  renderConfigModule: renderConfigModule17,
  renderDebugPanelIfRequested: renderDebugPanelIfRequested17,
  renderDistributionRows: renderDistributionRows17,
  renderFilterableAggregate: renderFilterableAggregate17,
  renderFilterableTimelineSection: renderFilterableTimelineSection17,
  renderFilterableTransactionSection: renderFilterableTransactionSection17,
  renderObjectIdentityModule: renderObjectIdentityModule17,
  renderProfileActivitySections: renderProfileActivitySections17,
  renderRankModule: renderRankModule17,
  renderTimelineModule: renderTimelineModule17,
  renderTransactionModule: renderTransactionModule17,
  selectorFromParams: selectorFromParams17,
  startOfLocalDay: startOfLocalDay17,
  sum: sum17,
  renderProjectRankLists: renderProjectRankLists17
} = shared_exports;
function registerWalletProfileView(registry) {
  registry.register("wallet-profile", async (container, context, params) => {
    const dataset = await context.consumers.wallet.profile(selectorFromParams17(params, currentFilePath17(context)));
    const profile = dataset.items[0];
    const transactions = Array.isArray(profile.transactions) ? profile.transactions : Array.isArray(profile.atoms) ? profile.atoms : [];
    if (!profile.object && transactions.length === 0) {
      ViewKit17.renderEmptyState(container, "\u672A\u5339\u914D\u5230\u94B1\u5305\u5BF9\u8C61", "\u8BF7\u5728\u94B1\u5305\u5BF9\u8C61\u9875\u4F7F\u7528\u8BE5\u89C6\u56FE\uFF0C\u6216\u5728 lifeos-view \u4E2D\u663E\u5F0F\u63D0\u4F9B path/name\u3002");
      return;
    }
    const summary = profile.summary ?? profile.projection?.payload ?? {};
    ViewKit17.renderMetricCards(container, {
      \u5F53\u524D\u4F59\u989D: formatMoney17(summary.currentBalance ?? summary.balance ?? profile.kpis?.net ?? 0),
      \u8D1F\u503A: formatMoney17(summary.debt ?? -Number(summary.liabilities ?? 0)),
      \u4FE1\u7528\u989D\u5EA6: formatMoney17(summary.creditLimit ?? 0),
      \u53EF\u7528\u989D\u5EA6: formatMoney17(summary.availableCredit ?? 0),
      \u672A\u6765\u6D41\u5165: formatMoney17(summary.futureInflow ?? 0),
      \u672A\u6765\u6D41\u51FA: formatMoney17(summary.futureOutflow ?? 0),
      \u4EA4\u6613\u6570: transactions.length
    });
    renderWalletProfileSections(container, context, profile);
    renderDebugPanelIfRequested17(container, params, dataset, "WalletProfile Debug");
  });
}
function renderWalletProfileSections(container, context, profile) {
  renderUpcomingBillsModule(container, context, profile.upcomingBills ?? []);
  renderWalletTransactionSection(container, context, profile);
  const relatedEvents = profile.relatedEvents ?? [];
  if (relatedEvents.length) renderTimelineModule17(context, container, "\u5173\u8054\u4E8B\u4EF6", relatedEvents);
}
function renderUpcomingBillsModule(container, context, bills) {
  const body = ViewKit17.renderModuleShell(container, {
    title: "\u8FD1\u671F\u8D26\u5355",
    count: bills.length,
    detail: "\u6309\u8FD8\u6B3E\u65E5\u671F\u6392\u5E8F"
  });
  if (!bills.length) {
    ViewKit17.renderEmptyState(body, "\u8FD1\u671F\u65E0\u5F85\u529E\u8D26\u5355", "\u5F53\u524D\u94B1\u5305\u6CA1\u6709\u672A\u6765\u8D26\u5355\u6216\u8FD8\u6B3E\u63D0\u9192\u3002");
    return;
  }
  const list = body.createDiv({ cls: "lifeos-bill-list" });
  for (const bill of bills) {
    const amount = Number(bill.value ?? 0);
    const row = list.createDiv({ cls: "lifeos-bill-row" });
    if (bill.sourcePath) {
      ViewKit17.bindSourceOpen(context.app, row, {
        sourcePath: bill.sourcePath,
        line: bill.line
      });
    }
    row.createDiv({ cls: "lifeos-bill-date", text: formatShortDate17(bill.date) });
    const main = row.createDiv({ cls: "lifeos-bill-main" });
    main.createDiv({ cls: "lifeos-bill-title", text: String(bill.displayText ?? bill.description ?? "\u672A\u547D\u540D\u8D26\u5355") });
    main.createDiv({ cls: "lifeos-bill-meta", text: [bill.type, bill.date].filter(Boolean).join(" \xB7 ") });
    row.createDiv({
      cls: `lifeos-bill-amount ${amount >= 0 ? "is-income" : "is-expense"}`,
      text: formatMoney17(amount)
    });
    if (bill.sourcePath) {
      const source = row.createDiv({ cls: "lifeos-bill-source" });
      ViewKit17.renderSourceRef(context.app, source, {
        sourcePath: bill.sourcePath,
        line: bill.line,
        occurredAt: dateToTime17(bill.date)
      });
    }
  }
}
function renderWalletTransactionSection(container, context, profile) {
  const transactions = atomsToViewItems17(profile.transactions ?? [], {
    hideSelfLinks: [profile.object?.sourcePath, profile.object?.name]
  });
  const host = container.createDiv({ cls: "lifeos-wallet-transactions" });
  host.createDiv({ cls: "lifeos-section-title", text: "\u4EA4\u6613\u660E\u7EC6" });
  const identity = profile.object?.sourcePath ?? profile.object?.name ?? "unknown";
  renderFilterableTransactionSection17(host, context, {
    title: "\u5168\u90E8\u4EA4\u6613",
    items: transactions,
    storageKey: `wallet-profile:${identity}:transactions`,
    placeholder: "\u7B5B\u9009\u94B1\u5305\u4EA4\u6613"
  });
}

// src/view/views.ts
function registerDefaultViews(registry, diagnostics, actions = {}) {
  registerDiagnosticsViews(registry, diagnostics, actions);
  registerWalletCollectionView(registry);
  registerWalletProfileView(registry);
  registerProjectCompassView(registry);
  registerPersonCompassView(registry);
  registerTaskCompassView(registry);
  registerTaskProfileView(registry);
  registerPersonProfileView(registry);
  registerProjectProfileView(registry);
  registerObjectProfileView(registry);
  registerLivingCostView(registry);
  registerFinanceAnalysisView(registry);
  registerDiaryProfileView(registry);
  registerEventStreamView(registry);
  registerCalendarHeatmapView(registry);
  registerEmotionChartView(registry);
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
  extensions = new LifeOSViewExtensionRegistry(this.views);
  source;
  contractRegistry = createDefaultContractRegistry();
  projectionRegistry = createDefaultProjectionRegistry();
  started = false;
  initialScanStarted = false;
  unregisterVaultEvents = null;
  unregisterContractChanges = null;
  contractChangeTasks = /* @__PURE__ */ new Set();
  async start() {
    if (this.started) return;
    const created = await createIndexStore(this.settings.vaultIndexId);
    this.store = created.store;
    this.storeBackend = created.backend;
    await this.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
    await this.store.setMeta("parserVersion", PARSER_VERSION);
    await this.store.setMeta("contractFingerprint", this.contractRegistry.fingerprint());
    await this.store.setMeta("storeBackend", this.storeBackend);
    this.consumers = new LifeOSConsumers(this.store);
    this.projectionEngine = new ProjectionEngine(this.store, this.projectionRegistry);
    this.indexer = new SourceIndexer({
      source: this.source,
      store: this.store,
      contracts: this.contractRegistry,
      batchSize: this.settings.maxIndexBatchSize,
      afterDrain: () => this.projectionEngine.rebuildAll(),
      getDiagnosticsBase: () => ({
        schemaVersion: INDEX_SCHEMA_VERSION,
        parserVersion: PARSER_VERSION,
        contractFingerprint: this.contractRegistry.fingerprint(),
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
    this.unregisterContractChanges = this.contractRegistry.onChange((change) => {
      if (!this.started) return;
      const task = this.handleContractChange(change).catch((error) => console.error("LifeOS contract hot-swap failed", error)).finally(() => this.contractChangeTasks.delete(task));
      this.contractChangeTasks.add(task);
    });
    this.started = true;
    if (this.settings.enableBackgroundIndex) {
      this.scheduleInitialScan();
    }
  }
  async stop() {
    this.unregisterVaultEvents?.();
    this.unregisterVaultEvents = null;
    this.unregisterContractChanges?.();
    this.unregisterContractChanges = null;
    await Promise.allSettled(this.contractChangeTasks);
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
    const snapshot = await this.source.readFile(file.path);
    await this.indexer.reindexSnapshot(snapshot);
    await this.projectionEngine.rebuildAll();
    return true;
  }
  scheduleInitialScan() {
    if (this.initialScanStarted) return;
    this.initialScanStarted = true;
    window.setTimeout(() => {
      void this.indexer.scanVault().then(() => this.projectionEngine.rebuildAll()).catch((error) => console.error("LifeOS background index failed", error));
    }, 0);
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
      contractFingerprint: this.contractRegistry.fingerprint(),
      storeBackend: this.storeBackend
    });
  }
  async compareLegacy() {
    return compareLegacyAndIndexed(this.store, this.consumers);
  }
  registerViewExtension(name, renderer, options) {
    return this.extensions.register(name, renderer, options);
  }
  registerProjection(definition) {
    this.projectionRegistry.register(definition);
    if (this.started) {
      void this.store.markProjectionDirty({ namespace: definition.namespace }).then(() => this.projectionEngine.rebuildNamespace(definition.namespace));
    }
    return () => {
      this.projectionRegistry.unregister(definition.namespace);
    };
  }
  registerContract(definition) {
    this.contractRegistry.register(definition);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.contractRegistry.unregister(definition.namespace);
    };
  }
  async handleContractChange(change) {
    const affectedSourcePaths = change.type === "unregister" ? await this.affectedContractSourcePaths(change.namespace) : [];
    await this.store.setMeta("contractFingerprint", this.contractRegistry.fingerprint());
    if (change.type === "register") {
      await this.indexer.reindexAllKnownFiles();
      await this.store.markProjectionDirty({});
    } else {
      await this.indexer.reindexSourcePaths(affectedSourcePaths);
      if (affectedSourcePaths.length > 0) {
        await this.store.markProjectionDirty({ dependencies: affectedSourcePaths });
      }
    }
    await this.projectionEngine.rebuildAll();
  }
  async affectedContractSourcePaths(namespace) {
    const paths = /* @__PURE__ */ new Set();
    for (const extension of await this.store.queryExtensions({ namespace })) {
      const sourcePath = extension.payload.sourcePath;
      if (typeof sourcePath === "string" && sourcePath.length > 0) paths.add(sourcePath);
    }
    return [...paths];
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
  maxIndexBatchSize: 25,
  enableBackgroundIndex: true,
  debugMode: false,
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
        if (!this.runtime.status().started) await this.runtime.start();
        await this.runtime.rebuildAll();
        new import_obsidian2.Notice("LifeOS index rebuilt");
      }
    });
    this.addCommand({
      id: "lifeos-clear-index",
      name: "LifeOS: clear index",
      callback: async () => {
        if (!this.runtime.status().started) await this.runtime.start();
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
    for (const viewType of ["wallet-collection", "person-compass", "project-compass", "task-compass", "wallet-profile", "person-profile", "project-profile", "task-profile", "object-profile", "living-cost", "finance-analysis", "diary-profile", "event-stream", "calendar-heatmap", "emotion-chart"]) {
      this.addCommand({
        id: `lifeos-insert-${viewType}`,
        name: `LifeOS: insert ${viewType} view`,
        checkCallback: (checking) => this.insertViewBlock(checking, viewType)
      });
    }
    this.registerMarkdownCodeBlockProcessor("lifeos-view", async (source, el) => {
      if (!this.runtime.status().started) await this.runtime.start();
      el.addClass("lifeos-view");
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
    this.settings = normalizeSettings(loaded);
    if (!this.settings.vaultIndexId) {
      this.settings.vaultIndexId = this.makeVaultIndexId();
      await this.saveSettings();
    } else if (JSON.stringify(loaded) !== JSON.stringify(this.settings)) {
      await this.saveSettings();
    }
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  registerLifeOSView(name, renderer, options) {
    return this.runtime.registerViewExtension(name, renderer, options);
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
    const [sourceFiles, objects, atoms, extensions, projections] = await Promise.all([
      this.runtime.store.listSourceFiles(),
      this.runtime.store.queryObjects({}),
      this.runtime.store.queryAtoms({}),
      this.runtime.store.queryExtensions({}),
      this.runtime.store.queryProjections({})
    ]);
    const details = {
      sourceFiles: sourceFiles.map((file) => ({
        path: file.path,
        status: file.status,
        mtime: file.mtime,
        size: file.size,
        contentHash: file.contentHash,
        parserVersion: file.parserVersion,
        schemaVersion: file.schemaVersion
      })),
      objects: objects.map((object) => ({
        type: object.objectType,
        supertag: object.supertag,
        name: object.name,
        sourcePath: object.sourcePath
      })),
      atoms: atoms.map((atom) => ({
        type: atom.atomType,
        sourcePath: atom.sourcePath,
        line: atom.line,
        text: atom.text,
        value: atom.value
      })),
      extensions: extensions.map((extension) => ({
        namespace: extension.namespace,
        ownerType: extension.ownerType,
        ownerId: extension.ownerId,
        version: extension.version,
        payload: extension.payload
      })),
      projections: projections.map((projection) => ({
        namespace: projection.namespace,
        key: projection.key,
        ownerId: projection.ownerId,
        dirty: projection.dirty,
        payload: projection.payload
      }))
    };
    const samplePaths = [
      "01 \u65E5\u8BB0/2026-05-11 \u63D2\u4EF6\u9A8C\u6536\u6837\u4F8B.md",
      "02 \u4E8B\u4EF6/\u5E74\u5EA6\u4F1A\u5458.md",
      "03 \u4EBA\u7269/\u94B1\u5305/\u6837\u4F8B\u4FE1\u7528\u5361.md",
      "03 \u4EBA\u7269/\u4EBA/\u5C0F\u660E.md",
      "04 \u9879\u76EE/\u9A8C\u6536\u9879\u76EE.md"
    ];
    const parser = new MarkdownParserRuntime();
    const samples = [];
    for (const samplePath of samplePaths) {
      try {
        const sample = await this.runtime.source.readFile(samplePath);
        const parsed = await parser.parse(sample);
        samples.push({
          path: sample.path,
          basename: sample.basename,
          stat: sample.stat,
          frontmatter: sample.frontmatter,
          contentStart: sample.content.slice(0, 500),
          parsedCounts: {
            objects: parsed.objects.length,
            atoms: parsed.atoms.length,
            links: parsed.links.length,
            tags: parsed.tags.length
          },
          parsedObjects: parsed.objects.map((object) => ({
            type: object.objectType,
            supertag: object.supertag,
            name: object.name
          })),
          parsedAtoms: parsed.atoms.map((atom) => ({
            type: atom.atomType,
            line: atom.line,
            text: atom.text,
            value: atom.value
          }))
        });
      } catch (error) {
        samples.push({
          path: samplePath,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
    const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
    const path = `lifeos-diagnostics-${stamp}.json`;
    await this.app.vault.adapter.write(path, JSON.stringify({ ...snapshot, details, samples }, null, 2));
    new import_obsidian2.Notice(`LifeOS diagnostics exported: ${path}`);
  }
  makeVaultIndexId() {
    return btoa(unescape(encodeURIComponent(this.app.vault.getName()))).replace(/[^A-Za-z0-9_-]/g, "");
  }
};
function normalizeSettings(loaded) {
  return {
    maxIndexBatchSize: Math.max(1, Number(loaded?.maxIndexBatchSize) || DEFAULT_SETTINGS.maxIndexBatchSize),
    enableBackgroundIndex: typeof loaded?.enableBackgroundIndex === "boolean" ? loaded.enableBackgroundIndex : DEFAULT_SETTINGS.enableBackgroundIndex,
    debugMode: typeof loaded?.debugMode === "boolean" ? loaded.debugMode : DEFAULT_SETTINGS.debugMode,
    vaultIndexId: typeof loaded?.vaultIndexId === "string" ? loaded.vaultIndexId : DEFAULT_SETTINGS.vaultIndexId
  };
}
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
