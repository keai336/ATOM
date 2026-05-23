import type { IndexStore } from "../index/index-store";
import type { LifeOSDataset } from "../types";
import { AtomQueryService, ObjectQueryService } from "./query-services";
import {
  type ObjectSelectorInput,
  objectProfileDataset
} from "./consumer-utils";

export class ObjectConsumer {
  private readonly objects: ObjectQueryService;
  private readonly atoms: AtomQueryService;

  constructor(private readonly store: IndexStore) {
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }

  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "object.profile");
  }
}
