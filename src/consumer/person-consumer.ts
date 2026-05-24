import type { IndexStore } from "../index/index-store";
import type { LifeOSDataset, ProjectionRecord } from "../types";
import { AtomQueryService, ObjectQueryService } from "./query-services";
import {
  type ObjectSelectorInput,
  liveObjectSummaryDataset,
  profileTimeline,
  objectProfileDataset
} from "./consumer-utils";

export class PersonConsumer {
  private readonly objects: ObjectQueryService;
  private readonly atoms: AtomQueryService;

  constructor(private readonly store: IndexStore) {
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }

  collection(): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
    return liveObjectSummaryDataset(this.store, "personSummary", "person");
  }

  async timeline(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    return profileTimeline(this.store, selector, "person.timeline", "person");
  }

  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "person.profile", "personConfig", "person");
  }
}
