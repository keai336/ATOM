import type { PrismPresetV1, UserPrismPresetV1 } from "../prism/prism-presets";
import {
  PRISM_BUILDER_EMPTY_SOURCE_LABEL,
  prismBuilderSourceLabelForAppPreset,
  prismBuilderStateFromAppPreset,
  prismBuilderStateFromUserPreset,
  type PrismBuilderStateFields
} from "./prism-builder-state";

export type PrismBuilderPresetBindingState = Omit<PrismBuilderStateFields, "params">;

export interface PrismBuilderPresetBindingsInput {
  state: PrismBuilderPresetBindingState;
  appPresets: PrismPresetV1[];
  userPresets: UserPrismPresetV1[];
  appLabel(preset: PrismPresetV1): string;
  findAppPreset(id: string): PrismPresetV1 | null | undefined;
  applyState(state: PrismBuilderStateFields): void;
  applyBindingState(state: PrismBuilderPresetBindingState): void;
  normalize(): void;
  rerender(): void;
}

export interface PrismBuilderPresetBindings {
  appOptions: Array<[string, string]>;
  userOptions: Array<[string, string]>;
  selectAppPreset(id: string, rerender?: boolean): void;
  selectUserPreset(id: string): void;
}

export function createPrismBuilderPresetBindings(
  input: PrismBuilderPresetBindingsInput
): PrismBuilderPresetBindings {
  return {
    appOptions: [
      ["", "不使用应用预设"],
      ...input.appPresets.map((preset): [string, string] => [
        preset.id,
        `${preset.label} · ${input.appLabel(preset)}`
      ])
    ],
    userOptions: [
      ["", "不使用我的预设"],
      ...input.userPresets.map((preset): [string, string] => [preset.id, preset.label])
    ],
    selectAppPreset(id, rerender = true) {
      if (id) {
        const preset = input.findAppPreset(id);
        if (!preset) return;
        input.applyState(prismBuilderStateFromAppPreset(preset));
        input.normalize();
        if (rerender) input.rerender();
        return;
      }
      input.applyBindingState({
        activeAppPresetId: "",
        activeUserPresetId: input.state.activeUserPresetId,
        sourceLabel: input.state.activeUserPresetId ? input.state.sourceLabel : PRISM_BUILDER_EMPTY_SOURCE_LABEL,
        dirty: true
      });
      input.rerender();
    },
    selectUserPreset(id) {
      if (id) {
        const preset = input.userPresets.find((item) => item.id === id);
        if (!preset) return;
        input.applyState(prismBuilderStateFromUserPreset(preset));
        input.normalize();
        input.rerender();
        return;
      }
      input.applyBindingState({
        activeAppPresetId: input.state.activeAppPresetId,
        activeUserPresetId: "",
        sourceLabel: prismBuilderSourceLabelForAppPreset(input.findAppPreset(input.state.activeAppPresetId)),
        dirty: true
      });
      input.rerender();
    }
  };
}
