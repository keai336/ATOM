import type { IndexStore } from "../index/index-store";
import type { LifeOSDataset, AtomRecord } from "../types";
import {
  activityDataset,
  diaryDayRange,
  basenameWithoutMd
} from "./consumer-utils";

export class ActivityConsumer {
  constructor(private readonly store: IndexStore) {}

  async all(): Promise<LifeOSDataset> {
    return activityDataset(this.store, "activity.all", await this.store.queryAtoms({}));
  }

  async events(): Promise<LifeOSDataset> {
    return activityDataset(this.store, "activity.events", await this.store.queryAtoms({ atomType: "event" }));
  }

  async diary(sourcePath: string): Promise<LifeOSDataset> {
    if (!sourcePath) return activityDataset(this.store, "activity.diary", []);
    const dayRange = diaryDayRange(sourcePath);
    const atoms = dayRange
      ? await this.store.queryAtoms({ occurredAfter: dayRange.start, occurredBefore: dayRange.end })
      : await this.store.queryAtoms({ sourcePath });
    const dataset = await activityDataset(this.store, "activity.diary", atoms, { excludeTransferBills: true });
    const relatedSources = [...new Set((dataset.items as Array<AtomRecord & { sourcePath?: string }>).map((atom) => atom.sourcePath).filter((path) => path && path !== sourcePath))]
      .sort((left, right) => left.localeCompare(right, "zh-Hans-CN"))
      .map((path) => ({ sourcePath: path, label: basenameWithoutMd(path) }));
    return { ...dataset, relatedSources };
  }
}
