import type { ViewRegistry } from "../../../../../view/view-registry";
import { ViewKit } from "../../../../../view/view-kit";

interface SuiteEntry {
  title: string;
  viewType: string;
  contract: string;
  purpose: string;
  template: string;
}

const entries: SuiteEntry[] = [
  {
    title: "钱包集合",
    viewType: "wallet-collection",
    contract: "wallet",
    purpose: "按钱包对象聚合余额、贷款、还款、近期账单和交易明细。",
    template: "```lifeos-view\ntype: wallet-collection\n```"
  },
  {
    title: "财务分析",
    viewType: "finance-analysis",
    contract: "finance-analysis",
    purpose: "按时间窗口、一级标签和下钻标签分析收入、支出、净流和分类结构。",
    template: "```lifeos-view\ntype: finance-analysis\n```"
  },
  {
    title: "账单热力图",
    viewType: "bill-heatmap",
    contract: "finance-analysis",
    purpose: "通过少量参数生成标签、反选标签、链接或专注记录热力图。",
    template: "```lifeos-view\ntype: bill-heatmap\nkind: 账单\ntags: 零食,!转账\nmeasure: amount\n```"
  },
  {
    title: "生活成本",
    viewType: "living-cost",
    contract: "living-cost",
    purpose: "消费带生活成本扩展的账单原子，按 LIFE 分摊规则产出生活成本汇总。",
    template: "```lifeos-view\ntype: living-cost\n```"
  }
];

export function registerFinanceSuiteView(registry: ViewRegistry): void {
  registry.register("finance-suite", async (container) => {
    ViewKit.renderMetricCards(container, {
      子应用: entries.length,
      共享原子: "bill",
      对象身份: "wallet",
      契约模式: "独立"
    });

    const summary = ViewKit.renderModuleShell(container, {
      title: "财务应用集",
      count: entries.length,
      detail: "套件入口 · 子应用独立契约 · 共享账单原子"
    });
    summary.createEl("p", {
      text: "这个视图用于检查财务域应用的组织方式：套件只提供入口、说明和关系图；具体解析、聚合、模板和展示脚本仍由各应用目录自己维护。"
    });

    const ruleList = summary.createEl("ul", { cls: "lifeos-suite-rules" });
    ruleList.createEl("li", { text: "行为标签先解释：记账、转账、贷款、还款属于协议/行为约定。" });
    ruleList.createEl("li", { text: "行为标签之后的第一个业务标签作为一级分类，后续标签作为下钻层级。" });
    ruleList.createEl("li", { text: "外部应用包应自带 manifest、contract、views、templates、docs、relation.mmd 和注册脚本。" });

    const grid = container.createDiv({ cls: "lifeos-suite-grid" });
    for (const entry of entries) renderEntry(grid, entry);
  });
}

function renderEntry(container: HTMLElement, entry: SuiteEntry): void {
  const card = container.createDiv({ cls: "lifeos-suite-entry" });
  const head = card.createDiv({ cls: "lifeos-suite-entry-head" });
  head.createDiv({ cls: "lifeos-suite-entry-title", text: entry.title });
  head.createDiv({ cls: "lifeos-suite-entry-meta", text: `${entry.viewType} · ${entry.contract}` });
  card.createDiv({ cls: "lifeos-suite-entry-purpose", text: entry.purpose });
  const pre = card.createEl("pre", { cls: "lifeos-suite-template" });
  pre.createEl("code", { text: entry.template });
}
