import type { App } from "obsidian";
import type { AtomRecord, DisplayPart, LifeOSDataset } from "../types";
import { applyFilterBar, loadFilterState, saveFilterState, type FilterBarState, type FilterableItem, type FilterStorage } from "./filter-bar";

export interface TableColumn {
  key: string;
  label: string;
  format?: (value: unknown, item: Record<string, unknown>) => string;
  numeric?: boolean;
}

export interface DataTableOptions<T extends Record<string, unknown> = Record<string, unknown>> {
  app?: App;
  source?: (item: T) => { sourcePath?: string; line?: number } | undefined;
}

export interface ModuleShellOptions {
  title: string;
  count?: number;
  detail?: string;
  countSuffix?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ModuleShellHandle {
  shell: HTMLElement;
  header: HTMLElement;
  titleEl: HTMLElement;
  metaEl: HTMLElement;
  body: HTMLElement;
  setCount: (count?: number, detail?: string) => void;
}

export type ModuleShellBody = HTMLElement & ModuleShellHandle;

export interface SegmentedOption {
  key: string;
  label: string;
  count?: number;
}

export interface FilterSortOption {
  key: string;
  label: string;
  numeric?: boolean;
  absolute?: boolean;
  direction?: "asc" | "desc";
}

export interface FilterBarRenderOptions {
  placeholder?: string;
  storage?: FilterStorage;
  storageKey?: string;
  sortFields?: FilterSortOption[];
  dateRange?: boolean;
  dateQuickRanges?: boolean;
  emitInitial?: boolean;
  facets?: boolean;
  collapsible?: boolean;
  collapsedByDefault?: boolean;
  searchDebounceMs?: number;
  maxFacetChips?: number;
  facetPolicy?: {
    tags?: boolean | { maxVisible?: number; excludeValues?: string[]; excludePathLike?: boolean };
    links?: boolean | { maxVisible?: number; excludeValues?: string[]; excludePathLike?: boolean };
    maxVisible?: number;
    excludeValues?: string[];
    excludePathLike?: boolean;
  };
}

export interface RankListRow {
  label?: string;
  name?: string;
  target?: string;
  path?: string;
  value?: number;
  count?: number;
  money?: number;
  time?: number;
  meta?: string;
  evidence?: Array<string | Pick<AtomRecord, "sourcePath" | "line" | "occurredAt">>;
}

export interface RankListOptions {
  app?: App;
  rows: RankListRow[];
  emptyText?: string;
  maxEvidence?: number;
  showEvidence?: boolean;
  formatMeta?: (row: RankListRow) => string;
  formatValue?: (value: number, row: RankListRow) => string;
}

export interface HorizontalBarSummaryRow {
  label: string;
  value: number;
  meta?: string;
  className?: string;
}

export interface HorizontalBarSummaryOptions {
  rows: HorizontalBarSummaryRow[];
  emptyText?: string;
  emptyDetail?: string;
  className?: string;
  chartClassName?: string;
  height?: number;
  maxRows?: number;
  valueLabel?: (value: number, row: HorizontalBarSummaryRow) => string;
}

export interface DebugPanelOptions {
  title?: string;
  rows?: Array<[string, unknown]>;
  dataset?: Partial<LifeOSDataset> & Record<string, unknown>;
  interaction?: unknown;
}

export interface ProgressiveListOptions<T> {
  items: T[];
  pageSize?: number;
  label?: string;
  autoLoad?: boolean;
  list?: HTMLElement;
  footerHost?: HTMLElement;
  listClass?: string;
  emptyText?: string;
  emptyDetail?: string;
  renderItem: (list: HTMLElement, item: T, index: number) => void;
}

export interface ProgressiveListHandle {
  renderNext: () => void;
  shown: () => number;
  total: number;
}

export interface TransactionListOptions {
  showTags?: boolean;
  displayTags?: (atom: AtomRecord) => string[];
}

export interface RecordListOptions<T> {
  items: T[];
  app?: App;
  pageSize?: number;
  label?: string;
  listClass?: string;
  emptyTitle?: string;
  emptyDetail?: string;
  displayParts?: (item: T) => DisplayPart[] | undefined;
  displayText: (item: T) => string;
  date?: (item: T) => string;
  tags?: (item: T) => string[];
  amount?: (item: T) => number | undefined;
  amountLabel?: (value: number, item: T) => string;
  amountClass?: (value: number, item: T) => string;
  source?: (item: T) => Pick<AtomRecord, "sourcePath" | "line" | "occurredAt"> | undefined;
}

const DEFAULT_PROGRESSIVE_PAGE_SIZE = 50;

export class ViewKit {
  static renderDisplayParts(container: HTMLElement, parts: DisplayPart[], fallback?: string): void;
  static renderDisplayParts(app: App | null, container: HTMLElement, parts: DisplayPart[], fallback?: string): void;
  static renderDisplayParts(
    appOrContainer: App | HTMLElement | null,
    containerOrParts: HTMLElement | DisplayPart[],
    partsOrFallback?: DisplayPart[] | string,
    maybeFallback?: string
  ): void {
    let app: App | null;
    let container: HTMLElement;
    let parts: DisplayPart[];
    let fallback: string;
    const isDomElement = typeof HTMLElement !== "undefined" && appOrContainer instanceof HTMLElement;
    const isObsidianElementLike = appOrContainer !== null
      && typeof appOrContainer === "object"
      && "empty" in appOrContainer
      && typeof (appOrContainer as unknown as HTMLElement).createEl === "function";
    if (isDomElement || isObsidianElementLike) {
      // Legacy signature: (container, parts, fallback?)
      app = null;
      container = appOrContainer as unknown as HTMLElement;
      parts = containerOrParts as DisplayPart[];
      fallback = (partsOrFallback as string) ?? "";
    } else {
      // New signature: (app, container, parts, fallback?)
      app = appOrContainer as App | null;
      container = containerOrParts as HTMLElement;
      parts = (partsOrFallback as DisplayPart[]) ?? [];
      fallback = maybeFallback ?? "";
    }
    container.empty();
    const safeParts = parts.length ? parts : [{ type: "text" as const, text: fallback || "未命名记录" }];
    for (const part of safeParts) {
      if (part.type === "link") {
        const link = container.createEl("a", {
          cls: "internal-link atom-display-link",
          text: part.text,
          attr: { "data-href": part.target, href: part.target }
        });
        if (app && part.target) {
          const target = part.target;
          link.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            void app!.workspace.openLinkText(target, target, false);
          });
        }
      } else {
        container.appendText(part.text);
      }
    }
  }

  static renderSourceRef(app: App, container: HTMLElement, item: Pick<AtomRecord, "sourcePath" | "line" | "occurredAt">): void {
    const sourceText = sourceLabel(item);
    const label = sourceText ? `来源 ${sourceText}` : "来源";
    const ref = container.createEl("a", {
      cls: "atom-source-ref",
      text: sourceText ? `R:${sourceText}` : "R:来源",
      attr: {
        title: `${label}${item.sourcePath ? ` · ${item.sourcePath}` : ""}`,
        "aria-label": label,
        href: item.sourcePath ?? "",
        "data-href": item.sourcePath ?? ""
      }
    });
    this.bindSourceOpen(app, ref, item);
  }

  static bindSourceOpen(app: App, element: HTMLElement, item: { sourcePath?: string; line?: number }): void {
    const sourcePath = item.sourcePath;
    if (!sourcePath) return;
    element.addClass("atom-source-openable");
    const tag = element.tagName?.toLowerCase?.() ?? "";
    if (!["a", "button", "input", "select", "textarea"].includes(tag)) {
      element.setAttribute?.("role", "button");
      if (!element.hasAttribute?.("tabindex")) element.setAttribute?.("tabindex", "0");
    }
    const open = () => {
      void app.workspace.openLinkText(sourcePath, sourcePath, false, { eState: { line: item.line } });
    };
    element.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      open();
    });
    element.addEventListener("keydown", (event) => {
      if ((event as KeyboardEvent).key !== "Enter" && (event as KeyboardEvent).key !== " ") return;
      event.preventDefault();
      open();
    });
  }

  static renderMetricCards(container: HTMLElement, metrics: Record<string, string | number>): void {
    const wrap = container.createDiv({ cls: "atom-metrics" });
    for (const [label, value] of Object.entries(metrics)) {
      const card = wrap.createDiv({ cls: "atom-metric-card" });
      card.createDiv({ cls: "atom-metric-label", text: label });
      card.createDiv({ cls: "atom-metric-value", text: String(value) });
    }
  }

  static renderEmptyState(container: HTMLElement, title: string, detail = ""): void {
    const empty = container.createDiv({ cls: "atom-empty" });
    empty.createDiv({ cls: "atom-empty-title", text: title });
    if (detail) empty.createDiv({ cls: "atom-empty-detail", text: detail });
  }

  static renderModuleShell(container: HTMLElement, options: ModuleShellOptions): ModuleShellBody {
    const shell = container.createDiv({ cls: "atom-module" });
    const header = shell.createDiv({ cls: "atom-module-header" });
    const titleWrap = header.createDiv({ cls: "atom-module-title-wrap" });
    const titleEl = titleWrap.createDiv({ cls: "atom-module-title", text: options.title });
    const metaEl = titleWrap.createDiv({ cls: "atom-module-meta" });
    if (options.actionLabel && options.onAction) {
      header.createEl("button", { cls: "atom-module-action", text: options.actionLabel }).addEventListener("click", options.onAction);
    }
    const body = shell.createDiv({ cls: "atom-module-body" }) as unknown as ModuleShellBody;
    const setCount = (count = options.count, detail = options.detail) => {
      const meta = moduleMeta(count, detail, options.countSuffix);
      metaEl.textContent = meta;
      metaEl.style.display = meta ? "" : "none";
    };
    Object.assign(body, { shell, header, titleEl, metaEl, body, setCount });
    setCount(options.count, options.detail);
    return body;
  }

  static renderSegmentedControl(
    container: HTMLElement,
    options: { value: string; options: SegmentedOption[]; onChange: (value: string) => void; ariaLabel?: string }
  ): void {
    container.empty();
    const bar = container.createDiv({
      cls: "atom-segmented",
      attr: { role: "tablist", "aria-label": options.ariaLabel ?? "视图筛选" }
    });
    for (const item of options.options) {
      const active = item.key === options.value;
      const button = bar.createEl("button", {
        cls: `atom-segment${active ? " is-active" : ""}`,
        attr: {
          type: "button",
          role: "tab",
          "aria-selected": active ? "true" : "false",
          "data-value": item.key
        }
      });
      button.createEl("span", { text: item.label });
      if (item.count !== undefined) button.createEl("span", { cls: "atom-segment-count", text: String(item.count) });
      button.addEventListener("click", () => {
        if (!active) options.onChange(item.key);
      });
    }
  }

  static renderDataTable<T extends Record<string, unknown> = Record<string, unknown>>(
    container: HTMLElement,
    dataset: LifeOSDataset<T>,
    columns: Array<string | TableColumn>,
    options: DataTableOptions<T> = {}
  ): void {
    if (!dataset.items.length) {
      this.renderEmptyState(container, "暂无数据", "请先执行 atom: rebuild index，或检查页面 Frontmatter supertag 与记录链接。");
      return;
    }
    const normalized = columns.map((column) => typeof column === "string" ? { key: column, label: column } : column);
    const table = container.createEl("table", { cls: "atom-table" });
    const head = table.createEl("thead").createEl("tr");
    for (const column of normalized) head.createEl("th", { text: column.label });
    const body = table.createEl("tbody");
    for (const item of dataset.items) {
      const row = body.createEl("tr");
      const source = options.source?.(item);
      if (options.app && source?.sourcePath) {
        this.bindSourceOpen(options.app, row, source);
      }
      for (const column of normalized) {
        const value = column.format ? column.format(item[column.key], item) : String(item[column.key] ?? "");
        const cell = row.createEl("td", { cls: column.numeric ? "atom-number" : undefined });
        if (options.app && source?.sourcePath && isPrimaryLinkColumn(column.key)) {
          const target = source.sourcePath;
          const link = cell.createEl("a", {
            cls: "internal-link atom-table-link",
            text: value,
            attr: { "data-href": target, href: target }
          });
          link.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            void options.app?.workspace.openLinkText(target, target, false, { eState: { line: source.line } });
          });
        } else {
          cell.textContent = value;
        }
      }
    }
  }

  static renderObjectCards(container: HTMLElement, items: Record<string, unknown>[], options: {
    titleKey?: string;
    subtitle?: (item: Record<string, unknown>) => string;
    stats?: Array<{ key: string; label: string; format?: (value: unknown, item: Record<string, unknown>) => string }>;
  } = {}): void {
    if (!items.length) {
      this.renderEmptyState(container, "暂无对象", "索引里还没有可展示的对象。");
      return;
    }
    const grid = container.createDiv({ cls: "atom-card-grid" });
    for (const item of items) {
      const card = grid.createDiv({ cls: "atom-object-card" });
      card.createDiv({ cls: "atom-object-title", text: String(item[options.titleKey ?? "name"] ?? "未命名") });
      const subtitle = options.subtitle?.(item);
      if (subtitle) card.createDiv({ cls: "atom-object-subtitle", text: subtitle });
      if (options.stats?.length) {
        const stats = card.createDiv({ cls: "atom-object-stats" });
        for (const stat of options.stats) {
          const statNode = stats.createDiv({ cls: "atom-object-stat" });
          statNode.createDiv({ cls: "atom-object-stat-value", text: stat.format ? stat.format(item[stat.key], item) : String(item[stat.key] ?? "") });
          statNode.createDiv({ cls: "atom-object-stat-label", text: stat.label });
        }
      }
    }
  }

  static renderRankList(container: HTMLElement, options: RankListOptions): void {
    const rows = Array.isArray(options.rows) ? options.rows : [];
    if (!rows.length) {
      this.renderEmptyState(container, options.emptyText ?? "暂无排行", "当前数据集中没有可排行的记录。");
      return;
    }
    const list = container.createDiv({ cls: "atom-rank-list" });
    const maxAbsValue = Math.max(1, ...rows.map((row) => Math.abs(rankValue(row))));
    rows.forEach((row, index) => {
      const target = row.target ?? row.path ?? "";
      const label = row.label ?? row.name ?? (target || "未命名");
      const value = rankValue(row);
      const item = list.createDiv({ cls: "atom-rank-row" });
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
      fill.style.width = `${Math.max(3, Math.min(100, Math.round(Math.abs(value) / maxAbsValue * 100)))}%`;
      fill.setAttribute("data-value", String(value));
      const side = item.createDiv({ cls: "atom-rank-side" });
      side.createDiv({ cls: "atom-rank-value", text: options.formatValue?.(value, row) ?? defaultRankValue(row) });
      const evidence = options.showEvidence === true
        ? (row.evidence ?? []).slice(0, Math.max(1, options.maxEvidence ?? 2))
        : [];
      if (evidence.length && options.app) {
        const evidenceHost = side.createDiv({ cls: "atom-rank-evidence" });
        for (const evidenceItem of evidence) {
          this.renderSourceRef(options.app, evidenceHost, typeof evidenceItem === "string" ? { sourcePath: evidenceItem } : evidenceItem);
        }
      }
    });
  }

  static renderHorizontalBarSummary(container: HTMLElement, options: HorizontalBarSummaryOptions): void {
    const rows = (Array.isArray(options.rows) ? options.rows : [])
      .filter((row) => Number.isFinite(row.value))
      .slice(0, options.maxRows ?? 12);
    if (!rows.length) {
      this.renderEmptyState(container, options.emptyText ?? "暂无分布数据", options.emptyDetail ?? "当前集合没有可绘制的统计数据。");
      return;
    }

    const summary = container.createDiv({ cls: `atom-horizontal-bar-summary ${options.className ?? ""}`.trim() });
    for (const row of rows) {
      const item = summary.createDiv({ cls: `atom-horizontal-bar-row ${row.className ?? ""}`.trim() });
      item.createDiv({ cls: "atom-horizontal-bar-label", text: row.label });
      if (row.meta) item.createDiv({ cls: "atom-horizontal-bar-meta", text: row.meta });
      item.createDiv({ cls: "atom-horizontal-bar-value", text: options.valueLabel?.(row.value, row) ?? formatSignedNumber(row.value) });
      const track = item.createDiv({
        cls: "atom-microbar-track",
        attr: { "aria-label": `${row.label} ${options.valueLabel?.(row.value, row) ?? formatSignedNumber(row.value)}` }
      });
      const fill = track.createDiv({ cls: `atom-microbar-fill ${microbarClassName(row)}`.trim() });
      fill.style.width = `${horizontalBarPercent(row.value, rows)}%`;
      fill.setAttribute("data-value", String(row.value));
    }

  }

  static renderDebugPanel(container: HTMLElement, options: DebugPanelOptions = {}): void {
    const rows = options.rows?.length ? [...options.rows] : defaultDebugRows(options.dataset, options.interaction);
    const body = this.renderModuleShell(container, {
      title: options.title ?? "Debug",
      count: rows.length,
      detail: "诊断信息"
    });
    body.addClass("atom-debug-body");
    for (const [key, value] of rows) {
      const row = body.createDiv({ cls: "atom-debug-row" });
      row.createDiv({ cls: "atom-debug-key", text: String(key) });
      row.createDiv({ cls: "atom-debug-value", text: sanitizeDebugValue(formatDebugValue(value)) });
    }
  }

  static renderTimeline(app: App, container: HTMLElement, atoms: AtomRecord[], pageSize = DEFAULT_PROGRESSIVE_PAGE_SIZE): void {
    const ordered = sortAtomsByRecent(atoms);
    const timeline = container.createDiv({ cls: "atom-timeline" });
    this.renderProgressiveList(container, {
      items: ordered,
      pageSize,
      label: "时间线",
      list: timeline,
      autoLoad: true,
      emptyText: "暂无事件",
      emptyDetail: "当前筛选条件下没有可展示的事件。",
      renderItem: (list, atom) => {
        const item = list.createDiv({ cls: "atom-timeline-item" });
        this.bindSourceOpen(app, item, atom);
        item.createDiv({ cls: "atom-timeline-date", text: atom.occurredAt ? formatShortDate(atom.occurredAt) : pathShortDate(atom.sourcePath) });
        const text = item.createDiv({ cls: "atom-timeline-text" });
        this.renderDisplayParts(app, text, atom.displayParts, atom.displayText);
        const evidence = item.createDiv({ cls: "atom-timeline-evidence" });
        this.renderSourceRef(app, evidence, atom);
      }
    });
  }

  static renderTransactionList(
    app: App,
    container: HTMLElement,
    atoms: AtomRecord[],
    pageSize = DEFAULT_PROGRESSIVE_PAGE_SIZE,
    options: TransactionListOptions = {}
  ): void {
    const ordered = sortAtomsByRecent(atoms);
    this.renderRecordList(container, {
      app,
      items: ordered,
      pageSize,
      label: "交易",
      emptyTitle: "暂无交易",
      emptyDetail: "当前对象还没有关联到账单原子。",
      displayParts: (atom) => atom.displayParts,
      displayText: (atom) => atom.displayText,
      date: (atom) => atom.occurredAt ? formatDate(atom.occurredAt) : pathDate(atom.sourcePath),
      tags: (atom) => options.showTags === false ? [] : transactionDisplayTags(atom, options),
      amount: (atom) => Number(atom.value.amount ?? 0),
      source: (atom) => atom
    });
  }

  static renderRecordList<T>(container: HTMLElement, options: RecordListOptions<T>): void {
    const items = Array.isArray(options.items) ? options.items : [];
    if (!items.length) {
      this.renderEmptyState(container, options.emptyTitle ?? "暂无记录", options.emptyDetail ?? "当前没有可显示的记录。");
      return;
    }
    const list = container.createDiv({
      cls: ["atom-record-list", "atom-transaction-list", options.listClass].filter(Boolean).join(" ")
    });
    this.renderProgressiveList(container, {
      items,
      pageSize: options.pageSize ?? DEFAULT_PROGRESSIVE_PAGE_SIZE,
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
        if (options.app && source?.sourcePath) this.bindSourceOpen(options.app, row, source);
        const main = row.createDiv({ cls: "atom-record-main atom-transaction-main" });
        const text = main.createDiv({ cls: "atom-record-text atom-transaction-text" });
        this.renderDisplayParts(options.app ?? null, text, options.displayParts?.(item) ?? [], options.displayText(item));
        const meta = main.createDiv({ cls: "atom-record-meta atom-transaction-meta" });
        const date = options.date?.(item);
        if (date) meta.createEl("span", { cls: "atom-record-date atom-transaction-date", text: date });
        const tags = [...new Set((options.tags?.(item) ?? []).map((tag) => String(tag).replace(/^#/, "").trim()).filter(Boolean))];
        if (tags.length) {
          const tagHost = meta.createDiv({ cls: "atom-record-tags atom-transaction-tags" });
          for (const tag of tags) this.renderRecordTag(tagHost, tag, options.app);
        }
        if (options.app && source) this.renderSourceRef(options.app, meta, source);
        if (amount !== undefined) {
          row.createDiv({
            cls: "atom-record-amount atom-transaction-amount",
            text: options.amountLabel?.(amount, item) ?? formatMoney(amount)
          });
        }
      }
    });
  }

  private static renderRecordTag(container: HTMLElement, tag: string, app?: App): void {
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

  static atomsToCsv(atoms: AtomRecord[]): string {
    const columns: Array<[string, (atom: AtomRecord) => unknown]> = [
      ["date", (atom) => atom.occurredAt ? formatDate(atom.occurredAt) : ""],
      ["type", (atom) => atom.atomType],
      ["text", (atom) => atom.displayText || atom.cleanText || atom.text],
      ["amount", (atom) => atom.value.amount ?? ""],
      ["time", (atom) => atom.value.time ?? ""],
      ["emotion", (atom) => atom.value.emotion ?? ""],
      ["tags", (atom) => atomFacetList(atom, "tags").join(" | ")],
      ["links", (atom) => atomFacetList(atom, "links").join(" | ")],
      ["source", (atom) => atom.sourcePath],
      ["line", (atom) => atom.line ?? ""]
    ];
    return [
      columns.map(([label]) => csvCell(label)).join(","),
      ...atoms.map((atom) => columns.map(([, read]) => csvCell(read(atom))).join(","))
    ].join("\r\n");
  }

  static exportAtomsToCsv(atoms: AtomRecord[], fileName = "atom-export.csv"): string {
    const csv = this.atomsToCsv(atoms);
    triggerCsvDownload(csv, fileName);
    return csv;
  }

  static renderProgressiveRows<T>(
    container: HTMLElement,
    rows: T[],
    renderRow: (row: T) => void,
    options: { pageSize?: number; label?: string } = {}
  ): void {
    const pageSize = Math.max(1, Number(options.pageSize ?? DEFAULT_PROGRESSIVE_PAGE_SIZE) || DEFAULT_PROGRESSIVE_PAGE_SIZE);
    let rendered = 0;
    const footer = rows.length > pageSize ? container.createDiv({ cls: "atom-progressive-footer" }) : null;
    const status = footer?.createDiv({ cls: "atom-progressive-status" });
    const button = footer?.createEl("button", { cls: "atom-progressive-button", text: "加载更多" });

    const renderNext = () => {
      const next = rows.slice(rendered, rendered + pageSize);
      for (const row of next) renderRow(row);
      rendered += next.length;
      if (status) status.textContent = `${options.label ?? "列表"} ${Math.min(rendered, rows.length)} / ${rows.length}`;
      if (button && rendered >= rows.length) button.style.display = "none";
    };

    button?.addEventListener("click", renderNext);
    renderNext();
  }

  static renderProgressiveList<T>(container: HTMLElement, options: ProgressiveListOptions<T>): ProgressiveListHandle {
    const rows = Array.isArray(options.items) ? options.items : [];
    const pageSize = Math.max(1, Number(options.pageSize ?? DEFAULT_PROGRESSIVE_PAGE_SIZE) || DEFAULT_PROGRESSIVE_PAGE_SIZE);
    const list = options.list ?? container.createDiv({ cls: options.listClass ?? "atom-progressive-list" });
    let rendered = 0;

    if (!rows.length) {
      this.renderEmptyState(list, options.emptyText ?? "暂无记录", options.emptyDetail ?? "当前列表没有可展示的记录。");
      return { renderNext: () => undefined, shown: () => 0, total: 0 };
    }

    const footerContainer = options.footerHost ?? container;
    const footer = rows.length > pageSize ? footerContainer.createDiv({ cls: `atom-progressive-footer${options.autoLoad ? " is-auto" : ""}` }) : null;
    const status = footer?.createDiv({ cls: "atom-progressive-status" });
    const sentinel = options.autoLoad ? footer?.createDiv({ cls: "atom-progressive-sentinel" }) : null;
    const supportsAutoLoad = options.autoLoad && typeof IntersectionObserver !== "undefined";
    const button = footer && (!options.autoLoad || !supportsAutoLoad)
      ? footer.createEl("button", { cls: "atom-progressive-button", text: "加载更多" })
      : null;

    const renderNext = () => {
      const next = rows.slice(rendered, rendered + pageSize);
      next.forEach((row, offset) => options.renderItem(list, row, rendered + offset));
      rendered += next.length;
      if (status) status.textContent = `${options.label ?? "列表"} ${Math.min(rendered, rows.length)} / ${rows.length}`;
      if (button && rendered >= rows.length) button.style.display = "none";
      if (sentinel && rendered >= rows.length) sentinel.remove();
    };

    button?.addEventListener("click", renderNext);
    renderNext();
    if (sentinel && supportsAutoLoad) {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting) && rendered < rows.length) renderNext();
        if (rendered >= rows.length) observer.disconnect();
      }, { root: container, rootMargin: "0px 0px 160px 0px" });
      observer.observe(sentinel);
    }
    return { renderNext, shown: () => rendered, total: rows.length };
  }

  static renderFilterBar<T extends FilterableItem>(
    container: HTMLElement,
    itemsOrInput: T[] | ((value: string) => void),
    onChange?: (items: T[], state: FilterBarState) => void,
    state: FilterBarState = {},
    options: FilterBarRenderOptions = {}
  ): void {
    container.empty();
    const storage = options.storage ?? safeSessionStorage();
    const currentState: FilterBarState = { ...state, ...(options.storageKey ? loadFilterState(storage, options.storageKey) : {}) };
    const isDatasetMode = Array.isArray(itemsOrInput);
    const sourceItems = isDatasetMode ? itemsOrInput : [];
    const collapsible = options.collapsible ?? isDatasetMode;
    let collapsed = collapsible ? options.collapsedByDefault ?? true : false;
    const expandedFacets = new Set<"tags" | "links">();
    const bar = container.createDiv({ cls: `atom-filterbar${collapsed ? " is-collapsed" : ""}` });
    const summary = bar.createDiv({ cls: "atom-filterbar-summary" });
    const toggleButton = collapsible ? summary.createEl("button", {
      cls: "atom-filterbar-toggle",
      text: collapsed ? "筛选" : "收起",
      attr: { type: "button" }
    }) : null;
    const count = summary.createDiv({ cls: "atom-filterbar-count" });
    const content = bar.createDiv({ cls: "atom-filterbar-content" });
    const input = content.createEl("input", {
      type: "search",
      placeholder: options.placeholder ?? "搜索"
    });
    input.value = currentState.search ?? "";
    const facetHost = isDatasetMode && options.facets !== false ? content.createDiv({ cls: "atom-filterbar-facets" }) : null;
    const controls = content.createDiv({ cls: "atom-filterbar-controls" });
    let matchModeButton: HTMLElement | null = null;
    if (facetHost) {
      matchModeButton = controls.createEl("button", {
        cls: "atom-filterbar-mode",
        text: (currentState.matchMode ?? "and").toUpperCase(),
        attr: { type: "button", title: "切换标签/链接匹配模式" }
      });
    }
    const clearButton = controls.createEl("button", {
      cls: "atom-filterbar-clear",
      text: "清除",
      attr: { type: "button" }
    });
    let searchDebounce: ReturnType<typeof setTimeout> | null = null;
    const clearSearchDebounce = () => {
      if (!searchDebounce) return;
      clearTimeout(searchDebounce);
      searchDebounce = null;
    };
    const setCollapsed = () => {
      bar.toggleClass("is-collapsed", collapsed);
      content.style.display = collapsed ? "none" : "";
      if (toggleButton) toggleButton.textContent = collapsed ? "筛选" : "收起";
    };
    toggleButton?.addEventListener("click", () => {
      collapsed = !collapsed;
      setCollapsed();
    });
    setCollapsed();

    const emit = () => {
      clearSearchDebounce();
      if (options.storageKey) saveFilterState(storage, options.storageKey, currentState);
      if (typeof itemsOrInput === "function") {
        itemsOrInput(input.value);
        count.textContent = input.value ? "已筛选" : "全部";
        return;
      }
      const visible = applyFilterBar(itemsOrInput, currentState);
      count.textContent = `${visible.length} / ${itemsOrInput.length}`;
      onChange?.(visible, { ...currentState });
    };
    const emitSearch = () => {
      clearSearchDebounce();
      const delay = options.searchDebounceMs ?? 120;
      if (delay <= 0) {
        emit();
        return;
      }
      searchDebounce = setTimeout(() => {
        searchDebounce = null;
        emit();
      }, delay);
    };

    const rerenderFacets = () => {
      if (!facetHost) return;
      facetHost.empty();
      const policy = options.facetPolicy ?? {};
      const maxChips = policy.maxVisible ?? options.maxFacetChips ?? 8;
      if (policy.tags !== false) {
        renderFacetGroup(facetHost, "标签", "tags", collectFacetValues(sourceItems, "tags", facetPolicyFor("tags", policy)), currentState, emit, maxChipsFor("tags", policy, maxChips), expandedFacets.has("tags"), (expanded) => {
          if (expanded) expandedFacets.add("tags");
          else expandedFacets.delete("tags");
          rerenderFacets();
        });
      }
      if (policy.links !== false) {
        renderFacetGroup(facetHost, "链接", "links", collectFacetValues(sourceItems, "links", facetPolicyFor("links", policy)), currentState, emit, maxChipsFor("links", policy, maxChips), expandedFacets.has("links"), (expanded) => {
          if (expanded) expandedFacets.add("links");
          else expandedFacets.delete("links");
          rerenderFacets();
        });
      }
    };

    input.addEventListener("input", () => {
      currentState.search = input.value;
      emitSearch();
    });

    matchModeButton?.addEventListener("click", () => {
      currentState.matchMode = (currentState.matchMode ?? "and") === "and" ? "or" : "and";
      matchModeButton.textContent = currentState.matchMode.toUpperCase();
      emit();
    });

    clearButton.addEventListener("click", () => {
      input.value = "";
      delete currentState.search;
      delete currentState.tags;
      delete currentState.links;
      delete currentState.startDate;
      delete currentState.endDate;
      delete currentState.sort;
      currentState.matchMode = "and";
      if (matchModeButton) matchModeButton.textContent = "AND";
      for (const field of Array.from(content.querySelectorAll?.("input, select") ?? [])) {
        if ("value" in field) (field as HTMLInputElement | HTMLSelectElement).value = "";
      }
      rerenderFacets();
      emit();
    });

    if (options.dateRange) {
      const start = content.createEl("input", { type: "date", attr: { "aria-label": "开始日期" } });
      const end = content.createEl("input", { type: "date", attr: { "aria-label": "结束日期" } });
      start.value = currentState.startDate ?? "";
      end.value = currentState.endDate ?? "";
      start.addEventListener("input", () => {
        currentState.startDate = start.value;
        emit();
      });
      end.addEventListener("input", () => {
        currentState.endDate = end.value;
        emit();
      });
      if (options.dateQuickRanges !== false) {
        const quick = content.createDiv({ cls: "atom-filterbar-date-presets" });
        for (const preset of dateQuickRangePresets()) {
          quick.createEl("button", {
            cls: "atom-filterbar-date-preset",
            text: preset.label,
            attr: { type: "button" }
          }).addEventListener("click", () => {
            const range = preset.range();
            currentState.startDate = range.startDate;
            currentState.endDate = range.endDate;
            start.value = range.startDate;
            end.value = range.endDate;
            emit();
          });
        }
      }
    }

    if (options.sortFields?.length) {
      const sortSelect = content.createEl("select", { attr: { "aria-label": "排序" } });
      sortSelect.createEl("option", { text: "默认", attr: { value: "" } });
      for (const field of options.sortFields) {
        sortSelect.createEl("option", { text: field.label, attr: { value: field.key } });
      }
      sortSelect.value = currentState.sort?.key ?? "";
      sortSelect.addEventListener("change", () => {
        const field = options.sortFields?.find((item) => item.key === sortSelect.value);
        if (field) {
          currentState.sort = {
            key: field.key,
            direction: field.direction ?? "desc",
            numeric: field.numeric,
            absolute: field.absolute
          };
        } else {
          delete currentState.sort;
        }
        emit();
      });
    }

    rerenderFacets();
    if (options.emitInitial) emit();
    else if (isDatasetMode) count.textContent = `${sourceItems.length} / ${sourceItems.length}`;
    else count.textContent = input.value ? "已筛选" : "全部";
  }
}

function isPrimaryLinkColumn(key: string): boolean {
  return ["name", "title", "displayText", "description", "cleanText", "text", "wallet", "task", "project", "person", "method"].includes(key);
}

function dateQuickRangePresets(): Array<{ label: string; range: () => { startDate: string; endDate: string } }> {
  return [
    { label: "本周", range: () => dateRangeForPreset("week") },
    { label: "本月", range: () => dateRangeForPreset("month") },
    { label: "近30天", range: () => dateRangeForPreset("last30") },
    { label: "近90天", range: () => dateRangeForPreset("last90") }
  ];
}

function dateRangeForPreset(kind: "week" | "month" | "last30" | "last90"): { startDate: string; endDate: string } {
  const end = startOfToday();
  const start = new Date(end);
  if (kind === "week") {
    const day = start.getDay();
    start.setDate(start.getDate() + (day === 0 ? -6 : 1 - day));
  } else if (kind === "month") {
    start.setDate(1);
  } else {
    start.setDate(start.getDate() - (kind === "last30" ? 29 : 89));
  }
  return { startDate: formatDateKey(start), endDate: formatDateKey(end) };
}

function startOfToday(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function renderFacetGroup<T extends FilterableItem>(
  container: HTMLElement,
  label: string,
  field: "tags" | "links",
  values: string[],
  state: FilterBarState,
  emit: () => void,
  maxChips = 24,
  expanded = false,
  onExpandedChange?: (expanded: boolean) => void
): void {
  if (!values.length) return;
  const group = container.createDiv({ cls: "atom-filterbar-facet-group" });
  group.createDiv({ cls: "atom-filterbar-facet-label", text: label });
  const selected = new Set(state[field] ?? []);
  const visibleValues = expanded ? values : visibleFacetValues(values, selected, maxChips);
  for (const value of visibleValues) {
    const active = selected.has(value);
    const chip = group.createEl("button", {
      cls: `atom-filterbar-chip${active ? " is-active" : ""}`,
      text: value,
      attr: { type: "button" }
    });
    chip.addEventListener("click", () => {
      const next = new Set(state[field] ?? []);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      const values = [...next];
      if (values.length) state[field] = values;
      else delete state[field];
      chip.toggleClass?.("is-active", next.has(value));
      emit();
    });
  }
  const hiddenCount = Math.max(0, values.length - visibleValues.length);
  if (hiddenCount > 0 || expanded && values.length > maxChips) {
    group.createEl("button", {
      cls: "atom-filterbar-more",
      text: expanded ? "收起" : `+${hiddenCount}`,
      attr: { type: "button" }
    }).addEventListener("click", () => onExpandedChange?.(!expanded));
  }
}

function visibleFacetValues(values: string[], selected: Set<string>, maxChips: number): string[] {
  const limit = Math.max(1, maxChips);
  const visible = new Set(values.slice(0, limit));
  for (const value of selected) {
    if (values.includes(value)) visible.add(value);
  }
  return [...visible].sort((left, right) => values.indexOf(left) - values.indexOf(right));
}

function facetPolicyFor(
  field: "tags" | "links",
  policy: NonNullable<FilterBarRenderOptions["facetPolicy"]>
): NonNullable<FilterBarRenderOptions["facetPolicy"]> {
  const scoped = policy[field];
  return {
    ...policy,
    ...(scoped && typeof scoped === "object" ? scoped : {})
  };
}

function maxChipsFor(
  field: "tags" | "links",
  policy: NonNullable<FilterBarRenderOptions["facetPolicy"]>,
  fallback: number
): number {
  const scoped = policy[field];
  return scoped && typeof scoped === "object" && scoped.maxVisible ? scoped.maxVisible : fallback;
}

function collectFacetValues<T extends FilterableItem>(
  items: T[],
  field: "tags" | "links",
  policy: NonNullable<FilterBarRenderOptions["facetPolicy"]> = {}
): string[] {
  const counts = new Map<string, number>();
  const excluded = new Set((policy.excludeValues ?? []).map(normalizeFacetValue).filter(Boolean));
  for (const item of items) {
    const values = Array.isArray(item[field]) ? item[field] ?? [] : [];
    for (const raw of values) {
      const value = normalizeFacetValue(raw);
      if (!value) continue;
      if (excluded.has(value)) continue;
      if (policy.excludePathLike && isPathLikeFacet(value)) continue;
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "zh-CN"))
    .map(([value]) => value);
}

function normalizeFacetValue(value: unknown): string {
  return String(value ?? "").replace(/^#/, "").replace(/\.md$/i, "").trim();
}

function isPathLikeFacet(value: string): boolean {
  return /[\\/]/.test(value) || /\.md$/i.test(value) || /^\d{2}\s/.test(value);
}

function safeSessionStorage(): FilterStorage | undefined {
  try {
    return globalThis.sessionStorage;
  } catch {
    return undefined;
  }
}

function moduleMeta(count: number | undefined, detail: string | undefined, countSuffix = " 条"): string {
  return [
    count === undefined ? "" : `${count}${countSuffix}`,
    detail ?? ""
  ].filter(Boolean).join(" · ");
}

function rankValue(row: RankListRow): number {
  return Number(row.value ?? row.count ?? row.money ?? row.time ?? 0) || 0;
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

/*
function microbarClassName(row: HorizontalBarSummaryRow): string {
  const marker = `${row.className ?? ""} ${row.label}`.toLowerCase();
  if (marker.includes("done") || marker.includes("瀹屾垚") || marker.includes("鍦ㄥ焦")) return "is-positive";
  if (marker.includes("paused") || marker.includes("warning") || marker.includes("鏆傚仠") || marker.includes("鎼佺疆")) return "is-warning";
  if (marker.includes("planned") || marker.includes("muted") || marker.includes("鏈缃?) || marker.includes("鏈紑濮?)) return "is-muted";
  if (row.value < 0) return "is-negative";
  return "is-active";
}

*/

function microbarClassName(row: HorizontalBarSummaryRow): string {
  const marker = `${row.className ?? ""} ${row.label}`.toLowerCase();
  if (marker.includes("done") || marker.includes("is-done") || marker.includes("positive")) return "is-positive";
  if (marker.includes("paused") || marker.includes("warning")) return "is-warning";
  if (marker.includes("planned") || marker.includes("muted")) return "is-muted";
  if (row.value < 0) return "is-negative";
  return "is-active";
}

function horizontalBarPercent(value: number, rows: HorizontalBarSummaryRow[]): number {
  const max = Math.max(1, ...rows.map((row) => Math.abs(row.value)));
  return Math.max(3, Math.min(100, Math.round(Math.abs(value) / max * 100)));
}

/*
function unusedHorizontalBarColor(row: HorizontalBarSummaryRow, theme: { green: string; orange: string; muted: string; red: string; blue: string }): string {
  const marker = `${row.className ?? ""} ${row.label}`.toLowerCase();
  if (marker.includes("done") || marker.includes("完成") || marker.includes("在役")) return theme.green;
  if (marker.includes("paused") || marker.includes("warning") || marker.includes("暂停") || marker.includes("搁置")) return theme.orange;
  if (marker.includes("planned") || marker.includes("muted") || marker.includes("未设置") || marker.includes("未开始")) return theme.muted;
  if (row.value < 0) return theme.red;
  return theme.blue;
}
*/

function defaultDebugRows(dataset?: DebugPanelOptions["dataset"], interaction?: unknown): Array<[string, unknown]> {
  const rows: Array<[string, unknown]> = [];
  if (dataset) {
    rows.push(["kind", dataset.kind ?? ""]);
    rows.push(["source", dataset.source ?? ""]);
    rows.push(["items", Array.isArray(dataset.items) ? dataset.items.length : 0]);
    rows.push(["metrics", dataset.metrics ?? {}]);
    rows.push(["warnings", Array.isArray(dataset.warnings) ? dataset.warnings.length : 0]);
    rows.push(["errors", Array.isArray(dataset.errors) ? dataset.errors.length : 0]);
  }
  if (interaction !== undefined) rows.push(["interaction", interaction]);
  return rows.length ? rows : [["status", "no debug rows"]];
}

function formatDebugValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function sanitizeDebugValue(value: string): string {
  return value
    .replace(/[A-Za-z]:[\\/][^\n\r\t"]+/g, "本地路径")
    .replace(/\\\\[^\\/\s"]+\\[^\n\r\t"]+/g, "本地路径");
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

function formatDate(value: number): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatShortDate(value: number): string {
  const date = new Date(value);
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDateWithWeek(value: number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][date.getDay()];
  return `${formatDate(value)} ${week}`;
}

export function formatMoney(value: unknown): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return "";
  return `${amount < 0 ? "-" : ""}¥${Math.abs(amount).toFixed(2)}`;
}

export function formatSignedNumber(value: unknown): string {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return "";
  return number.toFixed(Number.isInteger(number) ? 0 : 2);
}

export function formatTimestamp(value: unknown): string {
  const number = Number(value ?? 0);
  return number > 0 ? formatDate(number) : "";
}

function pathDate(path: string): string {
  return path.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? path.split("/").pop()?.replace(/\.md$/i, "") ?? path;
}

function pathShortDate(path: string): string {
  const full = path.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  return full ? full.slice(5) : pathDate(path);
}

function sortAtomsByRecent(atoms: AtomRecord[]): AtomRecord[] {
  return [...atoms].sort((left, right) => atomTime(right) - atomTime(left) || Number(right.line ?? 0) - Number(left.line ?? 0));
}

function atomTime(atom: AtomRecord): number {
  const direct = Number(atom.occurredAt ?? 0);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const fromPath = Date.parse(pathDate(atom.sourcePath));
  return Number.isFinite(fromPath) ? fromPath : 0;
}

function sourceLabel(item: Pick<AtomRecord, "sourcePath" | "line" | "occurredAt">): string {
  if (item.occurredAt && isDiaryPath(item.sourcePath ?? "")) return formatDateWithWeek(item.occurredAt);
  const path = String(item.sourcePath ?? "");
  const pathDateValue = path.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  if (pathDateValue) {
    const parsed = Date.parse(`${pathDateValue}T00:00:00`);
    return Number.isFinite(parsed) ? formatDateWithWeek(parsed) : pathDateValue;
  }
  return path.split(/[\\/]/).filter(Boolean).pop()?.replace(/\.md$/i, "") ?? "";
}

function isDiaryPath(path: string): boolean {
  const normalized = path.replace(/\\/g, "/").toLowerCase();
  return /(^|\/)(\d+\s*)?(日记|daily|diary|journal)(\/|$)/i.test(normalized)
    || /\d{4}-\d{2}-\d{2}/.test(normalized);
}

function atomFacetList(atom: AtomRecord, key: "tags" | "links"): string[] {
  const value = (atom as AtomRecord & Record<string, unknown>)[key];
  return Array.isArray(value)
    ? value.map((item) => String(item ?? "")).filter(Boolean)
    : [];
}

function transactionDisplayTags(atom: AtomRecord, options: TransactionListOptions): string[] {
  const baseTags = options.displayTags?.(atom) ?? atomFacetList(atom, "tags");
  const amount = Number(atom.value?.amount ?? (atom as AtomRecord & { amount?: unknown }).amount ?? 0);
  const direction = amount > 0 ? "收入" : amount < 0 ? "支出" : "";
  const wallet = String((atom as AtomRecord & { wallet?: unknown }).wallet ?? "").trim();
  const walletPath = String((atom as AtomRecord & { walletPath?: unknown }).walletPath ?? "").trim();
  const walletTag = wallet && walletPath ? `[[${walletPath}|${wallet}]]` : wallet;
  const tags = [direction, ...baseTags, walletTag]
    .map((tag) => tag.replace(/^#/, "").trim())
    .filter((tag) => tag && tag !== "转账");
  return [...new Set(tags)];
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined
    ? ""
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function triggerCsvDownload(csv: string, fileName: string): void {
  try {
    if (typeof document === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") return;
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = sanitizeFileName(fileName);
    link.style.display = "none";
    document.body?.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  } catch {
    // Export is best-effort in non-browser test environments.
  }
}

function sanitizeFileName(value: string): string {
  const name = value.trim() || "atom-export.csv";
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_");
}
