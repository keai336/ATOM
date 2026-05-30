import type { PrismPresetV1, UserPrismPresetV1 } from "../prism/prism-presets";
import { parsePrismParams, serializePrismBlock } from "../prism/prism-serializer";
import {
  createUserPrismPreset,
  prismBuilderSourceLabelAfterUserPresetDelete
} from "./prism-builder-state";

export interface PrismBuilderCreateUserPresetInput {
  label: string;
  params: Record<string, string>;
  now: number;
  activeAppPresetId?: string;
  activeAppPresetAppId?: string;
  fromViewBlock?: boolean;
}

export interface PrismBuilderDeleteUserPresetResult {
  userPrismPresets: UserPrismPresetV1[];
  activeUserPresetId: "";
  sourceLabel: string;
  dirty: true;
}

export function prismBuilderMarkdownFromParams(params: Record<string, string>): string {
  return serializePrismBlock(parsePrismParams(params));
}

export function prismBuilderUserPresetFromParams(input: PrismBuilderCreateUserPresetInput): UserPrismPresetV1 {
  return createUserPrismPreset({
    label: input.label,
    spec: parsePrismParams(input.params),
    now: input.now,
    activeAppPresetId: input.activeAppPresetId,
    activeAppPresetAppId: input.activeAppPresetAppId,
    fromViewBlock: input.fromViewBlock
  });
}

export function prismBuilderUpdatedUserPreset(
  preset: UserPrismPresetV1,
  params: Record<string, string>,
  now: number
): UserPrismPresetV1 {
  return {
    ...preset,
    spec: parsePrismParams(params),
    updatedAt: now
  };
}

export function prismBuilderPrependUserPreset(
  userPrismPresets: UserPrismPresetV1[],
  preset: UserPrismPresetV1
): UserPrismPresetV1[] {
  return [preset, ...userPrismPresets];
}

export function prismBuilderReplaceUserPreset(
  userPrismPresets: UserPrismPresetV1[],
  preset: UserPrismPresetV1
): UserPrismPresetV1[] {
  return userPrismPresets.map((item) => item.id === preset.id ? preset : item);
}

export function prismBuilderDeleteUserPreset(
  userPrismPresets: UserPrismPresetV1[],
  presetId: string,
  activeAppPreset?: Pick<PrismPresetV1, "label"> | null
): PrismBuilderDeleteUserPresetResult {
  return {
    userPrismPresets: userPrismPresets.filter((item) => item.id !== presetId),
    activeUserPresetId: "",
    sourceLabel: prismBuilderSourceLabelAfterUserPresetDelete(activeAppPreset),
    dirty: true
  };
}
