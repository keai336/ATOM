import type { LifeOSConsumers } from "../consumer/consumers";
import type { IndexStore } from "../index/index-store";

export interface LegacyCompareSnapshot {
  indexed: {
    sources: number;
    atoms: number;
    objects: number;
    extensions: number;
    projections: number;
  };
  consumers: {
    wallets: number;
    persons: number;
    projects: number;
    tasks: number;
  };
  legacy: {
    available: boolean;
    note: string;
  };
}

export async function compareLegacyAndIndexed(store: IndexStore, consumers: LifeOSConsumers): Promise<LegacyCompareSnapshot> {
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

