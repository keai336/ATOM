import type { ViewRegistry } from "../view-registry";
import * as Shared from "./shared";

type ProfileActivityModel = Shared.ProfileActivityModel;

const {
  ViewKit,
  formatMoney,
  formatSignedNumber,
  currentFilePath,
  objectTypeLabel,
  renderConfigModule,
  renderDebugPanelIfRequested,
  renderObjectIdentityModule,
  renderProfileActivitySections,
  renderProfileExplanationIfDebugRequested,
  selectorFromParams
} = Shared;

export function registerObjectProfileView(
  registry: ViewRegistry
): void {
  registry.register("object-profile", async (container, context, params) => {
      const dataset = await context.consumers.object.profile(selectorFromParams(params, currentFilePath(context)));
      const profile = dataset.items[0] as ProfileActivityModel;
      if (!profile.object && !(profile.timeline ?? []).length) {
        ViewKit.renderEmptyState(container, "未匹配到对象", "请在对象页使用该视图，或在 atom-view 中显式提供 path/name。");
        return;
      }
      ViewKit.renderMetricCards(container, {
        类型: objectTypeLabel(profile.object?.objectType),
        原子: dataset.metrics?.atoms ?? profile.timeline?.length ?? 0,
        事件: profile.events?.length ?? 0,
        交易: profile.transactions?.length ?? 0,
        总时长: formatSignedNumber(dataset.metrics?.totalTime ?? 0),
        净额: formatMoney(dataset.metrics?.net ?? 0)
      });
      renderObjectIdentityModule(container, context, profile, "对象画像");
      renderConfigModule(container, profile, "对象属性");
      renderProfileExplanationIfDebugRequested(container, context, params, dataset);
      renderProfileActivitySections(container, context, profile, {
        kind: "object-profile",
        title: "对象活动",
        emptyTitle: "暂无对象活动",
        filterPlaceholder: "筛选对象事件或交易"
      });
      renderDebugPanelIfRequested(container, params, dataset, "ObjectProfile Debug");
    });
}


