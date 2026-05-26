import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("UICore source split", () => {
  const uicore = readFileSync("src/view/uicore.ts", "utf8");
  const calendar = readFileSync("src/view/uicore-calendar.ts", "utf8");
  const chart = readFileSync("src/view/uicore-chart.ts", "utf8");
  const list = readFileSync("src/view/uicore-list.ts", "utf8");
  const ownership = readFileSync("docs/ui-css-ownership.md", "utf8");

  it("keeps LifeOSUICore as the public calendar facade", () => {
    assert.match(uicore, /import \{ renderCalendarHeatmap as renderUICoreCalendarHeatmap \} from "\.\/uicore-calendar"/);
    assert.match(uicore, /static renderCalendarHeatmap\(container: HTMLElement, spec: CalendarHeatmapSpec\): void/);
    assert.match(uicore, /renderUICoreCalendarHeatmap\(container, spec/);
    assert.match(uicore, /export interface CalendarHeatmapSpec/);
    assert.match(uicore, /export interface CalendarHeatmapViewState/);
  });

  it("moves calendar implementation details out of the facade file", () => {
    assert.ok(uicore.split(/\r?\n/).length <= 1150);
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

  it("keeps chart rendering behind the public UICore facade", () => {
    assert.match(uicore, /import \{[\s\S]*renderChartShell as renderUICoreChartShell[\s\S]*\} from "\.\/uicore-chart"/);
    assert.match(uicore, /static renderLineChart\(container: HTMLElement, spec: LineChartSpec\): void/);
    assert.match(uicore, /renderUICoreLineChart\(container, spec\)/);
    assert.match(uicore, /static renderDoughnutChart\(container: HTMLElement, spec: DoughnutChartSpec\): void/);
    assert.match(uicore, /renderUICoreDoughnutChart\(container, spec\)/);
    assert.doesNotMatch(uicore, /function renderLineChartFallback/);
    assert.doesNotMatch(uicore, /ChartAdapter\.createChart/);
    assert.match(chart, /function renderLineChartFallback/);
    assert.match(chart, /ChartAdapter\.createChart/);
    assert.match(chart, /import type \{[\s\S]*LineChartSpec[\s\S]*\} from "\.\/uicore"/);
    assert.doesNotMatch(chart, /class LifeOSUICore/);
    assert.match(ownership, /uicore-chart\.ts/);
  });

  it("keeps list and rank primitives behind the public UICore facade", () => {
    assert.match(uicore, /import \{[\s\S]*renderListView as renderUICoreListView[\s\S]*\} from "\.\/uicore-list"/);
    assert.match(uicore, /static renderRankList\(container: HTMLElement, options: RankListOptions\): void/);
    assert.match(uicore, /renderUICoreRankList\(container, options\)/);
    assert.match(uicore, /static renderBoundedList<T>\(container: HTMLElement, spec:/);
    assert.match(uicore, /renderUICoreBoundedList\(container, spec\)/);
    assert.doesNotMatch(uicore, /function renderListViewItem/);
    assert.doesNotMatch(uicore, /function renderRankListRow/);
    assert.match(list, /function renderListViewItem/);
    assert.match(list, /function renderRankListRow/);
    assert.match(list, /function renderRecordListItem/);
    assert.match(list, /import type \{[\s\S]*RecordListSpec[\s\S]*\} from "\.\/uicore"/);
    assert.doesNotMatch(list, /class LifeOSUICore/);
    assert.match(ownership, /uicore-list\.ts/);
  });
});
