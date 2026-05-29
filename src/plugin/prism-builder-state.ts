import type { PrismPresetV1, UserPrismPresetV1 } from "../prism/prism-presets";
import { USER_PRISM_PRESET_SCHEMA_V1 } from "../prism/prism-presets";
import { prismSpecToParams } from "../prism/prism-serializer";
import type { PrismSpecV1 } from "../prism/prism-spec";

export const PRISM_BUILDER_EMPTY_SOURCE_LABEL = "空白配置";
export const PRISM_BUILDER_CURRENT_VIEW_SOURCE_LABEL = "当前视图";

export const PRISM_BUILDER_DEFAULT_PARAMS: Record<string, string> = {
  schema: "prism@1",
  source: "atoms",
  scope: "all",
  groupBy: "tag",
  measure: "count",
  visual: "rank",
  title: "标签分布"
};

export interface PrismBuilderStateFields {
  params: Record<string, string>;
  activeAppPresetId: string;
  activeUserPresetId: string;
  sourceLabel: string;
  dirty: boolean;
}

export interface CreateUserPrismPresetInput {
  label: string;
  spec: PrismSpecV1;
  now: number;
  activeAppPresetId?: string;
  activeAppPresetAppId?: string;
  fromViewBlock?: boolean;
}

export function createInitialPrismBuilderState(initialParams: Record<string, string> = {}): PrismBuilderStateFields {
  const hasInitialParams = Object.keys(initialParams).length > 0;
  return {
    params: hasInitialParams
      ? { schema: "prism@1", source: "atoms", ...initialParams }
      : { ...PRISM_BUILDER_DEFAULT_PARAMS },
    activeAppPresetId: "",
    activeUserPresetId: "",
    sourceLabel: hasInitialParams ? PRISM_BUILDER_CURRENT_VIEW_SOURCE_LABEL : PRISM_BUILDER_EMPTY_SOURCE_LABEL,
    dirty: false
  };
}

export function prismBuilderStateFromAppPreset(preset: PrismPresetV1): PrismBuilderStateFields {
  return {
    params: prismBuilderParamsFromSpec(preset.spec),
    activeAppPresetId: preset.id,
    activeUserPresetId: "",
    sourceLabel: prismBuilderSourceLabelForAppPreset(preset),
    dirty: false
  };
}

export function prismBuilderStateFromUserPreset(preset: UserPrismPresetV1): PrismBuilderStateFields {
  return {
    params: prismBuilderParamsFromSpec(preset.spec),
    activeAppPresetId: preset.origin?.presetId ?? "",
    activeUserPresetId: preset.id,
    sourceLabel: prismBuilderSourceLabelForUserPreset(preset),
    dirty: false
  };
}

export function prismBuilderParamsFromSpec(spec: PrismSpecV1): Record<string, string> {
  return { ...PRISM_BUILDER_DEFAULT_PARAMS, ...prismSpecToParams(spec) };
}

export function prismBuilderSourceLabelForAppPreset(preset?: Pick<PrismPresetV1, "label"> | null): string {
  return preset ? `应用预设：${preset.label}` : PRISM_BUILDER_EMPTY_SOURCE_LABEL;
}

export function prismBuilderSourceLabelForUserPreset(preset: Pick<UserPrismPresetV1, "label">): string {
  return `我的预设：${preset.label}`;
}

export function prismBuilderSourceLabelAfterUserPresetDelete(appPreset?: Pick<PrismPresetV1, "label"> | null): string {
  return appPreset ? prismBuilderSourceLabelForAppPreset(appPreset) : PRISM_BUILDER_EMPTY_SOURCE_LABEL;
}

export function prismBuilderUserPresetDefaultTitle(params: Record<string, string>, sourceLabel: string): string {
  return params.title || sourceLabel.replace(/^应用预设：|^我的预设：/, "") || "我的 Prism 预设";
}

export function createUserPrismPreset(input: CreateUserPrismPresetInput): UserPrismPresetV1 {
  return {
    schema: USER_PRISM_PRESET_SCHEMA_V1,
    id: `user.${slug(input.label)}.${input.now.toString(36)}`,
    label: input.label,
    origin: input.activeAppPresetId
      ? { kind: "app-preset", presetId: input.activeAppPresetId, appId: input.activeAppPresetAppId }
      : { kind: input.fromViewBlock ? "view-block" : "blank" },
    spec: input.spec,
    createdAt: input.now,
    updatedAt: input.now
  };
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-").replace(/^-+|-+$/g, "") || "preset";
}
