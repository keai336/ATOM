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

export class ContractRegistry {
  private readonly definitions: ContractDefinition[] = [];

  register(definition: ContractDefinition): void {
    this.definitions.push(definition);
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
    return this.definitions
      .map((definition) => `${definition.namespace}@${definition.version}`)
      .sort()
      .join("|");
  }

  list(): ContractDefinition[] {
    return [...this.definitions];
  }

  private applyRecord(ownerType: OwnerType, record: AtomRecord | ObjectRecord, context: ContractContext): ExtensionRecord[] {
    const ownerId = ownerType === "atom" ? (record as AtomRecord).atomId : (record as ObjectRecord).objectId;
    return this.definitions
      .filter((definition) => definition.ownerType === ownerType && definition.appliesTo(record))
      .map((definition) => {
        try {
          const parsed = definition.parse(record);
          const payload = definition.normalize ? definition.normalize(parsed.payload) : parsed.payload;
          return {
            extensionId: `${ownerId}:${definition.namespace}:${definition.version}`,
            ownerType,
            ownerId,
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
}

