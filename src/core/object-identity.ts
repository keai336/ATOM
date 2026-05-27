import type { AtomLinkRecord, ObjectRecord } from "../types";

export type ObjectIdentityMatchBasis = "targetPath" | "targetName" | "alias" | "basename";

export interface ObjectIdentityMatch {
  object: ObjectRecord;
  basis: ObjectIdentityMatchBasis;
  matchedValue: string;
}

export interface ObjectIdentityConflict {
  kind: "duplicate-basename" | "duplicate-alias" | "duplicate-supertag-name";
  value: string;
  objects: ObjectRecord[];
}

export function normalizeObjectIdentityValue(value: unknown): string {
  return String(value ?? "")
    .replace(/^\s*\[\[/, "")
    .replace(/\]\]\s*$/, "")
    .replace(/\|.*$/, "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\.md$/i, "")
    .trim()
    .toLowerCase();
}

export function objectBasename(value: unknown): string {
  const normalized = String(value ?? "").replace(/\\/g, "/").replace(/\.md$/i, "");
  return normalized.split("/").filter(Boolean).pop()?.trim() ?? normalized.trim();
}

export function objectIdentityLabel(object: ObjectRecord): string {
  return object.name?.trim() || objectBasename(object.sourcePath) || object.sourcePath;
}

export function objectIdentitySummary(object: ObjectRecord): string {
  const label = objectIdentityLabel(object);
  const type = [object.supertag, object.objectType].filter(Boolean).join("/");
  return `${label} <${object.sourcePath}>${type ? ` · ${type}` : ""}`;
}

export function objectIdentityTargetValues(object: ObjectRecord): string[] {
  return [
    object.sourcePath,
    object.name,
    ...object.aliases,
    objectBasename(object.sourcePath)
  ].filter(Boolean);
}

export function resolveObjectIdentityMatches(objects: ObjectRecord[], target: string): ObjectIdentityMatch[] {
  const targetValue = normalizeObjectIdentityValue(target);
  const targetBase = normalizeObjectIdentityValue(objectBasename(target));
  const result = new Map<string, ObjectIdentityMatch>();
  for (const object of objects) {
    pushObjectMatch(result, object, "targetPath", object.sourcePath, targetValue);
    pushObjectMatch(result, object, "targetName", object.name, targetValue);
    for (const alias of object.aliases) pushObjectMatch(result, object, "alias", alias, targetValue);
    pushObjectMatch(result, object, "basename", objectBasename(object.sourcePath), targetBase);
  }
  return [...result.values()];
}

export function resolveAtomLinkObjectIdentity(link: AtomLinkRecord, objects: ObjectRecord[]): ObjectIdentityMatch[] {
  const result = new Map<string, ObjectIdentityMatch>();
  for (const object of objects) {
    pushObjectMatch(result, object, "targetPath", object.sourcePath, normalizeObjectIdentityValue(link.targetPath));
    pushObjectMatch(result, object, "targetName", object.name, normalizeObjectIdentityValue(link.targetName));
    if (link.alias) {
      pushObjectMatch(result, object, "alias", object.name, normalizeObjectIdentityValue(link.alias));
      for (const alias of object.aliases) pushObjectMatch(result, object, "alias", alias, normalizeObjectIdentityValue(link.alias));
    }
    pushObjectMatch(result, object, "basename", objectBasename(object.sourcePath), normalizeObjectIdentityValue(objectBasename(link.targetPath || link.targetName)));
  }
  return [...result.values()];
}

export function detectObjectIdentityConflicts(objects: ObjectRecord[]): ObjectIdentityConflict[] {
  const conflicts: ObjectIdentityConflict[] = [];
  const basenameGroups = groupObjects(objects, (object) => normalizeObjectIdentityValue(objectBasename(object.sourcePath)));
  const aliasGroups = groupObjects(objects.flatMap((object) => object.aliases.map((alias) => ({ object, alias }))), (row) => normalizeObjectIdentityValue(row.alias));
  const supertagNameGroups = groupObjects(objects, (object) => `${normalizeObjectIdentityValue(object.supertag)}:${normalizeObjectIdentityValue(object.name)}`);

  for (const [value, rows] of basenameGroups) {
    if (value && rows.length > 1) conflicts.push({ kind: "duplicate-basename", value, objects: rows });
  }
  for (const [value, rows] of aliasGroups) {
    const grouped = uniqueObjects(rows.map((row) => row.object));
    if (value && grouped.length > 1) conflicts.push({ kind: "duplicate-alias", value, objects: grouped });
  }
  for (const [value, rows] of supertagNameGroups) {
    const [, name] = value.split(":");
    if (name && rows.length > 1) conflicts.push({ kind: "duplicate-supertag-name", value: name, objects: rows });
  }
  return conflicts;
}

export function objectIdentityBasisLabel(basis: ObjectIdentityMatchBasis | undefined): string {
  if (basis === "targetPath") return "路径";
  if (basis === "targetName") return "名称";
  if (basis === "alias") return "别名";
  if (basis === "basename") return "文件名";
  return "未知依据";
}

function pushObjectMatch(
  result: Map<string, ObjectIdentityMatch>,
  object: ObjectRecord,
  basis: ObjectIdentityMatchBasis,
  objectValue: unknown,
  targetValue: string
): void {
  const normalized = normalizeObjectIdentityValue(objectValue);
  if (!normalized || !targetValue || normalized !== targetValue || result.has(object.objectId)) return;
  result.set(object.objectId, { object, basis, matchedValue: String(objectValue ?? "") });
}

function groupObjects<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const itemKey = key(item);
    if (!itemKey) continue;
    const rows = groups.get(itemKey);
    if (rows) rows.push(item);
    else groups.set(itemKey, [item]);
  }
  return groups;
}

function uniqueObjects(objects: ObjectRecord[]): ObjectRecord[] {
  const result = new Map<string, ObjectRecord>();
  for (const object of objects) result.set(object.objectId, object);
  return [...result.values()];
}
