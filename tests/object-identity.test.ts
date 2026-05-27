import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  detectObjectIdentityConflicts,
  resolveAtomLinkObjectIdentity,
  resolveObjectIdentityMatches
} from "../src/core/object-identity";
import type { AtomLinkRecord, ObjectRecord } from "../src/types";

describe("object identity diagnostics", () => {
  it("detects duplicate basename, alias, and same-supertag names", () => {
    const objects = [
      object("a", "wallet", "钱包", "Banks/中国银行.md", "中国银行", ["BOC"]),
      object("b", "wallet", "钱包", "Wallets/中国银行.md", "中国银行", ["BOC"])
    ];

    const conflicts = detectObjectIdentityConflicts(objects);

    assert.ok(conflicts.some((conflict) => conflict.kind === "duplicate-basename" && conflict.objects.length === 2));
    assert.ok(conflicts.some((conflict) => conflict.kind === "duplicate-alias" && conflict.objects.length === 2));
    assert.ok(conflicts.some((conflict) => conflict.kind === "duplicate-supertag-name" && conflict.objects.length === 2));
  });

  it("resolves target and atom-link matches with explicit basis", () => {
    const objects = [
      object("a", "wallet", "钱包", "Banks/中国银行.md", "中国银行", ["BOC"]),
      object("b", "wallet", "钱包", "Wallets/中国银行.md", "中国银行", ["BOC"])
    ];

    assert.deepEqual(resolveObjectIdentityMatches(objects, "Banks/中国银行.md").map((match) => [match.object.objectId, match.basis]), [["a", "targetPath"], ["b", "basename"]]);
    assert.deepEqual(resolveObjectIdentityMatches(objects, "BOC").map((match) => [match.object.objectId, match.basis]), [["a", "alias"], ["b", "alias"]]);

    const link: AtomLinkRecord = { id: "l1", atomId: "bill", targetPath: "Banks/中国银行.md", targetName: "中国银行", role: "wallet", position: 0 };
    assert.deepEqual(resolveAtomLinkObjectIdentity(link, objects).map((match) => [match.object.objectId, match.basis]), [["a", "targetPath"], ["b", "targetName"]]);
  });
});

function object(
  id: string,
  objectType: string,
  supertag: string,
  sourcePath: string,
  name: string,
  aliases: string[]
): ObjectRecord {
  return {
    objectId: id,
    objectType,
    supertag,
    sourcePath,
    name,
    aliases,
    props: {},
    sourceHash: "hash"
  };
}
