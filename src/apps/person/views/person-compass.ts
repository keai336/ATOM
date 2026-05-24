import type { App } from "obsidian";
import type { ViewRegistry } from "../../../view/view-registry";
import * as Shared from "../../../view/views/shared";

type LifeOSDataset = Shared.LifeOSDataset;

const {
  ViewKit,
  LifeOSUICore,
  formatSignedNumber,
  formatTimestamp,
  formatBirthday,
  sum
} = Shared;

export function registerPersonCompassView(
  registry: ViewRegistry
): void {
  registry.register("person-compass", async (container, context) => {
      const dataset = await context.consumers.person.collection();
      const items = dataset.items as Array<Record<string, unknown>>;
      await LifeOSUICore.renderPageStack(container, {
        modules: [
          {
            key: "person-metrics",
            priority: "primary",
            render: (host) => {
              ViewKit.renderMetricCards(host, {
                人物数: items.length,
                互动原子: sum(items, "atomCount"),
                总时长: formatSignedNumber(sum(items, "totalTime"))
              });
            }
          },
          {
            key: "person-birthday",
            priority: "secondary",
            render: (host) => {
              renderBirthdayRadar(host, context, items);
            }
          },
          {
            key: "person-compass-box",
            priority: "secondary",
            render: async (host) => {
              const boxState = {
                status: "all",
                dimension: "time",
                search: ""
              };
              
              const shell = host.createDiv({ cls: "atom-module atom-uicore-layout-module" });
              const header = shell.createDiv({ cls: "atom-module-header" });
              const titleEl = header.createDiv({ cls: "atom-module-title-wrap" });
              titleEl.createDiv({ cls: "atom-module-title", text: "人物大一统罗盘" });
              const metaEl = titleEl.createDiv({ cls: "atom-module-meta" });
              
              const controls = shell.createDiv({ cls: "atom-person-compass-controls" });
              const tabContainer = controls.createDiv({ cls: "atom-person-compass-tabs" });
              
              const searchRow = controls.createDiv({ cls: "atom-person-compass-search-row", attr: { style: "display: flex; gap: 8px; margin-top: 8px;" } });
              const searchInput = searchRow.createEl("input", {
                cls: "atom-person-compass-search",
                type: "search",
                placeholder: "搜索人物名称..."
              }) as HTMLInputElement;
              searchInput.style.flex = "1";
              searchInput.style.minWidth = "180px";

              const sortSelect = searchRow.createEl("select", {
                cls: "atom-person-compass-sort-select"
              }) as HTMLSelectElement;
              
              const sortOptions = [
                { value: "time", text: "按时长排行" },
                { value: "atoms", text: "按原子排行" },
                { value: "emotion", text: "按情绪排行" }
              ];
              sortOptions.forEach(opt => {
                sortSelect.createEl("option", { value: opt.value, text: opt.text });
              });
              sortSelect.style.minWidth = "120px";

              const listContainer = shell.createDiv({ cls: "atom-module-body atom-person-compass-list" });
              listContainer.style.maxHeight = "480px";
              listContainer.style.overflowY = "auto";
              listContainer.style.border = "1px solid var(--background-modifier-border)";
              listContainer.style.borderRadius = "6px";
              listContainer.style.padding = "10px";
              listContainer.style.backgroundColor = "var(--background-primary)";

              const renderList = () => {
                listContainer.empty();
                
                let filtered = items.filter((item) => {
                  const name = String(item.name ?? "").toLowerCase();
                  if (boxState.search && !name.includes(boxState.search.toLowerCase())) return false;
                  
                  if (boxState.status === "active") {
                    if (Number(item.atomCount ?? 0) <= 0) return false;
                  } else if (boxState.status === "birthday") {
                    const birthday = item.birthday && typeof item.birthday === "object" ? item.birthday as Record<string, unknown> : null;
                    const days = Number(birthday?.days);
                    const isUpcoming = birthday && !birthday.error && Number.isFinite(days) && days <= 90;
                    if (!isUpcoming) return false;
                  }
                  
                  return true;
                });

                if (boxState.dimension === "time") {
                  filtered.sort((left, right) => Number(right.totalTime ?? 0) - Number(left.totalTime ?? 0));
                } else if (boxState.dimension === "atoms") {
                  filtered.sort((left, right) => Number(right.atomCount ?? 0) - Number(left.atomCount ?? 0));
                } else {
                  filtered.sort((left, right) => Math.abs(Number(right.averageEmotion ?? 0)) - Math.abs(Number(left.averageEmotion ?? 0)));
                }

                metaEl.textContent = `共 ${filtered.length} 个人物`;

                if (!filtered.length) {
                  ViewKit.renderEmptyState(listContainer, "暂无人物", "没有匹配当前筛选条件的记录。");
                  return;
                }

                const maxVal = Math.max(1, ...filtered.map((item) => {
                  if (boxState.dimension === "time") return Number(item.totalTime ?? 0);
                  if (boxState.dimension === "atoms") return Number(item.atomCount ?? 0);
                  return Math.abs(Number(item.averageEmotion ?? 0));
                }));

                ViewKit.renderProgressiveList(listContainer, {
                  items: filtered,
                  pageSize: 15,
                  label: "人物",
                  autoLoad: true,
                  renderItem: (list, item, index) => {
                    const row = list.createDiv({ cls: "atom-rank-row atom-person-rank-row" });
                    row.createDiv({ cls: "atom-rank-index", text: String(index + 1) });
                    const main = row.createDiv({ cls: "atom-rank-main" });
                    
                    const target = String(item.sourcePath ?? "");
                    const label = String(item.name ?? (target || "未命名人物"));
                    
                    if (target) {
                      const link = main.createEl("a", {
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
                      main.createDiv({ cls: "atom-rank-name", text: label });
                    }

                    let currentValue = 0;
                    let displayValue = "";
                    if (boxState.dimension === "time") {
                      currentValue = Number(item.totalTime ?? 0);
                      displayValue = formatSignedNumber(currentValue);
                    } else if (boxState.dimension === "atoms") {
                      currentValue = Number(item.atomCount ?? 0);
                      displayValue = `${currentValue} 个原子`;
                    } else {
                      currentValue = Math.abs(Number(item.averageEmotion ?? 0));
                      displayValue = `情绪: ${formatSignedNumber(item.averageEmotion ?? 0)}`;
                    }

                    const track = main.createDiv({
                      cls: "atom-microbar-track atom-rank-bar",
                      attr: { "aria-label": `${label} ${displayValue}` }
                    });
                    
                    let barColorClass = "is-active";
                    if (boxState.dimension === "emotion") {
                      const rawEmotion = Number(item.averageEmotion ?? 0);
                      if (rawEmotion > 10) barColorClass = "is-done";
                      else if (rawEmotion < -10) barColorClass = "is-paused";
                    }
                    const fill = track.createDiv({ cls: `atom-microbar-fill ${barColorClass}` });
                    
                    const ratio = maxVal > 0 ? (currentValue / maxVal * 100) : 0;
                    fill.style.width = `${Math.max(3, Math.min(100, Math.round(ratio)))}%`;
                    
                    const side = row.createDiv({ cls: "atom-rank-side" });
                    side.createDiv({ cls: "atom-rank-value", text: displayValue });
                    
                    const birthdayLabel = formatBirthday(item.birthday);
                    const lastActive = Number(item.lastActivityAt ?? 0);
                    const timeLabel = lastActive > 0 ? `最近活动: ${formatTimestamp(lastActive)}` : "暂无互动";
                    main.createDiv({ cls: "atom-rank-meta", text: `生日: ${birthdayLabel} · ${timeLabel}` });
                  }
                });
              };

              const getBirthdayCount = () => {
                return items.filter(item => {
                  const birthday = item.birthday && typeof item.birthday === "object" ? item.birthday as Record<string, unknown> : null;
                  const days = Number(birthday?.days);
                  return birthday && !birthday.error && Number.isFinite(days) && days <= 90;
                }).length;
              };

              const updateTabs = () => {
                ViewKit.renderSegmentedControl(tabContainer, {
                  value: boxState.status,
                  ariaLabel: "人物罗盘状态筛选",
                  options: [
                    { key: "all", label: "全部", count: items.length },
                    { key: "active", label: "活跃", count: items.filter(i => Number(i.atomCount ?? 0) > 0).length },
                    { key: "birthday", label: "近期生日", count: getBirthdayCount() }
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

function renderBirthdayRadar(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>, limit = 30): void {
  const upcoming = items
    .map((item) => {
      const birthday = item.birthday && typeof item.birthday === "object" ? item.birthday as Record<string, unknown> : null;
      const days = Number(birthday?.days);
      return birthday && !birthday.error && Number.isFinite(days)
        ? { item, birthday, days }
        : null;
    })
    .filter((entry): entry is { item: Record<string, unknown>; birthday: Record<string, unknown>; days: number } => !!entry && entry.days <= limit)
    .sort((left, right) => left.days - right.days);

  const top = upcoming.slice(0, Math.max(1, limit));
  const body = ViewKit.renderModuleShell(container, {
    title: `未来${limit}天生日`,
    count: top.length,
    detail: upcoming.length ? `${top.length}/${upcoming.length}` : "近期生日"
  });
  if (!upcoming.length) {
    ViewKit.renderEmptyState(body, `未来${limit}天没有生日记录`, "人物对象缺少生日字段，或生日不在当前窗口内。");
    return;
  }

  const list = body.createDiv({ cls: "atom-birthday-list" });
  for (const entry of top) {
    const { item, birthday, days } = entry;
    const urgency = birthdayUrgency(days);
    const targetDate = String(birthday.targetDate ?? "");
    const original = String(birthday.original ?? "");
    const targetLabel = targetDate.match(/\d{4}-\d{2}-\d{2}/) ? targetDate.slice(5) : targetDate;
    const progress = Math.max(0, Math.min(100, ((90 - days) / 90) * 100));
    const card = list.createDiv({ cls: `atom-birthday-card is-${urgency}` });
    card.createDiv({ cls: "atom-birthday-countdown", text: days <= 0 ? "今天" : `D-${days}` });
    const main = card.createDiv({ cls: "atom-birthday-main" });
    const title = main.createDiv({ cls: "atom-birthday-title" });
    const sourcePath = String(item.sourcePath ?? "");
    const link = title.createEl("a", {
      cls: "internal-link atom-birthday-name",
      text: String(item.name ?? (sourcePath || "未命名人物")),
      attr: { "data-href": sourcePath, href: sourcePath }
    });
    link.addEventListener("click", () => {
      if (sourcePath) void context.app.workspace.openLinkText(sourcePath, sourcePath, false);
    });
    if (birthday.isLunar) title.createDiv({ cls: "atom-birthday-badge", text: "农" });
    main.createDiv({
      cls: "atom-birthday-meta",
      text: birthday.isLunar ? `农历 ${original} -> ${targetLabel} · 还有 ${days} 天` : `${original || targetLabel} · 还有 ${days} 天`
    });
    const progressTrack = main.createDiv({ cls: "atom-birthday-progress" });
    progressTrack.createDiv({
      cls: "atom-birthday-progress-bar",
      attr: { style: `width:${progress.toFixed(1)}%` }
    });
  }
}

function birthdayUrgency(days: number): string {
  if (days <= 3) return "critical";
  if (days <= 7) return "urgent";
  if (days <= 30) return "soon";
  if (days <= 90) return "normal";
  return "distant";
}

