import type { ProjectionRecord } from "../types";

export const PROJECTION_PAYLOAD_SCHEMA_V2 = "projection-payload@2";

export interface ProjectionPayloadV2 {
  [key: string]: unknown;
  schema: typeof PROJECTION_PAYLOAD_SCHEMA_V2;
  namespace: string;
  objectType?: string;
  ownerId?: string;
  generatedAt: number;
  common: Record<string, unknown>;
  app: Record<string, Record<string, unknown>>;
  facets?: Record<string, unknown>;
  legacy?: Record<string, unknown>;
}

export interface ProjectionPayloadFieldMetadata {
  field: string;
  payloadPath?: string;
  legacyFlattened?: boolean;
}

export type ProjectionPayloadFieldResolver = (namespace?: string) => ProjectionPayloadFieldMetadata[];

export interface ProjectionPayloadInventoryFieldMetadata extends ProjectionPayloadFieldMetadata {
  projectionNamespace?: string;
}

export type ProjectionPayloadInventoryFieldResolver = (namespace?: string) => ProjectionPayloadInventoryFieldMetadata[];

export interface ProjectionPayloadV2Input {
  namespace: string;
  objectType?: string;
  ownerId?: string;
  generatedAt: number;
  common?: Record<string, unknown>;
  app?: Record<string, Record<string, unknown>>;
  facets?: Record<string, unknown>;
  legacy?: Record<string, unknown>;
}

export interface ProjectionPayloadOwnershipInspection {
  ownedPayload: Record<string, unknown>;
  missingOwnedFields: string[];
  mirrorOnlyFields: string[];
}

export interface ProjectionPayloadRuntimeCompatibilityInspection {
  runtimePayload: Record<string, unknown>;
  persistedLegacyFields: string[];
  persistedOnlyFields: string[];
  conflictingFields: string[];
}

export interface ProjectionRuntimeCompatibilityFieldCoverageEntry {
  field: string;
  recordKeys: string[];
  ownerIds: string[];
  classification: "requires-persisted-legacy-mirror" | "runtime-value-conflict";
  migrationAction: "move-field-to-structured-payload-or-deprecate-compatibility-key" | "resolve-runtime-and-legacy-value-conflict";
}

export interface ProjectionRuntimeCompatibilityNamespaceCoverage {
  namespace: string;
  fields: ProjectionRuntimeCompatibilityFieldCoverageEntry[];
}

export interface ProjectionMirrorOnlyFieldInventoryEntry {
  field: string;
  recordKeys: string[];
  ownerIds: string[];
  declaredInNamespaces: string[];
  classification: "declared-elsewhere-compatibility-leak" | "undeclared-legacy-compatibility-field";
  migrationAction: "keep-default-compatibility-and-migrate-callers-to-owned-surface-before-removal" | "declare-owner-or-drop-before-removal";
}

export interface ProjectionMirrorOnlyNamespaceInventory {
  namespace: string;
  fields: ProjectionMirrorOnlyFieldInventoryEntry[];
}

export function createProjectionPayloadV2(input: ProjectionPayloadV2Input): ProjectionPayloadV2 {
  return {
    schema: PROJECTION_PAYLOAD_SCHEMA_V2,
    namespace: input.namespace,
    ...(input.objectType ? { objectType: input.objectType } : {}),
    ...(input.ownerId ? { ownerId: input.ownerId } : {}),
    generatedAt: input.generatedAt,
    common: { ...(input.common ?? {}) },
    app: Object.fromEntries(Object.entries(input.app ?? {}).map(([namespace, payload]) => [namespace, { ...payload }])),
    ...(input.facets ? { facets: { ...input.facets } } : {}),
    ...(input.legacy ? { legacy: { ...input.legacy } } : {})
  };
}

export function isProjectionPayloadV2(payload: Record<string, unknown>): payload is ProjectionPayloadV2 {
  return payload.schema === PROJECTION_PAYLOAD_SCHEMA_V2
    && isRecord(payload.common)
    && isRecord(payload.app);
}

export function readProjectionPayloadPath(payload: Record<string, unknown>, payloadPath?: string): unknown {
  return resolveProjectionPayloadPath(payload, payloadPath).value;
}

export function readProjectionPayloadField(
  payload: Record<string, unknown>,
  field: string,
  metadata?: ProjectionPayloadFieldMetadata
): unknown {
  const pathValue = readProjectionPayloadPath(payload, metadata?.payloadPath);
  if (pathValue !== undefined) return pathValue;
  if (isProjectionPayloadV2(payload)) {
    const legacyValue = metadata?.legacyFlattened !== false ? payload.legacy?.[field] : undefined;
    if (legacyValue !== undefined) return legacyValue;
    return projectionPayloadLegacyView(payload)[field];
  }
  return payload[field];
}

export function projectionPayloadLegacyView(payload: Record<string, unknown>): Record<string, unknown> {
  if (!isProjectionPayloadV2(payload)) return payload;
  const flattened = projectionPayloadRuntimeCompatibilityView(payload);
  if (payload.legacy) Object.assign(flattened, payload.legacy);
  return flattened;
}

export function projectionPayloadRuntimeCompatibilityView(payload: Record<string, unknown>): Record<string, unknown> {
  if (!isProjectionPayloadV2(payload)) return payload;
  const flattened: Record<string, unknown> = {
    ...payload.common
  };
  for (const appPayload of Object.values(payload.app)) {
    if (isRecord(appPayload)) Object.assign(flattened, appPayload);
  }
  if (payload.facets) Object.assign(flattened, payload.facets);
  return flattened;
}

export function inspectProjectionPayloadRuntimeCompatibility(payload: Record<string, unknown>): ProjectionPayloadRuntimeCompatibilityInspection {
  if (!isProjectionPayloadV2(payload)) {
    return {
      runtimePayload: payload,
      persistedLegacyFields: [],
      persistedOnlyFields: [],
      conflictingFields: []
    };
  }
  const runtimePayload = projectionPayloadRuntimeCompatibilityView(payload);
  const persistedLegacyFields = Object.keys(payload.legacy ?? {}).sort();
  const persistedOnlyFields: string[] = [];
  const conflictingFields: string[] = [];
  for (const field of persistedLegacyFields) {
    if (!Object.prototype.hasOwnProperty.call(runtimePayload, field)) {
      persistedOnlyFields.push(field);
      continue;
    }
    if (!sameProjectionValue(runtimePayload[field], payload.legacy?.[field])) {
      conflictingFields.push(field);
    }
  }
  return {
    runtimePayload,
    persistedLegacyFields,
    persistedOnlyFields,
    conflictingFields
  };
}

export function projectionRuntimeCompatibilityCoverage(records: ProjectionRecord[]): ProjectionRuntimeCompatibilityNamespaceCoverage[] {
  const byNamespace = new Map<string, Map<string, { recordKeys: Set<string>; ownerIds: Set<string>; classification: ProjectionRuntimeCompatibilityFieldCoverageEntry["classification"] }>>();
  const namespaces = new Set<string>();
  for (const record of records) {
    namespaces.add(record.namespace);
    const inspection = inspectProjectionPayloadRuntimeCompatibility(record.payload);
    for (const field of inspection.persistedOnlyFields) {
      recordRuntimeCompatibilityGap(byNamespace, record, field, "requires-persisted-legacy-mirror");
    }
    for (const field of inspection.conflictingFields) {
      recordRuntimeCompatibilityGap(byNamespace, record, field, "runtime-value-conflict");
    }
  }

  return [...namespaces].sort().map((namespace) => {
    const fields = byNamespace.get(namespace) ?? new Map<string, { recordKeys: Set<string>; ownerIds: Set<string>; classification: ProjectionRuntimeCompatibilityFieldCoverageEntry["classification"] }>();
    return {
      namespace,
      fields: [...fields.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([field, entry]) => ({
        field,
        recordKeys: [...entry.recordKeys].sort(),
        ownerIds: [...entry.ownerIds].sort(),
        classification: entry.classification,
        migrationAction: entry.classification === "requires-persisted-legacy-mirror"
          ? "move-field-to-structured-payload-or-deprecate-compatibility-key"
          : "resolve-runtime-and-legacy-value-conflict"
      }))
    };
  });
}

export function projectionPayloadOwnedView(
  payload: Record<string, unknown>,
  fields: ProjectionPayloadFieldMetadata[]
): Record<string, unknown> {
  if (!isProjectionPayloadV2(payload)) return payload;
  const readable: Record<string, unknown> = {};
  for (const field of fields) {
    const resolved = resolveProjectionPayloadPath(payload, field.payloadPath);
    if (resolved.found) readable[field.field] = resolved.value;
  }
  return readable;
}

export function inspectProjectionPayloadOwnership(
  payload: Record<string, unknown>,
  fields: ProjectionPayloadFieldMetadata[]
): ProjectionPayloadOwnershipInspection {
  if (!isProjectionPayloadV2(payload)) {
    return { ownedPayload: payload, missingOwnedFields: [], mirrorOnlyFields: [] };
  }
  const ownedPayload = projectionPayloadOwnedView(payload, fields);
  const missingOwnedFields = fields
    .filter((field) => !resolveProjectionPayloadPath(payload, field.payloadPath).found)
    .map((field) => field.field);
  const declaredFields = new Set(fields.map((field) => field.field));
  const mirrorOnlyFields = Object.keys(payload.legacy ?? {})
    .filter((field) => !declaredFields.has(field))
    .sort();
  return { ownedPayload, missingOwnedFields, mirrorOnlyFields };
}

export function projectionRecordWithReadablePayload<T extends ProjectionRecord>(record: T): T {
  const payload = projectionPayloadLegacyView(record.payload);
  return payload === record.payload ? record : { ...record, payload };
}

export function projectionRecordWithOwnedPayload<T extends ProjectionRecord>(
  record: T,
  fields: ProjectionPayloadFieldMetadata[]
): T {
  const payload = projectionPayloadOwnedView(record.payload, fields);
  return payload === record.payload ? record : { ...record, payload };
}

export function projectionRecordWithOwnedPayloadForNamespace<T extends ProjectionRecord>(
  record: T,
  fieldsForNamespace: ProjectionPayloadFieldResolver
): T {
  return projectionRecordWithOwnedPayload(record, fieldsForNamespace(record.namespace));
}

export function projectionMirrorOnlyFieldInventory(
  records: ProjectionRecord[],
  fieldsForNamespace: ProjectionPayloadInventoryFieldResolver
): ProjectionMirrorOnlyNamespaceInventory[] {
  const declarations = declaredNamespacesByField(fieldsForNamespace());
  const byNamespace = new Map<string, Map<string, { recordKeys: Set<string>; ownerIds: Set<string> }>>();
  const namespaces = new Set<string>();

  for (const record of records) {
    namespaces.add(record.namespace);
    const fields = fieldsForNamespace(record.namespace);
    const inspection = inspectProjectionPayloadOwnership(record.payload, fields);
    for (const field of inspection.mirrorOnlyFields) {
      const namespaceFields = byNamespace.get(record.namespace) ?? new Map<string, { recordKeys: Set<string>; ownerIds: Set<string> }>();
      const entry = namespaceFields.get(field) ?? { recordKeys: new Set<string>(), ownerIds: new Set<string>() };
      entry.recordKeys.add(record.key);
      if (record.ownerId) entry.ownerIds.add(record.ownerId);
      namespaceFields.set(field, entry);
      byNamespace.set(record.namespace, namespaceFields);
    }
  }

  return [...namespaces].sort().map((namespace) => {
    const fields = byNamespace.get(namespace) ?? new Map<string, { recordKeys: Set<string>; ownerIds: Set<string> }>();
    return {
      namespace,
      fields: [...fields.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([field, entry]) => {
        const declaredInNamespaces = [...(declarations.get(field) ?? new Set<string>())]
          .filter((candidate) => candidate !== namespace)
          .sort();
        const declaredElsewhere = declaredInNamespaces.length > 0;
        return {
          field,
          recordKeys: [...entry.recordKeys].sort(),
          ownerIds: [...entry.ownerIds].sort(),
          declaredInNamespaces,
          classification: declaredElsewhere ? "declared-elsewhere-compatibility-leak" : "undeclared-legacy-compatibility-field",
          migrationAction: declaredElsewhere
            ? "keep-default-compatibility-and-migrate-callers-to-owned-surface-before-removal"
            : "declare-owner-or-drop-before-removal"
        };
      })
    };
  });
}

function resolveProjectionPayloadPath(
  payload: Record<string, unknown>,
  payloadPath?: string
): { found: boolean; value: unknown } {
  const parts = payloadPath?.trim().split(".").filter(Boolean) ?? [];
  if (!parts.length) return { found: false, value: undefined };
  let current: unknown = payload;
  for (const segment of parts) {
    if (!isRecord(current) || !Object.prototype.hasOwnProperty.call(current, segment)) {
      return { found: false, value: undefined };
    }
    current = current[segment];
  }
  return { found: true, value: current };
}

function declaredNamespacesByField(fields: ProjectionPayloadInventoryFieldMetadata[]): Map<string, Set<string>> {
  const declarations = new Map<string, Set<string>>();
  for (const field of fields) {
    if (!field.projectionNamespace) continue;
    const namespaces = declarations.get(field.field) ?? new Set<string>();
    namespaces.add(field.projectionNamespace);
    declarations.set(field.field, namespaces);
  }
  return declarations;
}

function recordRuntimeCompatibilityGap(
  byNamespace: Map<string, Map<string, { recordKeys: Set<string>; ownerIds: Set<string>; classification: ProjectionRuntimeCompatibilityFieldCoverageEntry["classification"] }>>,
  record: ProjectionRecord,
  field: string,
  classification: ProjectionRuntimeCompatibilityFieldCoverageEntry["classification"]
): void {
  const namespaceFields = byNamespace.get(record.namespace) ?? new Map<string, { recordKeys: Set<string>; ownerIds: Set<string>; classification: ProjectionRuntimeCompatibilityFieldCoverageEntry["classification"] }>();
  const entry = namespaceFields.get(field) ?? { recordKeys: new Set<string>(), ownerIds: new Set<string>(), classification };
  entry.recordKeys.add(record.key);
  if (record.ownerId) entry.ownerIds.add(record.ownerId);
  namespaceFields.set(field, entry);
  byNamespace.set(record.namespace, namespaceFields);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function sameProjectionValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  return JSON.stringify(left) === JSON.stringify(right);
}
