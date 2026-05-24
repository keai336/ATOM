import type { App } from "obsidian";
import type { ViewRegistry } from "../../../view/view-registry";
import * as Shared from "../../../view/views/shared";

type ActivityAtom = Shared.ActivityAtom;
type ActivityFilterAtom = Shared.ActivityFilterAtom;
type ChartRow = Shared.ChartRow;
type ProfileActivityModel = Shared.ProfileActivityModel;
type WalletBill = Shared.WalletBill;
type WalletProfileModel = Shared.WalletProfileModel;
type LifeOSDataset = Shared.LifeOSDataset;
type DiagnosticsSnapshot = Shared.DiagnosticsSnapshot;
type FilterSortOption = Shared.FilterSortOption;
type RankListRow = Shared.RankListRow;
type ActivityDayBucket = Shared.ActivityDayBucket;

const {
  ViewKit,
  LifeOSUICore,
  formatMoney,
  formatSignedNumber,
  formatTimestamp,
  atomsToViewItems,
  financeCategoryToViewItem,
  financeDailyToViewItem,
  livingCostToViewItem,
  objectToViewItem,
  activityFilterAtoms,
  averageNonZero,
  addDays,
  compactSubtitle,
  currentFilePath,
  dateToTime,
  dayKey,
  exportFileName,
  formatBirthday,
  formatConfigValue,
  formatShortDate,
  groupActivityByDay,
  isDebugEnabled,
  objectSummaryFilterItem,
  objectSummarySortFields,
  objectTypeLabel,
  parseDayKey,
  pathBaseName,
  rankRows,
  renderBarChartModule,
  renderConfigModule,
  renderDebugPanelIfRequested,
  renderFilterableAggregate,
  renderFilterableTimelineSection,
  renderFilterableTransactionSection,
  renderObjectIdentityModule,
  renderProfileActivitySections,
  renderRankModule,
  renderTimelineModule,
  renderTransactionModule,
  selectorFromParams,
  startOfLocalDay,
  sum,
  renderProjectRankLists
} = Shared;

export function registerProjectCompassView(
  registry: ViewRegistry
): void {
  registry.register("project-compass", async (container, context) => {
      const dataset = await context.consumers.project.collection();
      const items = dataset.items as Array<Record<string, unknown>>;
      await LifeOSUICore.renderPageStack(container, {
        modules: [
          {
            key: "project-metrics",
            priority: "primary",
            render: (host) => {
              ViewKit.renderMetricCards(host, {
                项目数: items.length,
                关联原子: sum(items, "atomCount"),
                项目收支: formatMoney(sum(items, "totalAmount"))
              });
            }
          },
          {
            key: "project-distributions",
            priority: "secondary",
            render: (host) => {
              renderProjectDistributions(host, items);
            }
          },
          {
            key: "project-compass-box",
            priority: "secondary",
            render: async (host) => {
              const boxState = {
                status: "all",
                dimension: "amount",
                tagFilter: "all",
                search: ""
              };
              
              const isArchived = (status: string) => /归档|archived|archive/i.test(status);
              
              const shell = host.createDiv({ cls: "atom-module atom-uicore-layout-module" });
              const header = shell.createDiv({ cls: "atom-module-header" });
              const titleEl = header.createDiv({ cls: "atom-module-title-wrap" });
              titleEl.createDiv({ cls: "atom-module-title", text: "项目大一统罗盘" });
              const metaEl = titleEl.createDiv({ cls: "atom-module-meta" });
              
              const controls = shell.createDiv({ cls: "atom-project-compass-controls" });
              const tabContainer = controls.createDiv({ cls: "atom-project-compass-tabs" });
              
              const searchRow = controls.createDiv({ cls: "atom-project-compass-search-row", attr: { style: "display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap;" } });
              const searchInput = searchRow.createEl("input", {
                cls: "atom-project-compass-search",
                type: "search",
                placeholder: "搜索项目名称..."
              }) as HTMLInputElement;
              searchInput.style.flex = "1";
              searchInput.style.minWidth = "180px";

              // 自动提取所有唯一的标签用于下拉筛选
              const uniqueTags = new Set<string>();
              items.forEach(i => {
                const t = String(i.projectTag ?? "").trim();
                if (t) uniqueTags.add(t);
              });
              
              const tagSelect = searchRow.createEl("select", {
                cls: "atom-project-compass-tag-select"
              }) as HTMLSelectElement;
              tagSelect.createEl("option", { value: "all", text: "全部标签" });
              uniqueTags.forEach(tag => {
                tagSelect.createEl("option", { value: tag, text: tag });
              });
              tagSelect.style.minWidth = "110px";

              const sortSelect = searchRow.createEl("select", {
                cls: "atom-project-compass-sort-select"
              }) as HTMLSelectElement;
              
              const sortOptions = [
                { value: "amount", text: "按收支排行" },
                { value: "timeRatio", text: "按时间投入比" },
                { value: "costRatio", text: "按金钱投入比" },
                { value: "atoms", text: "按原子排行" },
                { value: "recent", text: "最近活动" }
              ];
              sortOptions.forEach(opt => {
                sortSelect.createEl("option", { value: opt.value, text: opt.text });
              });
              sortSelect.style.minWidth = "120px";

              const listContainer = shell.createDiv({ cls: "atom-module-body atom-project-compass-list" });
              // 加上滚动框核心属性
              listContainer.style.maxHeight = "480px";
              listContainer.style.overflowY = "auto";
              listContainer.style.border = "1px solid var(--background-modifier-border)";
              listContainer.style.borderRadius = "6px";
              listContainer.style.padding = "10px";
              listContainer.style.backgroundColor = "var(--background-primary)";

              const renderList = () => {
                listContainer.empty();
                
                let filtered = items.filter((item) => {
                  const status = String(item.status ?? "").trim();
                  const name = String(item.name ?? "").toLowerCase();
                  const tags = String(item.projectTag ?? "").toLowerCase();
                  
                  if (boxState.search && !name.includes(boxState.search.toLowerCase())) return false;
                  
                  if (boxState.tagFilter !== "all" && tags !== boxState.tagFilter.toLowerCase()) return false;
                  
                  if (boxState.status === "active" && isArchived(status)) return false;
                  if (boxState.status === "archived" && !isArchived(status)) return false;
                  
                  return true;
                });

                if (boxState.dimension === "amount") {
                  filtered.sort((left, right) => Math.abs(Number(right.totalAmount ?? 0)) - Math.abs(Number(left.totalAmount ?? 0)));
                } else if (boxState.dimension === "timeRatio") {
                  filtered.sort((left, right) => {
                    const leftEffort = Number(left.expectedEffort ?? 0);
                    const rightEffort = Number(right.expectedEffort ?? 0);
                    const leftRatio = leftEffort > 0 ? (Number(left.totalTime ?? 0) / leftEffort) : 0;
                    const rightRatio = rightEffort > 0 ? (Number(right.totalTime ?? 0) / rightEffort) : 0;
                    return rightRatio - leftRatio;
                  });
                } else if (boxState.dimension === "costRatio") {
                  filtered.sort((left, right) => {
                    const leftCost = Number(left.expectedCost ?? 0);
                    const rightCost = Number(right.expectedCost ?? 0);
                    const leftRatio = leftCost > 0 ? (Math.abs(Number(left.totalAmount ?? 0)) / leftCost) : 0;
                    const rightRatio = rightCost > 0 ? (Math.abs(Number(right.totalAmount ?? 0)) / rightCost) : 0;
                    return rightRatio - leftRatio;
                  });
                } else if (boxState.dimension === "atoms") {
                  filtered.sort((left, right) => Number(right.atomCount ?? 0) - Number(left.atomCount ?? 0));
                } else {
                  filtered.sort((left, right) => Number(right.lastActivityAt ?? 0) - Number(left.lastActivityAt ?? 0));
                }

                metaEl.textContent = `共 ${filtered.length} 个项目`;

                if (!filtered.length) {
                  ViewKit.renderEmptyState(listContainer, "暂无项目", "没有匹配当前筛选条件的记录。");
                  return;
                }

                const maxVal = Math.max(1, ...filtered.map((item) => {
                  if (boxState.dimension === "amount") return Math.abs(Number(item.totalAmount ?? 0));
                  if (boxState.dimension === "timeRatio") {
                    const effort = Number(item.expectedEffort ?? 0);
                    return effort > 0 ? (Number(item.totalTime ?? 0) / effort * 100) : 0;
                  }
                  if (boxState.dimension === "costRatio") {
                    const cost = Number(item.expectedCost ?? 0);
                    return cost > 0 ? (Math.abs(Number(item.totalAmount ?? 0)) / cost * 100) : 0;
                  }
                  if (boxState.dimension === "atoms") return Number(item.atomCount ?? 0);
                  return Number(item.lastActivityAt ?? 0);
                }));

                ViewKit.renderProgressiveList(listContainer, {
                  items: filtered,
                  pageSize: 15,
                  label: "项目",
                  autoLoad: true,
                  renderItem: (list, item, index) => {
                    const row = list.createDiv({ cls: "atom-rank-row atom-project-rank-row" });
                    row.createDiv({ cls: "atom-rank-index", text: String(index + 1) });
                    const main = row.createDiv({ cls: "atom-rank-main" });
                    
                    const target = String(item.sourcePath ?? "");
                    const label = String(item.name ?? (target || "未命名项目"));
                    
                    const titleRow = main.createDiv({ cls: "atom-rank-title-row", attr: { style: "display: flex; align-items: center; gap: 8px;" } });
                    
                    if (target) {
                      const link = titleRow.createEl("a", {
                        cls: "internal-link atom-rank-name",
                        text: label,
                        attr: { "data-href": target, href: target }
                      });
                      link.addEventListener("click", (event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        void context.app.workspace.openLinkText(target, target, false);
                      });
                    } else {
                      titleRow.createDiv({ cls: "atom-rank-name", text: label });
                    }

                    // 标签徽章渲染
                    const tagLabel = String(item.projectTag ?? "").trim();
                    if (tagLabel) {
                      titleRow.createDiv({
                        cls: "atom-rank-tag-badge",
                        text: tagLabel,
                        attr: { style: "font-size: 0.75em; padding: 2px 6px; background-color: var(--background-secondary); border-radius: 4px; color: var(--text-muted); font-weight: normal;" }
                      });
                    }

                    let currentValue = 0;
                    let displayValue = "";
                    let isOverbudget = false;

                    if (boxState.dimension === "amount") {
                      currentValue = Math.abs(Number(item.totalAmount ?? 0));
                      displayValue = formatMoney(item.totalAmount);
                    } else if (boxState.dimension === "timeRatio") {
                      const effort = Number(item.expectedEffort ?? 0);
                      const time = Number(item.totalTime ?? 0);
                      const ratio = effort > 0 ? (time / effort * 100) : 0;
                      currentValue = ratio;
                      displayValue = `时间投入比: ${ratio.toFixed(0)}%`;
                      isOverbudget = ratio > 100;
                    } else if (boxState.dimension === "costRatio") {
                      const cost = Number(item.expectedCost ?? 0);
                      const amt = Math.abs(Number(item.totalAmount ?? 0));
                      const ratio = cost > 0 ? (amt / cost * 100) : 0;
                      currentValue = ratio;
                      displayValue = `金钱投入比: ${ratio.toFixed(0)}%`;
                      isOverbudget = ratio > 100;
                    } else if (boxState.dimension === "atoms") {
                      currentValue = Number(item.atomCount ?? 0);
                      displayValue = `${currentValue} 个原子`;
                    } else {
                      currentValue = Number(item.lastActivityAt ?? 0);
                      displayValue = formatTimestamp(currentValue);
                    }

                    const track = main.createDiv({
                      cls: "atom-microbar-track atom-rank-bar",
                      attr: { "aria-label": `${label} ${displayValue}` }
                    });
                    
                    let statusClass = statusClassName(String(item.status ?? ""));
                    if (isOverbudget) {
                      statusClass = "is-paused"; // 预算超标用警告橙色
                    }
                    const fill = track.createDiv({ cls: `atom-microbar-fill ${statusClass}` });
                    
                    // 计算微条宽度占比，对于百分比的比率以100%为基础，或者采用maxVal
                    let ratio = 0;
                    if (boxState.dimension === "timeRatio" || boxState.dimension === "costRatio") {
                      ratio = maxVal > 0 ? (currentValue / maxVal * 100) : 0;
                    } else {
                      ratio = maxVal > 0 ? (currentValue / maxVal * 100) : 0;
                    }
                    fill.style.width = `${Math.max(3, Math.min(100, Math.round(ratio)))}%`;
                    
                    const side = row.createDiv({ cls: "atom-rank-side" });
                    side.createDiv({ cls: "atom-rank-value", text: displayValue });
                    
                    // Meta信息精美定制展示
                    const statusLabel = String(item.status ?? "正常");
                    const effortNum = Number(item.expectedEffort ?? 0);
                    const costNum = Number(item.expectedCost ?? 0);
                    
                    let metaText = `状态: ${statusLabel} · 关联原子: ${item.atomCount ?? 0}`;
                    if (effortNum > 0 || costNum > 0) {
                      const effortPart = effortNum > 0 ? `时间期望: ${effortNum} · 实际: ${(Number(item.totalTime ?? 0) / 60).toFixed(1)}h` : "";
                      const costPart = costNum > 0 ? `预算: ¥${effortNum > 0 ? costNum.toLocaleString() : costNum} · 实际花费: ${formatMoney(item.totalAmount)}` : "";
                      metaText = [effortPart, costPart].filter(Boolean).join(" | ");
                    }
                    main.createDiv({ cls: "atom-rank-meta", text: metaText });
                  }
                });
              };

              const updateTabs = () => {
                ViewKit.renderSegmentedControl(tabContainer, {
                  value: boxState.status,
                  ariaLabel: "项目罗盘状态筛选",
                  options: [
                    { key: "all", label: "全部", count: items.length },
                    { key: "active", label: "活跃/其他", count: items.filter(i => !isArchived(String(i.status ?? ""))).length },
                    { key: "archived", label: "已归档", count: items.filter(i => isArchived(String(i.status ?? ""))).length }
                  ],
                  onChange: (val) => {
                    boxState.status = val;
                    updateTabs();
                    renderList();
                  }
                });
              };

              searchInput.addEventListener("input", () => {
                boxState.search = searchInput.value;
                renderList();
              });

              tagSelect.addEventListener("change", () => {
                boxState.tagFilter = tagSelect.value;
                renderList();
              });

              sortSelect.addEventListener("change", () => {
                boxState.dimension = sortSelect.value;
                renderList();
              });

              updateTabs();
              renderList();
            }
          }
        ]
      });
    });
}

function renderProjectDistributions(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "atom-distribution-grid" });
  renderStatusDistribution(grid, items);
  renderProgressDistribution(grid, items);
}

function renderStatusDistribution(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "状态分布",
    count: items.length,
    detail: "按项目状态汇总"
  });
  const counts = new Map<string, number>();
  for (const item of items) {
    const status = String(item.status ?? "未设置").trim() || "未设置";
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  renderDistributionRows(body, [...counts.entries()].sort((left, right) => right[1] - left[1]), items.length, statusClassName);
}

function renderProgressDistribution(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "进度分布",
    count: items.length,
    detail: "按项目进度分段"
  });
  const buckets = new Map<string, number>([
    ["100%+", 0],
    ["80-99%", 0],
    ["50-79%", 0],
    ["1-49%", 0],
    ["未设置", 0]
  ]);
  for (const item of items) {
    const progress = projectProgressValue(item.progress);
    const bucket = progress === null ? "未设置"
      : progress >= 100 ? "100%+"
        : progress >= 80 ? "80-99%"
          : progress >= 50 ? "50-79%"
            : progress > 0 ? "1-49%"
              : "未设置";
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
  }
  renderDistributionRows(body, [...buckets.entries()].filter(([, count]) => count > 0), items.length, progressClassName);
}

function renderDistributionRows(
  container: HTMLElement,
  entries: Array<[string, number]>,
  total: number,
  className: (label: string) => string
): void {
  if (!entries.length) {
    ViewKit.renderEmptyState(container, "暂无分布数据", "当前集合还没有可统计的状态或进度。");
    return;
  }
  ViewKit.renderHorizontalBarSummary(container, {
    rows: entries.map(([label, count]) => ({
      label,
      value: count,
      meta: `${total > 0 ? (count / total * 100).toFixed(0) : "0"}%`,
      className: `atom-distribution-row ${className(label)}`
    })),
    className: "atom-distribution-list",
    chartClassName: "atom-distribution-chart",
    height: Math.max(120, Math.min(240, entries.length * 28 + 36)),
    valueLabel: (value, row) => `${value} · ${row.meta ?? "0%"}`
  });
}

function statusClassName(status: string): string {
  if (/完成|done/i.test(status)) return "is-done";
  if (/搁置|暂停|归档|paused/i.test(status)) return "is-paused";
  if (/规划|计划|planned/i.test(status)) return "is-planned";
  return "is-active";
}

function progressClassName(label: string): string {
  if (label === "100%+") return "is-done";
  if (label === "80-99%") return "is-warning";
  if (label === "未设置") return "is-muted";
  return "is-active";
}

function formatProjectProgress(value: unknown): string {
  const progress = projectProgressValue(value);
  return progress === null ? "未设置" : `${formatSignedNumber(progress)}%`;
}

function projectProgressValue(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function projectRosterColumns() {
  return [
    { key: "name", label: "项目" },
    { key: "status", label: "状态" },
    { key: "progress", label: "进度", format: formatProjectProgress },
    { key: "atomCount", label: "关联原子" },
    { key: "eventCount", label: "事件" },
    { key: "transactionCount", label: "交易" },
    { key: "totalAmount", label: "收支", format: formatMoney, numeric: true },
    { key: "lastActivityAt", label: "最近活动", format: formatTimestamp }
  ];
}

function projectRosterSubtitle(item: Record<string, unknown>): string {
  const status = String(item.status ?? "").trim();
  const progress = formatProjectProgress(item.progress);
  return compactSubtitle([status || "未设置状态", progress]);
}


