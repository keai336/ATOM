import type { App } from "obsidian";
import type { AtomRecord } from "../types";
import type {
  CompassListSpec,
  ListViewSpec,
  OpenableTextSpec,
  RecordListSpec
} from "./uicore";
import {
  formatMoney,
  formatSignedNumber,
  type HorizontalBarSummaryRow,
  type ProgressiveListHandle,
  type RankListOptions,
  type RankListRow,
  type RecordListOptions,
  ViewKit
} from "./view-kit";

interface ListFacadeDeps {
  renderOpenableText: (container: HTMLElement, spec: OpenableTextSpec) => void;
}

export function renderRankList(container: HTMLElement, options: RankListOptions): void {
  const rows = Array.isArray(options.rows) ? options.rows : [];
  addClasses(container, "atom-uicore-bounded-list", options.className);
  if (!rows.length) {
    ViewKit.renderEmptyState(container, options.emptyText ?? "暂无排行", options.emptyDetail ?? "当前数据集中没有可排行的记录。");
    return;
  }
  const maxAbsValue = Math.max(1, ...rows.map((row) => Math.abs(rankValue(row))));
  const list = container.createDiv({ cls: options.listClass ?? "atom-rank-list" });
  ViewKit.renderProgressiveList(container, {
    items: rows,
    pageSize: options.pageSize ?? 20,
    label: options.label ?? "排行",
    list,
    autoLoad: options.autoLoad ?? true,
    renderItem: (target, row, index) => {
      renderRankListRow(target, row, index, options, maxAbsValue);
    }
  });
}

export function renderListView<T>(container: HTMLElement, spec: ListViewSpec<T>, deps: ListFacadeDeps): void {
  const body = ViewKit.renderModuleShell(container, {
    title: spec.title,
    count: spec.count ?? spec.items.length,
    detail: spec.detail,
    actionLabel: spec.actionLabel,
    onAction: spec.onAction
  });
  addClasses(body, "atom-uicore-list-view", spec.bounded === false ? undefined : "atom-uicore-bounded-list", spec.className);
  if (!spec.items.length) {
    ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无数据", spec.emptyDetail ?? "当前没有可显示的记录。");
    return;
  }
  ViewKit.renderProgressiveList(body, {
    items: spec.items,
    pageSize: spec.pageSize ?? 20,
    label: spec.title,
    autoLoad: spec.autoLoad ?? true,
    listClass: spec.listClass ?? "atom-uicore-list",
    renderItem: (list, item, index) => renderListViewItem(list, spec, item, index, deps)
  });
}

export function renderCompassList<T>(container: HTMLElement, spec: CompassListSpec<T>): ProgressiveListHandle {
  addClasses(container, "atom-uicore-compass-list", "atom-uicore-bounded-list", spec.className);
  return ViewKit.renderProgressiveList(container, {
    items: spec.items,
    pageSize: spec.pageSize ?? 15,
    label: spec.label,
    autoLoad: spec.autoLoad ?? true,
    listClass: spec.listClass ?? "atom-rank-list",
    emptyText: spec.emptyTitle ?? `暂无${spec.label}`,
    emptyDetail: spec.emptyDetail ?? "当前筛选条件下没有可展示的记录。",
    renderItem: spec.renderItem
  });
}

export function renderRecordList<T>(container: HTMLElement, options: RecordListOptions<T>): void;
export function renderRecordList<T>(container: HTMLElement, spec: RecordListSpec<T>): void;
export function renderRecordList<T>(
  container: HTMLElement,
  optionsOrSpec: RecordListOptions<T> | RecordListSpec<T>
): void {
  if (typeof (optionsOrSpec as any).title === "string") {
    const spec = optionsOrSpec as RecordListSpec<T>;
    renderBoundedList(container, {
      title: spec.title,
      items: spec.items,
      count: spec.count,
      detail: spec.detail,
      className: spec.className,
      listClass: ["atom-record-list", "atom-transaction-list", spec.listClass].filter(Boolean).join(" "),
      pageSize: spec.pageSize ?? 50,
      emptyTitle: spec.emptyTitle ?? "暂无记录",
      emptyDetail: spec.emptyDetail ?? "当前没有可显示的记录。",
      actionLabel: spec.actionLabel,
      onAction: spec.onAction,
      renderItem: (list, item) => renderRecordListItem(list, spec, item)
    });
  } else {
    const options = optionsOrSpec as RecordListOptions<T>;
    const items = Array.isArray(options.items) ? options.items : [];
    if (!items.length) {
      ViewKit.renderEmptyState(container, options.emptyTitle ?? "暂无记录", options.emptyDetail ?? "当前没有可显示的记录。");
      return;
    }
    const list = container.createDiv({
      cls: ["atom-record-list", "atom-transaction-list", options.listClass].filter(Boolean).join(" ")
    });
    ViewKit.renderProgressiveList(container, {
      items,
      pageSize: options.pageSize ?? 50,
      label: options.label ?? "记录",
      list,
      autoLoad: true,
      renderItem: (target, item) => {
        const amount = options.amount?.(item);
        const amountClass = amount === undefined
          ? ""
          : options.amountClass?.(amount, item) ?? (amount > 0 ? "is-income" : amount < 0 ? "is-expense" : "");
        const row = target.createDiv({
          cls: ["atom-record-row", "atom-transaction-row", amountClass].filter(Boolean).join(" ")
        });
        const source = options.source?.(item);
        if (options.app && source?.sourcePath) ViewKit.bindSourceOpen(options.app, row, source);
        const main = row.createDiv({ cls: "atom-record-main atom-transaction-main" });
        const text = main.createDiv({ cls: "atom-record-text atom-transaction-text" });
        ViewKit.renderDisplayParts(options.app ?? null, text, options.displayParts?.(item) ?? [], options.displayText(item));
        const meta = main.createDiv({ cls: "atom-record-meta atom-transaction-meta" });
        const date = options.date?.(item);
        if (date) meta.createEl("span", { cls: "atom-record-date atom-transaction-date", text: date });
        const tags = [...new Set((options.tags?.(item) ?? []).map((tag) => String(tag).replace(/^#/, "").trim()).filter(Boolean))];
        if (tags.length) {
          const tagHost = meta.createDiv({ cls: "atom-record-tags atom-transaction-tags" });
          for (const tag of tags) renderRecordTag(tagHost, tag, options.app);
        }
        if (options.app && source) ViewKit.renderSourceRef(options.app, meta, source);
        if (amount !== undefined) {
          row.createDiv({
            cls: "atom-record-amount atom-transaction-amount",
            text: options.amountLabel?.(amount, item) ?? formatMoney(amount)
          });
        }
      }
    });
  }
}

export function renderBoundedList<T>(container: HTMLElement, spec: {
  title: string;
  items: T[];
  count?: number;
  detail?: string;
  className?: string;
  listClass?: string;
  pageSize?: number;
  emptyTitle?: string;
  emptyDetail?: string;
  actionLabel?: string;
  onAction?: () => void;
  renderItem: (container: HTMLElement, item: T) => void;
}): void {
  const body = ViewKit.renderModuleShell(container, {
    title: spec.title,
    count: spec.count ?? spec.items.length,
    detail: spec.detail,
    actionLabel: spec.actionLabel,
    onAction: spec.onAction
  });
  addClasses(body, "atom-uicore-bounded-list", spec.className);
  if (!spec.items.length) {
    ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无数据", spec.emptyDetail ?? "当前没有可显示的记录。");
    return;
  }
  ViewKit.renderProgressiveList(body, {
    items: spec.items,
    pageSize: spec.pageSize ?? 20,
    label: spec.title,
    autoLoad: true,
    listClass: spec.listClass ?? "atom-uicore-list",
    renderItem: spec.renderItem
  });
}

function renderListViewItem<T>(container: HTMLElement, spec: ListViewSpec<T>, item: T, index: number, deps: ListFacadeDeps): void {
  const view = spec.item(item, index);
  const row = container.createDiv({ cls: ["atom-uicore-list-row", view.className].filter(Boolean).join(" ") });
  if (spec.app && view.sourcePath) ViewKit.bindSourceOpen(spec.app, row, { sourcePath: view.sourcePath, line: view.line });
  const main = row.createDiv({ cls: "atom-uicore-list-main" });
  deps.renderOpenableText(main.createDiv({ cls: "atom-uicore-list-title" }), {
    app: spec.app,
    text: view.title || "未命名记录",
    sourcePath: view.sourcePath,
    line: view.line
  });
  const meta = Array.isArray(view.meta) ? view.meta.filter(Boolean).join(" · ") : view.meta;
  if (meta) main.createDiv({ cls: "atom-uicore-list-meta", text: meta });
  if (view.value) row.createDiv({ cls: "atom-uicore-list-value", text: view.value });
}

function renderRecordListItem<T>(container: HTMLElement, spec: RecordListSpec<T>, item: T): void {
  const amount = spec.amount?.(item);
  const amountClass = amount === undefined
    ? ""
    : spec.amountClass?.(amount, item) ?? (amount > 0 ? "is-income" : amount < 0 ? "is-expense" : "");
  const row = container.createDiv({
    cls: ["atom-record-row", "atom-transaction-row", amountClass].filter(Boolean).join(" ")
  });
  const source = spec.source?.(item);
  if (spec.app && source?.sourcePath) ViewKit.bindSourceOpen(spec.app, row, source);
  const main = row.createDiv({ cls: "atom-record-main atom-transaction-main" });
  const text = main.createDiv({ cls: "atom-record-text atom-transaction-text" });
  ViewKit.renderDisplayParts(spec.app ?? null, text, spec.displayParts?.(item) ?? [], spec.displayText(item));
  const meta = main.createDiv({ cls: "atom-record-meta atom-transaction-meta" });
  const date = spec.date?.(item);
  if (date) meta.createEl("span", { cls: "atom-record-date atom-transaction-date", text: date });
  const tags = [...new Set((spec.tags?.(item) ?? []).map((tag) => String(tag).replace(/^#/, "").trim()).filter(Boolean))];
  if (tags.length) {
    const tagHost = meta.createDiv({ cls: "atom-record-tags atom-transaction-tags" });
    for (const tag of tags) renderRecordTag(tagHost, tag, spec.app);
  }
  if (spec.app && source) ViewKit.renderSourceRef(spec.app, meta, source);
  if (amount !== undefined) {
    row.createDiv({
      cls: "atom-record-amount atom-transaction-amount",
      text: spec.amountLabel?.(amount, item) ?? formatTimelineMoney(amount)
    });
  }
}

function renderRecordTag(container: HTMLElement, tag: string, app?: App): void {
  const parsed = parseWikiTag(tag);
  if (parsed && app) {
    const link = container.createEl("a", {
      cls: "internal-link atom-record-tag atom-transaction-tag",
      text: parsed.label,
      attr: {
        href: parsed.target,
        "data-href": parsed.target,
        title: parsed.target
      }
    });
    link.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void app.workspace.openLinkText(parsed.target, parsed.target, false);
    });
    return;
  }
  container.createEl("span", { cls: "atom-record-tag atom-transaction-tag", text: parsed?.label ?? tag });
}

function parseWikiTag(tag: string): { target: string; label: string } | null {
  const match = tag.trim().match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/);
  if (!match) return null;
  const target = match[1]?.trim() ?? "";
  if (!target) return null;
  const fileLabel = target.split(/[\\/]/).pop()?.replace(/\.md$/i, "") ?? target;
  return {
    target,
    label: match[2]?.trim() || fileLabel
  };
}

function rankValue(row: RankListRow): number {
  return Number(row.value ?? row.count ?? row.money ?? row.time ?? 0) || 0;
}

function renderRankListRow(container: HTMLElement, row: RankListRow, index: number, options: RankListOptions, maxAbsValue: number): void {
  const target = row.target ?? row.path ?? "";
  const label = row.label ?? row.name ?? (target || "未命名");
  const value = rankValue(row);
  const item = container.createDiv({ cls: "atom-rank-row" });
  item.createDiv({ cls: "atom-rank-index", text: String(index + 1) });
  const main = item.createDiv({ cls: "atom-rank-main" });
  if (target) {
    const link = main.createEl("a", {
      cls: "internal-link atom-rank-name",
      text: label,
      attr: { "data-href": target, href: target }
    });
    link.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void options.app?.workspace.openLinkText(target, target, false);
    });
  } else {
    main.createDiv({ cls: "atom-rank-name", text: label });
  }
  main.createDiv({ cls: "atom-rank-meta", text: options.formatMeta?.(row) ?? defaultRankMeta(row) });
  const track = main.createDiv({
    cls: "atom-microbar-track atom-rank-bar",
    attr: { "aria-label": `${label} ${options.formatValue?.(value, row) ?? defaultRankValue(row)}` }
  });
  const fill = track.createDiv({ cls: `atom-microbar-fill ${microbarClassName({ label, value })}`.trim() });
  fill.style.width = `${Math.max(3, Math.min(100, Math.round(Math.abs(value) / Math.max(1, maxAbsValue) * 100)))}%`;
  fill.setAttribute("data-value", String(value));
  const side = item.createDiv({ cls: "atom-rank-side" });
  side.createDiv({ cls: "atom-rank-value", text: options.formatValue?.(value, row) ?? defaultRankValue(row) });
  const evidence = options.showEvidence === true
    ? (row.evidence ?? []).slice(0, Math.max(1, options.maxEvidence ?? 2))
    : [];
  if (evidence.length && options.app) {
    const evidenceHost = side.createDiv({ cls: "atom-rank-evidence" });
    for (const evidenceItem of evidence) {
      ViewKit.renderSourceRef(options.app, evidenceHost, typeof evidenceItem === "string" ? { sourcePath: evidenceItem } : evidenceItem);
    }
  }
}

function defaultRankMeta(row: RankListRow): string {
  if (row.meta) return row.meta;
  const parts = [];
  if (row.count !== undefined) parts.push(`${row.count} 次`);
  if (row.money !== undefined) parts.push(formatMoney(row.money));
  if (row.time !== undefined) parts.push(`${formatSignedNumber(row.time)}h`);
  return parts.join(" · ");
}

function defaultRankValue(row: RankListRow): string {
  if (row.money !== undefined) return formatMoney(row.money);
  if (row.time !== undefined) return formatSignedNumber(row.time);
  return formatSignedNumber(rankValue(row));
}

function microbarClassName(row: HorizontalBarSummaryRow): string {
  const marker = `${row.className ?? ""} ${row.label}`.toLowerCase();
  if (marker.includes("done") || marker.includes("is-done") || marker.includes("positive")) return "is-positive";
  if (marker.includes("paused") || marker.includes("warning")) return "is-warning";
  if (marker.includes("planned") || marker.includes("muted")) return "is-muted";
  if (row.value < 0) return "is-negative";
  return "is-active";
}

function formatTimelineMoney(value: number): string {
  return `${value < 0 ? "-" : ""}¥${Math.abs(value).toFixed(2)}`;
}

function addClasses(element: HTMLElement, ...values: Array<string | null | undefined>): void {
  for (const value of values) {
    for (const token of String(value ?? "").split(/\s+/).filter(Boolean)) {
      element.addClass(token);
    }
  }
}
