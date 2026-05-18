import { PARSER_VERSION } from "../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";
import { appDocField, appDocs, appView } from "../app-contract-helpers";
import {
  diaryProfileViewTemplate,
  eventStreamViewTemplate
} from "./templates";

export function createActivityApplicationContract(_input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition {
  return {
    id: "activity",
    label: "Activity",
    namespace: "activity",
    version: `activity@${PARSER_VERSION}`,
    description: "Event and diary timeline infrastructure over indexed event and bill atoms.",
    bindings: {
      atoms: [
        { type: "event", atomRef: "event", description: "Daily event and activity atoms." },
        { type: "bill", atomRef: "bill", description: "Diary profile also shows bill atoms from the same source file." }
      ]
    },
    resources: {
      metrics: [
        { key: "activity.renderCount", unit: "count", description: "Activity view render count." }
      ]
    },
    templates: [eventStreamViewTemplate, diaryProfileViewTemplate],
    views: [
      appView("activity.event-stream", "Event stream", "event-stream", "mixed", ["activity.event-stream.view"]),
      appView("activity.diary-profile", "Diary profile", "diary-profile", "mixed", ["activity.diary-profile.view"])
    ],
    docs: appDocs(
      "Activity",
      "Activity views consume shared Markdown atoms. Diary profile is a source-file profile: it reads the current diary file or an explicit path and renders that day's events, bills, related files, and activity density.",
      "```lifeos-view\ntype: diary-profile\n```",
      [
        appDocField("type", "string", true, "Use diary-profile or event-stream."),
        appDocField("path", "string", false, "Optional diary file path. Empty means current file.")
      ],
      [
        "diary-profile is the plugin counterpart of the old JS diary profile.",
        "It consumes both event and bill atoms from the diary source file.",
        "event-stream is a global activity list over event atoms."
      ]
    )
  };
}
