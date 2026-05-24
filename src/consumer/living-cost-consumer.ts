import type { IndexStore } from "../index/index-store";
import type { LifeOSDataset, ProjectionRecord } from "../types";
import {
  projectionDataset,
  groupBy,
  dedupeLivingCostItems,
  livingCostItem
} from "./consumer-utils";

export class LivingCostConsumer {
  constructor(private readonly store: IndexStore) {}

  summary(): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
    return projectionDataset(this.store, "livingCostSummary");
  }

  async items(): Promise<LifeOSDataset> {
    const extensions = await this.store.queryExtensions({ namespace: "livingCost" });
    const atoms = extensions.length ? await this.store.queryAtoms({ atomIds: extensions.map((extension) => extension.ownerId) }) : [];
    const tags = atoms.length ? await this.store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
    const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
    const tagsByAtom = groupBy(tags, (tag) => tag.atomId);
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
        totalDays: items.reduce((sum, item) => sum + Number(item.days ?? 0), 0),
        expectedDailyCost: items.reduce((sum, item) => sum + Number(item.expectedTodayCost ?? 0), 0),
        actualDailyCost: items.filter((item) => item.isActive).reduce((sum, item) => sum + Number(item.todayCost ?? 0), 0),
        activeDailyCost: items.reduce((sum, item) => sum + Number(item.todayCost ?? 0), 0)
      },
      source: "query"
    };
  }
}
