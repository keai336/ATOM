import type { IndexStore } from "../../../../../index/index-store";
import { linkMatchesTargetSet, objectTargetValues, targetCandidates } from "../../../../../consumer/query-services";
import { dateFromTimestamp, normalizeDateString, startOfDay } from "./wallet-dates";
import { walletRepaymentBills } from "./wallet-repayment";
import { isWalletLiabilityMovement } from "./wallet-summary";
import type { WalletCollectionBill, WalletCollectionTransaction, WalletLedger } from "./wallet-types";

export async function walletCollectionLedger(store: IndexStore): Promise<WalletLedger> {
  const objects = await store.queryObjects({ objectType: "wallet" });
  if (!objects.length) return { futureBills: [], recentTransactions: [] };
  const objectConfigExtensions = objects.length
    ? await store.queryExtensions({ ownerType: "object", ownerIds: objects.map((object) => object.objectId), namespace: "walletConfig" })
    : [];
  const configByObjectId = new Map(objectConfigExtensions.map((extension) => [extension.ownerId, extension.payload]));
  const allLinks = await store.queryLinks({});
  const atomIdsByObjectId = new Map<string, string[]>();
  const allAtomIds = new Set<string>();
  for (const object of objects) {
    const targets = targetCandidates(objectTargetValues(object));
    const atomIds = Array.from(new Set(allLinks
      .filter((link) => link.role !== "source" && linkMatchesTargetSet(link, targets))
      .map((link) => link.atomId)));
    atomIdsByObjectId.set(object.objectId, atomIds);
    for (const atomId of atomIds) allAtomIds.add(atomId);
  }
  const allAtoms = allAtomIds.size ? await store.queryAtoms({ atomIds: [...allAtomIds] }) : [];
  const allExtensions = allAtomIds.size ? await store.queryExtensions({ ownerType: "atom", ownerIds: [...allAtomIds], namespace: "wallet" }) : [];
  const allTags = allAtomIds.size ? await store.queryTags({ atomIds: [...allAtomIds] }) : [];
  const atomsById = new Map(allAtoms.map((atom) => [atom.atomId, atom]));
  const extensionsByAtomId = groupBy(allExtensions, (extension) => extension.ownerId);
  const tagsByAtomId = groupBy(allTags, (tag) => tag.atomId);

  const bills: WalletCollectionBill[] = [];
  const transactions: WalletCollectionTransaction[] = [];
  for (const object of objects) {
    const atomIds = atomIdsByObjectId.get(object.objectId) ?? [];
    const atoms = atomIds.map((atomId) => atomsById.get(atomId)).filter((atom): atom is NonNullable<typeof atom> => !!atom);
    if (!atoms.length) continue;
    const extensions = atomIds.flatMap((atomId) => extensionsByAtomId.get(atomId) ?? []);
    if (!extensions.length) continue;

    const walletPath = object.sourcePath;
    const walletName = object.name || basenameWithoutMd(walletPath);
    const config = configByObjectId.get(object.objectId) ?? {};
    const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
    const tagsByAtom = new Map(atomIds.map((atomId) => [atomId, tagsByAtomId.get(atomId) ?? []]));

    for (const extension of extensions) {
      const atom = atomById.get(extension.ownerId);
      if (!atom) continue;
      const tags = tagsByAtom.get(atom.atomId)?.map((tag) => tag.tag) ?? [];
      const amount = Number(extension.payload.amount ?? atom.value.amount ?? 0);
      transactions.push({
        atomId: atom.atomId,
        date: normalizeDateString(String(dateFromTimestamp(atom.occurredAt) ?? extension.payload.billingDate ?? extension.payload.billDate ?? "")) || "undated",
        occurredAt: atom.occurredAt,
        value: amount,
        wallet: walletName,
        walletPath,
        sourcePath: atom.sourcePath,
        line: atom.line,
        displayText: atom.displayText,
        description: atom.cleanText,
        type: isWalletLiabilityMovement(extension.payload ?? {}, atom, tags) ? "loan" : "balance",
        tags,
        displayParts: atom.displayParts
      });
    }
    const repaymentBills = walletRepaymentBills(extensions, atomById, tagsByAtom, config);
    for (const bill of repaymentBills) {
      const date = Date.parse(bill.date);
      if (!Number.isFinite(date) || date < startOfDay(new Date()).getTime()) continue;
      const fallbackText = `${walletName} ${bill.type} ${bill.date}`;
      bills.push({
        atomId: bill.atomId ?? `${walletPath}:${bill.type}:${bill.date}:${bill.value}`,
        date: bill.date,
        value: bill.value,
        wallet: walletName,
        walletPath,
        sourcePath: bill.sourcePath ?? walletPath,
        line: bill.line,
        displayParts: bill.displayParts ?? [{ type: "text", text: fallbackText }],
        description: bill.description ?? fallbackText,
        displayText: bill.displayText ?? fallbackText,
        type: bill.type
      });
    }
  }
  return {
    futureBills: bills.sort((left, right) => Date.parse(left.date) - Date.parse(right.date)),
    recentTransactions: transactions.sort((left, right) => Number(right.occurredAt ?? 0) - Number(left.occurredAt ?? 0)).slice(0, 80)
  };
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const value = key(item);
    map.set(value, [...(map.get(value) ?? []), item]);
  }
  return map;
}

function basenameWithoutMd(value: string): string {
  const normalized = value.replace(/\\/g, "/").replace(/\.md$/i, "");
  return normalized.split("/").filter(Boolean).pop() ?? normalized;
}
