import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  semanticCompare,
  semanticCompileRange,
  semanticDateDayKey,
  semanticIsEmpty,
  semanticNormalizePath,
  semanticNormalizeScalar,
  semanticNumeric,
  semanticSortCompare
} from "../src/core/semantic-operators";

describe("semantic operators", () => {
  it("normalizes scalar, numeric, empty, and sort comparisons", () => {
    assert.equal(semanticNormalizeScalar("  Coffee "), "coffee");
    assert.equal(semanticNumeric("42"), 42);
    assert.equal(semanticIsEmpty("  "), true);
    assert.equal(semanticIsEmpty([]), true);
    assert.equal(semanticSortCompare("2", "10", "asc"), -8);
  });

  it("compares calendar-day fields across timestamps and date strings", () => {
    const afternoon = Date.parse("2026-05-25T15:30:00.000Z");
    const midnight = Date.parse("2026-05-25T00:00:00.000Z");
    assert.equal(semanticDateDayKey(afternoon), "2026-05-25");
    assert.equal(semanticCompare(afternoon, "=", midnight, { field: "occurredAt" }), true);
    assert.equal(semanticCompare("2026-05-25", "=", "2026-05-25T20:00:00.000Z", { field: "billDate" }), true);
  });

  it("normalizes paths for source and target path comparisons", () => {
    assert.equal(semanticNormalizePath("\\Daily\\2026-05-25.md"), "daily/2026-05-25.md");
    assert.equal(semanticCompare("Daily/2026-05-25.md", "startsWith", "daily\\2026", { field: "sourcePath" }), true);
    assert.equal(semanticCompare("Projects/Alpha.md", "contains", "projects\\alpha", { field: "targetPath" }), true);
  });

  it("compiles stable range rules for higher-level builders", () => {
    assert.deepEqual(semanticCompileRange(1, 5), [
      { operator: ">=", value: 1 },
      { operator: "<=", value: 5 }
    ]);
    assert.deepEqual(semanticCompileRange("2026-05-01", "2026-06-01", { includeTo: false }), [
      { operator: ">=", value: "2026-05-01" },
      { operator: "<", value: "2026-06-01" }
    ]);
  });
});
