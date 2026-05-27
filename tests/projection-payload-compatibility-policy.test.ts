import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  evaluateProjectionPayloadCompatibilityRemoval,
  PROJECTION_PAYLOAD_COMPATIBILITY_POLICY
} from "../src/projection/projection-payload-compatibility-policy";

describe("Projection payload compatibility policy", () => {
  it("keeps default flattened reads stable while preferring explicit owned migration reads", () => {
    const policy = PROJECTION_PAYLOAD_COMPATIBILITY_POLICY;

    assert.equal(policy.schema, "projection-payload-compatibility-policy@1");
    assert.equal(policy.defaultSurface.status, "stable-compatibility");
    assert.equal(policy.defaultSurface.removalState, "not-planned");
    assert.ok(policy.defaultSurface.readSurfaces.includes("ReadonlyIndexStore.queryProjections"));
    assert.equal(policy.ownedSurface.status, "preferred-owned-migration");
    assert.ok(policy.ownedSurface.readSurfaces.includes("ReadonlyIndexStore.queryOwnedProjections"));
    assert.equal(policy.persistedLegacyMirror.status, "deprecated-persisted-compatibility");
    assert.equal(policy.persistedLegacyMirror.removalState, "no-go-until-versioned-signoff");
    assert.match(policy.strictGateInterpretation, /Strict automation fails on failed gates/);
  });

  it("keeps the current M22.44 evidence as no-go for persisted mirror removal", () => {
    const readiness = evaluateProjectionPayloadCompatibilityRemoval({
      mirrorOnlyInventoryComplete: true,
      undeclaredMirrorOnlyFields: 0,
      defaultSurfaceDecision: "stable-compatibility"
    });

    assert.equal(readiness.ready, false);
    assert.equal(readiness.decision, "no-go");
    assert.equal(readiness.missingGateIds.includes("mirror-only-inventory"), false);
    assert.equal(readiness.missingGateIds.includes("undeclared-mirror-only-zero"), false);
    assert.equal(readiness.missingGateIds.includes("runtime-compatibility-adapter"), true);
    assert.equal(readiness.missingGateIds.includes("third-party-consumer-audit"), true);
    assert.equal(readiness.missingGateIds.includes("release-signoff-evidence"), true);
  });

  it("requires a runtime adapter only when default compatibility stays long-term stable", () => {
    const completeEvidence = {
      mirrorOnlyInventoryComplete: true,
      undeclaredMirrorOnlyFields: 0,
      consumerMigrationGuide: true,
      thirdPartyConsumerAudit: true,
      projectionVersionBumpPlanned: true,
      rebuildPlan: true,
      freshUpgradeRollbackEvidence: true,
      releaseSignoffEvidence: true
    };

    assert.deepEqual(
      evaluateProjectionPayloadCompatibilityRemoval({
        ...completeEvidence,
        defaultSurfaceDecision: "stable-compatibility"
      }).missingGateIds,
      ["runtime-compatibility-adapter"]
    );

    assert.equal(
      evaluateProjectionPayloadCompatibilityRemoval({
        ...completeEvidence,
        defaultSurfaceDecision: "stable-compatibility",
        runtimeCompatibilityAdapter: true
      }).decision,
      "go"
    );

    assert.equal(
      evaluateProjectionPayloadCompatibilityRemoval({
        ...completeEvidence,
        defaultSurfaceDecision: "deprecated-with-window"
      }).decision,
      "go"
    );
  });

  it("documents the policy and keeps warning gates classified as compatibility debt", () => {
    const report = readFileSync("reports/m22.45-projection-payload-compatibility-deprecation-policy-2026-05-27.zh.md", "utf8");
    const goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
    const evidence = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");
    const fullAudit = readFileSync("reports/current-semantic-system-full-optimization-audit-2026-05-27.zh.md", "utf8");

    assert.match(report, /projection-payload-compatibility-policy@1/);
    assert.match(report, /0 fail/);
    assert.match(report, /warning/);
    assert.match(report, /No-Go/);
    assert.match(goal, /M22\.45 Projection Payload Compatibility Deprecation Policy/);
    assert.match(evidence, /Projection Payload Compatibility Deprecation Policy/);
    assert.match(fullAudit, /M22\.45/);
  });
});
