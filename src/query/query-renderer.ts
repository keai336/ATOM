import type { App } from "obsidian";
import type { AtomRecord } from "../types";
import { LifeOSUICore } from "../view/uicore";
import { ViewKit } from "../view/view-kit";
import type { QueryResult } from "./query-executor";
import { queryRows } from "./query-executor";
import type { QueryDisplay } from "./query-parser";

export interface QueryRenderOptions {
  app?: App;
  display: QueryDisplay;
}

export function renderQueryResult(container: HTMLElement, result: QueryResult, options: QueryRenderOptions): void {
  container.addClass("atom-query");
  const rows = queryRows(result);
  if (options.display === "cards") {
    ViewKit.renderObjectCards(container, rows, { titleKey: result.columns[0] });
    return;
  }
  if (options.display === "timeline" && options.app && result.source === "atoms") {
    LifeOSUICore.renderTimeline(container, {
      app: options.app,
      title: "查询时间线",
      items: sortQueryAtomsByRecent(result.items as AtomRecord[]),
      detail: `${result.source} · ${result.columns.join(", ")}`,
      emptyTitle: "暂无查询时间线",
      emptyDetail: "当前查询没有匹配的原子记录。",
      item: atomTimelineItem
    });
    return;
  }
  if (options.display === "list") {
    LifeOSUICore.renderListView(container, {
      app: options.app,
      title: "查询结果",
      items: rows,
      detail: `${result.source} · ${result.columns.join(", ")}`,
      listClass: "atom-uicore-list atom-query-list",
      emptyTitle: "暂无查询结果",
      emptyDetail: "当前查询没有匹配记录。",
      item: (row) => queryListItem(row, result.columns)
    });
    return;
  }
  ViewKit.renderDataTable(container, { kind: "lifeos.query", generatedAt: result.generatedAt, source: "query", items: rows }, result.columns);
}

export function renderQueryError(container: HTMLElement, error: unknown): void {
  container.addClass("atom-query");
  container.addClass("is-error");
  ViewKit.renderEmptyState(container, "查询错误", error instanceof Error ? error.message : String(error));
}

function queryListItem(row: Record<string, unknown>, columns: string[]): { title: string; meta?: string[]; sourcePath?: string; line?: number } {
  return {
    title: String(row[columns[0]] ?? "Untitled"),
    meta: columns.slice(1).map((column) => `${column}: ${String(row[column] ?? "")}`),
    sourcePath: typeof row.sourcePath === "string" ? row.sourcePath : undefined,
    line: typeof row.line === "number" ? row.line : undefined
  };
}

function atomTimelineItem(atom: AtomRecord) {
  return {
    title: atom.displayText,
    displayParts: atom.displayParts,
    occurredAt: atom.occurredAt,
    amount: numberValue(atom.value.amount),
    time: numberValue(atom.value.time),
    emotion: numberValue(atom.value.emotion),
    sourcePath: atom.sourcePath,
    line: atom.line
  };
}

function sortQueryAtomsByRecent(atoms: AtomRecord[]): AtomRecord[] {
  return [...atoms].sort((left, right) => atomTime(right) - atomTime(left) || Number(right.line ?? 0) - Number(left.line ?? 0));
}

function atomTime(atom: AtomRecord): number {
  const direct = Number(atom.occurredAt ?? 0);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const pathDate = String(atom.sourcePath ?? "").match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? "";
  const parsed = Date.parse(pathDate);
  return Number.isFinite(parsed) ? parsed : 0;
}

function numberValue(value: unknown): number | undefined {
  const number = Number(value ?? 0);
  return Number.isFinite(number) && number !== 0 ? number : undefined;
}
