import type { IndexStore } from "../index/index-store";
import type { LifeOSDataset, ProjectionRecord } from "../types";
import { AtomQueryService, ObjectQueryService } from "./query-services";
import {
  type ObjectSelectorInput,
  liveObjectSummaryDataset,
  objectProfileDataset
} from "./consumer-utils";

export class ProjectConsumer {
  private readonly objects: ObjectQueryService;
  private readonly atoms: AtomQueryService;

  constructor(private readonly store: IndexStore) {
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }

  collection(): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
    return liveObjectSummaryDataset(this.store, "projectSummary", "project");
  }

  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "project.profile", "projectConfig", "project");
  }
}
