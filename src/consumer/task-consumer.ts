import type { IndexStore } from "../index/index-store";
import type { LifeOSDataset, ProjectionRecord } from "../types";
import { AtomQueryService, ObjectQueryService } from "./query-services";
import {
  type ObjectSelectorInput,
  liveObjectSummaryDataset,
  objectProfileDataset
} from "./consumer-utils";

export class TaskConsumer {
  private readonly objects: ObjectQueryService;
  private readonly atoms: AtomQueryService;

  constructor(private readonly store: IndexStore) {
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }

  compass(): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
    return liveObjectSummaryDataset(this.store, "taskSummary", "task");
  }

  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "task.profile", "taskConfig", "task");
  }
}
