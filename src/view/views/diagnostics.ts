import type { App } from "obsidian";
import { renderAppGraphExplorer, renderAppGraphOverview } from "../../apps/app-graph-renderer";
import type { ApplicationContractRegistry, ContractExplorerInventory, ContractSemanticConflict, LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";
import type { ViewRegistry } from "../view-registry";
import * as Shared from "./shared";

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
  renderDistributionRows,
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

export function registerDiagnosticsViews(
  registry: ViewRegistry,
  diagnostics: () => Promise<DiagnosticsSnapshot>,
  actions: {
    rebuild?: () => Promise<void>;
    clear?: () => Promise<void>;
    contracts?: () => ApplicationContractRegistry;
    inventory?: () => ContractExplorerInventory;
  } = {}
): void {
  registry.register("diagnostics", async (container) => {
      const snapshot = await diagnostics();
      container.addClass("atom-diagnostics");
      ViewKit.renderMetricCards(container, {
        schema: snapshot.schemaVersion,
        sources: snapshot.sourceFiles,
        atoms: snapshot.atoms,
        objects: snapshot.objects,
        extensions: snapshot.extensions,
        projections: snapshot.projections,
        dirty: snapshot.dirtyProjections,
        queue: snapshot.queuePending,
        failed: snapshot.queueFailed ?? 0
      });
      const panel = container.createDiv({ cls: "atom-panel" });
      panel.createEl("div", { text: `backend ${snapshot.storeBackend ?? "unknown"}` });
      panel.createEl("div", { text: `queue ${snapshot.queueRunning ? "running" : "idle"}${snapshot.queuePaused ? " paused" : ""}` });
      panel.createEl("div", { text: `parser ${snapshot.parserVersion}` });
      panel.createEl("div", { text: snapshot.contractFingerprint });
      panel.createEl("div", { text: `last index ${snapshot.lastIndexDuration}ms` });
      if (snapshot.telemetry) {
        panel.createEl("div", { text: `telemetry ${JSON.stringify(snapshot.telemetry)}` });
      }
      if (snapshot.debugTrace?.length) {
        renderRuntimeTrace(container, snapshot);
      }
      if (snapshot.applicationContracts) {
        panel.createEl("div", { text: `application contracts ${snapshot.applicationContracts.contractCount}; templates ${snapshot.applicationContracts.templateCount}; views ${snapshot.applicationContracts.viewCount}; warnings ${snapshot.applicationContracts.warningCount}; semantic conflicts ${snapshot.applicationContracts.semanticConflictCount ?? 0}` });
      }
      if (snapshot.applicationPackages) {
        panel.createEl("div", { text: `application packages ${snapshot.applicationPackages.appCount}; atom defs ${snapshot.applicationPackages.atomDefinitionCount}; object defs ${snapshot.applicationPackages.objectDefinitionCount}; query plans ${snapshot.applicationPackages.queryPlanCount}; warnings ${snapshot.applicationPackages.warningCount}` });
      }
      for (const warning of snapshot.warnings) panel.createEl("div", { text: warning });
      for (const error of snapshot.errors) panel.createEl("div", { text: error });
      const buttons = container.createDiv({ cls: "atom-filterbar" });
      buttons.createEl("button", { text: "重建索引" }).addEventListener("click", async () => {
        await actions.rebuild?.();
      });
      buttons.createEl("button", { text: "清空索引" }).addEventListener("click", async () => {
        await actions.clear?.();
      });
    });

  registry.register("contract-explorer", async (container, context) => {
      const contracts = actions.contracts?.();
      if (!contracts) {
        ViewKit.renderEmptyState(container, "应用图谱不可用", "运行时没有提供应用契约注册表。");
        return;
      }
      renderContractExplorer(container, contracts, actions.inventory?.(), context.focusAppId);
    });
  
  registry.register("legacy-compare", async (container, context) => {
      const [wallets, persons, projects, tasks] = await Promise.all([
        context.consumers.wallet.collection(),
        context.consumers.person.collection(),
        context.consumers.project.collection(),
        context.consumers.task.compass()
      ]);
      ViewKit.renderMetricCards(container, {
        钱包: wallets.items.length,
        人物: persons.items.length,
        项目: projects.items.length,
        任务: tasks.items.length
      });
      container.createDiv({
        cls: "atom-panel",
        text: "当前页显示 IndexedDB consumer 结果。旧 JS ViewCore 对照请看 reports 下的 viewcore parity 报告。"
      });
    });
}

function renderRuntimeTrace(container: HTMLElement, snapshot: DiagnosticsSnapshot): void {
  const trace = snapshot.debugTrace ?? [];
  const body = ViewKit.renderModuleShell(container, {
    title: "运行轨迹",
    count: trace.length,
    detail: "最近的索引、投影、缓存和 vault 事件"
  });
  const table = body.createEl("table", { cls: "atom-table" });
  const head = table.createEl("thead").createEl("tr");
  for (const label of ["时间", "范围", "事件", "路径", "耗时", "详情"]) head.createEl("th", { text: label });
  const rows = table.createEl("tbody");
  for (const item of trace.slice(-40).reverse()) {
    const row = rows.createEl("tr");
    row.createEl("td", { text: formatTimestamp(item.time) });
    row.createEl("td", { text: item.scope });
    row.createEl("td", { text: item.event });
    row.createEl("td", { text: item.path ?? "-" });
    row.createEl("td", { text: item.durationMs === undefined ? "-" : `${item.durationMs}ms` });
    row.createEl("td", { text: item.details ? JSON.stringify(item.details) : "-" });
  }
}

function renderContractExplorer(container: HTMLElement, registry: ApplicationContractRegistry, inventory?: ContractExplorerInventory, focusAppId?: string): void {
  container.addClass("atom-contract-explorer");
  const diagnostics = registry.diagnostics();
  ViewKit.renderMetricCards(container, {
    contracts: diagnostics.contractCount,
    templates: diagnostics.templateCount,
    views: diagnostics.viewCount,
    resources: diagnostics.resourceCount,
    warnings: diagnostics.warningCount,
    semanticConflicts: diagnostics.semanticConflictCount
  });

  const tabs = container.createDiv({ cls: "atom-contract-tabs" });
  const body = container.createDiv({ cls: "atom-contract-body" });
  const state = { tab: "overview", contractId: registry.list()[0]?.id ?? "" };
  const render = () => {
    body.empty();
    for (const button of Array.from(tabs.querySelectorAll("button"))) {
      button.toggleClass("is-active", button.getAttribute("data-tab") === state.tab);
    }
    if (state.tab === "overview") {
      renderContractOverview(body, registry, inventory, (id) => {
        state.contractId = id;
        state.tab = "contract";
        render();
      });
    } else if (state.tab === "graph") {
      renderContractGraph(body, registry);
      renderAppPackageGraphExplorer(body, inventory?.appPackages, focusAppId);
    } else if (state.tab === "apps") {
      renderAppPackageGraph(body, inventory);
    } else if (state.tab === "contract") {
      renderContractDetail(body, registry, registry.get(state.contractId) ?? registry.list()[0] ?? null);
    } else if (state.tab === "templates") {
      renderTemplateCatalog(body, registry);
    } else {
      renderContractDiagnostics(body, registry);
    }
  };
  const tabLabels: Record<string, string> = {
    overview: "概览",
    apps: "应用",
    graph: "图谱",
    contract: "契约",
    templates: "模板",
    diagnostics: "诊断"
  };
  for (const tab of Object.keys(tabLabels)) {
    tabs.createEl("button", {
      text: tabLabels[tab],
      attr: { type: "button", "data-tab": tab }
    }).addEventListener("click", () => {
      state.tab = tab;
      render();
    });
  }
  render();
}

function renderContractOverview(
  container: HTMLElement,
  registry: ApplicationContractRegistry,
  inventory: ContractExplorerInventory | undefined,
  openContract: (id: string) => void
): void {
  const shell = ViewKit.renderModuleShell(container, {
    title: "应用契约",
    count: registry.list().length,
    detail: "已注册的元数据"
  });
  const search = shell.createEl("input", { type: "search", placeholder: "搜索契约、绑定、资源或视图" });
  const tableHost = shell.createDiv();
  const renderRows = () => {
    tableHost.empty();
    const query = search.value.trim().toLowerCase();
    const rows = registry.list().filter((contract) => contractSearchText(contract).includes(query));
    const table = tableHost.createEl("table", { cls: "atom-table" });
    const head = table.createEl("thead").createEl("tr");
    for (const label of ["契约", "命名空间", "绑定", "资源", "视图", "模板"]) head.createEl("th", { text: label });
    const body = table.createEl("tbody");
    for (const contract of rows) {
      const row = body.createEl("tr");
      row.createEl("td").createEl("button", { text: contract.label, attr: { type: "button" } }).addEventListener("click", () => openContract(contract.id));
      row.createEl("td", { text: contract.namespace });
      row.createEl("td", { text: String(bindingCount(contract)) });
      row.createEl("td", { text: String(registry.resources(contract.id).length) });
      row.createEl("td", { text: String(contract.views.length) });
      row.createEl("td", { text: String(contract.templates.length) });
    }
  };
  search.addEventListener("input", renderRows);
  renderRows();

  if (inventory) {
    const inv = ViewKit.renderModuleShell(container, {
      title: "🧭 契约架构雷达焦点拓扑图 (Radar Focus Topology)",
      detail: "点击任意节点成为绝对重力中心，上下游依赖呈扇芒状左右排布，辅以数据跑马灯流光粒子导轨（一键重置全景）"
    });

    const viewport = inv.createDiv({ cls: "atom-topology-viewport" });
    viewport.style.cssText = "position: relative; width: 100%; height: 540px; border: 1px solid var(--background-modifier-border); border-radius: 12px; background: var(--background-primary); overflow: hidden; margin-top: 16px; box-shadow: inset 0 2px 8px rgba(0,0,0,0.03);";

    // 1. 顶部控制栏
    const controls = viewport.createDiv({ cls: "atom-topology-controls" });
    controls.style.cssText = "position: absolute; top: 12px; left: 16px; z-index: 20; display: flex; align-items: center; gap: 12px;";

    const resetBtn = controls.createEl("button", {
      cls: "atom-topology-reset-btn",
      text: "🔄 重置全景",
      attr: { type: "button" }
    });
    resetBtn.style.cssText = "cursor: pointer; padding: 6px 12px; border-radius: 6px; border: 1px solid var(--background-modifier-border); background: var(--background-secondary); color: var(--text-normal); font-size: 0.85em; font-weight: 600; transition: all 0.2s ease;";

    const statusIndicator = controls.createDiv({ cls: "atom-topology-status" });
    statusIndicator.style.cssText = "font-size: 0.82em; color: var(--text-muted); font-weight: 500;";
    statusIndicator.setText("全景模式");

    // 2. 背景 SVG 连线画布
    const svgEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svgEl.setAttribute("class", "atom-topology-svg-canvas");
    svgEl.setAttribute("width", "100%");
    svgEl.setAttribute("height", "100%");
    svgEl.style.cssText = "position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1;";
    viewport.appendChild(svgEl);

    const pathsGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
    pathsGroup.setAttribute("class", "svg-paths-group");
    svgEl.appendChild(pathsGroup);

    // 3. 前景绝对定位卡片容器
    const cardsContainer = viewport.createDiv({ cls: "atom-topology-cards-container" });
    cardsContainer.style.cssText = "position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 2;";

    const allCards: HTMLElement[] = [];

    // 3.1 渲染原子卡片
    inventory.atoms.forEach((atom) => {
      const card = cardsContainer.createDiv({
        cls: "atom-topology-card is-atom",
        attr: {
          "data-type": "atom",
          "data-id": atom.type
        }
      });
      card.style.cssText = "position: absolute; cursor: pointer;";
      
      // 头部 (折叠时可见)
      const header = card.createDiv({ cls: "atom-topology-card-header" });
      const cardTitle = header.createDiv({ text: `🏷️ ${atom.type} (原子)` });
      cardTitle.style.cssText = "font-weight: bold; font-size: 0.9em; color: var(--text-normal);";
      
      // 细节抽屉 (悬停/聚焦时展开)
      const details = card.createDiv({ cls: "atom-topology-card-details" });
      
      const atomDescText = atom.type === "bill" ? "单笔交易事实流（如 BILL: 2026-05-20 -100 [[现金]]）。" : "基础事实原子数据，代表物理状态变更事实记录。";
      const desc = details.createDiv({ text: atomDescText });
      desc.style.cssText = "font-size: 0.75em; color: var(--text-muted); margin-bottom: 8px; line-height: 1.4;";

      const fieldsDiv = details.createDiv({ cls: "atom-fields" });
      fieldsDiv.style.cssText = "display: flex; flex-wrap: wrap; gap: 4px;";
      
      if (atom.type === "bill") {
        ["amount (金额)", "wallet (所属钱包)", "occurredAt (发生日期)", "category (账目分类)"].forEach((f) => {
          const span = fieldsDiv.createSpan({ text: f });
          span.style.cssText = "font-size: 0.75em; padding: 2px 6px; border-radius: 4px; background-color: rgba(0, 180, 216, 0.08); color: #00b4d8; white-space: nowrap;";
        });
      } else {
        ["occurredAt (日期)", "value (数值)", "text (说明)"].forEach((f) => {
          const span = fieldsDiv.createSpan({ text: f });
          span.style.cssText = "font-size: 0.75em; padding: 2px 6px; border-radius: 4px; background-color: rgba(100, 100, 100, 0.08); color: var(--text-muted); white-space: nowrap;";
        });
      }
      
      allCards.push(card);
    });

    // 3.2 渲染实体卡片
    inventory.objects.forEach((obj) => {
      const card = cardsContainer.createDiv({
        cls: "atom-topology-card is-object",
        attr: {
          "data-type": "object",
          "data-id": obj.objectType
        }
      });
      card.style.cssText = "position: absolute; cursor: pointer;";
      
      // 头部 (折叠时可见)
      const header = card.createDiv({ cls: "atom-topology-card-header" });
      const cardTitle = header.createDiv({ text: `📦 ${obj.objectType} (实体)` });
      cardTitle.style.cssText = "font-weight: bold; font-size: 0.95em; color: var(--text-normal);";
      
      // 细节抽屉
      const details = card.createDiv({ cls: "atom-topology-card-details" });
      
      const desc = details.createDiv({ text: `系统标签绑定: [${obj.supertags.map((t) => `#${t}`).join(", ")}]` });
      desc.style.cssText = "font-size: 0.75em; color: var(--text-muted); margin-bottom: 8px;";

      const fieldsDiv = details.createDiv({ cls: "atom-fields" });
      fieldsDiv.style.cssText = "display: flex; flex-wrap: wrap; gap: 4px;";
      
      if (obj.objectType === "wallet") {
        ["initialBalance (期初余额)", "creditLimit (授信额度)", "repaymentDay (账期还款规则)"].forEach((f) => {
          const span = fieldsDiv.createSpan({ text: f });
          span.style.cssText = "font-size: 0.75em; padding: 2px 6px; border-radius: 4px; background-color: rgba(40, 167, 69, 0.08); color: #28a745; white-space: nowrap;";
        });
      } else {
        ["status (状态)", "name (标识)", "description (描述)"].forEach((f) => {
          const span = fieldsDiv.createSpan({ text: f });
          span.style.cssText = "font-size: 0.75em; padding: 2px 6px; border-radius: 4px; background-color: rgba(100, 100, 100, 0.08); color: var(--text-muted); white-space: nowrap;";
        });
      }
      
      allCards.push(card);
    });

    // 3.3 渲染契约卡片
    registry.list().forEach((contract) => {
      const isWallet = contract.id === "wallet";
      const atomBindings = contract.bindings.atoms?.map((a) => a.atomRef || a.type) || [];
      const objBindings = contract.bindings.objects?.map((o) => o.objectRef || o.objectType) || [];

      const card = cardsContainer.createDiv({
        cls: `atom-topology-card is-contract ${isWallet ? "is-highlighted-wallet" : ""}`,
        attr: {
          "data-type": "contract",
          "data-id": contract.id,
          "data-atoms": atomBindings.join(","),
          "data-objects": objBindings.join(",")
        }
      });
      card.style.cssText = "position: absolute; cursor: pointer;";

      // 头部 (折叠时可见)
      const header = card.createDiv({ cls: "atom-topology-card-header" });
      const cardTitle = header.createDiv({ text: `📜 ${contract.label} 契约 (${contract.namespace})` });
      cardTitle.style.cssText = "font-weight: bold; font-size: 0.95em;";
      
      // 细节抽屉
      const details = card.createDiv({ cls: "atom-topology-card-details" });

      const desc = details.createDiv({ text: contract.description || "定义数据与资源之间的物理映射与业务规约约束关系。" });
      desc.style.cssText = "font-size: 0.75em; color: var(--text-muted); margin-bottom: 8px; line-height: 1.4;";

      // 级联关系
      const rels = details.createDiv({ cls: "atom-rels-container" });
      rels.style.cssText = "font-size: 0.7em; color: var(--text-muted); margin-bottom: 8px; padding: 6px; background-color: var(--background-secondary); border-radius: 4px; display: flex; flex-wrap: wrap; gap: 4px; align-items: center;";
      
      const relsTitle = rels.createSpan({ text: `🔗 级联关系：` });
      relsTitle.style.cssText = "font-weight: 600;";
      
      if (atomBindings.length) rels.createSpan({ text: `原子 [${atomBindings.join(", ")}]` });
      if (objBindings.length) rels.createSpan({ text: ` ➔ 实体 [${objBindings.join(", ")}]` });

      // 核心配置规约高亮
      const constraintsBox = details.createDiv({ cls: "atom-constraints-box" });
      constraintsBox.style.cssText = "margin-top: 8px;";
      
      const constraintsTitle = constraintsBox.createDiv({ text: "⚙️ 契约配置规约约束 (Constraints):" });
      constraintsTitle.style.cssText = "font-size: 0.75em; font-weight: bold; margin-bottom: 6px; color: var(--text-normal);";

      const badgeList = constraintsBox.createDiv({ cls: "atom-badge-list" });
      badgeList.style.cssText = "display: flex; flex-direction: column; gap: 4px;";

      if (isWallet) {
        // 钱包高亮
        const walletItems = [
          { name: "还款规则 repaymentDay", desc: "约定账期还款规则，推荐三段式数组 [15, 14, 15] 级联约定还款与账单日。" },
          { name: "信用额度 creditLimit", desc: "约定钱包主体的最大可用透支与负债限额。" },
          { name: "初始余额 initialBalance", desc: "定义期初底座现金资产总额。" }
        ];
        walletItems.forEach((item) => {
          const itemEl = badgeList.createDiv({ cls: "atom-badge-item" });
          itemEl.style.cssText = "font-size: 0.72em; display: flex; flex-direction: column; background-color: rgba(229,138,35,0.04); padding: 4px 6px; border-radius: 4px; border-left: 3px solid #e58a23;";
          
          const itemName = itemEl.createSpan({ text: item.name });
          itemName.style.cssText = "font-weight: bold; color: #e58a23; margin-bottom: 2px;";
          
          const itemDesc = itemEl.createSpan({ text: item.desc });
          itemDesc.style.cssText = "color: var(--text-muted);";
        });
      } else {
        // 动态展示 docs.fields 中的字段定义
        if (contract.docs?.fields?.length) {
          contract.docs.fields.slice(0, 3).forEach((f) => {
            const itemEl = badgeList.createDiv({ cls: "atom-badge-item" });
            itemEl.style.cssText = "font-size: 0.72em; display: flex; flex-direction: column; background-color: var(--background-secondary); padding: 4px 6px; border-radius: 4px; border-left: 3px solid var(--text-muted);";
            
            const itemName = itemEl.createSpan({ text: `${f.name} (${f.type})` });
            itemName.style.cssText = "font-weight: bold; color: var(--text-normal); margin-bottom: 2px;";
            
            const itemDesc = itemEl.createSpan({ text: f.description });
            itemDesc.style.cssText = "color: var(--text-muted);";
          });
        } else {
          const emptyDiv = badgeList.createDiv({ text: "无特定字段约束。遵从默认状态机契约语义约定。" });
          emptyDiv.style.cssText = "font-size: 0.72em; color: var(--text-muted); font-style: italic;";
        }
      }
      
      allCards.push(card);
    });

    // 3.4 渲染应用卡片
    if (inventory.appPackages) {
      inventory.appPackages.list().forEach((app) => {
        const consumes = app.consumes.map((c) => c.atomRef || c.objectRef || c.resourceRef).filter(Boolean);
        const card = cardsContainer.createDiv({
          cls: "atom-topology-card is-app",
          attr: {
            "data-type": "app",
            "data-id": app.id,
            "data-consumes": consumes.join(",")
          }
        });
        card.style.cssText = "position: absolute; cursor: pointer;";
        
        // 头部 (折叠时可见)
        const header = card.createDiv({ cls: "atom-topology-card-header" });
        const cardTitle = header.createDiv({ text: `📱 ${app.title} (${app.id})` });
        cardTitle.style.cssText = "font-weight: bold; font-size: 0.9em; color: var(--text-normal);";
        
        // 细节抽屉
        const details = card.createDiv({ cls: "atom-topology-card-details" });

        // 依赖的原子/实体
        if (consumes.length) {
          const consumeDiv = details.createDiv({ cls: "atom-consume-div" });
          consumeDiv.style.cssText = "font-size: 0.75em; color: var(--text-muted); margin-bottom: 8px;";
          
          consumeDiv.createSpan({ text: `🔑 消费契约: ` });
          const consumeSpan = consumeDiv.createSpan({ text: consumes.join(", ") });
          consumeSpan.style.cssText = "font-weight: bold; color: #8a2be2;";
        }

        // 交付系统视图
        if (app.views?.length) {
          const viewsTitle = details.createDiv({ text: "🖥️ 交付系统视图 (Views):" });
          viewsTitle.style.cssText = "font-size: 0.75em; font-weight: bold; margin-bottom: 4px; color: var(--text-normal);";
          
          const viewsDiv = details.createDiv({ cls: "atom-views-list" });
          viewsDiv.style.cssText = "display: flex; flex-direction: column; gap: 3px;";
          
          app.views.forEach((v) => {
            const viewSpan = viewsDiv.createSpan({ text: `• ${v}` });
            viewSpan.style.cssText = "font-size: 0.72em; color: var(--text-muted);";
          });
        }
        
        allCards.push(card);
      });
    }

    // 4. 定义雷达布局更新与 SVG 贝塞尔画线核心状态
    let animationFrameId: number | null = null;
    const startLinkTransitionLoop = () => {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
      }
      const startTime = performance.now();
      const duration = 800; // 覆盖整个 600ms 过渡动画并留有余量
      
      const step = (now: number) => {
        // 如果视图已被销毁，立即退出循环并掐断 rAF，防范内存泄漏
        if (!viewport.isConnected) {
          animationFrameId = null;
          return;
        }
        const elapsed = now - startTime;
        drawTopologyPaths();
        if (elapsed < duration) {
          animationFrameId = requestAnimationFrame(step);
        } else {
          animationFrameId = null;
        }
      };
      
      animationFrameId = requestAnimationFrame(step);
    };

    let currentFocusType: string | null = null;
    let currentFocusId: string | null = null;

    // 绘制单条贝塞尔曲线
    const drawBezierPath = (x1: number, y1: number, x2: number, y2: number, activeStream: boolean, color: string) => {
      const dx = Math.abs(x2 - x1) * 0.45;
      const controlX1 = x1 + dx;
      const controlY1 = y1;
      const controlX2 = x2 - dx;
      const controlY2 = y2;
      
      const d = `M ${x1} ${y1} C ${controlX1} ${controlY1}, ${controlX2} ${controlY2}, ${x2} ${y2}`;
      
      // 背景底色引导线
      const bgPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
      bgPath.setAttribute("d", d);
      bgPath.setAttribute("fill", "none");
      bgPath.setAttribute("stroke", activeStream ? color : "var(--background-modifier-border)");
      bgPath.setAttribute("stroke-width", activeStream ? "2" : "1.2");
      bgPath.setAttribute("opacity", activeStream ? "0.6" : "0.22");
      bgPath.style.transition = "stroke 0.4s, stroke-width 0.4s, opacity 0.4s";
      pathsGroup.appendChild(bgPath);
      
      // 流光跑马灯线
      if (activeStream) {
        const streamPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
        streamPath.setAttribute("d", d);
        streamPath.setAttribute("fill", "none");
        streamPath.setAttribute("class", "is-active-stream");
        streamPath.setAttribute("stroke", color);
        pathsGroup.appendChild(streamPath);
      }
    };

    // 全量路径重绘 (极致性能调优：读写分离设计)
    const drawTopologyPaths = () => {
      // 1. 批量读取阶段 (Read Phase)：只读取卡片物理坐标，杜绝交替读写带来的 Forced Synchronous Layout / Layout Thrashing
      const cardsList = Array.from(viewport.querySelectorAll(".atom-topology-card")) as HTMLElement[];
      const cardCoords = new Map<HTMLElement, { x: number, y: number }>();
      
      cardsList.forEach((cEl) => {
        cardCoords.set(cEl, {
          x: cEl.offsetLeft + cEl.offsetWidth / 2,
          y: cEl.offsetTop + cEl.offsetHeight / 2
        });
      });

      // 2. 批量写入阶段 (Write Phase)：清空画布并完全基于 Map 缓存绘制节点曲线
      pathsGroup.empty();
      
      cardsList.forEach((cEl) => {
        const cType = cEl.getAttribute("data-type");
        if (cType !== "contract") return;
        
        const cId = cEl.getAttribute("data-id") || "";
        const atomsStr = cEl.getAttribute("data-atoms") || "";
        const objectsStr = cEl.getAttribute("data-objects") || "";
        
        const boundAtoms = atomsStr.split(",").filter(Boolean);
        const boundObjects = objectsStr.split(",").filter(Boolean);
        const isContractMin = cEl.classList.contains("is-minimised");
        
        const cCoord = cardCoords.get(cEl);
        if (!cCoord) return;
        const cX = cCoord.x;
        const cY = cCoord.y;

        // 2.1. 上游线 (原子 ➔ 契约)
        const boundSources = [...boundAtoms, ...boundObjects];
        boundSources.forEach((srcId) => {
          const srcEl = cardsList.find(el => {
            const t = el.getAttribute("data-type");
            const id = el.getAttribute("data-id");
            return id === srcId && (t === "atom" || t === "object");
          });
          
          if (!srcEl) return;
          
          const isSrcMin = srcEl.classList.contains("is-minimised");
          if (isContractMin && isSrcMin) return;
          
          const sCoord = cardCoords.get(srcEl);
          if (!sCoord) return;
          const sX = sCoord.x;
          const sY = sCoord.y;
          
          const isActive = !viewport.classList.contains("has-active-link") || 
            ((cEl.classList.contains("is-linked-highlight") || cEl.classList.contains("is-focused-center")) && 
             (srcEl.classList.contains("is-linked-highlight") || srcEl.classList.contains("is-focused-center")));
          const isFocusStream = currentFocusId !== null && isActive;
          
          drawBezierPath(sX, sY, cX, cY, isFocusStream, "#3296fa");
        });

        // 2.2. 下游线 (契约 ➔ 应用)
        cardsList.forEach((appEl) => {
          const appType = appEl.getAttribute("data-type");
          if (appType !== "app") return;
          
          const consumesStr = appEl.getAttribute("data-consumes") || "";
          const consumes = consumesStr.split(",").filter(Boolean);
          if (!consumes.includes(cId)) return;
          
          const isAppMin = appEl.classList.contains("is-minimised");
          if (isContractMin && isAppMin) return;
          
          const aCoord = cardCoords.get(appEl);
          if (!aCoord) return;
          const aX = aCoord.x;
          const aY = aCoord.y;
          
          const isActive = !viewport.classList.contains("has-active-link") || 
            ((cEl.classList.contains("is-linked-highlight") || cEl.classList.contains("is-focused-center")) && 
             (appEl.classList.contains("is-linked-highlight") || appEl.classList.contains("is-focused-center")));
          const isFocusStream = currentFocusId !== null && isActive;
          
          drawBezierPath(cX, cY, aX, aY, isFocusStream, "#e58a23");
        });
      });
    };

    // 动力学飞入布局与重组
    const updateTopologyLayout = (focusType?: string | null, focusId?: string | null) => {
      currentFocusType = focusType || null;
      currentFocusId = focusId || null;

      if (!focusType || !focusId) {
        // --- 1. 全景概览态布局 ---
        statusIndicator.setText("全景模式");
        resetBtn.style.opacity = "0.5";
        resetBtn.style.pointerEvents = "none";
        viewport.classList.remove("has-active-link");
        
        const atomObjCards = allCards.filter(c => c.classList.contains("is-atom") || c.classList.contains("is-object"));
        const contractCards = allCards.filter(c => c.classList.contains("is-contract"));
        const appCards = allCards.filter(c => c.classList.contains("is-app"));

        const layoutColumn = (cardsList: HTMLElement[], leftPercent: number, cardWidth: number) => {
          const count = cardsList.length;
          const totalHeight = 540;
          cardsList.forEach((card, idx) => {
            card.classList.remove("is-focused-center");
            card.classList.remove("is-minimised");
            card.classList.remove("is-linked-highlight");
            card.style.width = `${cardWidth}px`;
            
            const gap = count > 1 ? (totalHeight - 160) / (count - 1) : 0;
            const startY = count > 1 ? 80 : totalHeight / 2 - 60;
            const y = startY + idx * gap;
            
            card.style.left = `calc(${leftPercent}% - ${cardWidth / 2}px)`;
            card.style.top = `${y - card.offsetHeight / 2}px`;
          });
        };

        layoutColumn(atomObjCards, 20, 200);   // 数据原子列：20% 水平线
        layoutColumn(contractCards, 50, 240);  // 契约中心列：50% 水平线
        layoutColumn(appCards, 80, 200);       // 交付应用列：80% 水平线
        
      } else {
        // --- 2. 雷达聚焦态布局 ---
        statusIndicator.setText(`聚焦中心: ${focusId}`);
        resetBtn.style.opacity = "1";
        resetBtn.style.pointerEvents = "auto";
        viewport.classList.add("has-active-link");
        
        const focusCard = allCards.find(c => c.getAttribute("data-type") === focusType && c.getAttribute("data-id") === focusId);
        if (!focusCard) return;

        // 识别出关联链条
        const activeKeys = new Set<string>();
        activeKeys.add(`${focusType}:${focusId}`);

        if (focusType === "atom" || focusType === "object") {
          allCards.forEach(c => {
            if (c.classList.contains("is-contract")) {
              const cId = c.getAttribute("data-id") || "";
              const atomsStr = c.getAttribute("data-atoms") || "";
              const objectsStr = c.getAttribute("data-objects") || "";
              if ((focusType === "atom" && atomsStr.split(",").includes(focusId)) || (focusType === "object" && objectsStr.split(",").includes(focusId))) {
                activeKeys.add(`contract:${cId}`);
                allCards.forEach(app => {
                  if (app.classList.contains("is-app")) {
                    const appId = app.getAttribute("data-id") || "";
                    const consumes = (app.getAttribute("data-consumes") || "").split(",");
                    if (consumes.includes(cId)) {
                      activeKeys.add(`app:${appId}`);
                    }
                  }
                });
              }
            }
          });
        } else if (focusType === "contract") {
          const atomsStr = focusCard.getAttribute("data-atoms") || "";
          const objectsStr = focusCard.getAttribute("data-objects") || "";
          atomsStr.split(",").filter(Boolean).forEach(id => activeKeys.add(`atom:${id}`));
          objectsStr.split(",").filter(Boolean).forEach(id => activeKeys.add(`object:${id}`));
          
          allCards.forEach(app => {
            if (app.classList.contains("is-app")) {
              const appId = app.getAttribute("data-id") || "";
              const consumes = (app.getAttribute("data-consumes") || "").split(",");
              if (consumes.includes(focusId)) {
                activeKeys.add(`app:${appId}`);
              }
            }
          });
        } else if (focusType === "app") {
          const consumes = (focusCard.getAttribute("data-consumes") || "").split(",").filter(Boolean);
          consumes.forEach(cId => {
            activeKeys.add(`contract:${cId}`);
            allCards.forEach(c => {
              if (c.classList.contains("is-contract") && c.getAttribute("data-id") === cId) {
                const atomsStr = c.getAttribute("data-atoms") || "";
                const objectsStr = c.getAttribute("data-objects") || "";
                atomsStr.split(",").filter(Boolean).forEach(id => activeKeys.add(`atom:${id}`));
                objectsStr.split(",").filter(Boolean).forEach(id => activeKeys.add(`object:${id}`));
              }
            });
          });
        }

        // 把被选中的卡片放在最中央
        focusCard.classList.add("is-focused-center");
        focusCard.classList.remove("is-minimised");
        focusCard.style.width = ""; // 恢复最完美的 CSS 默认宽度限制
        focusCard.style.left = `calc(50% - ${focusCard.offsetWidth / 2}px)`;
        focusCard.style.top = `calc(50% - ${focusCard.offsetHeight / 2}px)`;

        // 收集上游与下游关联节点
        const linkedUpstream = allCards.filter(c => {
          const t = c.getAttribute("data-type");
          const id = c.getAttribute("data-id") || "";
          return activeKeys.has(`${t}:${id}`) && c !== focusCard && (t === "atom" || t === "object");
        });

        const linkedDownstream = allCards.filter(c => {
          const t = c.getAttribute("data-type");
          const id = c.getAttribute("data-id") || "";
          return activeKeys.has(`${t}:${id}`) && c !== focusCard && t === "app";
        });

        const linkedContracts = allCards.filter(c => {
          const t = c.getAttribute("data-type");
          const id = c.getAttribute("data-id") || "";
          return activeKeys.has(`${t}:${id}`) && c !== focusCard && t === "contract";
        });

        // 左右扇翼位置定位公式
        const R = 230;
        const layoutWing = (cardsList: HTMLElement[], isLeft: boolean) => {
          const count = cardsList.length;
          cardsList.forEach((card, idx) => {
            card.classList.remove("is-focused-center");
            card.classList.remove("is-minimised");
            card.classList.add("is-linked-highlight");
            card.style.width = ""; // 恢复最完美的 CSS 默认宽度限制
            
            const startAngle = count > 1 ? -Math.PI / 4 : 0;
            const angleRange = count > 1 ? Math.PI / 2 : 0;
            const theta = startAngle + (count > 1 ? idx * (angleRange / (count - 1)) : 0);
            
            const dx = R * Math.cos(theta);
            const dy = R * Math.sin(theta);
            
            const x = 50 + (isLeft ? -dx / viewport.offsetWidth * 100 : dx / viewport.offsetWidth * 100);
            const y = 50 + dy / viewport.offsetHeight * 100;
            
            card.style.left = `calc(${x}% - ${card.offsetWidth / 2}px)`;
            card.style.top = `calc(${y}% - ${card.offsetHeight / 2}px)`;
          });
        };

        layoutWing(linkedUpstream, true);
        layoutWing(linkedDownstream, false);

        // 关联契约居中偏上定位 (智能物理像素防重叠排版)
        linkedContracts.forEach((card, idx) => {
          card.classList.remove("is-focused-center");
          card.classList.remove("is-minimised");
          card.classList.add("is-linked-highlight");
          card.style.width = ""; // 恢复最完美的 CSS 默认宽度限制
          
          const offsetCount = linkedContracts.length;
          const W = viewport.offsetWidth;
          const cardWidth = card.offsetWidth || 280; // 动态获取卡片真实物理排版宽度
          const targetGap = cardWidth + 10; // 理想不重叠中心距
          const y = 20; // 契约位于顶部 20% 高度
          
          let leftPx = 0;
          if (offsetCount <= 1) {
            leftPx = W / 2 - cardWidth / 2;
          } else {
            // 如果理想中心距放不下，自适应等分可用宽度（左右留 20px 保护边距）
            const totalNeeded = (offsetCount - 1) * targetGap + cardWidth;
            const availableW = W - 40;
            const actualGap = totalNeeded <= availableW ? targetGap : (availableW - cardWidth) / (offsetCount - 1);
            const startX = W / 2 - (offsetCount - 1) * actualGap / 2;
            leftPx = startX + idx * actualGap - cardWidth / 2;
          }
          
          card.style.left = `${leftPx}px`;
          card.style.top = `calc(${y}% - ${card.offsetHeight / 2}px)`;
        });

        // 剩余的无关卡片：微缩化收纳进底部的 Dock 栏中
        const minimisedCards = allCards.filter(c => {
          const t = c.getAttribute("data-type");
          const id = c.getAttribute("data-id") || "";
          return !activeKeys.has(`${t}:${id}`);
        });

        const minCount = minimisedCards.length;
        minimisedCards.forEach((card, idx) => {
          card.classList.remove("is-focused-center");
          card.classList.remove("is-linked-highlight");
          card.classList.add("is-minimised");
          
          const gap = minCount > 1 ? 40 / (minCount - 1) : 0;
          const startPct = minCount > 1 ? 30 : 50;
          const x = startPct + idx * gap;
          
          card.style.left = `calc(${x}% - ${card.offsetWidth / 2}px)`;
          card.style.top = `calc(93% - ${card.offsetHeight / 2}px)`;
        });
      }

      // 同步高亮样式状态已在 layoutWing / layoutColumn / Dock 栏微缩逻辑中完全处理完毕，无需多余的遍历

      startLinkTransitionLoop();
    };

    // 5. 对所有的卡片绑定点击与悬浮交互事件
    allCards.forEach((cardEl) => {
      const type = cardEl.getAttribute("data-type") || "";
      const id = cardEl.getAttribute("data-id") || "";
      
      cardEl.addEventListener("click", (e) => {
        e.stopPropagation();
        if (currentFocusType === type && currentFocusId === id) {
          updateTopologyLayout(null, null);
        } else {
          updateTopologyLayout(type, id);
        }
      });

      cardEl.addEventListener("mouseenter", () => {
        if (currentFocusId !== null) return;
        
        const activeKeys = new Set<string>();
        activeKeys.add(`${type}:${id}`);
        
        if (type === "atom" || type === "object") {
          allCards.forEach(c => {
            if (c.classList.contains("is-contract")) {
              const cId = c.getAttribute("data-id") || "";
              const atomsStr = c.getAttribute("data-atoms") || "";
              const objectsStr = c.getAttribute("data-objects") || "";
              if ((type === "atom" && atomsStr.split(",").includes(id)) || (type === "object" && objectsStr.split(",").includes(id))) {
                activeKeys.add(`contract:${cId}`);
                allCards.forEach(app => {
                  if (app.classList.contains("is-app")) {
                    const appId = app.getAttribute("data-id") || "";
                    const consumes = (app.getAttribute("data-consumes") || "").split(",");
                    if (consumes.includes(cId)) {
                      activeKeys.add(`app:${appId}`);
                    }
                  }
                });
              }
            }
          });
        } else if (type === "contract") {
          const atomsStr = cardEl.getAttribute("data-atoms") || "";
          const objectsStr = cardEl.getAttribute("data-objects") || "";
          atomsStr.split(",").filter(Boolean).forEach(atomId => activeKeys.add(`atom:${atomId}`));
          objectsStr.split(",").filter(Boolean).forEach(objId => activeKeys.add(`object:${objId}`));
          
          allCards.forEach(app => {
            if (app.classList.contains("is-app")) {
              const appId = app.getAttribute("data-id") || "";
              const consumes = (app.getAttribute("data-consumes") || "").split(",");
              if (consumes.includes(id)) {
                activeKeys.add(`app:${appId}`);
              }
            }
          });
        } else if (type === "app") {
          const consumes = (cardEl.getAttribute("data-consumes") || "").split(",").filter(Boolean);
          consumes.forEach(cId => {
            activeKeys.add(`contract:${cId}`);
            allCards.forEach(c => {
              if (c.classList.contains("is-contract") && c.getAttribute("data-id") === cId) {
                const atomsStr = c.getAttribute("data-atoms") || "";
                const objectsStr = c.getAttribute("data-objects") || "";
                atomsStr.split(",").filter(Boolean).forEach(atomId => activeKeys.add(`atom:${atomId}`));
                objectsStr.split(",").filter(Boolean).forEach(objId => activeKeys.add(`object:${objId}`));
              }
            });
          });
        }

        viewport.classList.add("has-active-link");
        allCards.forEach(el => {
          const elType = el.getAttribute("data-type");
          const elId = el.getAttribute("data-id") || "";
          const key = `${elType}:${elId}`;
          if (activeKeys.has(key)) {
            el.classList.add("is-linked-highlight");
          } else {
            el.classList.remove("is-linked-highlight");
          }
        });
        
        drawTopologyPaths();
        startLinkTransitionLoop();
      });

      cardEl.addEventListener("mouseleave", () => {
        if (currentFocusId !== null) return;
        
        viewport.classList.remove("has-active-link");
        allCards.forEach(el => {
          el.classList.remove("is-linked-highlight");
        });
        
        drawTopologyPaths();
        startLinkTransitionLoop();
      });
    });

    resetBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      updateTopologyLayout(null, null);
    });

    // 6. 使用 ResizeObserver 进行自动重绘连线
    const resizeObserver = new ResizeObserver(() => {
      drawTopologyPaths();
    });
    resizeObserver.observe(viewport);

    // 7. 执行首帧布局计算
    setTimeout(() => {
      updateTopologyLayout(null, null);
    }, 100);
  }
}

function renderAppPackageGraph(container: HTMLElement, inventory?: ContractExplorerInventory): void {
  const packages = inventory?.appPackages;
  if (!packages) {
    ViewKit.renderEmptyState(container, "应用图谱不可用");
    return;
  }
  const diagnostics = packages.diagnostics();
  ViewKit.renderMetricCards(container, {
    apps: diagnostics.appCount,
    atomDefs: diagnostics.atomDefinitionCount,
    objectDefs: diagnostics.objectDefinitionCount,
    consumes: diagnostics.consumeBindingCount,
    plans: diagnostics.queryPlanCount,
    warnings: diagnostics.warningCount
  });

  renderAppGraphOverview(container, packages, {
    title: "应用能力图",
    detail: "先看用户动作，再看应用内部能力。",
    compact: true,
    mode: "advanced"
  });

  const details = container.createEl("details", { cls: "atom-contract-graph-details" });
  details.createEl("summary", { text: "包内细节" });
  const table = details.createEl("table", { cls: "atom-table" });
  const head = table.createEl("thead").createEl("tr");
  for (const label of ["应用", "引用", "消费", "资源", "视图", "文档"]) head.createEl("th", { text: label });
  const rows = table.createEl("tbody");
  for (const app of packages.list()) {
    const row = rows.createEl("tr");
    row.createEl("td", { text: `${app.title} (${app.id})` });
    row.createEl("td", { text: [...app.atomRefs, ...app.objectRefs].join(", ") || "-" });
    row.createEl("td", { text: app.consumes.map((item) => `${item.atomRef ?? item.objectRef ?? item.resourceRef ?? item.extensionRef}:${item.relation}`).join("; ") || "-" });
    row.createEl("td", { text: app.resources.join(", ") || "-" });
    row.createEl("td", { text: app.views.join(", ") || "-" });
    row.createEl("td", { text: app.docs.join(", ") || "-" });
  }
}

function renderAppPackageGraphExplorer(container: HTMLElement, packages?: ContractExplorerInventory["appPackages"], focusAppId?: string): void {
  if (!packages) {
    ViewKit.renderEmptyState(container, "应用图谱不可用");
    return;
  }
  renderAppGraphExplorer(container, packages, {
    title: "应用图谱",
    detail: "选一个应用，图谱只展开它自己的局部表面。",
    focusAppId: focusAppId && packages.get(focusAppId) ? focusAppId : packages.list()[0]?.id,
    compact: false
  });
}

function renderContractGraph(container: HTMLElement, registry: ApplicationContractRegistry): void {
  const semanticConflicts = registry.semanticConflicts();
  const body = ViewKit.renderModuleShell(container, {
    title: "契约关系图",
    count: registry.list().length,
    detail: `绑定 -> 契约 -> 资源 -> 表面；语义冲突 ${semanticConflicts.length}`
  });
  const canvas = body.createDiv({ cls: "atom-contract-graph-canvas" });
  const lanes = canvas.createDiv({ cls: "atom-contract-graph-lanes" });
  for (const lane of ["绑定", "契约", "资源", "表面", "语义冲突"]) {
    lanes.createDiv({ cls: "atom-contract-graph-lane-title", text: lane });
  }
  for (const contract of registry.list()) {
    const conflicts = registry.semanticConflicts(contract.id);
    const row = canvas.createEl("div", {
      cls: `atom-contract-graph-row${conflicts.length ? " has-semantic-conflict" : ""}`,
      attr: { "data-contract-id": contract.id }
    });
    renderContractGraphStack(row, "bindings", bindingLabels(contract));
    const contractNode = row.createDiv({ cls: "atom-contract-graph-node is-contract" });
    contractNode.createDiv({ cls: "atom-contract-graph-node-title", text: contract.label });
    contractNode.createDiv({ cls: "atom-contract-graph-node-meta", text: `${contract.namespace} · ${contract.version}` });
    renderContractGraphStack(row, "resources", registry.resources(contract.id).map((item) => `${item.kind}:${item.namespace}`));
    renderContractGraphStack(row, "surfaces", [
      ...contract.views.map((item) => `view:${item.viewType}`),
      ...contract.templates.map((item) => `template:${item.id}`),
      `docs:${contract.docs.summary}`
    ]);
    renderContractGraphStack(row, "conflicts", conflicts.map(contractSemanticConflictLabel));
  }
  renderContractSemanticConflictGraph(body, semanticConflicts);
}

function renderContractGraphStack(container: HTMLElement, kind: string, items: string[]): void {
  const stack = container.createDiv({ cls: `atom-contract-graph-stack is-${kind}` });
  if (!items.length) {
    stack.createDiv({ cls: "atom-contract-graph-chip is-empty", text: "-" });
    return;
  }
  for (const item of items.slice(0, 5)) {
    stack.createDiv({ cls: "atom-contract-graph-chip", text: item });
  }
  if (items.length > 5) stack.createDiv({ cls: "atom-contract-graph-chip is-more", text: `+${items.length - 5}` });
}

function renderContractDetail(container: HTMLElement, registry: ApplicationContractRegistry, contract: LifeOSApplicationContractDefinition | null): void {
  if (!contract) {
    ViewKit.renderEmptyState(container, "未选择契约");
    return;
  }
  const body = ViewKit.renderModuleShell(container, {
    title: contract.label,
    detail: `${contract.namespace} ${contract.version}`
  });
  body.createDiv({ text: contract.description });
  renderKeyValueList(body, "绑定", bindingLabels(contract));
  renderKeyValueList(body, "资源", [
    ...(contract.resources.projections ?? []).map((item) => `projection ${item.namespace} ${item.version} (${item.scope})`),
    ...(contract.resources.caches ?? []).map((item) => `cache ${item.namespace} (${item.scope})`),
    ...(contract.resources.indexes ?? []).map((item) => `index ${item.namespace}`),
    ...(contract.resources.metrics ?? []).map((item) => `metric ${item.key}`)
  ]);
  renderKeyValueList(body, "视图", contract.views.map((item) => `${item.viewType} (${item.owner ?? "contract"})`));
  renderKeyValueList(body, "模板", contract.templates.map((item) => `${item.id}: ${item.description}`));
  renderKeyValueList(body, "文档字段", contract.docs.fields.map((item) => `${item.name}: ${item.description}`));
  renderKeyValueList(body, "语义", contract.docs.semantics);
  renderKeyValueList(body, "语义冲突", registry.semanticConflicts(contract.id).map(contractSemanticConflictLabel));
  renderKeyValueList(body, "注意事项", contract.docs.pitfalls.map((item) => `${item.title}: ${item.description}`));
}

function renderTemplateCatalog(container: HTMLElement, registry: ApplicationContractRegistry): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "模板库",
    count: registry.templates().length,
    detail: "只包含可插入的 Markdown 片段"
  });
  for (const contract of registry.list()) {
    const group = body.createDiv({ cls: "atom-contract-template-group" });
    group.createDiv({ cls: "atom-section-title", text: contract.label });
    for (const template of contract.templates) {
      const item = group.createDiv({ cls: "atom-contract-template" });
      item.createDiv({ cls: "atom-contract-template-title", text: `${template.label} (${template.kind}, ${template.target})` });
      item.createDiv({ cls: "atom-contract-template-desc", text: template.description });
      if (template.preview) item.createEl("pre", { text: template.preview });
    }
  }
}

function renderContractDiagnostics(container: HTMLElement, registry: ApplicationContractRegistry): void {
  const snapshot = registry.diagnostics();
  const body = ViewKit.renderModuleShell(container, {
    title: "契约诊断",
    count: snapshot.warningCount,
    detail: `元数据校验；语义冲突 ${snapshot.semanticConflictCount}`
  });
  if (!snapshot.warnings.length) {
    ViewKit.renderEmptyState(body, "没有契约元数据警告");
    return;
  }
  if (snapshot.semanticConflicts.length) {
    body.createDiv({ cls: "atom-section-title", text: "语义冲突" });
    renderContractSemanticConflictList(body, snapshot.semanticConflicts);
  }
  const conflictMessages = new Set(snapshot.semanticConflicts.map((conflict) => conflict.message));
  const metadataWarnings = snapshot.warnings.filter((warning) => !conflictMessages.has(warning));
  if (metadataWarnings.length) body.createDiv({ cls: "atom-section-title", text: "元数据警告" });
  for (const warning of metadataWarnings) body.createDiv({ cls: "atom-warning", text: warning });
}

function renderContractSemanticConflictGraph(container: HTMLElement, conflicts: ContractSemanticConflict[]): void {
  const host = container.createDiv({ cls: "atom-contract-semantic-conflicts" });
  host.createDiv({ cls: "atom-section-title", text: "语义冲突边" });
  if (!conflicts.length) {
    host.createDiv({ cls: "atom-empty-detail", text: "没有 object/protocol owner 冲突。" });
    return;
  }
  renderContractSemanticConflictList(host, conflicts);
}

function renderContractSemanticConflictList(container: HTMLElement, conflicts: ContractSemanticConflict[]): void {
  for (const conflict of conflicts) {
    const item = container.createDiv({
      cls: "atom-contract-semantic-conflict",
      attr: { "data-conflict-kind": conflict.kind, "data-conflict-key": conflict.key }
    });
    item.createDiv({
      cls: "atom-contract-semantic-conflict-title",
      text: `${conflict.ownerApps.join(" ↔ ")} · ${conflict.kind} · ${conflict.key}`
    });
    item.createDiv({ cls: "atom-contract-semantic-conflict-message", text: conflict.message });
  }
}

function contractSemanticConflictLabel(conflict: ContractSemanticConflict): string {
  return `${conflict.kind}:${conflict.key} · ${conflict.ownerApps.join("/")}`;
}

function renderKeyValueList(container: HTMLElement, title: string, values: string[]): void {
  const group = container.createDiv({ cls: "atom-contract-detail-group" });
  group.createDiv({ cls: "atom-section-title", text: title });
  if (!values.length) {
    group.createDiv({ cls: "atom-empty-detail", text: "-" });
    return;
  }
  const list = group.createEl("ul");
  for (const value of values) list.createEl("li", { text: value });
}

function contractSearchText(contract: LifeOSApplicationContractDefinition): string {
  return [
    contract.id,
    contract.label,
    contract.namespace,
    contract.description,
    ...bindingLabels(contract),
    ...contract.views.map((item) => item.viewType),
    ...contract.templates.map((item) => `${item.id} ${item.label}`),
    ...[
      ...(contract.resources.projections ?? []).map((item) => item.namespace),
      ...(contract.resources.caches ?? []).map((item) => item.namespace),
      ...(contract.resources.indexes ?? []).map((item) => item.namespace),
      ...(contract.resources.metrics ?? []).map((item) => item.key)
    ]
  ].join(" ").toLowerCase();
}

function bindingLabels(contract: LifeOSApplicationContractDefinition): string[] {
  return [
    ...(contract.bindings.atoms ?? []).map((item) => `atom:${item.atomRef ?? item.type}`),
    ...(contract.bindings.objects ?? []).map((item) => `object:${item.objectRef ?? item.objectType}`),
    ...(contract.bindings.extensions ?? []).map((item) => `extension:${item.namespace}`),
    ...(contract.bindings.tags ?? []).map((item) => `tag:${item.tag}`),
    ...(contract.bindings.links ?? []).map((item) => `link:${item.role ?? item.targetObjectType ?? "any"}`)
  ];
}

function bindingCount(contract: LifeOSApplicationContractDefinition): number {
  return bindingLabels(contract).length;
}


