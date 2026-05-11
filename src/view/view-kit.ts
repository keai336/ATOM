import type { App } from "obsidian";
import type { AtomRecord, DisplayPart, LifeOSDataset } from "../types";
import { applyFilterBar, type FilterBarState, type FilterableItem } from "./filter-bar";

export class ViewKit {
  static renderDisplayParts(container: HTMLElement, parts: DisplayPart[], fallback = ""): void {
    container.empty();
    const safeParts = parts.length ? parts : [{ type: "text" as const, text: fallback }];
    for (const part of safeParts) {
      if (part.type === "link") {
        container.createEl("a", {
          cls: "internal-link",
          text: part.text,
          attr: { "data-href": part.target, href: part.target }
        });
      } else {
        container.appendText(part.text);
      }
    }
  }

  static renderSourceRef(app: App, container: HTMLElement, item: Pick<AtomRecord, "sourcePath" | "line" | "occurredAt">): void {
    const date = item.occurredAt ? formatDate(item.occurredAt) : pathDate(item.sourcePath);
    const ref = container.createEl("span", {
      cls: "lifeos-source-ref",
      text: `R:${date}`
    });
    ref.addEventListener("click", () => {
      void app.workspace.openLinkText(item.sourcePath, item.sourcePath, false, { eState: { line: item.line } });
    });
  }

  static renderMetricCards(container: HTMLElement, metrics: Record<string, string | number>): void {
    const wrap = container.createDiv({ cls: "lifeos-metrics" });
    for (const [label, value] of Object.entries(metrics)) {
      const card = wrap.createDiv({ cls: "lifeos-metric-card" });
      card.createDiv({ cls: "lifeos-metric-label", text: label });
      card.createDiv({ cls: "lifeos-metric-value", text: String(value) });
    }
  }

  static renderDataTable(container: HTMLElement, dataset: LifeOSDataset<Record<string, unknown>>, columns: string[]): void {
    const table = container.createEl("table", { cls: "lifeos-table" });
    const head = table.createEl("thead").createEl("tr");
    for (const column of columns) head.createEl("th", { text: column });
    const body = table.createEl("tbody");
    for (const item of dataset.items) {
      const row = body.createEl("tr");
      for (const column of columns) row.createEl("td", { text: String(item[column] ?? "") });
    }
  }

  static renderTimeline(app: App, container: HTMLElement, atoms: AtomRecord[]): void {
    const timeline = container.createDiv({ cls: "lifeos-timeline" });
    for (const atom of atoms) {
      const item = timeline.createDiv({ cls: "lifeos-timeline-item" });
      const text = item.createDiv();
      this.renderDisplayParts(text, atom.displayParts, atom.displayText);
      this.renderSourceRef(app, item, atom);
    }
  }

  static renderTransactionList(app: App, container: HTMLElement, atoms: AtomRecord[]): void {
    const tableDataset = {
      kind: "transactions",
      generatedAt: Date.now(),
      source: "query" as const,
      items: atoms.map((atom) => ({
        date: atom.occurredAt ? formatDate(atom.occurredAt) : "",
        text: atom.displayText,
        amount: atom.value.amount ?? "",
        sourcePath: atom.sourcePath
      }))
    };
    this.renderDataTable(container, tableDataset, ["date", "text", "amount", "sourcePath"]);
    for (const atom of atoms) {
      const ref = container.createDiv();
      this.renderSourceRef(app, ref, atom);
    }
  }

  static renderFilterBar<T extends FilterableItem>(
    container: HTMLElement,
    itemsOrInput: T[] | ((value: string) => void),
    onChange?: (items: T[], state: FilterBarState) => void,
    state: FilterBarState = {}
  ): void {
    const bar = container.createDiv({ cls: "lifeos-filterbar" });
    const input = bar.createEl("input", {
      type: "search",
      placeholder: "Filter"
    });
    input.value = state.search ?? "";
    input.addEventListener("input", () => {
      if (typeof itemsOrInput === "function") {
        itemsOrInput(input.value);
        return;
      }
      const next = { ...state, search: input.value };
      onChange?.(applyFilterBar(itemsOrInput, next), next);
    });
  }
}

function formatDate(value: number): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function pathDate(path: string): string {
  return path.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? path.split("/").pop()?.replace(/\.md$/i, "") ?? path;
}
