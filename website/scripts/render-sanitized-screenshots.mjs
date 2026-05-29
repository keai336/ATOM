import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const { chromium } = await import("playwright-core");

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const websiteRoot = path.resolve(scriptDir, "..");
const outDir = path.join(websiteRoot, "public", "assets", "screenshots");

const sensitiveTerms = [
  "\u4e2d\u56fd\u94f6\u884c",
  "\u534e\u9f0e",
  "\u4eac\u4e1c",
  "\u652f\u4ed8\u5b9d",
  "\u5fae\u4fe1",
  "\u90ae\u653f\u94f6\u884c",
  "\u6296\u97f3",
  "\u7f8e\u56e2",
  "\u674e\u5ea6",
  "\u771f\u5b9e",
  "\u0030\u0039\u0039\u0031"
];

const screenshotSpecs = [
  {
    file: "wallet-collection.png",
    width: 1536,
    height: 862,
    type: "png",
    html: desktopShell({
      active: "钱包集合",
      breadcrumb: "聚合 / 钱包集合 / 脱敏演示",
      title: "钱包集合",
      subtitle: "3 # 钱包集合 · 脱敏演示数据",
      sections: [
        stats([
          ["钱包数", "3"],
          ["总余额", "¥2,480.00"],
          ["负债", "-¥120.00"],
          ["可用信用", "¥4,800.00"],
          ["未来账单", "2"]
        ]),
        twoColumn([
          rankPanel("余额排行", "按当前索引聚合", [
            ["样例现金钱包", "¥1,680.00", "03 样例/钱包/样例现金钱包.md", 92],
            ["样例储蓄钱包", "¥800.00", "03 样例/钱包/样例储蓄钱包.md", 58],
            ["样例备用钱包", "¥120.00", "03 样例/钱包/样例备用钱包.md", 24]
          ]),
          rankPanel("负债排行", "按当前索引聚合", [
            ["样例信用账户", "-¥120.00", "可用额度 ¥4,800.00", 45],
            ["样例分期账户", "-¥80.00", "可用额度 ¥2,400.00", 30],
            ["样例订阅账户", "-¥30.00", "可用额度 ¥900.00", 18]
          ])
        ]),
        timelinePanel("近期记录", [
          ["示例支出", "2026-05-20", "-¥120.00", "#样例分类 · [[样例项目]]"],
          ["样例补贴", "2026-05-22", "¥300.00", "#样例收入"],
          ["周期订阅", "2026-05-26", "-¥30.00", "BILL:2026-05-26; LIFE:30"]
        ])
      ]
    })
  },
  {
    file: "wallet-profile-credit-card.png",
    width: 1536,
    height: 862,
    type: "png",
    html: desktopShell({
      active: "样例信用账户",
      breadcrumb: "03 样例 / 钱包 / 样例信用账户",
      title: "样例信用账户",
      subtitle: "钱包对象画像 · 脱敏演示数据",
      sections: [
        properties([
          ["tags", "钱包"],
          ["aliases", "信用账户样例"],
          ["类型", "credit-card"],
          ["信用额度", "5000"],
          ["账单日", "20"],
          ["还款日", "9"]
        ]),
        noteStrip("55", "atom-view 输出区域"),
        stats([
          ["当前余额", "-¥120.00"],
          ["负债", "-¥120.00"],
          ["信用额度", "¥5,000.00"],
          ["可用额度", "¥4,880.00"],
          ["未来流入", "¥0.00"],
          ["未来流出", "¥30.00"],
          ["交易数", "3"]
        ]),
        timelinePanel("近期账单", [
          ["示例支出", "2026-05-20", "-¥120.00", "#样例分类 · [[样例项目]]"],
          ["周期订阅", "2026-05-26", "-¥30.00", "BILL:2026-05-26; LIFE:30"],
          ["样例还款", "2026-05-30", "¥120.00", "#样例还款"]
        ])
      ]
    })
  },
  {
    file: "project-profile-acceptance.png",
    width: 1536,
    height: 862,
    type: "png",
    html: desktopShell({
      active: "样例项目",
      breadcrumb: "04 项目 / 样例项目",
      title: "样例项目",
      subtitle: "项目对象画像 · 脱敏演示数据",
      sections: [
        properties([
          ["tags", "项目"],
          ["状态", "进行中"],
          ["目标", "验证 atom 官网脱敏截图"],
          ["预算", "800"],
          ["进度", "60"]
        ]),
        stats([
          ["事件", "2"],
          ["交易", "1"],
          ["总时长", "3"],
          ["净额", "-¥120.00"],
          ["状态", "进行中"],
          ["预算", "¥800.00"],
          ["进度", "60%"]
        ]),
        filterBar(["筛选项目事件或交易", "年 / 月 / 日", "默认"]),
        timelinePanel("项目活动", [
          ["示例支出进入项目画像", "2026-05-20", "-¥120.00", "来自 [[样例钱包]] 的同一条 bill atom"],
          ["项目复盘", "2026-05-26", "30, 5", "#样例事件 · focus/mood"]
        ])
      ]
    })
  },
  {
    file: "prism-builder.jpg",
    width: 1536,
    height: 862,
    type: "jpeg",
    html: modalShell({
      title: "插入棱镜视图",
      badge: "prism@1 · 应用预设：样例分类排行（已修改）",
      left: [
        controlGroup("预设", [
          ["应用预设", "样例分类排行"],
          ["我的预设", "月度支出复盘"]
        ]),
        chipsGroup("当前条件", ["账单", "按标签：求和 amount", "排除 #内部", "amount < 0"]),
        controlGroup("数据与关联范围", [
          ["原子类型", "账单"],
          ["关联范围", "不按链接筛选"],
          ["链接角色", "对象"]
        ]),
        chipsGroup("标签与链接筛选", ["#样例分类", "[[样例项目]]", "2026-05"])
      ],
      right: previewRank("样例分类排行", "13 条", [
        ["样例分类", "6", 100],
        ["周期订阅", "4", 72],
        ["项目支出", "3", 48]
      ]),
      footer: ["另存为我的预设", "更新我的预设", "插入视图"]
    })
  },
  {
    file: "prism-heatmap.jpg",
    width: 1536,
    height: 862,
    type: "jpeg",
    html: centeredPage({
      eyebrow: "账单原子 / 月度筛选 / 单指标热力",
      title: "五月样例支出分布",
      count: "24 条 · 按 day 聚合 · 金额",
      body: [
        segmented(["月", "周", "年"], 0),
        segmented(["日", "周"], 0),
        monthNav("2026年5月"),
        chips(["2026-05-01 至 2026-05-31", "12 天有记录", "金额 -¥2,080.00"]),
        heatmap(),
        timelinePanel("2026-05 来源", [
          ["示例支出", "2026-05-20", "-¥120.00", "#样例分类 · [[样例项目]]"],
          ["周期订阅", "2026-05-26", "-¥30.00", "BILL:2026-05-26; LIFE:30"]
        ])
      ]
    })
  },
  {
    file: "mobile-prism-view.jpg",
    width: 432,
    height: 860,
    type: "jpeg",
    html: mobileShell({
      eyebrow: "活动原子 / 直接链接聚合 / app-owned preset",
      title: "活动关联页面排行",
      count: "18 条 · 按 link 聚合 · 条数",
      ranks: [
        ["样例现金流", "6 条", "6", 100],
        ["样例发布", "5 条", "5", 82],
        ["样例预算", "4 条", "4", 64],
        ["样例计划", "3 条", "3", 48]
      ],
      tabs: ["样例现金流 (6)", "样例发布 (5)", "样例预算 (4)"],
      sources: [
        ["样例预算复核会议", "2026-05-26", "30, 5", "#会议 · 样例现金流"],
        ["更新收入预测模型", "2026-05-25", "45, 4", "#复盘 · 样例现金流"]
      ]
    })
  }
];

validateNoSensitiveText(JSON.stringify(screenshotSpecs));

const executablePath = findBrowserExecutable();
if (!executablePath) {
  console.error("No Chromium-compatible browser found for screenshot rendering.");
  process.exitCode = 1;
} else {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const spec of screenshotSpecs) {
      const page = await browser.newPage({
        viewport: { width: spec.width, height: spec.height },
        deviceScaleFactor: 1
      });
      await page.setContent(baseHtml(spec.html), { waitUntil: "domcontentloaded" });
      const filePath = path.join(outDir, spec.file);
      await page.screenshot({
        path: filePath,
        type: spec.type,
        quality: spec.type === "jpeg" ? 92 : undefined,
        fullPage: false
      });
      await page.close();
      console.log(`Rendered sanitized screenshot: ${toRepoPath(filePath)}`);
    }
  } finally {
    await browser.close();
  }
}

function desktopShell({ active, breadcrumb, title, subtitle, sections }) {
  return `<div class="obsidian-frame">
    <aside class="rail">${["file", "graph", "grid", "calendar", "terminal", "settings"].map((item) => `<span>${item.slice(0, 1).toUpperCase()}</span>`).join("")}</aside>
    <main class="workspace">
      <div class="tabs"><span class="tab active">${escapeHtml(active)}</span><span class="tab muted">atom-index-diagnostics</span><span class="grow"></span><span class="badge">脱敏演示</span></div>
      <div class="breadcrumb">${escapeHtml(breadcrumb)}</div>
      <section class="page-content">
        <h1>${escapeHtml(title)}</h1>
        <p class="subtitle">${escapeHtml(subtitle)}</p>
        ${sections.join("")}
      </section>
    </main>
  </div>`;
}

function modalShell({ title, badge, left, right, footer }) {
  return `<div class="modal-stage">
    <section class="modal-card">
      <header><h1>${escapeHtml(title)}</h1><span class="badge">${escapeHtml(badge)}</span></header>
      <div class="modal-grid">
        <div class="modal-left">${left.join("")}</div>
        <div class="modal-right"><h2>结果预览</h2>${right}<details open><summary>Markdown</summary><pre>type: prism
source: atoms
visual: rank
includeTags: 样例分类
measure: sum(amount)</pre></details></div>
      </div>
      <footer>${footer.map((item, index) => `<button class="${index === footer.length - 1 ? "primary" : ""}">${escapeHtml(item)}</button>`).join("")}</footer>
    </section>
  </div>`;
}

function centeredPage({ eyebrow, title, count, body }) {
  return `<div class="centered-stage">
    <section class="view-card">
      <div class="view-eyebrow">${escapeHtml(eyebrow)}</div>
      <button class="edit-button">编辑</button>
      <article class="panel">
        <div class="panel-head"><h1>${escapeHtml(title)}</h1><span>${escapeHtml(count)}</span></div>
        ${body.join("")}
      </article>
    </section>
  </div>`;
}

function mobileShell({ eyebrow, title, count, ranks, tabs, sources }) {
  return `<div class="mobile-stage">
    <section class="mobile-card">
      <p class="view-eyebrow">${escapeHtml(eyebrow)}</p>
      <button class="edit-button">编辑</button>
      <article class="panel">
        <div class="panel-head"><h1>${escapeHtml(title)}</h1><span>${escapeHtml(count)}</span></div>
        ${rankRows(ranks)}
      </article>
      <div class="tabs-inline">${tabs.map((tab, index) => `<button class="${index === 0 ? "active" : ""}">${escapeHtml(tab)}</button>`).join("")}</div>
      ${timelinePanel("样例现金流 来源", sources)}
    </section>
  </div>`;
}

function stats(items) {
  return `<div class="stats-grid">${items.map(([label, value]) => `<div class="stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div>`;
}

function properties(items) {
  return `<section class="properties"><h2>笔记属性</h2>${items.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</section>`;
}

function noteStrip(value, label) {
  return `<div class="note-strip"><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></div>`;
}

function filterBar(items) {
  return `<div class="filter-bar">${items.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>`;
}

function twoColumn(items) {
  return `<div class="two-column">${items.join("")}</div>`;
}

function rankPanel(title, subtitle, rows) {
  return `<section class="panel rank-panel"><div class="panel-head"><h2>${escapeHtml(title)}</h2><span>${escapeHtml(subtitle)}</span></div>${rankRows(rows)}</section>`;
}

function previewRank(title, count, rows) {
  return `<section class="panel preview"><div class="panel-head"><h2>${escapeHtml(title)}</h2><span>${escapeHtml(count)}</span></div>${rankRows(rows)}</section>`;
}

function rankRows(rows) {
  return `<ol class="rank-list">${rows.map(([label, value, meta, width], index) => `<li>
    <span class="rank-number">${index + 1}</span>
    <div><strong>${escapeHtml(label)}</strong><small>${escapeHtml(meta)}</small><i style="--w:${Number(width)}%"></i></div>
    <b>${escapeHtml(value)}</b>
  </li>`).join("")}</ol>`;
}

function timelinePanel(title, rows) {
  return `<section class="panel timeline"><div class="panel-head"><h2>${escapeHtml(title)}</h2><span>${rows.length} 条</span></div>${rows.map(([name, date, amount, meta]) => `<article>
    <div><strong>${escapeHtml(name)}</strong><time>${escapeHtml(date)}</time><small>${escapeHtml(meta)}</small></div>
    <b>${escapeHtml(amount)}</b>
  </article>`).join("")}</section>`;
}

function controlGroup(title, rows) {
  return `<section class="control-group"><h2>${escapeHtml(title)}</h2>${rows.map(([label, value]) => `<label><span>${escapeHtml(label)}</span><select><option>${escapeHtml(value)}</option></select></label>`).join("")}</section>`;
}

function chipsGroup(title, chips) {
  return `<section class="control-group"><h2>${escapeHtml(title)}</h2><div class="chips">${chips.map((chip) => `<span>${escapeHtml(chip)}</span>`).join("")}</div></section>`;
}

function segmented(items, activeIndex) {
  return `<div class="segmented">${items.map((item, index) => `<button class="${index === activeIndex ? "active" : ""}">${escapeHtml(item)}</button>`).join("")}</div>`;
}

function monthNav(label) {
  return `<div class="month-nav"><button>上一</button><strong>${escapeHtml(label)}</strong><button>下一</button></div>`;
}

function chips(items) {
  return `<div class="chips soft">${items.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>`;
}

function heatmap() {
  const values = [0, 0, -42, -128, 0, -236, 0, 0, -92, 0, -420, -105, 0, 0, -184, 0, 0, -60, 0, -120, 0];
  return `<section class="heatmap"><h2>金额热力图</h2><div class="weekdays">${["一", "二", "三", "四", "五", "六", "日"].map((day) => `<span>${day}</span>`).join("")}</div><div class="heat-grid">${values.map((value, index) => `<span class="${value ? "hot" : ""}" style="--a:${Math.min(Math.abs(value) / 420, 1)}"><em>${index + 1}</em>${value ? `<strong>${value}</strong>` : ""}</span>`).join("")}</div><p class="legend"><i></i> 金额 -¥420.00</p></section>`;
}

function baseHtml(body) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${css()}</style></head><body>${body}</body></html>`;
}

function css() {
  return `
  * { box-sizing: border-box; }
  body { margin: 0; background: #f4f1ea; color: #12201f; font-family: Inter, "Segoe UI", "Microsoft YaHei", Arial, sans-serif; letter-spacing: 0; }
  h1, h2, p { margin: 0; }
  .obsidian-frame { display: grid; grid-template-columns: 44px 1fr; width: 100vw; height: 100vh; background: #fff; }
  .rail { border-right: 1px solid #e6e3dc; padding-top: 12px; display: flex; flex-direction: column; gap: 18px; align-items: center; color: #66716d; }
  .rail span { width: 22px; height: 22px; border: 1px solid #d7d3ca; border-radius: 6px; display: grid; place-items: center; font-size: 11px; }
  .workspace { overflow: hidden; }
  .tabs { height: 38px; border-bottom: 1px solid #e6e3dc; display: flex; align-items: center; gap: 8px; padding: 0 18px; }
  .tab { padding: 8px 14px; border: 1px solid #e6e3dc; border-radius: 8px 8px 0 0; background: #fff; font-size: 13px; }
  .tab.muted { color: #66716d; background: #f7f6f2; }
  .grow { flex: 1; }
  .badge { background: #eef8f1; color: #116049; border: 1px solid #cce9db; padding: 4px 10px; border-radius: 999px; font-size: 12px; }
  .breadcrumb { text-align: center; padding: 14px; color: #53615d; font-size: 13px; }
  .page-content { padding: 32px 32px 40px; display: grid; gap: 24px; }
  .page-content h1 { font-size: 30px; line-height: 1.15; }
  .subtitle { color: #4e5b58; font-size: 15px; }
  .stats-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
  .stat { background: #f7f7f5; border: 1px solid #e2ded7; border-radius: 8px; padding: 14px 12px; min-height: 78px; }
  .stat span, .panel span, small, time { color: #66716d; font-size: 13px; font-weight: 500; }
  .stat strong { display: block; margin-top: 8px; font-size: 24px; }
  .two-column { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .panel { background: #fff; border: 1px solid #e2ded7; border-radius: 8px; overflow: hidden; }
  .panel-head { min-height: 54px; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 14px; border-bottom: 1px solid #e8e4dd; background: #faf9f5; }
  .panel-head h1, .panel-head h2 { font-size: 18px; }
  .rank-list { list-style: none; margin: 0; padding: 10px 12px 12px; display: grid; gap: 8px; }
  .rank-list li { display: grid; grid-template-columns: 26px 1fr auto; gap: 10px; align-items: center; min-height: 62px; border-bottom: 1px dashed #e3dfd7; }
  .rank-number { color: #66716d; }
  .rank-list strong { display: block; color: #376cf0; font-size: 16px; }
  .rank-list small { display: block; margin: 4px 0; }
  .rank-list i { display: block; height: 5px; width: var(--w); background: linear-gradient(90deg, #3a8aa3, #de9a55); border-radius: 999px; }
  .rank-list b { font-size: 16px; }
  .timeline { padding-bottom: 6px; }
  .timeline article { display: grid; grid-template-columns: 1fr auto; gap: 16px; padding: 12px 14px; border-bottom: 1px dashed #e3dfd7; }
  .timeline strong, .timeline time, .timeline small { display: block; margin: 2px 0; }
  .timeline b { color: #9f3f36; }
  .properties { display: grid; grid-template-columns: 160px 1fr; gap: 10px 26px; max-width: 560px; }
  .properties h2 { grid-column: 1/-1; font-size: 18px; margin-bottom: 4px; }
  .properties div { display: contents; }
  .properties span { color: #596662; }
  .properties strong { font-size: 15px; }
  .note-strip { background: #fafafa; min-height: 48px; display: flex; align-items: center; gap: 20px; padding-left: 90px; color: #66716d; }
  .filter-bar { display: flex; gap: 8px; padding: 10px; border: 1px solid #e2ded7; border-radius: 8px; }
  .filter-bar span, .chips span { border: 1px solid #dcd8d0; background: #faf9f5; padding: 6px 10px; border-radius: 6px; color: #53615d; }
  .modal-stage, .centered-stage { min-height: 100vh; display: grid; place-items: center; padding: 30px; background: #f1eee8; }
  .modal-card { width: 1080px; min-height: 704px; background: #fff; border: 1px solid #ddd7cf; border-radius: 8px; box-shadow: 0 22px 50px rgba(36, 31, 24, .13); display: grid; grid-template-rows: auto 1fr auto; }
  .modal-card header, .modal-card footer { display: flex; justify-content: space-between; align-items: center; padding: 18px; border-bottom: 1px solid #e2ded7; }
  .modal-card footer { border-top: 1px solid #e2ded7; border-bottom: 0; justify-content: flex-end; gap: 8px; }
  .modal-card h1 { font-size: 22px; }
  .modal-grid { display: grid; grid-template-columns: 340px 1fr; gap: 28px; padding: 0 18px 18px; overflow: hidden; }
  .modal-left { display: grid; gap: 12px; align-content: start; padding-top: 8px; border-right: 10px solid #f0eee9; padding-right: 12px; }
  .control-group { border: 1px solid #e2ded7; border-radius: 8px; padding: 12px; display: grid; gap: 10px; }
  .control-group h2 { font-size: 14px; color: #53615d; border-bottom: 1px solid #e8e4dd; padding-bottom: 8px; }
  .control-group label { display: grid; grid-template-columns: 1fr 165px; gap: 10px; align-items: center; }
  select, button { font: inherit; border: 1px solid #d4cfc7; background: #fbfaf7; border-radius: 6px; padding: 8px 10px; }
  button.primary { background: #2e88a2; color: #fff; border-color: #2e88a2; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .modal-right { padding-top: 20px; }
  .modal-right h2 { font-size: 14px; color: #53615d; margin-bottom: 10px; }
  .preview { margin-bottom: 16px; }
  details { color: #44524e; }
  pre { background: #f7f6f2; border: 1px solid #e2ded7; padding: 12px; border-radius: 8px; overflow: hidden; }
  .view-card { position: relative; width: 860px; min-height: 760px; background: #fff; border: 1px solid #ddd7cf; border-radius: 8px; padding: 36px 20px 20px; }
  .view-eyebrow { color: #687570; font-size: 13px; margin-bottom: 54px; }
  .edit-button { position: absolute; top: 70px; right: 24px; }
  .segmented { display: inline-flex; gap: 4px; padding: 6px; border: 1px solid #e2ded7; border-radius: 8px; margin: 12px 4px; }
  .segmented .active, .tabs-inline .active { background: #e8f2f5; border-color: #88b6c5; }
  .month-nav { display: flex; justify-content: space-between; align-items: center; padding: 12px; border-top: 1px solid #e8e4dd; border-bottom: 1px solid #e8e4dd; }
  .soft { margin: 12px; }
  .heatmap { margin: 14px; padding: 14px; border: 1px solid #e2ded7; border-radius: 8px; }
  .heatmap h2 { font-size: 18px; border-bottom: 1px solid #e8e4dd; padding-bottom: 8px; }
  .weekdays, .heat-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; margin-top: 10px; }
  .weekdays span { text-align: center; color: #66716d; }
  .heat-grid span { min-height: 50px; border: 1px solid #dedad2; border-radius: 6px; padding: 8px; background: #f6f5f1; }
  .heat-grid .hot { background: rgba(185, 73, 61, calc(.18 + var(--a) * .45)); }
  .heat-grid em, .heat-grid strong { display: block; font-style: normal; }
  .legend { display: flex; justify-content: center; gap: 8px; color: #66716d; margin-top: 10px; }
  .legend i { width: 80px; height: 10px; border-radius: 999px; background: linear-gradient(90deg, #eee, #b9493d); }
  .mobile-stage { width: 100vw; min-height: 100vh; background: #f1eee8; padding: 8px; }
  .mobile-card { position: relative; background: #fff; border: 1px solid #ddd7cf; border-radius: 8px; padding: 12px 10px; min-height: 844px; }
  .mobile-card .view-eyebrow { margin-bottom: 52px; }
  .mobile-card .edit-button { top: 68px; right: 16px; }
  .tabs-inline { display: flex; gap: 8px; overflow: hidden; margin: 12px 0; }
  .tabs-inline button { white-space: nowrap; }
  .mobile-card .rank-list li { grid-template-columns: 22px 1fr auto; min-height: 72px; }
  .mobile-card .timeline article { grid-template-columns: 1fr; }
  `;
}

function validateNoSensitiveText(text) {
  const hit = sensitiveTerms.find((term) => text.includes(term));
  if (hit) throw new Error(`Sensitive screenshot term found in renderer source data: ${hit}`);
}

function findBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    process.env.CHROME_PATH,
    process.env.EDGE_PATH,
    path.join(process.env["PROGRAMFILES(X86)"] ?? "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.PROGRAMFILES ?? "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.LOCALAPPDATA ?? "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env.PROGRAMFILES ?? "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] ?? "", "Google", "Chrome", "Application", "chrome.exe")
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toRepoPath(filePath) {
  return path.relative(path.resolve(websiteRoot, ".."), filePath).replace(/\\/g, "/");
}
