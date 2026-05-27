import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PROJECTION_PAYLOAD_SCHEMA_V2,
  inspectProjectionPayloadRuntimeCompatibility,
  isProjectionPayloadV2,
  projectionPayloadLegacyView,
  projectionRecordWithReadablePayload,
  projectionPayloadRuntimeCompatibilityView,
  readProjectionPayloadField,
  readProjectionPayloadPath
} from "../src/projection/projection-payload";
import type { ProjectionRecord } from "../src/types";

describe("Projection payload metadata path", () => {
  it("reads legacy flattened payloads and projection-payload@2 envelopes through one adapter", () => {
    const legacy = { currentBalance: 10, atomCount: 2 };
    assert.equal(readProjectionPayloadField(legacy, "currentBalance", { field: "currentBalance", payloadPath: "app.wallet.currentBalance", legacyFlattened: true }), 10);
    assert.equal(projectionPayloadLegacyView(legacy), legacy);

    const envelope = {
      schema: PROJECTION_PAYLOAD_SCHEMA_V2,
      namespace: "walletSummary",
      ownerId: "wallets/main.md",
      generatedAt: 123,
      common: { objectId: "wallets/main.md", atomCount: 2 },
      app: { wallet: { currentBalance: 25, availableCredit: 100 } },
      facets: { fieldFacets: ["信用"] },
      legacy: { balance: 25 }
    };

    assert.equal(isProjectionPayloadV2(envelope), true);
    assert.equal(readProjectionPayloadPath(envelope, "app.wallet.currentBalance"), 25);
    assert.equal(readProjectionPayloadField(envelope, "currentBalance", { field: "currentBalance", payloadPath: "app.wallet.currentBalance", legacyFlattened: true }), 25);
    assert.equal(readProjectionPayloadField(envelope, "balance", { field: "balance", payloadPath: "app.wallet.balance", legacyFlattened: true }), 25);
    assert.deepEqual(projectionPayloadLegacyView(envelope), {
      objectId: "wallets/main.md",
      atomCount: 2,
      currentBalance: 25,
      availableCredit: 100,
      fieldFacets: ["信用"],
      balance: 25
    });
    assert.deepEqual(projectionPayloadRuntimeCompatibilityView(envelope), {
      objectId: "wallets/main.md",
      atomCount: 2,
      currentBalance: 25,
      availableCredit: 100,
      fieldFacets: ["信用"]
    });
    assert.deepEqual(inspectProjectionPayloadRuntimeCompatibility(envelope), {
      runtimePayload: {
        objectId: "wallets/main.md",
        atomCount: 2,
        currentBalance: 25,
        availableCredit: 100,
        fieldFacets: ["信用"]
      },
      persistedLegacyFields: ["balance"],
      persistedOnlyFields: ["balance"],
      conflictingFields: []
    });
  });

  it("keeps projection records readable without changing persisted payload writes", () => {
    const record: ProjectionRecord = {
      projectionId: "walletSummary:wallets/main.md",
      namespace: "walletSummary",
      key: "wallets/main.md",
      ownerType: "object",
      ownerId: "wallets/main.md",
      payload: {
        schema: PROJECTION_PAYLOAD_SCHEMA_V2,
        namespace: "walletSummary",
        generatedAt: 123,
        common: { objectId: "wallets/main.md" },
        app: { wallet: { currentBalance: 33 } },
        legacy: { balance: 33 }
      },
      dependencies: ["wallets/main.md"],
      dirty: false,
      computedAt: 123,
      version: "walletSummary@9"
    };

    const readable = projectionRecordWithReadablePayload(record);
    assert.equal(readable.version, "walletSummary@9");
    assert.equal(readable.payload.currentBalance, 33);
    assert.equal(readable.payload.balance, 33);
    assert.equal(record.payload.schema, PROJECTION_PAYLOAD_SCHEMA_V2);
  });
});
