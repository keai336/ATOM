import type { IndexStore } from "../index/index-store";
import type { AtomQuery, ExtensionQuery, ObjectQuery, ProjectionQuery } from "../types";

export class AtomQueryService {
  constructor(private readonly store: IndexStore) {}
  query(query: AtomQuery = {}) {
    return this.store.queryAtoms(query);
  }
}

export class ObjectQueryService {
  constructor(private readonly store: IndexStore) {}
  query(query: ObjectQuery = {}) {
    return this.store.queryObjects(query);
  }
}

export class ExtensionQueryService {
  constructor(private readonly store: IndexStore) {}
  query(query: ExtensionQuery = {}) {
    return this.store.queryExtensions(query);
  }
}

export class ProjectionQueryService {
  constructor(private readonly store: IndexStore) {}
  query(query: ProjectionQuery = {}) {
    return this.store.queryProjections(query);
  }
}

