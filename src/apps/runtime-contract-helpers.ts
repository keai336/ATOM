import type { AtomRecord, ObjectRecord } from "../types";
import type { ContractDefinition } from "../contracts/contract-registry";

export function objectConfigContract(
  namespace: string,
  objectType: string,
  version: string,
  config: (object: ObjectRecord) => Record<string, unknown>
): ContractDefinition {
  return {
    namespace,
    ownerType: "object",
    version,
    appliesTo: (record) => (record as ObjectRecord).objectType === objectType,
    parse: (record) => {
      const object = record as ObjectRecord;
      return {
        payload: {
          name: object.name,
          aliases: object.aliases,
          supertag: object.supertag,
          props: object.props,
          ...config(object)
        }
      };
    }
  };
}

export function readProp(object: ObjectRecord, keys: string[]): unknown {
  for (const key of keys) {
    if (object.props[key] !== undefined) return object.props[key];
  }
  return null;
}

export function numberProp(object: ObjectRecord, keys: string[]): number | null {
  const value = readProp(object, keys);
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function asAtom(record: AtomRecord | ObjectRecord): AtomRecord {
  return record as AtomRecord;
}

export function asObject(record: AtomRecord | ObjectRecord): ObjectRecord {
  return record as ObjectRecord;
}
