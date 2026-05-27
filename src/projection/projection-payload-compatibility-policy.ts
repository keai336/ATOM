export const PROJECTION_PAYLOAD_COMPATIBILITY_POLICY_SCHEMA = "projection-payload-compatibility-policy@1";

export type ProjectionPayloadCompatibilitySurfaceStatus =
  | "stable-compatibility"
  | "preferred-owned-migration"
  | "deprecated-persisted-compatibility";

export interface ProjectionPayloadCompatibilitySurface {
  id: "default-flattened-compatibility" | "explicit-owned-projection" | "persisted-legacy-mirror";
  status: ProjectionPayloadCompatibilitySurfaceStatus;
  publicContract: string;
  readSurfaces: string[];
  removalState: "not-planned" | "no-go-until-versioned-signoff";
}

export interface ProjectionPayloadCompatibilityRemovalGate {
  id: string;
  label: string;
  required: boolean;
}

export interface ProjectionPayloadCompatibilityPolicy {
  schema: typeof PROJECTION_PAYLOAD_COMPATIBILITY_POLICY_SCHEMA;
  sourceLine: string;
  defaultSurface: ProjectionPayloadCompatibilitySurface;
  ownedSurface: ProjectionPayloadCompatibilitySurface;
  persistedLegacyMirror: ProjectionPayloadCompatibilitySurface;
  removalGates: ProjectionPayloadCompatibilityRemovalGate[];
  strictGateInterpretation: string;
}

export interface ProjectionPayloadCompatibilityRemovalEvidence {
  mirrorOnlyInventoryComplete?: boolean;
  undeclaredMirrorOnlyFields?: number;
  defaultSurfaceDecision?: "stable-compatibility" | "deprecated-with-window";
  consumerMigrationGuide?: boolean;
  thirdPartyConsumerAudit?: boolean;
  runtimeCompatibilityAdapter?: boolean;
  projectionVersionBumpPlanned?: boolean;
  rebuildPlan?: boolean;
  freshUpgradeRollbackEvidence?: boolean;
  releaseSignoffEvidence?: boolean;
}

export interface ProjectionPayloadCompatibilityRemovalReadiness {
  ready: boolean;
  missingGateIds: string[];
  decision: "go" | "no-go";
}

export const PROJECTION_PAYLOAD_COMPATIBILITY_POLICY: ProjectionPayloadCompatibilityPolicy = {
  schema: PROJECTION_PAYLOAD_COMPATIBILITY_POLICY_SCHEMA,
  sourceLine: "atom@1.3.0-rc.11-source-continuation",
  defaultSurface: {
    id: "default-flattened-compatibility",
    status: "stable-compatibility",
    publicContract: "Default projection reads return a flattened compatibility payload unless a caller explicitly opts into owned payloads.",
    readSurfaces: [
      "ReadonlyIndexStore.queryProjections",
      "query.projections",
      "executeQuery projectionPayload default",
      "ProjectionQueryService.query",
      "ProjectionQueryService.byNamespace"
    ],
    removalState: "not-planned"
  },
  ownedSurface: {
    id: "explicit-owned-projection",
    status: "preferred-owned-migration",
    publicContract: "New migration-aware callers should request owner-owned projection payloads explicitly.",
    readSurfaces: [
      "ReadonlyIndexStore.queryOwnedProjections",
      "query.projectionsOwned",
      "executeQuery projectionPayload owned",
      "ProjectionQueryService.queryOwned",
      "ProjectionQueryService.byNamespaceOwned"
    ],
    removalState: "not-planned"
  },
  persistedLegacyMirror: {
    id: "persisted-legacy-mirror",
    status: "deprecated-persisted-compatibility",
    publicContract: "Persisted payload.legacy exists only to back compatibility reads during the migration window.",
    readSurfaces: [
      "projectionPayloadLegacyView",
      "readProjectionPayloadField legacy fallback",
      "projectionRecordWithReadablePayload"
    ],
    removalState: "no-go-until-versioned-signoff"
  },
  removalGates: [
    { id: "mirror-only-inventory", label: "Mirror-only fields are inventoried and classified.", required: true },
    { id: "undeclared-mirror-only-zero", label: "No undeclared mirror-only fields remain.", required: true },
    { id: "default-surface-decision", label: "Default flattened compatibility is either declared long-term stable or has a deprecation window.", required: true },
    { id: "consumer-migration-guide", label: "Owned-surface migration examples exist for Extension API, Script, Query, and Consumer callers.", required: true },
    { id: "third-party-consumer-audit", label: "External and third-party projection consumers have been audited.", required: true },
    { id: "runtime-compatibility-adapter", label: "If default compatibility stays stable, a runtime adapter replaces persisted mirror dependency.", required: true },
    { id: "projection-version-bump-plan", label: "Affected projection namespaces have a version bump plan.", required: true },
    { id: "rebuild-plan", label: "Startup rebuild and dirty namespace strategy are documented.", required: true },
    { id: "fresh-upgrade-rollback-evidence", label: "Fresh install, upgrade, rollback, and rebuild evidence exists.", required: true },
    { id: "release-signoff-evidence", label: "Release package, install, acceptance, performance, and UI evidence exists for the removal line.", required: true }
  ],
  strictGateInterpretation: "Strict automation fails on failed gates. Registered warnings remain compatibility debt and are not release blockers by themselves."
};

export function evaluateProjectionPayloadCompatibilityRemoval(
  evidence: ProjectionPayloadCompatibilityRemovalEvidence,
  policy: ProjectionPayloadCompatibilityPolicy = PROJECTION_PAYLOAD_COMPATIBILITY_POLICY
): ProjectionPayloadCompatibilityRemovalReadiness {
  const missingGateIds = policy.removalGates
    .filter((gate) => gate.required && !gateSatisfied(gate.id, evidence))
    .map((gate) => gate.id);
  return {
    ready: missingGateIds.length === 0,
    missingGateIds,
    decision: missingGateIds.length === 0 ? "go" : "no-go"
  };
}

function gateSatisfied(id: string, evidence: ProjectionPayloadCompatibilityRemovalEvidence): boolean {
  switch (id) {
    case "mirror-only-inventory":
      return evidence.mirrorOnlyInventoryComplete === true;
    case "undeclared-mirror-only-zero":
      return evidence.undeclaredMirrorOnlyFields === 0;
    case "default-surface-decision":
      return evidence.defaultSurfaceDecision === "stable-compatibility" || evidence.defaultSurfaceDecision === "deprecated-with-window";
    case "consumer-migration-guide":
      return evidence.consumerMigrationGuide === true;
    case "third-party-consumer-audit":
      return evidence.thirdPartyConsumerAudit === true;
    case "runtime-compatibility-adapter":
      return evidence.defaultSurfaceDecision === "deprecated-with-window" || evidence.runtimeCompatibilityAdapter === true;
    case "projection-version-bump-plan":
      return evidence.projectionVersionBumpPlanned === true;
    case "rebuild-plan":
      return evidence.rebuildPlan === true;
    case "fresh-upgrade-rollback-evidence":
      return evidence.freshUpgradeRollbackEvidence === true;
    case "release-signoff-evidence":
      return evidence.releaseSignoffEvidence === true;
    default:
      return false;
  }
}
