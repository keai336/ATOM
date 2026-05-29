import type { ViewRegistry } from "../../../view/view-registry";
import * as Shared from "../../../view/views/shared";

type ProfileActivityModel = Shared.ProfileActivityModel;

const {
  ViewKit,
  formatMoney,
  formatSignedNumber,
  currentFilePath,
  renderConfigModule,
  renderDebugPanelIfRequested,
  renderObjectIdentityModule,
  renderProfileActivitySections,
  renderProfileExplanationIfDebugRequested,
  selectorFromParams
} = Shared;

export function registerTaskProfileView(
  registry: ViewRegistry
): void {
  registry.register("task-profile", async (container, context, params) => {
      const dataset = await context.consumers.task.profile(selectorFromParams(params, currentFilePath(context)));
      const profile = dataset.items[0] as ProfileActivityModel;
      if (!profile.object && !(profile.timeline ?? []).length) {
        ViewKit.renderEmptyState(container, "未匹配到任务对象", "请在任务对象页使用该视图，或在 atom-view 中显式提供 path/name。");
        return;
      }
      ViewKit.renderMetricCards(container, {
        事件: profile.events?.length ?? 0,
        交易: profile.transactions?.length ?? 0,
        总时长: formatSignedNumber(dataset.metrics?.totalTime ?? 0),
        净额: formatMoney(dataset.metrics?.net ?? 0),
        状态: String(profile.config?.status ?? "未设置"),
        截止: String(profile.config?.dueDate ?? "未设置"),
        优先级: String(profile.config?.priority ?? "未设置")
      });
      renderObjectIdentityModule(container, context, profile, "任务画像");
      renderConfigModule(container, profile, "任务属性");
      renderProfileExplanationIfDebugRequested(container, context, params, dataset);
      renderProfileActivitySections(container, context, profile, {
        kind: "task-profile",
        title: "任务活动",
        emptyTitle: "暂无任务活动",
        filterPlaceholder: "筛选任务事件或交易"
      });
      renderDebugPanelIfRequested(container, params, dataset, "TaskProfile Debug");
    });
}


