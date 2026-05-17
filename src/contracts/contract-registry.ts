import type { AtomRecord, ContractWarning, ExtensionRecord, ObjectRecord, OwnerType } from "../types";
import { stableHashSync } from "../parser/hash";

export interface ContractContext {
  now: number;
}

export interface ContractDefinition<T extends AtomRecord | ObjectRecord = AtomRecord | ObjectRecord> {
  namespace: string;
  ownerType: OwnerType;
  version: string;
  appliesTo(record: T): boolean;
  parse(record: T): { payload: Record<string, unknown>; warnings?: ContractWarning[] };
  normalize?(payload: Record<string, unknown>): Record<string, unknown>;
}

export type ContractRegistryChange = {
  type: "register" | "unregister";
  namespace: string;
  definition?: ContractDefinition;
};

export type ContractRegistryChangeListener = (change: ContractRegistryChange, registry: ContractRegistry) => void;

export class ContractRegistry {
  private readonly definitions = new Map<string, ContractDefinition>();
  private readonly listeners = new Set<ContractRegistryChangeListener>();
  private fingerprintCache: string | null = null;

  register(definition: ContractDefinition): void {
    this.definitions.set(definition.namespace, definition);
    this.invalidate({ type: "register", namespace: definition.namespace, definition });
  }

  unregister(namespace: string): boolean {
    const definition = this.definitions.get(namespace);
    if (!definition) return false;
    this.definitions.delete(namespace);
    this.invalidate({ type: "unregister", namespace, definition });
    return true;
  }

  has(namespace: string): boolean {
    return this.definitions.has(namespace);
  }

  onChange(listener: ContractRegistryChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  apply(atoms: AtomRecord[], objects: ObjectRecord[], context: ContractContext = { now: Date.now() }): ExtensionRecord[] {
    const extensions: ExtensionRecord[] = [];
    for (const atom of atoms) {
      extensions.push(...this.applyRecord("atom", atom, context));
    }
    for (const object of objects) {
      extensions.push(...this.applyRecord("object", object, context));
    }
    return extensions;
  }

  fingerprint(): string {
    if (this.fingerprintCache) return this.fingerprintCache;
    this.fingerprintCache = [...this.definitions.values()]
      .map((definition) => `${definition.namespace}@${definition.version}`)
      .sort()
      .join("|");
    return this.fingerprintCache;
  }

  list(): ContractDefinition[] {
    return [...this.definitions.values()];
  }

  private applyRecord(ownerType: OwnerType, record: AtomRecord | ObjectRecord, context: ContractContext): ExtensionRecord[] {
    const ownerId = ownerType === "atom" ? (record as AtomRecord).atomId : (record as ObjectRecord).objectId;
    return [...this.definitions.values()]
      .filter((definition) => definition.ownerType === ownerType && definition.appliesTo(record))
      .map((definition) => {
        try {
          const parsed = definition.parse(record);
          const payload = definition.normalize ? definition.normalize(parsed.payload) : parsed.payload;
          return {
            extensionId: `${ownerId}:${definition.namespace}:${definition.version}`,
            ownerType,
            ownerId,
            sourcePath: record.sourcePath,
            namespace: definition.namespace,
            version: definition.version,
            payload: {
              ...payload,
              sourcePath: record.sourcePath
            },
            warnings: parsed.warnings ?? [],
            sourceHash: record.sourceHash,
            updatedAt: context.now
          };
        } catch (error) {
          return {
            extensionId: `${ownerId}:${definition.namespace}:${definition.version}:${stableHashSync(String(error))}`,
            ownerType,
            ownerId,
            sourcePath: record.sourcePath,
            namespace: definition.namespace,
            version: definition.version,
            payload: { sourcePath: record.sourcePath },
            warnings: [{
              code: "contract_error",
              message: error instanceof Error ? error.message : String(error)
            }],
            sourceHash: record.sourceHash,
            updatedAt: context.now
          };
        }
      });
  }

  private invalidate(change: ContractRegistryChange): void {
    this.fingerprintCache = null;
    for (const listener of this.listeners) listener(change, this);
  }
}
