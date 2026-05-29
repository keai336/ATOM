export const site = {
  name: "atom",
  tagline: "把 Markdown 事实变成本地语义视图",
  description: "atom 让 Obsidian vault 里的账单、事件、对象、标签和链接继续留在 Markdown，同时生成可重建索引、Prism 透镜和可解释视图。",
  baseUrl: process.env.ATOM_SITE_BASE_URL || "https://atom.local",
  language: "zh-CN"
};

export const currentPluginVersion = "1.3.0-rc.19";
export const currentArtifact = `dist/atom-${currentPluginVersion}.zip`;
export const currentPerformanceReport = `reports/plugin-performance-budget-${currentPluginVersion}.md`;
export const currentReleasePackageReport = `../reports/plugin-release-package-${currentPluginVersion}.md`;
export const currentGateSummary = `${currentPluginVersion} gate summary`;

export const requiredSlugs = [
  "home",
  "story",
  "start",
  "concepts",
  "architecture",
  "features",
  "workflows",
  "prism",
  "apps",
  "docs",
  "install",
  "trust",
  "release",
  "roadmap",
  "developers",
  "support"
];

export const nav = [
  { slug: "story", label: "故事" },
  { slug: "start", label: "快速开始" },
  { slug: "concepts", label: "概念" },
  { slug: "architecture", label: "架构" },
  { slug: "prism", label: "Prism" },
  { slug: "install", label: "安装" },
  { slug: "trust", label: "Trust" },
  { slug: "developers", label: "开发者" }
];

export const screenshots = [
  {
    id: "wallet",
    src: "assets/screenshots/wallet-collection.png",
    alt: "atom 钱包集合视图，使用脱敏样例数据展示钱包余额、交易和汇总信息",
    title: "钱包集合",
    caption: "脱敏演示数据；对象画像和投影结果来自本地 vault，可回到源 Markdown。"
  },
  {
    id: "wallet-profile",
    src: "assets/screenshots/wallet-profile-credit-card.png",
    alt: "atom 钱包对象画像，使用脱敏样例数据展示交易、余额和对象上下文",
    title: "钱包画像",
    caption: "脱敏演示数据；普通模式保持清爽，debug 模式再解释纳入原因。"
  },
  {
    id: "project-profile",
    src: "assets/screenshots/project-profile-acceptance.png",
    alt: "atom 项目画像，使用脱敏样例数据展示项目关联交易和事件",
    title: "项目画像",
    caption: "脱敏演示数据；同一条记录可以属于钱包，也可以属于项目，语义不互相排斥。"
  },
  {
    id: "prism-builder",
    src: "assets/screenshots/prism-builder.jpg",
    alt: "Prism Builder 配置界面，使用脱敏样例数据展示范围、条件、聚合和预览",
    title: "Prism Builder",
    caption: "脱敏演示数据；用可视化配置表达标签、链接、日期、字段和聚合。"
  },
  {
    id: "prism-heatmap",
    src: "assets/screenshots/prism-heatmap.jpg",
    alt: "Prism 热力图视图，使用脱敏样例数据按日期展示本地记录聚合",
    title: "Prism 热力图",
    caption: "脱敏演示数据；按天、周、月呈现本地记录，并保留证据入口。"
  },
  {
    id: "mobile-prism",
    src: "assets/screenshots/mobile-prism-view.jpg",
    alt: "移动端 Prism 视图，使用脱敏样例数据展示窄屏下的结果布局",
    title: "移动端视图",
    caption: "脱敏演示数据；核心阅读路径在 430px 宽度下保持可用。"
  }
];

export const gates = [
  { name: "Website story line", status: "pass", detail: "官网已改为 Markdown -> atom -> bonds -> views 的主叙事。" },
  { name: "Plugin baseline", status: "pass", detail: `atom@${currentPluginVersion}，plugin runtime source = artifact；website source ahead 不触发 runtime bump。` },
  { name: "Real vault acceptance", status: "pass", detail: "9/9 pass，覆盖钱包、项目、Prism、日期和对象身份。" },
  { name: "Browser UI smoke", status: "pass", detail: "9/9 pass，覆盖 Builder、Workflow、App Graph、Settings、Finance。" },
  { name: "Release package", status: "pass", detail: `13/13 pass，${currentArtifact} 已生成。` },
  { name: "Performance budget", status: "pass", detail: "5/5 pass，synthetic runtime budget 通过。" },
  { name: "Bundle budget", status: "warning", detail: "2/3 within budget，保留容量 warning。" },
  { name: "Semantic boundary", status: "warning", detail: "7/10 pass，3 个已登记语义边界 warning。" }
];

const billStory = {
  code: "- [[样例钱包]] [[样例项目]] 示例支出 #记账 #样例分类\n  - -120\n  - BILL:2026-05-20",
  tokens: [
    { text: "- ", role: "syntax" },
    { text: "[[样例钱包]]", role: "wallet" },
    { text: " ", role: "syntax" },
    { text: "[[样例项目]]", role: "project" },
    { text: " 示例支出 ", role: "description" },
    { text: "#记账", role: "protocol" },
    { text: " ", role: "syntax" },
    { text: "#样例分类", role: "tag" },
    { text: "\n  - ", role: "syntax" },
    { text: "-120", role: "amount" },
    { text: "\n  - ", role: "syntax" },
    { text: "BILL:2026-05-20", role: "date" }
  ],
  stages: [
    { id: "markdown", title: "Markdown", text: "用户写下普通 Markdown：对象链接、描述、标签、金额子项和协议子项都留在 vault 里。" },
    { id: "atom", title: "Atom", text: "parser 把金额子项和 `BILL:` 日期合成一条 bill atom；IndexedDB 只是可重建缓存。" },
    { id: "bonds", title: "Bonds", text: "钱包链接、项目链接和标签形成关系面，同一条事实可以被不同视角读取。" },
    { id: "views", title: "Views", text: "钱包流水、项目画像和 Prism heatmap 读取同一条事实，不复制或改写 Markdown。" },
    { id: "trace", title: "Trace", text: "需要排查时，debug trace 解释记录为什么进入某个视图，普通模式保持清爽。" }
  ],
  views: [
    { title: "Wallet ledger", text: "按 `[[样例钱包]]` 查看支出流水和余额变化。" },
    { title: "Project profile", text: "按 `[[样例项目]]` 汇总项目相关支出。" },
    { title: "Prism heatmap", text: "按 `BILL:2026-05-20` 和标签生成时间视图。" }
  ]
};

export const pages = [
  {
    slug: "home",
    title: "atom 官方网站",
    description: "atom 是本地优先的 Obsidian 语义运行时，让 Markdown 事实生成可重建索引、对象画像、Prism 视图和 release evidence。",
    eyebrow: "Local-first Markdown semantic runtime",
    heading: "atom",
    lead: "继续用 Markdown 记录生活。atom 在本地把事实拆成 atoms，用链接和标签形成 bonds，再通过 Prism 和 app views 让它们可见、可查、可解释。",
    heroImage: "assets/screenshots/wallet-collection.png",
    heroStory: {
      label: "一个脱敏账单事实",
      code: "- [[样例钱包]] [[样例项目]] 示例支出 #记账 #样例分类\n  - -120\n  - BILL:2026-05-20",
      items: [
        "金额子项成为 bill atom 的 value",
        "BILL 日期进入时间轴和热力图",
        "钱包、项目和标签形成可解释关系"
      ]
    },
    actions: [
      { label: "看它如何工作", slug: "story", variant: "primary" },
      { label: "快速开始", slug: "start", variant: "secondary" },
      { label: "安装 / Trust", slug: "install", variant: "ghost" }
    ],
    sections: [
      {
        type: "atom-story",
        title: "一条记录，三个视图",
        lead: "官网主案例使用当前 parser 能解析的物理结构，并用样例名称脱敏。它展示的是插件真实工作方式，不是营销伪代码。",
        ...billStory
      },
      {
        type: "story-flow",
        title: "从记录到证据",
        lead: "人话版架构先回答用户问题：我写下的一条 Markdown，为什么会出现在钱包、项目、Prism 和 debug 里。",
        code: "写下记录\n  -> 识别事实\n  -> 建立关系\n  -> 生成画像\n  -> Prism 观察\n  -> 证据解释",
        items: [
          { title: "写下记录", text: "你继续在日记或对象页写普通 Markdown，不需要先设计数据库。" },
          { title: "识别事实", text: "atom 在本地读懂金额、日期、链接、标签和协议子项，把它们变成可追溯事实。" },
          { title: "建立关系", text: "链接和标签像化学键一样，把同一条事实接到钱包、项目、人物或任务上。" },
          { title: "生成画像", text: "应用包读取这些事实，生成钱包流水、项目画像、人物活动和生活成本视图。" },
          { title: "Prism 观察", text: "Prism 用你选择的范围、条件和聚合，从另一个角度观察同一批事实。" },
          { title: "证据解释", text: "需要排查时，debug trace 说明某条记录为什么被纳入结果。" }
        ]
      },
      {
        type: "feature-grid",
        title: "核心承诺",
        lead: "atom 不替代 Markdown，不把事实锁进数据库。它只在本地生成可重建、可诊断、可扩展的语义层。",
        items: [
          { title: "Markdown 是事实源", text: "索引、投影和视图都可以重建；真正需要备份的是你的 vault。" },
          { title: "Prism 是语义透镜", text: "用链接、标签、日期、字段条件和聚合观察事实，而不是把所有问题写成脚本。" },
          { title: "App 拥有业务语义", text: "钱包、项目、人物、任务由 app contract 管理，Core 只保留通用运行时。" },
          { title: "Trust 可验证", text: "RC 状态、artifact、性能、UI smoke、warning 和脚本边界集中公开。" }
        ]
      },
      {
        type: "screenshot-grid",
        title: "真实插件界面",
        ids: ["wallet", "project-profile", "prism-builder", "prism-heatmap"]
      },
      {
        type: "evidence",
        title: "当前 Trust 摘要",
        lead: `官网默认展示 ${currentPluginVersion} release candidate 状态，不把 RC 伪装成 final，也不把 warning 隐藏成 pass。`
      },
      {
        type: "learning-paths",
        title: "三条路径",
        lead: "官网不要求所有人从同一页长文档开始。先按你的任务进入，再逐步展开技术细节。",
        items: [
          {
            title: "我想先用起来",
            text: `先看一条记录如何变成视图，再安装 ${currentPluginVersion}，写第一条可解析记录。`,
            links: [
              { label: "故事", slug: "story" },
              { label: "快速开始", slug: "start" },
              { label: "安装", slug: "install" }
            ]
          },
          {
            title: "我想理解原理",
            text: "先建立 atom、object、bond、projection 和 Prism 的人话心智，再看架构边界。",
            links: [
              { label: "概念", slug: "concepts" },
              { label: "架构", slug: "architecture" },
              { label: "Prism", slug: "prism" }
            ]
          },
          {
            title: "我想开发扩展",
            text: "先理解 app-owned 语义和 metadata-first package，再进入 API、schema 和 preflight。",
            links: [
              { label: "应用包", slug: "apps" },
              { label: "开发者", slug: "developers" },
              { label: "Trust", slug: "trust" }
            ]
          }
        ]
      }
    ]
  },
  {
    slug: "story",
    title: "atom 如何理解 Markdown",
    description: "用一个脱敏、可解析的账单案例解释 atom 如何从 Markdown 生成 atoms、bonds 和多个视图。",
    heading: "一条 Markdown 记录如何变成多个视图",
    lead: "这个案例只使用样例对象名，且遵守当前 bill parser 的父项、金额子项、协议子项结构。",
    sections: [
      {
        type: "atom-story",
        title: "脱敏案例",
        lead: "官网所有示例都应像这里一样可被解析、可复制、无真实机构或客户信息。",
        ...billStory
      },
      {
        type: "screenshot-grid",
        title: "案例对应界面",
        ids: ["wallet", "project-profile", "prism-heatmap", "prism-builder"]
      },
      {
        type: "links",
        title: "下一步",
        items: [
          { label: "跑通快速开始", slug: "start" },
          { label: "理解核心概念", slug: "concepts" },
          { label: "查看 Trust 边界", slug: "trust" }
        ]
      }
    ]
  },
  {
    slug: "start",
    title: "快速开始",
    description: "用 10 分钟跑通 atom 的最小路径：安装、创建对象、写入记录、插入 Prism 视图。",
    heading: "快速开始",
    lead: "先用脱敏样例跑通一个最小 vault，再决定要不要把钱包、项目、人物和任务迁进来。",
    sections: [
      {
        type: "steps",
        title: "10 分钟路径",
        items: [
          { title: "安装插件", text: `下载当前 ${currentPluginVersion} 安装包，放入 vault 的 \`.obsidian/plugins/atom\`，然后在 Obsidian 中启用。` },
          { title: "创建对象", text: "先创建一个样例钱包页面和一个样例项目页面，使用 frontmatter 或标签标明对象类型。" },
          { title: "写入记录", text: "在日记中写一条父项加两个子项的账单记录：父项放链接、描述和标签；第一子项放金额；第二子项放 `BILL:` 日期。" },
          { title: "插入 Prism", text: "用 Builder 选择账单、链接范围、日期聚合和热力图，确认结果。" },
          { title: "打开 debug", text: "需要排查时再启用 `debug: true`，查看画像解释和样本原因。" }
        ]
      },
      {
        type: "code",
        title: "最小账单示例",
        code: "- [[样例钱包]] [[样例项目]] 示例支出 #记账 #样例分类\n  - -120\n  - BILL:2026-05-20"
      },
      {
        type: "links",
        title: "继续阅读",
        items: [
          { label: "安装与升级", slug: "install" },
          { label: "Prism 条件和范围", slug: "prism" },
          { label: "工作流示例", slug: "workflows" }
        ]
      }
    ]
  },
  {
    slug: "concepts",
    title: "核心概念",
    description: "用用户能理解的语言解释 atom、object、bond、projection、contract 和 Prism。",
    heading: "核心概念",
    lead: "官网概念页只解释稳定心智：事实仍在 Markdown，索引可重建，业务语义归 app，视图只读取。",
    sections: [
      {
        type: "feature-grid",
        title: "六个词",
        items: [
          { title: "Atom", text: "一条可索引事实，比如账单或事件。它来自 Markdown，不是手工录入数据库。" },
          { title: "Object", text: "稳定实体页，比如钱包、项目、人物、任务。链接把 atom 接到 object 上。" },
          { title: "Bond", text: "由链接、标签、日期、source 和 role 形成的关系，让一条记录能进入多个视角。" },
          { title: "Projection", text: "从事实层计算出的摘要缓存。它可以重建，不应该被当成事实源。" },
          { title: "Contract", text: "app 对事实的解释规则。钱包、项目等业务语义属于 contract，不属于 Core。" },
          { title: "Prism", text: "观察事实关系的语义透镜，用范围、facet、条件和聚合生成视图。" }
        ]
      },
      {
        type: "feature-grid",
        title: "常见误解",
        items: [
          { title: "IndexedDB 不是源数据", text: "它是本地缓存。清除缓存后，插件应能从 Markdown 重新生成事实层。" },
          { title: "Prism 不是业务规则引擎", text: "Prism V1 保持 direct-link 范围语义，复杂业务关系由 app/graph/query 承担。" },
          { title: "atom-script 不是沙箱", text: "它是 trusted-local 工具，不应运行不可信代码，也不应被官网包装成安全隔离层。" }
        ]
      },
      {
        type: "feature-grid",
        title: "和 Obsidian 生态的关系",
        lead: "atom 不需要贬低已有工具。它的定位是补上一层可测试、可解释、可扩展的本地语义运行时。",
        items: [
          { title: "Dataview", text: "Dataview 很适合查询已有字段；atom 进一步提供本地事实层、对象画像、projection、Prism、app contract 和 evidence。" },
          { title: "Tasks", text: "Tasks 专注任务；atom 把任务放进更大的对象、事件、项目、钱包关系里。" },
          { title: "手写 JS", text: "手写 JS 很灵活，但长期维护成本高；atom 把常见结构沉到可测试 runtime 和 app package。" },
          { title: "普通 dashboard 插件", text: "dashboard 主要展示结果；atom 更强调从 Markdown 到结果的可解释链路。" }
        ]
      },
      {
        type: "links",
        title: "把概念跑起来",
        items: [
          { label: "看完整故事", slug: "story" },
          { label: "快速开始", slug: "start" },
          { label: "架构边界", slug: "architecture" }
        ]
      }
    ]
  },
  {
    slug: "architecture",
    title: "架构",
    description: "用官网语言解释 atom 的 Markdown source、parser、contracts、index、projection、consumer、Prism 和 view 边界。",
    heading: "架构",
    lead: "这不是源码目录导览，而是帮助用户和开发者理解：事实在哪里、缓存在哪里、业务语义归谁、视图能做什么。",
    sections: [
      {
        type: "story-flow",
        title: "人话版架构",
        lead: "普通用户只需要先理解这条链路：Markdown 仍是源头，atom 负责在本地识别、连接、汇总和解释。",
        code: "你写 Markdown\n  -> atom 识别里面的事实\n  -> atom 记住事实之间的关系\n  -> atom 生成对象画像\n  -> Prism 换角度观察\n  -> debug 解释为什么出现",
        items: [
          { title: "Parser", text: "读懂你写的 Markdown，把可解析的账单或事件识别出来。" },
          { title: "Index", text: "建立本地事实目录。它可以重建，不是云数据库。" },
          { title: "Projection", text: "把很多事实汇总成钱包余额、项目支出或生活成本曲线。" },
          { title: "Consumer", text: "给某个页面准备它需要的数据，比如钱包页或项目页。" },
          { title: "Prism", text: "换一个筛选、范围和聚合角度看事实。" },
          { title: "Debug Trace", text: "解释一条记录为什么出现或为什么被排除。" }
        ]
      },
      {
        type: "story-flow",
        title: "技术版运行链路",
        lead: "从 vault 到视图，每一层只负责自己的边界。",
        code: "Markdown vault\n  -> parser\n  -> contracts\n  -> IndexedDB cache\n  -> projections\n  -> consumers / Prism\n  -> atom-view",
        items: [
          { title: "source", text: "Markdown 和 frontmatter 是事实源，插件私有目录不参与事实索引。" },
          { title: "runtime", text: "IndexedDB、snapshot、dirty tracking 和 projection 都服务于可重建缓存。" },
          { title: "semantics", text: "钱包、项目、人物、任务等业务语义由 app contract 声明。" },
          { title: "views", text: "View、Prism、Query 和 Script 读取事实，不把新事实写进缓存。" }
        ]
      },
      {
        type: "feature-grid",
        title: "边界设计",
        items: [
          { title: "Core 小而稳定", text: "Core 维护 parser、store、projection、query、view registry 和 lifecycle。" },
          { title: "App 拥有业务", text: "应用包声明 contract、resources、templates、docs、relations 和 Prism presets。" },
          { title: "Extension 分层", text: "readonly API 最稳定；metadata 注册可公开；底层 registry 仍应按 experimental 对待。" },
          { title: "Compatibility 优先", text: "projection-payload@2 保留 legacy mirror，避免第三方读取面被静默破坏。" },
          { title: "Diagnostics 可追溯", text: "object identity、semantic conflicts、projection source 和 release gates 都能被解释。" },
          { title: "Trust 不外包", text: "官网必须把 RC、warning、script trust model 和本地缓存边界讲清楚。" }
        ]
      },
      {
        type: "links",
        title: "深入路径",
        items: [
          { label: "核心概念", slug: "concepts" },
          { label: "Prism 视图", slug: "prism" },
          { label: "开发者入口", slug: "developers" }
        ]
      }
    ]
  },
  {
    slug: "features",
    title: "核心功能",
    description: "atom 的核心功能：索引、对象画像、Prism、应用包、脚本和诊断证据。",
    heading: "核心功能",
    lead: "功能不是孤立模块，而是围绕本地 vault 的事实层、对象层、视图层和证据层组织。",
    sections: [
      {
        type: "feature-grid",
        title: "能力地图",
        items: [
          { title: "Markdown parser", text: "识别账单、事件、对象定义、frontmatter、标签、链接和协议词。" },
          { title: "Index runtime", text: "本地 IndexedDB 存储可重建事实，并跟踪 dirty source、snapshot 和 projection。" },
          { title: "Projection", text: "将钱包、项目、人物、任务、财务和生活成本汇总为可查询视图。" },
          { title: "Prism", text: "声明式视图系统，支持标签、链接、字段条件、日期条件、聚合和证据。" },
          { title: "App packages", text: "内置 app 和未来外部 app package 共享 contract、template、preset 和 diagnostics。" },
          { title: "Diagnostics", text: "版本、schema、projection、runtime status、release evidence 和 debug trace 都可追溯。" }
        ]
      },
      {
        type: "screenshot-grid",
        title: "功能截图",
        ids: ["wallet-profile", "project-profile", "mobile-prism"]
      }
    ]
  },
  {
    slug: "workflows",
    title: "工作流",
    description: "用钱包、项目、人物、任务和生活成本场景理解 atom。",
    heading: "工作流",
    lead: "官网用真实使用场景解释插件，不把概念塞给用户。",
    sections: [
      {
        type: "feature-grid",
        title: "常见路径",
        items: [
          { title: "钱包记账", text: "按钱包对象查看余额、交易、负债、来源记录和未来账单。" },
          { title: "项目跟踪", text: "同一条账单可以直接链接项目和钱包，项目视角不会破坏钱包视角。" },
          { title: "人物画像", text: "从事件、时间、情绪和链接中形成可解释的人物活动视图。" },
          { title: "任务系统", text: "任务对象可和项目、事件、日记同处一套本地语义层。" },
          { title: "生活成本", text: "把 LIFE 计划和实际消费放在同一套记录系统里对齐。" },
          { title: "事件流", text: "把日记中的事件聚合为时间线、热力图或对象视图。" }
        ]
      },
      {
        type: "recipe-grid",
        title: "可复制场景样例",
        lead: "这些样例只使用脱敏名称，并遵守当前 parser 的父项、金额/数值子项、协议子项结构。",
        items: [
          {
            title: "钱包 + 项目支出",
            text: "同一条账单同时链接钱包和项目。钱包流水、项目画像和 Prism 都读取同一条事实。",
            code: "- [[样例钱包]] [[样例项目]] 示例支出 #记账 #样例分类\n  - -120\n  - BILL:2026-05-20",
            result: ["进入样例钱包流水", "进入样例项目支出", "可按 #样例分类 和日期筛选"]
          },
          {
            title: "生活成本订阅",
            text: "费用仍是一条账单；`LIFE:30` 只是告诉生活成本应用如何摊分可用天数。",
            code: "- [[样例钱包]] 示例订阅 #记账 #生活成本\n  - -36\n  - BILL:2026-05-20; LIFE:30",
            result: ["成为 bill atom", "钱包保留原始支出", "生活成本视图读取 LIFE:30"]
          },
          {
            title: "人物与项目事件",
            text: "事件的专注时间和心情值放在同一个数值子项里，避免第二个数值被 parser 忽略。",
            code: "- 22:00 [[样例人物]] [[样例项目]] 沟通复盘 #沟通\n  - 30, 5",
            result: ["成为 event atom", "30 表示专注时间", "5 表示心情值"]
          }
        ]
      },
      {
        type: "screenshot-grid",
        title: "场景界面",
        ids: ["wallet", "project-profile", "prism-heatmap"]
      }
    ]
  },
  {
    slug: "prism",
    title: "Prism 视图系统",
    description: "Prism 是 atom 的声明式视图系统，用于从本地事实层生成列表、热力图和聚合结果。",
    heading: "Prism",
    lead: "Prism 的重点是把筛选、范围、聚合和证据分清楚，避免把业务语义塞进 Core。",
    sections: [
      {
        type: "feature-grid",
        title: "关键概念",
        items: [
          { title: "当前文件范围", text: "只看记录源文件等于当前文件的条目，和链接到某对象不是同一个条件。" },
          { title: "链接到对象", text: "直接匹配记录中的 wiki link target，适合项目页、钱包页或指定对象页。" },
          { title: "链接对象 supertag", text: "筛出链接对象的 supertag 是钱包、项目等类型的记录，不会自动排除其他链接。" },
          { title: "标签包含/排除", text: "支持 `#标签` 和 `!#标签` 形式，贴近 Obsidian 的输入习惯。" },
          { title: "日期条件", text: "日期字段按日匹配，避免时间戳精确到毫秒导致空结果。" },
          { title: "证据和 debug", text: "普通结果默认清爽；样本解释、trace 和画像解释放入高级排查或 debug 模式。" }
        ]
      },
      {
        type: "recipe-grid",
        title: "Prism block 配方",
        lead: "Builder 最终插入的是稳定的 `atom-view type: prism` block。下面的参数可直接复制到笔记里试验。",
        items: [
          {
            title: "支出标签排行",
            text: "用 bill atom、标签分组和金额求和得到分类排行；转账等业务默认值应由 preset 或显式参数声明。",
            code: "```atom-view\ntype: prism\nschema: prism@1\nsource: atoms\natomType: bill\nexcludeTags: 转账\nfilter.1: amount < 0\ngroupBy: tag\nmeasure: sum\nvalueField: amount\nvisual: rank\nsortBy: value\nsortOrder: desc\nevidence: selected\ntitle: 支出标签排行\n```",
            result: ["按 tag 聚合支出金额", "默认显示选中证据", "业务排除条件写在 block 中"]
          },
          {
            title: "样例分类热力图",
            text: "用标签筛选和日期分组把账单落到日历格；热力图只展示当前配置的金额指标。",
            code: "```atom-view\ntype: prism\nschema: prism@1\nsource: atoms\natomType: bill\nincludeTags: 样例分类\nfilter.1: occurredAt >= 1779235200000\nfilter.2: occurredAt < 1779840000000\ngroupBy: day\nmeasure: sum\nvalueField: amount\nvisual: heatmap\nevidence: panel\ntitle: 样例分类热力图\n```",
            result: ["按 day 聚合", "sum amount 生成热力值", "证据面板跟随可见范围"]
          },
          {
            title: "当前页面活动",
            text: "用 `linked-to-current` 观察直接链接到当前页面的事件；它不是关系图遍历，也不混入 app 业务规则。",
            code: "```atom-view\ntype: prism\nschema: prism@1\nsource: atoms\natomType: event\nscope: linked-to-current\ngroupBy: day\nmeasure: count\nvisual: heatmap\ntitle: 当前页面活动\n```",
            result: ["范围是直接链接当前页", "按日期统计事件数", "Prism 保持只读观察"]
          }
        ]
      },
      {
        type: "screenshot-grid",
        title: "Prism 界面",
        ids: ["prism-builder", "prism-heatmap", "mobile-prism"]
      }
    ]
  },
  {
    slug: "apps",
    title: "应用包",
    description: "atom 使用 app package 和 contract 管理钱包、项目、人物、任务等上层语义。",
    heading: "应用包",
    lead: "应用包拥有业务语义，Core 只提供索引、查询、projection、视图和诊断基础设施。",
    sections: [
      {
        type: "feature-grid",
        title: "App-owned 语义",
        items: [
          { title: "Contract", text: "声明对象、资源、视图、模板、action 和 projection 字段。" },
          { title: "Template", text: "把创建对象、记录账单、插入视图等动作组织为用户可执行流程。" },
          { title: "Prism preset", text: "应用包可以提供视图预设，但不改变 Prism Core 执行语义。" },
          { title: "External package", text: "外部 app package 通过 schema 和 preflight 限制冲突与不安全路径。" }
        ]
      },
      {
        type: "links",
        title: "开发入口",
        items: [
          { label: "开发者文档", slug: "developers" },
          { label: "支持和排查", slug: "support" },
          { label: "路线图", slug: "roadmap" }
        ]
      }
    ]
  },
  {
    slug: "docs",
    title: "文档中心",
    description: "按任务组织的 atom 文档入口。",
    heading: "文档中心",
    lead: "官网不复制所有内部文档，而是把用户任务映射到正确入口。",
    sections: [
      {
        type: "learning-paths",
        title: "学习路径",
        lead: "不同用户不应该从同一份长文档开始。官网把入口按任务分层。",
        items: [
          {
            title: "新用户",
            text: "先理解一条记录如何被读取，再安装并跑通最小账单视图。",
            links: [
              { label: "故事", slug: "story" },
              { label: "快速开始", slug: "start" },
              { label: "安装", slug: "install" }
            ]
          },
          {
            title: "系统搭建者",
            text: "先建立 atom/object/projection/Prism 心智，再组合钱包、项目和生活成本场景。",
            links: [
              { label: "概念", slug: "concepts" },
              { label: "工作流", slug: "workflows" },
              { label: "Prism", slug: "prism" }
            ]
          },
          {
            title: "应用开发者",
            text: "先从 metadata-only package 开始，再进入 contract、preset 和 experimental registry。",
            links: [
              { label: "应用包", slug: "apps" },
              { label: "开发者", slug: "developers" },
              { label: "架构", slug: "architecture" }
            ]
          },
          {
            title: "维护者",
            text: "先看 RC 状态、artifact、warning 和 release gates，再判断是否适合安装或推广。",
            links: [
              { label: "Trust", slug: "trust" },
              { label: "版本证据", slug: "release" },
              { label: "路线图", slug: "roadmap" }
            ]
          }
        ]
      },
      {
        type: "links",
        title: "按任务进入",
        items: [
          { label: "我想安装和升级", slug: "install" },
          { label: "我想创建第一个视图", slug: "start" },
          { label: "我想理解 Prism", slug: "prism" },
          { label: "我想扩展应用包", slug: "developers" },
          { label: "我想排查问题", slug: "support" },
          { label: "我想看当前版本可信度", slug: "trust" }
        ]
      },
      {
        type: "document-list",
        title: "仓库文档源",
        items: [
          "`docs/user-guide.md`",
          "`docs/developer-guide.md`",
          "`docs/extension-api.md`",
          "`docs/script-trust-model.md`",
          "`docs/migration-guide.md`",
          "`docs/concepts/semantic-system.md`",
          "`examples/app-package/minimal/atom-app.json`",
          "`schemas/atom-app-package.schema.json`"
        ]
      }
    ]
  },
  {
    slug: "install",
    title: "安装与升级",
    description: `安装 atom ${currentPluginVersion}、确认版本、升级和回滚。`,
    heading: "安装与升级",
    lead: `当前官网展示的是 ${currentPluginVersion} release candidate。安装前请确认你接受 RC 状态和已登记 warning。`,
    sections: [
      {
        type: "download-card",
        title: "当前安装包",
        lead: "官网不刷新插件 runtime，也不复制新的 release zip；这里展示当前已签发 artifact 的可核对信息。"
      },
      {
        type: "steps",
        title: "手动安装",
        items: [
          { title: "获取安装包", text: `当前 artifact 是 \`${currentArtifact}\`，版本必须和官网、manifest、package 一致。` },
          { title: "解压到插件目录", text: "将 zip 内容放入 vault 的 `.obsidian/plugins/atom`。" },
          { title: "启用插件", text: "在 Obsidian 设置中启用 atom。" },
          { title: "确认版本", text: `检查插件信息、manifest 和 diagnostics，确认运行时为 ${currentPluginVersion}。` },
          { title: "保留回滚路径", text: "升级前备份旧插件目录和 vault，RC 线不等于 final。" }
        ]
      },
      {
        type: "evidence",
        title: "安装证据"
      },
      {
        type: "feature-grid",
        title: "安装前确认",
        items: [
          { title: "RC 状态", text: "当前是 release candidate，不应按 final 版本对外承诺。" },
          { title: "备份 vault", text: "安装或升级前备份 vault 和旧插件目录，保留回滚路径。" },
          { title: "只信任本地来源", text: "不要安装来源不明的 zip，也不要运行不可信 atom-script。" }
        ]
      }
    ]
  },
  {
    slug: "trust",
    title: "Trust 与版本边界",
    description: `atom ${currentPluginVersion} 的本地优先边界、脚本信任模型、release evidence、warning 和安装判断。`,
    heading: "Trust 与版本边界",
    lead: "官网必须讲清楚当前版本可靠在哪里，也讲清楚哪些能力不能被过度承诺。",
    sections: [
      {
        type: "trust-dashboard",
        title: "Trust Dashboard",
        lead: "这里把插件 runtime、官网源码、artifact、gates 和 warning 分开讲，避免把整个工作树含糊写成同一个 source = artifact。"
      },
      {
        type: "feature-grid",
        title: "Warning 意味着什么",
        lead: "warning 不是隐藏的失败，也不是可以忽略的绿灯。它是已登记边界，帮助你判断是否适合在自己的 vault 里安装 RC。",
        items: [
          { title: "Bundle warning", text: "包体积接近预算，不代表功能失败；它提示后续要继续控制依赖、截图资产和打包体积。" },
          { title: "Semantic boundary warning", text: "还有已登记的兼容债，不代表本次回归；当前策略是保留兼容层，避免第三方读取面被静默破坏。" },
          { title: "Website source ahead", text: "官网源码和文档可以继续优化，但不进入插件 zip，也不触发当前 runtime 重新打包。" },
          { title: "什么时候不安装", text: "如果你不能接受 RC 状态、不能备份 vault、或需要 final 级稳定承诺，就应等待后续 final 条件满足。" }
        ]
      },
      {
        type: "feature-grid",
        title: "产品边界",
        items: [
          { title: "当前是 RC", text: `官网展示 \`${currentPluginVersion}\`，不声称 final 已发布，也不隐去 warning。` },
          { title: "本地优先", text: "Markdown vault 是事实源，IndexedDB 是本地可重建缓存。" },
          { title: "脚本是 trusted-local", text: "atom-script 有防误用限制，但不是强安全沙箱，不运行不可信脚本。" },
          { title: "外部包 metadata-first", text: "外部 app package 先声明资源、模板、docs、preset 和语义，不默认执行外部脚本。" },
          { title: "Projection 有兼容期", text: "新代码应面向 owner-owned payload，legacy flattened mirror 只是迁移兼容。" },
          { title: "视图只读取", text: "视图、Prism 和 diagnostics 解释事实；真正的编辑应回到 Markdown。" }
        ]
      },
      {
        type: "evidence",
        title: currentGateSummary,
        lead: "这些门禁来自当前源码线和 release evidence，用来帮助判断是否适合安装。"
      },
      {
        type: "download-card",
        title: "artifact 核对",
        lead: "Trust 页面展示的是当前 release artifact 的核对信息，不代表 final 发布。"
      },
      {
        type: "steps",
        title: "回滚路径",
        items: [
          { title: "保留旧插件目录", text: "升级前备份 vault 和 `.obsidian/plugins/atom`，不要只保留 zip。" },
          { title: "停用当前插件", text: "在 Obsidian 设置里停用 atom，避免替换文件时仍有运行时实例。" },
          { title: "恢复旧目录", text: "用备份目录覆盖当前 `.obsidian/plugins/atom`，或删除当前目录后还原备份。" },
          { title: "重建本地索引", text: "重新启用后运行 rebuild index；IndexedDB 是可重建缓存，不要手工编辑。" },
          { title: "核对版本与证据", text: "确认 manifest、package、diagnostics 和 Trust 页面显示的版本一致。" }
        ]
      },
      {
        type: "document-list",
        title: "可信度来源",
        items: [
          "`reports/current-line-evidence-index-2026-05-26.zh.md`",
          "`reports/m23.1-real-vault-acceptance-2026-05-28.zh.md`",
          "`reports/plugin-ui-browser-smoke-2026-05-28.md`",
          `\`${currentPerformanceReport}\``,
          `\`${currentReleasePackageReport}\``
        ]
      }
    ]
  },
  {
    slug: "release",
    title: "版本证据",
    description: `atom ${currentPluginVersion} 的 release trust、门禁结果和已知 warning。`,
    heading: "版本证据",
    lead: "这是保留的版本证据入口；新的产品化可信度说明集中在 Trust 页面。",
    sections: [
      {
        type: "links",
        title: "推荐入口",
        items: [
          { label: "Trust 与版本边界", slug: "trust" },
          { label: "安装与升级", slug: "install" },
          { label: "支持和排查", slug: "support" }
        ]
      },
      {
        type: "evidence",
        title: currentGateSummary,
        lead: "来源：current-line evidence、M23 goal、release reports 和 smoke reports。"
      },
      {
        type: "document-list",
        title: "关键证据文件",
        items: [
          "`reports/current-line-evidence-index-2026-05-26.zh.md`",
          "`reports/m23.1-real-vault-acceptance-2026-05-28.zh.md`",
          "`reports/plugin-ui-browser-smoke-2026-05-28.md`",
          `\`${currentPerformanceReport}\``,
          "`../reports/plugin-ui-parity-screenshot-audit-2026-05-28.md`"
        ]
      }
    ]
  },
  {
    slug: "roadmap",
    title: "路线图",
    description: "atom 从 RC 到 final 的边界、非目标和后续路线。",
    heading: "路线图",
    lead: "当前线优先做产品可读性、真实 vault 证据和发布可信度，不继续把业务规则塞进 Core。",
    sections: [
      {
        type: "feature-grid",
        title: "近期路线",
        items: [
          { title: "M24 官网", text: "完成官网、文档入口、安装入口、release trust 和网站 QA。" },
          { title: "Final 条件", text: "需要稳定的安装路径、真实 vault 长周期证据、清晰迁移和已知 warning 口径。" },
          { title: "扩展生态", text: "继续完善 app package authoring、contract diagnostics 和 external package preflight。" },
          { title: "非目标", text: "不做云服务、不采集 vault、不将业务规则下沉到 Core。" }
        ]
      },
      {
        type: "steps",
        title: "Final 前条件",
        items: [
          { title: "安装路径稳定", text: "安装、升级、回滚和 artifact 核对路径必须足够清楚，并被 smoke 与 install simulation 反复验证。" },
          { title: "真实 vault 长周期证据", text: "需要继续积累钱包、项目、Prism、日期、对象身份和生活成本等真实使用证据。" },
          { title: "迁移说明清晰", text: "projection、payload、external package 和旧兼容面的迁移口径必须可读、可验证。" },
          { title: "Warning 口径收敛", text: "bundle budget 和 semantic boundary warning 要么解决，要么清楚说明为何仍可接受。" },
          { title: "不扩大 Core 业务语义", text: "final 前继续保持 app-owned 语义边界，不把钱包、项目、任务等规则塞回 Core。" }
        ]
      }
    ]
  },
  {
    slug: "developers",
    title: "开发者",
    description: "面向 app package、contract、script 和 diagnostics 的开发者入口。",
    heading: "开发者",
    lead: "开发者扩展应从 metadata-first app package 开始。只读读取面和元数据注册是公开主路径，底层 registry 仍按 experimental 对待。",
    sections: [
      {
        type: "steps",
        title: "推荐扩展阶梯",
        items: [
          { title: "读取数据", text: "优先使用 readonly consumers/store/query surfaces，不绕过 runtime 生命周期。" },
          { title: "声明 app package", text: "从 `examples/app-package/minimal/atom-app.json` 开始，声明 id、views、actions、docs 和 consumes。" },
          { title: "补 templates 和 presets", text: "把用户创建、记录、插入视图的入口做成 app-owned metadata。" },
          { title: "进入 contract", text: "需要业务语义时再声明 application contract、semanticDefinitions、projection fields 和 relations。" },
          { title: "谨慎使用 experimental registry", text: "custom atom/object/projection/view 注册仍应视为实验层，不作为官网默认路径。" }
        ]
      },
      {
        type: "feature-grid",
        title: "API 稳定层级",
        items: [
          { title: "Stable readonly", text: "查询 consumers、store、contracts 和 appPackages 的读取面，适合文档公开。" },
          { title: "Stable metadata", text: "`registerAppPackage` 和 app actions 是扩展生态的主路径。" },
          { title: "Experimental registry", text: "atom/object/contract/projection/view 注册能力强，但需要版本纪律和兼容说明。" },
          { title: "Script trust model", text: "atom-script 是 trusted-local，不是硬沙箱；不要运行不可信代码。" },
          { title: "Semantic boundary", text: "业务定义放 app contract，Core 只维护通用运行时能力。" },
          { title: "Package preflight", text: "JSON schema、safe paths 和 semantic conflict preflight 是外部包上线前的硬门槛。" }
        ]
      },
      {
        type: "code",
        title: "最小 app package",
        code: "{\n  \"id\": \"sample-dashboard\",\n  \"title\": \"Sample Dashboard\",\n  \"version\": \"0.1.0\",\n  \"atomRefs\": [\"event\"],\n  \"consumes\": [{ \"atomRef\": \"event\", \"relation\": \"any\" }],\n  \"views\": [\"sample-dashboard.overview\"],\n  \"docs\": [\"README.md\"]\n}"
      },
      {
        type: "document-list",
        title: "建议先读",
        items: [
          "`docs/developer-guide.md`",
          "`docs/extension-api.md`",
          "`schemas/atom-app-package.schema.json`",
          "`docs/script-trust-model.md`",
          "`examples/app-package/minimal/atom-app.json`",
          "`examples/app-package/minimal/README.md`"
        ]
      }
    ]
  },
  {
    slug: "support",
    title: "支持与排查",
    description: "atom 的 debug 模式、diagnostics、known warnings 和问题报告入口。",
    heading: "支持与排查",
    lead: "普通视图默认清爽；排查时再打开 debug、diagnostics 和 release evidence。",
    sections: [
      {
        type: "steps",
        title: "排查路径",
        items: [
          { title: "确认版本", text: "先确认 package、manifest、core version 和网页显示一致。" },
          { title: "看 current-line evidence", text: "判断当前源码线和 artifact 是否一致，哪些 gate 已通过。" },
          { title: "打开 debug", text: "在 profile 或 Prism 中查看画像解释、样本 trace 和对象身份诊断。" },
          { title: "区分 warning 和 fail", text: "bundle budget 与 semantic boundary 的已登记 warning 不等于本次回归。" },
          { title: "保留最小样例", text: "报告问题时附最小 Markdown、Prism 参数、当前版本和期望结果。" }
        ]
      }
    ]
  }
];
