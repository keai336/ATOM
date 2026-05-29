# atom 官方网站定位与内容策略报告

日期：2026-05-28
对象：`lifeos-plugin` / `atom@1.3.0-rc.13` 后续官网建设
依据：当前源码、文档、`website/` 静态站、`docs/goals/M24-official-website/*`、release evidence 和插件综合架构评估。

## 1. 当前官网状态

实施更新：M24.0 官网重制已在同日落地为 `site@0.2.0`。当前 `website/` 不再只是 M24.1 功能原型，而是包含 atom story、脱敏样例截图、Trust Dashboard、三条学习路径和 warning/rollback/final readiness 口径的静态官网。

当前 `website/` 具备静态站基础：

- 页面数量：`16`
- 截图资产：`6`，由 `npm run website:render-screenshots` 生成脱敏样例 UI 图
- `npm run website:check` 通过
- `reports/website-official-smoke-2026-05-28.md`：`122/122 pass`
- 页面覆盖：home、story、start、concepts、architecture、features、workflows、prism、apps、docs、install、trust、release、roadmap、developers、support

这说明官网工程骨架可用，构建和 smoke 门禁也可用。

本报告原始策略判断指出 M24.1 功能原型的不足包括：

- atom 主题和品牌记忆点不够强
- 首页更像功能清单，不像产品故事
- 架构页偏工程解释，普通用户理解成本高
- 缺少“一条记录如何变成多个视图”的完整动态案例
- evidence 呈现偏报告，不够产品化
- 缺少清晰学习路径：新用户、高级用户、开发者、维护者

M24.0 实施已按这些方向重组内容；后续维护不应退回单纯功能清单式首页。

## 2. 官网核心定位

推荐官网一句话定位：

> atom 是一个本地优先的 Obsidian 语义运行时，把 Markdown 里的事实变成可重建索引、可解释关系和可组合视图。

更面向普通用户的版本：

> 继续用 Markdown 写生活，atom 负责把账单、事件、人物、项目、标签和链接组织成视图。

更面向开发者的版本：

> A local-first semantic runtime for Markdown systems: rebuildable index, app-owned contracts, projection payloads, Prism lenses, and metadata-first app packages.

官网的任务不是把所有源码概念一次讲完，而是回答四个问题：

1. 这是什么？
2. 为什么 Markdown 用户需要它？
3. 它如何保证本地、透明、可重建？
4. 用户和开发者怎样开始？

## 3. 目标受众与信息层级

### 3.1 普通 Obsidian 用户

关心：

- 我是否还能继续写 Markdown？
- 数据会不会被锁进数据库？
- 能看到哪些视图？
- 安装和上手有多难？

官网要给他们：

- 一条记录到多个视图的直观故事
- 安装、Quickstart、模板示例
- 钱包、项目、人物、任务、事件等真实截图
- 本地优先和可重建索引说明

### 3.2 高级用户/系统搭建者

关心：

- 如何组织对象页、标签、链接和协议行？
- Prism 怎么替代手写查询？
- 如何调试解析和对象身份冲突？
- 如何维护长期 vault？

官网要给他们：

- concepts：atom/object/bond/prism/projection/contract
- workflows：财务、项目、人物、活动、生活成本
- troubleshooting：解析错误、对象冲突、projection rebuild
- Prism recipes

### 3.3 开发者

关心：

- API 稳定级别是什么？
- 如何写 app package？
- 如何声明 contracts、semanticDefinitions、projection fields？
- 外部包能做什么，不能做什么？

官网要给他们：

- developer guide
- app package schema
- minimal example
- extension API stability table
- trust model and compatibility policy

### 3.4 维护者/评估者

关心：

- 当前是不是 release candidate？
- 测试和验收证据在哪里？
- bundle/performance/release gate 是否通过？
- 安全和隐私边界是什么？

官网要给他们：

- trust/release 页面
- evidence dashboard
- version discipline
- local-only and trusted-script boundary

## 4. 核心卖点

官网应反复强调这些卖点：

1. Markdown 仍是事实源
   用户的笔记、账单、事件和对象页仍然是普通 Markdown。IndexedDB 只是可重建缓存。

2. 本地优先
   数据留在 Obsidian vault 和本地浏览器/Obsidian 存储中，不依赖云端服务。

3. 可重建索引
   索引损坏、schema 变化、parser 变化、contract 变化时，可以重建，而不是丢失事实。

4. App-owned semantics
   业务语义由 app/contract 拥有，core 不把钱包、项目、人物等业务规则硬塞进每个层级。

5. Prism 语义透镜
   用户可以用标签、链接、对象范围、日期和数值条件生成列表、时间线、热力图、排行和图表。

6. 可解释诊断
   object identity、protocol token、projection source、Prism trace 和 profile explanation 可以解释为什么一条记录被纳入视图。

7. 内置应用集合
   wallet、finance、living-cost、person、project、task、events 已经形成可用基线。

8. 可扩展生态
   app package 可以声明资源、视图、模板、docs、contracts、semantic definitions 和 Prism presets。

## 5. 必须讲清楚的边界

官网不能模糊这些边界：

- 当前版本是 `1.3.0-rc.13` release candidate，不是 final。
- `atom-script` 是 trusted-local，不是安全沙箱。
- 外部 app package 当前以 metadata-first 为主，声明脚本不等于默认执行脚本。
- IndexedDB 是缓存，不是事实源。
- 插件不替代 Obsidian 同步、备份或权限管理。
- Prism V1 的 link scope 是 direct-link 语义，不是任意业务图遍历。
- Projection flattened legacy payload 是兼容面，新开发应面向 owner-owned payload。

这些边界不是削弱产品，而是建立信任。

## 6. 推荐站点结构

建议把 M24.0 中的目标结构作为正式官网信息架构，当前 `features/docs/release` 等页面可以迁移或合并：

| 页面 | 目标 |
| --- | --- |
| `/` | 产品首页：一句话定位、核心故事、主要视图、开始入口、trust 摘要 |
| `/story` | 一条 Markdown 记录如何变成 atoms、bonds、views |
| `/start` | 安装、最小 vault、第一条账单/事件、第一张视图 |
| `/concepts` | atom、object、bond、projection、contract、Prism 的人话解释 |
| `/architecture` | 面向评估者的架构图，避免过多源码细节 |
| `/prism` | Prism Builder、语法、recipes、trace、可视化 |
| `/workflows` | 钱包、项目、人物、任务、生活成本、事件工作流 |
| `/apps` | 内置 app 与 app package 生态 |
| `/install` | 安装 zip、升级、回滚、移动端注意事项 |
| `/trust` | 本地优先、缓存可重建、script 边界、release evidence |
| `/developers` | extension API、app package schema、minimal example |
| `/roadmap` | RC 状态、已完成、下一阶段、不承诺项 |
| `/support` | FAQ、故障排查、反馈方式 |

当前 `/release` 的内容可以合并进 `/trust`，当前 `/features` 可以拆到 `/story`、`/workflows`、`/prism`。

## 7. 首页叙事

首页第一屏应避免堆砌工程术语，建议结构：

1. H1：`atom`
2. Subcopy：`把 Markdown 里的生活事实变成本地可重建的语义视图。`
3. 主视觉：真实或生成的 atom/bond 互动场景，叠加真实产品截图，不要只用抽象渐变。
4. 三个入口：
   - Start with a vault
   - See the story
   - Build an app package
5. 首屏底部露出下一段：一条记录正在被解析为 atom。

建议首页核心案例使用可被当前 parser 解析、且已脱敏的 bill 物理结构：

```markdown
- [[样例钱包]] [[样例项目]] 示例支出 #记账 #样例分类
  - -120
  - BILL:2026-05-20
```

然后展示：

- 第一子项 `-120` 被识别为金额
- 第二子项 `BILL:2026-05-20` 被识别为账单日期协议
- `[[样例钱包]]` 成为钱包对象
- `[[样例项目]]` 成为项目/对象链接
- `#记账` 和 `BILL:` 成为账单协议信号
- `#样例分类` 成为 tag facet
- 同一条记录进入 wallet ledger、project profile、Prism heatmap/debug trace

## 8. 关键动画/交互故事板

推荐官网主动画为“一条项目支出如何变成三个视图”。

| 步骤 | 画面 | 信息点 |
| --- | --- | --- |
| 1 | 用户写下一条父项和两个子项组成的 Markdown bill | Markdown 仍是事实源 |
| 2 | 金额子项、`BILL:` 日期、链接、标签被高亮 | Parser 提取事实 |
| 3 | 记录收缩成一个 atom 节点 | atom 是可索引事实单元 |
| 4 | 钱包、项目、标签变成 bond | links/tags/object identity 建立关系 |
| 5 | 左侧出现 wallet ledger | 钱包视角看到付款 |
| 6 | 右侧出现 project profile | 项目视角也能看到同一条记录 |
| 7 | 下方出现 Prism heatmap/rank | Prism 透镜组合视图 |
| 8 | 打开 trace 面板 | 为什么纳入视图可以解释 |

实现建议：

- 使用轻量 HTML/CSS/JS 或 Canvas，不要把重型动画库塞进插件 runtime。
- 官网动画和插件 runtime 严格分离。
- 动画内容必须和真实 parser/Prism 行为一致，避免营销动画制造错误心智。
- 官网示例不得使用无法解析的单行写法，也不得使用真实机构、真实客户或真实项目名。

## 9. 内容模块建议

### 9.1 Concepts

概念页不应照搬源码术语，建议这样讲：

- Atom：一条可被索引的事实，比如账单或事件。
- Object：稳定实体页，比如钱包、人物、项目、任务。
- Bond：由链接、标签、日期、source、role 形成的关系。
- Projection：从事实缓存出的摘要，不是事实源。
- Contract：app 对事实的解释规则。
- Prism：从事实关系中观察视图的透镜。

每个概念都应包含：

- 一句定义
- 一个 Markdown 例子
- 一个视图结果
- 一个常见误解

### 9.2 Workflows

推荐首批 workflow：

- 个人账本：钱包对象、账单模板、ledger、月度趋势
- 装修/项目成本：项目对象、共享账单、project profile
- 人物关系：人物对象、事件记录、timeline
- 任务追踪：任务对象、状态、活动记录
- 生活成本：去重、类别、周期统计
- 事件回顾：calendar/heatmap/activity

每个 workflow 应包含：

- 推荐文件结构
- 3-5 条 Markdown 示例
- 视图截图
- Prism preset
- 常见诊断

### 9.3 Prism

Prism 页面应把 Builder 放在中心，而不是先讲 DSL：

- 先展示 Builder 选择范围、标签、链接、条件、视觉类型。
- 再展示对应 Prism block。
- 最后展示 trace 如何解释结果。

必须明确：

- `linked-to-supertag` 是直接链接对象范围，不是业务排除规则。
- tag/link include/exclude 是 facet 条件。
- date equality 使用 calendar-day semantics。
- evidence trace 是解释工具，不是持久事实。

### 9.4 Developers

开发者页建议使用阶梯式路径：

1. 读取数据：readonly API
2. 声明 metadata-only app package
3. 增加 templates/actions/docs/resources
4. 增加 contracts/semanticDefinitions
5. 增加 Prism presets
6. 进入 experimental registry：custom atom/object/projection/view

示例必须从 `examples/app-package/minimal/atom-app.json` 开始，不要一上来展示完整 app。

### 9.5 Trust

Trust 页面应该产品化呈现证据：

- 当前版本：`1.3.0-rc.13`
- release package：`13/13 pass`
- bundle budget：`2/3 pass, 1 warn`
- performance budget：`5/5 pass`
- real vault acceptance：`9/9 pass`
- UI browser smoke：`9/9 pass`
- website smoke：`122/122 pass`

并解释：

- 数据在哪里
- 哪些是缓存
- 如何重建
- script 信任边界
- 外部 app package 当前不会默认执行脚本
- RC 状态意味着什么

## 10. 视觉与品牌方向

推荐视觉关键词：

- atom
- bond
- molecule
- lens
- local vault
- trace
- rebuild

避免：

- 纯渐变背景
- 抽象无意义科技图
- 只有代码没有产品截图
- 大量深色发光卡片
- 把报告表格直接搬上首页

设计建议：

- 首屏展示品牌名 `atom`，不是小导航里的文字。
- 页面要有真实插件截图，尤其是 wallet、Prism Builder、Prism heatmap、diagnostics。
- 架构图用简单层级图，避免一屏塞满源码模块。
- 颜色不应只靠单一蓝紫渐变；可以用中性色、局部高亮、标签色、链接色、金额色形成语义色彩。
- 移动端必须避免横向溢出，当前 smoke 已覆盖这一点，后续应继续保持。

## 11. 文档治理建议

当前文档数量很多，历史报告也很多。官网不应直接暴露全部维护文档，否则用户会迷失。

建议分层：

| 层级 | 面向谁 | 内容 |
| --- | --- | --- |
| Website docs | 用户 | 安装、概念、工作流、Prism、FAQ |
| Developer docs | 开发者 | API、app package、schema、examples、compatibility |
| Maintainer docs | 维护者 | goals、reports、release evidence、internal audits |
| Source comments/tests | 贡献者 | 行为细节和回归约束 |

需要优先修复的漂移：

- `docs/user-guide.md` 的版本线
- `docs/query-dsl-spec.md` 的 operator 与 projection payload 说明
- README/commands 的当前命令清单
- `docs/app-development-manual.md` 中旧测试数量和旧品牌表述

## 12. 官网实现与质量门禁

推荐继续沿用现有 static site pipeline：

- `website/src/site-content.mjs` 作为结构化内容源
- `website/scripts/build.mjs` 生成静态 dist
- `website/scripts/check.mjs` 做版本、页面、截图、asset budget、RC 声明检查
- `website/scripts/smoke.mjs` 做桌面/移动 smoke

新增门禁建议：

- 首页故事案例必须包含 Markdown record、atom、wallet view、project view、Prism view、trace 六个元素。
- 官网不得声称 final 已发布。
- 官网不得把 `atom-script` 写成 sandbox。
- 官网不得把 IndexedDB 写成事实源。
- 官网截图必须有 alt/title/caption。
- 官网页面必须无 horizontal overflow。
- Trust 页面必须引用当前 evidence index 和当前版本。

## 13. 从当前站到正式站的迁移路线

### Phase A：内容清理

- 确定正式页面结构。
- 合并 `/features` 到 `/story`、`/workflows`、`/prism`。
- 合并 `/release` 到 `/trust`。
- 修正文档漂移。

### Phase B：首页与故事

- 重写首页首屏。
- 实现“一条记录 -> 三个视图”的核心动画。
- 补真实截图和解释。

### Phase C：学习路径

- 新用户路径：install -> first record -> first view。
- 高级用户路径：concepts -> workflows -> Prism。
- 开发者路径：minimal package -> schema -> contracts -> presets。

### Phase D：Trust 与 Release

- 把 release evidence 产品化成 dashboard。
- 解释 RC 状态和版本纪律。
- 加入 privacy、cache、script、external package 边界。

### Phase E：视觉与可访问性

- 统一 atom/bond/lens 视觉语言。
- 做桌面、平板、移动 smoke。
- 检查截图大小和页面加载。

### Phase F：最终验收

- `npm run website:check`
- `npm run website:smoke`
- 链接检查
- 文案边界检查
- 截图更新
- 与插件版本/evidence index 对齐

## 14. 推荐官网文案基调

应该使用：

- 清楚
- 克制
- 可验证
- 以真实工作流为主
- 少说“智能”，多说“可解释”
- 少说“数据库”，多说“可重建索引”
- 少说“自动化一切”，多说“Markdown 仍然属于你”

不建议使用：

- 夸张的 AI 或 productivity claim
- final release 暗示
- 安全沙箱暗示
- 过度平台化黑话
- 未经 evidence 支撑的性能承诺

## 15. 最终建议

官网最重要的任务，是把当前源码里的优秀架构转译成用户能理解的产品心智：

> 你继续写 Markdown。atom 在本地把事实拆成 atoms，用链接和标签形成 bonds，再通过 Prism 和 app views 让这些事实可见、可查、可解释。

这条叙事与当前源码真实能力一致，也能自然引出插件的核心卖点：本地优先、可重建、可解释、可扩展。后续官网只要围绕这条线展开，就能避免沦为功能列表或内部架构手册。
