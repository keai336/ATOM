import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("UICore source split", () => {
  const uicore = readFileSync("src/view/uicore.ts", "utf8");
  const calendar = readFileSync("src/view/uicore-calendar.ts", "utf8");
  const ownership = readFileSync("docs/ui-css-ownership.md", "utf8");

  it("keeps LifeOSUICore as the public calendar facade", () => {
    assert.match(uicore, /import \{ renderCalendarHeatmap as renderUICoreCalendarHeatmap \} from "\.\/uicore-calendar"/);
    assert.match(uicore, /static renderCalendarHeatmap\(container: HTMLElement, spec: CalendarHeatmapSpec\): void/);
    assert.match(uicore, /renderUICoreCalendarHeatmap\(container, spec/);
    assert.match(uicore, /export interface CalendarHeatmapSpec/);
    assert.match(uicore, /export interface CalendarHeatmapViewState/);
  });

  it("moves calendar implementation details out of the facade file", () => {
    assert.ok(uicore.split(/\r?\n/).length <= 1800);
    assert.doesNotMatch(uicore, /function renderUICoreCalendarMonthGrid/);
    assert.match(calendar, /function renderUICoreCalendarMonthGrid/);
    assert.match(calendar, /function renderUICoreCalendarLegend/);
    assert.match(calendar, /function aggregateUICoreCalendarDays/);
  });

  it("keeps the split module internal and documented", () => {
    assert.match(calendar, /import type \{[\s\S]*CalendarHeatmapSpec[\s\S]*\} from "\.\/uicore"/);
    assert.doesNotMatch(calendar, /class LifeOSUICore/);
    assert.doesNotMatch(calendar, /export class/);
    assert.match(ownership, /uicore-calendar\.ts/);
    assert.match(ownership, /uicore\.ts` remains the facade/);
  });
});
