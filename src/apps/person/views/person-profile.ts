import type { ViewRegistry } from "../../../view/view-registry";
import * as Shared from "../../../view/views/shared";

type ProfileActivityModel = Shared.ProfileActivityModel;

const {
  ViewKit,
  formatSignedNumber,
  currentFilePath,
  formatBirthday,
  renderDebugPanelIfRequested,
  renderProfileActivitySections,
  renderProfileExplanationIfDebugRequested,
  selectorFromParams,
} = Shared;

export function registerPersonProfileView(
  registry: ViewRegistry
): void {
  registry.register("person-profile", async (container, context, params) => {
      const dataset = await context.consumers.person.profile(selectorFromParams(params, currentFilePath(context)));
      const profile = dataset.items[0] as {
        object?: { name?: string };
        timeline?: unknown[];
        transactions?: unknown[];
        events?: unknown[];
        birthday?: Record<string, unknown> | null;
      };
      if (!profile.object && !(profile.timeline ?? []).length) {
        ViewKit.renderEmptyState(container, "未匹配到人物对象", "请在人物对象页使用该视图，或在 atom-view 中显式提供 path/name。");
        return;
      }
      ViewKit.renderMetricCards(container, {
        事件: profile.events?.length ?? 0,
        交易: profile.transactions?.length ?? 0,
        总时长: formatSignedNumber(dataset.metrics?.totalTime ?? 0),
        情感均值: formatSignedNumber(dataset.metrics?.averageEmotion ?? 0),
        生日倒数: formatBirthday(profile.birthday)
      });
      renderProfileExplanationIfDebugRequested(container, context, params, dataset);
      renderProfileActivitySections(container, context, profile as ProfileActivityModel, {
        kind: "person-profile",
        title: "往来活动",
        emptyTitle: "暂无往来记录",
        filterPlaceholder: "筛选人物事件或交易"
      });
      renderDebugPanelIfRequested(container, params, dataset, "PersonProfile Debug");
    });
}


