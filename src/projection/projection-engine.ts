import { PROJECTION_VERSIONS } from "../constants";
import type { IndexStore } from "../index/index-store";
import type { ObjectRecord, ProjectionRecord } from "../types";
import type { ProjectionFieldDefinition } from "./projection-field-metadata";

export interface ProjectionDefinition {
  namespace: string;
  version: string;
  objectType?: string;
  fields?: ProjectionFieldDefinition[];
  compute(store: IndexStore, object?: ObjectRecord): Promise<ProjectionRecord[]>;
}

export interface ProjectionOwnedFieldDefinition extends ProjectionFieldDefinition {
  projectionNamespace: string;
  projectionVersion: string;
  objectType?: string;
}

export class ProjectionRegistry {
  private readonly definitions = new Map<string, ProjectionDefinition>();

  register(definition: ProjectionDefinition): void {
    this.definitions.set(definition.namespace, definition);
  }

  unregister(namespace: string): boolean {
    return this.definitions.delete(namespace);
  }

  has(namespace: string): boolean {
    return this.definitions.has(namespace);
  }

  get(namespace: string): ProjectionDefinition | undefined {
    return this.definitions.get(namespace);
  }

  list(): ProjectionDefinition[] {
    return Array.from(this.definitions.values());
  }

  fields(namespace?: string): ProjectionOwnedFieldDefinition[] {
    const definitions = namespace ? [this.get(namespace)].filter(Boolean) as ProjectionDefinition[] : this.list();
    return definitions.flatMap((definition) => (definition.fields ?? []).map((field) => ({
      ...field,
      projectionNamespace: definition.namespace,
      projectionVersion: definition.version,
      objectType: definition.objectType
    })));
  }
}

export class ProjectionEngine {
  constructor(
    private readonly store: IndexStore,
    private readonly registry: ProjectionRegistry
  ) {}

  async rebuildAll(): Promise<void> {
    for (const definition of this.registry.list()) {
      await this.rebuildDefinition(definition);
    }
  }

  async rebuildNamespace(namespace: string): Promise<boolean> {
    const definition = this.registry.get(namespace);
    if (!definition) return false;
    await this.rebuildDefinition(definition);
    return true;
  }

  async recomputeDirty(limit = 50): Promise<number> {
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

  async markDirtyForFile(path: string): Promise<void> {
    await this.store.markProjectionDirty({ dependencies: [path] });
  }

  private async rebuildDefinition(definition: ProjectionDefinition): Promise<void> {
    const nextRecords: ProjectionRecord[] = [];
    if (definition.objectType) {
      const objects = await this.store.queryObjects({ objectType: definition.objectType });
      for (const object of objects) {
        nextRecords.push(...(await definition.compute(this.store, object)).map((projection) => ({ ...projection, dirty: false })));
      }
    } else {
      nextRecords.push(...(await definition.compute(this.store)).map((projection) => ({ ...projection, dirty: false })));
    }
    await this.store.replaceProjections(definition.namespace, nextRecords);
  }
}

export function projectionId(namespace: string, key: string): string {
  return `${namespace}:${key}`;
}

export function projectionVersion(namespace: keyof typeof PROJECTION_VERSIONS): string {
  return `${namespace}@${PROJECTION_VERSIONS[namespace]}`;
}

export function projectionRegistryFingerprint(registry: ProjectionRegistry): string {
  return registry.list()
    .map((definition) => `${definition.namespace}:${definition.version}`)
    .sort()
    .join("|");
}
