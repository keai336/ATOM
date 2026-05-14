import type { App } from "obsidian";
import type { AtomRecord } from "../types";
import { ViewKit } from "../view/view-kit";
import type { QueryResult } from "./query-executor";
import { queryRows } from "./query-executor";
import type { QueryDisplay } from "./query-parser";

export interface QueryRenderOptions {
  app?: App;
  display: QueryDisplay;
}

export function renderQueryResult(container: HTMLElement, result: QueryResult, options: QueryRenderOptions): void {
  container.addClass("lifeos-query");
  const rows = queryRows(result);
  if (options.display === "cards") {
    ViewKit.renderObjectCards(container, rows, { titleKey: result.columns[0] });
    return;
  }
  if (options.display === "timeline" && options.app && result.source === "atoms") {
    ViewKit.renderTimeline(options.app, container, result.items as AtomRecord[]);
    return;
  }
  if (options.display === "list") {
    ViewKit.renderProgressiveList(container, {
      items: rows,
      label: "query",
      renderItem: (list, row) => renderQueryListItem(list, row, result.columns)
    });
    return;
  }
  ViewKit.renderDataTable(container, { kind: "lifeos.query", generatedAt: result.generatedAt, source: "query", items: rows }, result.columns);
}

export function renderQueryError(container: HTMLElement, error: unknown): void {
  container.addClass("lifeos-query");
  container.addClass("is-error");
  ViewKit.renderEmptyState(container, "LifeOS query error", error instanceof Error ? error.message : String(error));
}

function renderQueryListItem(container: HTMLElement, row: Record<string, unknown>, columns: string[]): void {
  const item = container.createDiv({ cls: "lifeos-query-row" });
  item.createDiv({ cls: "lifeos-query-row-title", text: String(row[columns[0]] ?? "Untitled") });
  const meta = columns.slice(1).map((column) => `${column}: ${String(row[column] ?? "")}`).join(" · ");
  if (meta) item.createDiv({ cls: "lifeos-query-row-meta", text: meta });
}
