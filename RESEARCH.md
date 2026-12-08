# Thordata Zapier 集成调研与建议方案

> Historical research. The current implementation contract is [DEVELOPMENT.md](zapier/DEVELOPMENT.md), including the two-package requirement, English-only application code, and the verified Bright Data listing reference.

调研日期：2026-11-20。目标：覆盖 SERP 与 Web Scraper 两个套餐，先私有测试，再申请公开上架。

状态：调研稿，尚未进入实现；本轮没有创建 Zapier 应用、提交审核或调用收费搜索／抓取接口。

## 1. 建议结论

建议建设 **一个 Thordata Zapier App，使用 Zapier Platform CLI + TypeScript + Node.js 22**。源码放在当前 `zapier` 目录，复用现有 SDK 的接口契约、参数转换、结果解析与测试样本，HTTP 请求改用 Zapier 的 `z.request`。

实施分两步：先用现有接口完成 SERP 和数据任务“提交／查状态／取结果”的私测闭环；公开版优先补齐后端任务回调，让用户在同一个 Zap 中发起任务、等待完成、继续处理结果。

必须先解决三个事实上的约束：

1. **公开产品形态不能直接照搬 n8n 的 7 个站点专用操作。** Zapier 当前规则不允许独立 Action 明确命名或针对特定第三方网站，也限制用户可见的 scraping 文案。通用任务入口是候选设计，其实际功能、目录选项和文案仍须向 Zapier 核实，不能认为换名就能通过。[发布要求 §1.7](https://docs.zapier.com/integrations/publish/integration-publishing-requirements#17-apps-that-pull-or-crawl-data)
2. **普通 Action 总执行时间只有 30 秒。** 现有 SDK 的 300 秒抓取等待不能搬进 Zapier；SERP 的慢请求同样受限。[运行限制](https://docs.zapier.com/integrations/build/operating-constraints)
3. **不能透传现有任务结果接口。** 本地后端代码显示任务列表包含 `api_key`，JSON 下载 URL 也携带密钥，必须采用字段白名单和安全文件输出。

## 2. 已确认的现状

### 2.1 本地项目参考

| 来源 | 可借鉴部分 | 需要调整的部分 |
|---|---|---|
| n8n | 动态 SERP schema、字段默认值与校验、7 个抓取操作、完整任务生命周期、错误与下载地址检查 | n8n 凭证／节点 API、最长数分钟的等待逻辑、站点专用操作名称 |
| JavaScript SDK | 请求参数、业务错误码、JSON 结果解析、固定接口定义 | 使用原生 `fetch`，平台归因固定为 javascript，Web Scraper 会循环等待 |
| Dify | 按 schema 生成字段、精简输出、7 个抓取操作的样本与测试 | 按站点拆分工具不适合直接作为公开 Zapier Action；连接验证目前会执行搜索 |
| MCP | SERP 历史与统计只读接口、凭证边界、抓取错误处理 | MCP 工具协议和长时间等待；不能只凭“统一 Token”的注释判断全部接口兼容 |
| 后端 | 任务状态／列表／下载、公共 schema、已有 Webhook 投递基础 | 未确认逐任务 callback 参数；任务分页排序与敏感字段不适合直接用作完成触发器 |

`zapier`、`make` 目录调研时均为空。`acen-sdk-package` 是独立 Git 仓库，调研前工作区干净。

### 2.2 生产公开接口只读检查

| 接口 | 本轮观察 |
|---|---|
| `GET https://api.thordata.com/serp/playground/schema?lang=en` | 可访问；返回 34 个 engine 定义 |
| `GET https://api.thordata.com/web-scraper/schema/operations` | 可访问；返回 104 个 operation，不等于现有插件支持 104 个 |
| `GET https://api.thordata.com/web-scraper/sdk/operations` | 返回 HTTP 404；本地路由和实现已存在，生产发布状态尚未确认 |

这些计数是本次读取结果。没有使用用户密钥，没有验证收费请求成功率、延迟或实际套餐权限。本地后端实现与生产部署可能存在差异。

### 2.3 接口契约

| 能力 | 接口 | 鉴权与返回 |
|---|---|---|
| SERP 查询 | `POST https://scraperapi.thordata.com/request` | Bearer；表单参数；需兼容 HTTP 成功但业务失败 |
| SERP 凭证只读验证候选 | `GET https://api.thordata.com/mcp/serp/history?page=1&page_size=1` | Bearer；本地代码支持通用 API Key 与 SERP Token；成功业务码为 0 |
| Web 参数 schema | `GET https://api.thordata.com/web-scraper/schema/parameters?spider_id=...` | 无鉴权；参数类型、必填项、枚举 |
| 创建数据任务 | `POST https://scraperapi.thordata.com/builder` | Bearer；`spider_name`、`spider_id`、`spider_parameters` 等；成功业务码 200，返回 `task_id` |
| 查询状态 | `POST https://api.thordata.com/api/web-scraper-api/tasks-status` | `sign` 请求头；表单 `tasks_ids`；Running／Ready／Failed |
| 查询任务列表 | `POST https://api.thordata.com/api/web-scraper-api/tasks-list` | `sign`；`page`、`size`；成功业务码 200 |
| 查询结果地址 | `POST https://api.thordata.com/api/web-scraper-api/tasks-download` | `sign`；`tasks_id`、`type=json`；返回含凭证的下载地址 |

业务成功码按接口分别判断，不能全局假定 `code=0` 或 `code=200`。匿名 schema 请求不携带用户凭证。

## 3. 三种实现方式

| 方案 | 优点 | 代价与边界 | 建议 |
|---|---|---|---|
| A. CLI 直连现有 API，提交／状态／结果分开 | 主要改集成包，可尽快验证两个套餐 | 用户需要等待后再取结果；无法承诺一条 Action 自动等到完成；慢 SERP 仍受 30 秒限制 | 用于第一阶段私测 |
| B. CLI + 后端逐任务异步回调 | 一条 Zap 可自然等待任务并继续；能覆盖长任务与慢查询 | 需后端持久化回调、重试、幂等、结果摘要／文件接口 | **推荐公开版目标** |
| C. 用 Platform UI 或通用 HTTP 工具配置 | 最快验证单个请求 | 动态 schema、错误处理、回归测试与版本维护不方便；Platform UI 当前不支持 `performResume` | 仅作接口验证，不作正式交付 |

Zapier 包的交付物是可部署的 Platform 集成源码和构建包；发布流程是 register／push／测试／提交应用审核，不是仅 `npm publish`。CLI 便于把它与其他 SDK 一起做代码审查和 CI。[CLI 概览](https://docs.zapier.com/integrations/build-cli/overview)

## 4. 建议的功能范围

### 4.1 私测版：4 个 Action

以下是候选英文名称，所有公开可见文案在上架前按审核反馈定稿。

| Action | 用户操作 | 输出 |
|---|---|---|
| Run Search | 选择引擎，输入查询与参数 | 一次查询的元数据、可映射的结果列表、原始 JSON |
| Start Data Task | 选择受支持的数据操作，填写 schema 表单 | `task_id`、`status=submitted`、操作标识 |
| Get Task Status | 传入已有 `task_id` | `task_id`、当前状态；不创建任务 |
| Get Task Results | 传入已完成任务，读取结果 | 状态、记录数、有限结果预览、完整结果文件 |

SERP 采用一个通用入口，不生成 34 个独立 Action。通过引擎选择器与动态字段覆盖已审核的能力，避免发布时逐个 Action 维护、采样和测试。实际开放的 engine 集合必须通过延迟、输入与输出验证；schema 有定义不代表可以直接承诺全部上线。

Web 数据操作先以现有 7 项作为内部验证基线：公司信息、职位详情、视频关键词、视频列表、个人资料两类、商品分类。它们对应的站点与 spider ID 保留在内部契约和测试中。**是否能在通用 Action 内向用户提供这些选项，需要明确提交实际功能供 Zapier 确认；不能通过隐藏名称绕过规则。**

若审核要求真实的“用户自建任务”模式，则先在 Thordata 增加保存任务配置、列出用户任务、按任务配置运行的 API，再让 Zapier 选择用户任务。当前不能假定这些接口已经具备。私有状态也不是规避禁止类集成规则的方式。

私测工作流示例：Schedule → Run Search → Google Sheets；Start Data Task → Delay → Get Task Status → 已完成时 Get Task Results。固定 Delay 只适合验证，不能当作可靠完成保证；未完成时必须显示 pending，不返回伪造的空成功结果。

### 4.2 公开版增强

增加 **Run Data Task**：提交后 Zap 显示等待，任务完成后继续输出。保留提交与恢复接口，方便高级流程及按任务 ID 取回结果。

第一版不提供“New Task Completed”触发器。现有任务列表按创建时间排序，长任务晚完成可能落到旧分页，简单拉最新一页再在客户端按完成时间排序会漏任务。后续需要按完成事件排序的增量接口，或可靠的订阅／取消订阅 API，再建设 polling／REST Hook trigger。

套餐范围仅 SERP 与 Web Scraper，不把 Dataset 购买、订阅、云端交付、代理套餐或媒体大文件下载一起引入首版。

## 5. 认证设计

一个 App 使用一套 Custom Auth，暂按两个可选秘密字段设计，至少填写一个：

- `serp_api_key`：SERP Token／Key。
- `web_data_api_token`：现有 Web Scraper 使用的通用 API Token。
- `connection_name`：非敏感连接名称，用于区分账号；后端提供账户标识后优先使用真实账户名称。

用户只购买一个套餐时，无需填写另一项。SERP 优先使用明确填写的 SERP Key；仅填通用 Token 时，可在兼容性验证通过后用于 SERP。Web Scraper 必须使用通过其接口鉴权的通用 Token，不能自动拿 SERP 专用 Token 代替。

连接验证不执行收费搜索或抓取：SERP 候选使用 `/mcp/serp/history?page=1&page_size=1`；Web 候选使用 `/tasks-list` 的最小页。读取响应后仅返回非敏感验证结果，不把历史记录或列表原文带到连接标签。每个已填写的凭证都独立验证，不能用一个有效凭证掩盖另一个无效凭证。

这是基于本地实现的方案，需在私测验证生产接口、失效 Token、空账号、零余额账号和套餐权限。若现有只读接口不适合稳定认证，新增不计费的账户／能力验证接口。连接成功仅证明凭证有效，余额不足应由 Action 单独提示。

所有秘密保存在 `bundle.authData`，不得放进 Action 参数、样本、输出或标签。尚无依据要求新增 OAuth；若未来有统一身份／授权能力，可另行评估。

## 6. 异步任务与后端最小补齐

公开版推荐流程：

1. Action 调用 `z.generateCallbackUrl()`。
2. 向 Thordata 提交任务与回调信息，在 30 秒内拿到任务 ID 并结束本次 `perform`。
3. Thordata 后台运行任务，并持久化任务与回调关联。
4. 完成或失败后 POST 少量元数据给 Zapier，不发送整个结果文件。
5. `performResume` 校验任务关联，调用已鉴权的结果摘要接口，输出小结果及文件引用。

`perform` 和恢复逻辑各自都应控制在平台执行预算内；采用约 20–25 秒内部预算留出解析与框架开销。Zapier 当前允许最长 30 天回调，但本产品应采用更短、明确的任务期限，不能让丢失回调无限等待。[Callback API](https://docs.zapier.com/integrations/build-cli/core#zgeneratecallbackurl)

本地已有账户／产品级 Webhook 投递，未发现 `/builder` 的逐任务 callback 参数。不能把现有配置覆盖成每次 Zap 的临时 URL，也不能把手工粘贴 Webhook 地址作为公开版自动集成。

后端所需能力（是拟议契约，不是声称已有这些端点）：

| 能力 | 最小要求 |
|---|---|
| 任务级 callback 绑定 | 绑定账号、task_id、callback URL、关联随机值及期限；原子保存，处理“任务先完成、绑定后到达”竞态 |
| 可靠通知 | 完成和失败都通知；持久化投递状态、退避重试、重复通知保护、回调 URL 允许范围及过期清理 |
| 幂等提交 | 同一执行的稳定请求标识重复到达返回同一 task_id；明确 Zap 重放时的标识来源和有效期，不能每次重试重新生成 UUID |
| 结果摘要与文件 | 返回计数和有限预览；完整内容通过有范围、有限时效的文件授权读取，不暴露长期 API Key |
| 明确任务状态 | 不存在／无权访问与正在运行必须可区分；现有状态函数对未找到的 ID 默认返回 Running，需要补齐 |
| 可选异步 SERP | 对无法稳定在 30 秒内完成的引擎提供任务化查询；不能仅在 Zapier 包内延长超时 |

提交请求出现不确定网络结果时，不能直接重新创建收费任务。只有只读查询和明确未执行的限流响应可安全重试；平台重放也必须考虑重复扣费。没有服务端幂等支持前，保留 `submission_unknown` 和 task_id 恢复路径，并明确不具备“绝不重复提交”的保证。

## 7. 字段、结果与文件

### Schema

- 借鉴 n8n 的 visible/default/required/enum 转换及 Extra Parameters 保护逻辑。
- 引擎／操作选择后加载对应表单；当前 CLI 支持动态 choices 函数，也可使用隐藏的列表 Trigger。[动态下拉](https://docs.zapier.com/integrations/build-cli/dynamic-dropdowns)
- 额外参数使用 JSON 输入；不能覆盖鉴权、固定 URL、来源标识和受保护的输出模式。
- 使用版本化快照保证发布稳定，编辑器可短超时刷新。只在短暂服务故障时回退；明确删除、禁用或不兼容定义不能静默恢复。
- 运行时是无状态环境，内存缓存仅为优化，不是任务状态库。
- `/web-scraper/sdk/operations` 上线前以审核过的有限集合为准；上线后可接入后台支持清单，但不能自动开放全部公共目录。

### 输出

- 使用稳定顶层字段：`task_id`、`status`、`record_count`、`error_record_count`、`records`、`truncated`、`result_file`。
- 常用记录提供有类型的可映射字段；异构／嵌套字段保留 JSON，不能只扔给用户一大段字符串。
- 建议默认最多 100 条预览，并同时设字节上限；完整文件通过 `result_file` 提供。该数值是产品建议，不是平台强制限制。无结果、部分错误、全部错误需明确区分。
- `record_count` 表示全部记录数，`returned_count` 表示本次输出数；无法确定全量记录数时不伪造。
- Run Search 定位为一次查询执行，使用 Create Action 返回结果对象和列表；若另做 Find 类 Search Action，则遵守搜索返回数组规则，不把全部命中打包成一个“伪命中”。[响应类型](https://docs.zapier.com/integrations/build/response-types)

### 大结果与密钥

Zapier 当前 HTTP 响应上限为 20 MB，不能先完整下载超大 JSON 再截断。大文件需要服务端摘要／分页或文件通道。`z.dehydrateFile` 延迟下载，`z.stashFile` 生成 Zapier 文件引用，但不会消除下载时间与文件大小限制。[文件处理](https://docs.zapier.com/integrations/build-cli/hydration)

文件 hydrator 仅携带 task_id 等非敏感标识，执行时从 authData 取凭证。旧式含 API Key 的 URL 必须留在内部，验证固定域名、路径和 task_id，不允许跨域重定向；同时验证 Zapier HTTP 日志的脱敏效果。公开版优先改成不含长期密钥的文件授权。

## 8. 包结构与复用边界

建议直接以 `zapier` 作为集成项目根目录，后续结构如下；本轮只创建本调研文档：

```text
zapier/
  RESEARCH.md
  package.json
  tsconfig.json
  src/
    index.ts
    authentication.ts
    creates/                 # 查询、任务提交、状态、结果、异步恢复
    lib/                     # z.request、业务错误、schema、参数、结果转换
    hydrators.ts
    schemas/                 # 版本化快照
  test/                      # 认证、请求契约、错误、回调、文件、schema
  scripts/                   # 刷新快照与发布前检查
  README.md
  PRIVACY.md
  CHANGELOG.md
```

不直接依赖 n8n、Dify 或 MCP 运行时，也不直接调用 JS SDK 的长轮询方法。迁移纯函数与 fixture 时保留来源、许可证并补适配测试，不为本任务重构其他 SDK。

SERP 请求建议沿用 `platform=zapier`、`api-source=sdk` 的请求头约定；Web Scraper 表单沿用 `api_source=sdk`、`source_platform=zapier`。后者是现有插件约定，本轮未确认生产服务会完整记录它，需私测核实统计链路。

按官方当前文档使用 Node.js 22；CLI v19 起命令为 `zapier-platform`。开发时锁定经验证的 CLI/core 版本和 lockfile，不把文档中出现的主版本号当成“已核实最新 npm 版本”。

## 9. 实施顺序与验收

| 阶段 | 工作 | 完成标准 |
|---|---|---|
| P0：确定公开范围 | 核实 §1.7 对实际功能、下拉目录与文案的适用；核实账号密钥和生产 schema | 明确允许公开的能力和所需后端接口；本轮不代发咨询 |
| P1：私有可用版 | CLI 基础、Custom Auth、4 个 Action、有限 schema、输出转换 | SERP 和任务提交／恢复真实闭环；秘密不出现在输出／日志；未完成任务状态准确 |
| P2：可靠异步版 | callback、幂等、文件摘要、失败通知；按需要覆盖慢 SERP | 超过 30 秒任务能恢复；回调重复／丢失／乱序有明确行为；重放不重复创建任务 |
| P3：上架准备 | 真实用户测试、英文文案、品牌素材、隐私与帮助文档、版本验证 | 通过平台检查并具备提交条件；审核由 Zapier 决定 |

若 1 名前端／集成开发与后端开发能及时配合，初步估计 P1 约 3–5 个开发日，P2 加固与联调约 4–7 个开发日；这是工作量估计，不是上线承诺，不含审核等待和可能新增的“用户任务配置”产品功能。

关键测试覆盖：

- 只填 SERP／只填通用 Token／同时填写；无效、过期、零余额、无套餐权限。
- 各接口 HTTP 状态与业务码；未知任务、跨账号任务、空结果、部分错误、全部错误。
- 动态字段缺失、特殊字符、枚举和旧 schema；公共目录新增项不会未经验证自动开放。
- 30 秒预算、慢 SERP、提交结果不确定、重复提交、恢复与重复 callback。
- 大结果字节限制、文件延迟下载、链接过期、重定向和密钥脱敏。
- samples 与真实 outputFields 一致；多个结果能映射到下游应用。

工程检查拟为类型检查、针对性单元测试、`zapier-platform validate`、`zapier-platform build`，之后再 push 私有版本，在 Zap 编辑器和真实开启的 Zap 中验证。当前没有实现代码，因此本轮没有执行这些测试。

## 10. 公开发布路径

按当前官方流程：创建集成 → push 私有版本 → 邀请测试 → 补齐发布资料与检查 → Submit for Review → 审核通过进入 App Directory Beta。

自动检查要求至少 3 名用户各有开启且近期成功执行的 Zap；每个可见 Trigger／Search／Action 都要有成功的 live Zap。单元测试或编辑器“Test”成功不能替代这些证据。[S001/S002](https://docs.zapier.com/integrations/publish/integration-checks-reference#s001---3-users-with-a-live-zap)

还需准备英文 UI、品牌 Logo、官网／帮助文档、隐私说明、可用的测试账号和有官方归属的维护者。官方流程说明公开 Beta 通常为 90 天，并存在提前退出条件；发布集成本身没有平台发布费，用户自行承担 Zapier 套餐与 Thordata API 用量。[公开发布流程](https://docs.zapier.com/integrations/publish/public-integration)

## 11. 核心代码依据

- [n8n 接入说明](n8n/n8n-nodes-thordata/README.md)：凭证差异、操作范围、任务等待和结果语义。
- [n8n Web 生命周期](n8n/n8n-nodes-thordata/nodes/Thordata/web-scraper-execute.ts)：提交、状态、下载与不确定提交处理。
- [n8n 参数处理](n8n/n8n-nodes-thordata/nodes/Thordata/request.ts)：SERP schema 字段与受保护参数。
- [JavaScript SDK](sdk/thordata-javascript/src/index.js)：原生 fetch、归因与默认超时。
- [Dify 凭证验证](dify/thordata-serp-plugin/provider/thordata_serp.py)：现有验证会调用搜索。
- [MCP 凭证边界](api/acen-web-homepage-api/controller/mcpAuth.go)：通用 Key／SERP Token 分别解析。
- [SERP 历史与统计](api/acen-web-homepage-api/controller/mcpSerp.go)：无需发起搜索的验证候选。
- [任务状态／列表／下载](api/acen-web-homepage-api/controller/OpenApiV2.go:3014)：当前状态行为与下载链接构造。
- [任务列表模型](api/acen-web-homepage-api/models/WebScraperTaskResult.go:757)：api_key 字段和 created_time 排序。
- [已有 Webhook 投递](api/acen-web-homepage-api/controller/webScraperWebhook.go:558)：可复用基础，不等于已具备逐任务 callback。
- [SDK 支持列表](api/acen-web-homepage-api/controller/web_scraper_sdk.go)：本地新增能力，生产读取时仍为 404。

尚需实现阶段验证：生产认证兼容矩阵、各引擎延迟分布、callback 可复用范围、幂等标识来源、结果大小分布，以及 Zapier 对实际公开功能的审核意见。以上均未作为已验证能力承诺。
