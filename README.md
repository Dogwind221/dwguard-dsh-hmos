# DwGuard for HarmonyOS

DwGuard 帮你在交付前发现鸿蒙应用里编译不过、行为不符或缺少验收证据的改动。
它适合用 Codex、DeepSeek Harness 或其他 MCP 客户端编写 ArkTS 的开发者和团队。
直接让 Agent 写代码时，你还得自己核对结果，DwGuard 会先用工具检查，再让独立审计者按事先约定的要求复核，列出哪里没通过、为什么以及如何重验。

## 先看一个能跑的例子

按钮点击回调里，一个 `any` 导致 ArkTS 编译失败。把参数改为 `string` 后，编译通过。[查看任务包、真实编译错误和两次审计结果](examples/arkts-label/README.md)。

使用 Node.js 20+，在源码仓库根目录执行以下命令。无需设备或模型密钥。

```sh
npm ci
node examples/arkts-label/run.mjs
```

**v1.3.0** 新增回调实参核对、变更影响分析和修复前后对照，包含此前对证据有效期、预算和漏报统计的改进。[变更记录](CHANGELOG.md)

## 选一种用法

| 你要做的事 | 选用流程 | 交付结果 |
| --- | --- | --- |
| 给一个函数补类型，或改一处回调 | 轻量模式 | 单文件静态检查和一次审计 |
| 改多处交互、设备能力、跨版本 API 或性能 | 完整模式 | 任务包、预审、构建、取证、审计和用户确认 |
| 只负责审查别人写的实现 | 独立审计会话 | 只提供任务包、源码 diff 和机器检查日志 |

### 小改动只用两个工具

将下面的命令配置为客户端的 stdio MCP 服务，路径换成实际仓库和工程目录。命令启动后会等待客户端请求。

```sh
node /path/to/dwguard/plugins/dwguard-gpt-hmos/dist/server.mjs --workspace /path/to/MyApp --light
```

可以直接对 Agent 说「检查 Index.ets 里按钮文字的参数类型，只做轻量审计」。它只会看到下面两个工具。

1. `dwguard_scan` 接收 `path` 和 `requirement`，返回扫描编号与独立审计包。
2. `dwguard_audit` 接收 `lightScan` 编号和一条 `L-01` 检查。`pass` 必须带结构化 `evidence`：`file`、`line`、`quote`、`expected`、`actual`、`source`。DwGuard 会重读当前源码核对位置和值；`Looks good.` 这类空泛文字不能通过。源码改变、重复审计或静态检查命中 must 都不能通过。

轻量结果显示四态：`Verified`（机器核对）、`Reviewed`（审计者判断，位置已核对）、`Unverified`（证据不足）和 `Failed`（明确不一致）。`static_analysis` 只有在 `quote`、源码行和 `actual` 一致时才标为 `Verified`；`review` / `manual` 只标为 `Reviewed`。审计记录 `.shared/artifacts/light-verdict-<编号>.json` 保存 `evidenceLevel` 与 `verification`。

普通 DSH 或 GPT 会话也能给 `dwguard_scan` 传 `mode: "light"`。每次只检查指定的一个 .ets 或 .ts 文件，最多 200 行变更、512 KiB。无 Git 基线时按新增文件处理。失败即停止，修复后重新扫描。结果不影响完整任务的状态，也不能据此确认整个应用。

### 改了哪里，接下来验什么

用完整模式的 `dwguard_scan` 传 `{"mode":"impact"}`。它只读取项目并写本地报告，不启动构建或设备。示例中修改了 `string.confirm_order`，DwGuard 会沿 `$r('app.string.confirm_order')` 和相对导入查到 `Checkout.ets`，列出中英文、大字体、无障碍和操作回放等建议，并解释每项原因。

- 优先比较 Git HEAD 与工作树，包含未跟踪的工程输入。没有可用的 Git 差异时比较本地快照。无 Git 的首次扫描用于建基线，按现有文件列出初始建议。重复检查同一版本时保留上次变更范围。
- 直接引用和相对导入可追到页面。动态资源、别名、跨模块引用、间接路由需人工核对。只显示资源键、配置和媒体的路径等摘要。建议和勾选都不产生验收证据。
- 完整审计会重新扫描源码，即使审计者全部填了 `pass`，命中 `must` 或扫描不完整也会阻止通过。默认最多扫描 600 个源码文件，每个不超过 512 KiB。通过前需要处理超限和不可读文件。

小改动可以在扫描时固定字符串实参，防止审计者把错误实现同时填进 `expected` 和 `actual`。例如把以下参数交给 `dwguard_scan`，使用 `--light` 服务时去掉 `mode`。

```json
{
  "mode": "light",
  "path": "entry/src/main/ets/pages/Checkout.ets",
  "requirement": "确认订单后，点击回调应将状态改为「已确认」",
  "expectedCall": { "event": "onClick", "callee": "setStatus", "value": "已确认" }
}
```

`expectedCall` 核对唯一直接调用和单个普通字符串字面量。指定事件时支持 `.onClick(() => this.setStatus('已确认'))` 和等价的单语句块。多处同名事件、变量、转义或间接调用需要拆分或走完整流程。没有显式断言时，仅对「点击回调应将字符串 Welcome 传给 updateLabel」这类固定句式自动提取。其他自然语言语义仍需独立判断。

### 查看修复前后

在仓库根目录完成 `npm ci` 和 `npm run build` 后运行 `node examples/change-review/run.mjs`。示例使用本地 MCP 服务和临时工程，故意让审计者对错误回调提交通过，再修正并重验。终端会打印三份 HTML 文件的绝对路径。示例使用预设输入，无需在线模型和设备。

DSH 侧栏和 GPT 工作台会显示最近一次的摘要。可在工程的 `.shared/artifacts/` 中离线打开完整报告。

| 文件 | 内容 |
| --- | --- |
| `impact-latest.html` | 变更输入、资源键、关联页面及建议重验项 |
| `review-scan-<编号>.html` | 默认整工程静态扫描的规则位置和问题变化 |
| `light-verdict-<编号>.html` | 单文件断言、证据和前后对照 |
| `audit-<编号>.html` | 完整审计的阻断原因、证据变化与复查建议 |

只对比相同类型和范围的检查。单文件按文件、要求和调用断言区分，完整审计按任务包版本区分。原位置仍能匹配时展示当前源码。**未再检出** 表示本次规则没有复现问题，**待核实** 表示仍缺少证据。离线报告可能含有工程片段，请在分享前检查内容。

### 完整验收先看机器结果

省略 `--light` 即使用完整模式。冻结任务包并预审、派发后，在工程根目录执行以下步骤。

1. 用 `dwguard_deveco` 分别运行前台 `build`、`lint`，编译版本（缺省取目标版本）和兼容版本不同时再运行整工程 `compat`。用 `dwguard_scan` 检查源码。带有根目录 `build-profile.json5` 的工程缺少本版构建和 lint 记录时不能通过。后台任务、局部模块和手工贴入的日志不替代整工程检查。
2. 启动独立审计会话。用模型判断设计与业务逻辑，保留四维取证。编译失败、lint 错误、未解决的 API 兼容性变更或过期结果会阻止通过。若 lint 报告检查了 0 个文件，须有零错误摘要和无 must 的补充源码扫描，报告保留覆盖未知的警告。
3. 协调者收集独立判据和证据，提交 `dwguard_audit`。通过后交给用户确认，失败时按剩余预算决定返工或转交人工。确认前再次核对源码和检查结果。

### 审计者只读独立材料

用相同的 stdio 命令把 `--light` 换成 `--review-only`，单独开一个干净会话。它只提供 `dwguard_review_packet`，不提供工作台、交付消息、任务写入或执行工具。需要 Git HEAD 和尚未提交的工程输入变更。审计包包括当前任务、相对 HEAD 的 .ets/.ts 修改及未跟踪源码、资源和配置变更摘要、静态检查、重验建议和当前构建日志。也可让协调者运行 `dwguard_scan` 的 `mode: "review"`，把生成的 JSON 单独交给审计者。

宿主支持时请选择不同于实现者的模型。不要共享实现会话、执行者自述或额外文件工具。此限制只作用于 DwGuard 服务，其他工具的权限和模型选择由宿主管理。日志与 diff 可能含有工程数据，向外部模型提交前先审查内容。

### 避免无限返工

默认每轮最多审计 5 次、32,000 tokens。stdio 可设置 `--max-audit-rounds 3 --max-audit-tokens 16000`，DSH 使用 `maxAuditRounds` 和 `maxAuditTokens`。不同宿主请使用相同限额。调用审计时用 `tokensUsed` 上报自上次审计以来执行和审计消耗的增量。宿主没有计量数据时，按本次审计参数的 UTF-8 字节数估算，仅约束 DwGuard 内的审计循环，无法计量或中断外部模型的实时消费。

预算报告分别显示：**宿主上报的实际 token**、**UTF-8 字节估算**和**来源未知的旧账本记录**。`dwguard_status` 和审计记录都会标明三类数值，不把估算当实际消耗。源码指纹现在包含源码、配置和 `resources/` 下的文案、颜色、尺寸、图片与页面注册；任一资源变化都会让旧 build/lint/compat 证据过期。

最后一次失败或超出预算会生成 `handoff-<编号>.md`，不再自动发返工单，派发和启动 DevEco Code 也会被阻止。改写同一任务的规格不能重置用量。由负责人复核证据、调整限额，或在确认完成后开启新任务。`dwguard_calibration --action report` 另外给出 **交付漏报占比**（有已确认漏报的已接受交付数 ÷ 已接受交付总数），并显示样本量和观察期；同一任务包版本只计一次。

## Downloads and package layout

[DwGuard HMOS v1.3.0](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/tag/v1.3.0) · [Codex Windows 0.4.0](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/download/v1.3.0/dwguard-gpt-hmos-0.4.0.zip) · [Release checksums](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/download/v1.3.0/SHA256SUMS.txt)

This release pairs DSH 1.3.0 and GPT 0.4.0 with Core and MCP 0.3.0, DevEco and CLI 0.1.0. The adapters share the same knowledge base and workflow engine.

| Package | Purpose |
| --- | --- |
| [`packages/deveco`](packages/deveco/README.md) | Local process runners, device command plans, SDK discovery and capture analysis. |
| [`packages/cli`](packages/cli/README.md) | Standalone CLI. The existing DSH bin delegates to the same implementation. |
| [`packages/mcp-server`](packages/mcp-server/README.md) | Generic stdio server with 17 tools and host extension points. |
| [`plugins/dwguard-dsh-hmos`](plugins/dwguard-dsh-hmos/README.md) | The DSH plugin, published to npm as **`dwguard-dsh-hmos`** (17 tools, 4 skills, the DshHoms board). |
| [`packages/core`](packages/core/README.md) | Host-independent core (`dwguard-hmos-core`): task packs, gates, evidence, rules, design library and `.shared` protocol. |
| [`plugins/dwguard-gpt-hmos`](plugins/dwguard-gpt-hmos/README.md) | The ChatGPT/Codex MCP adapter (`dwguard-gpt-hmos`), bundled against the workspace core. |
| [`packages/protocol-tests`](packages/protocol-tests/README.md) | Cross-adapter fixtures run against both the DSH and the GPT/MCP adapters. |

## Local Codex installation

Use the repository root as the marketplace. The [catalog](.agents/plugins/marketplace.json) loads [the desktop plugin](plugins/dwguard-gpt-hmos/plugin.json) directly. The checked-in server and workbench require Node.js 20 or later. The DSH plugin uses its own host and npm package.

For clients providing one local MCP root, run these commands from the repository root.

```powershell
codex plugin marketplace add .
codex plugin add dwguard-gpt-hmos@dwguard
```

For a fixed project use `.\Install.ps1 -Workspace 'F:\HarmonyOS\MyApp'` instead. It creates a private marketplace under `.scratch/local`. Use one installation mode per client. Keep the fixed project's local files private.

## Development

```powershell
npm ci
npm run build
npm test
```

- `npm run build` builds DevEco, core, DSH and GPT in order. The GPT build checks that both adapters resolve the same workspace core and pin its exact version.
- `npm test` runs the DevEco, core, CLI, generic MCP, DSH, GPT and cross-adapter suites. Two local DevEco fixtures require a device and are explicitly skipped in the automated suite.
- `npm run verify:toolchain` installs DevEco, core and CLI tarballs offline, then installs and tests the packed MCP service with its npm dependencies.
- `npm run verify:gpt` creates and checks the desktop ZIP, npm TGZ and OpenAI directory ZIP. It also checks two-way handoff and all eight directory review cases.
- `npm run verify:publish` checks the DSH tarball. CI compares the committed DSH library and GPT desktop output to a clean build.

Run `npm run verify:layout` after a build to check the marketplace, private bindings, package data and embedded SOPs. The packaging scripts write GPT artifacts to `.scratch/gpt/`, outside the plugin directory.

## Source of truth

Edit the shared engineering entries and SOPs only in [knowledge](knowledge/README.md). Build scripts validate the data and generate the copies for local npm packages. The desktop server embeds this library so a checkout works without running an install in the repository.

Maintain toolchain and diagnostic code in [packages/deveco](packages/deveco). Make shared workflow changes in [packages/core](packages/core) and GPT changes in [plugins/dwguard-gpt-hmos](plugins/dwguard-gpt-hmos). Both adapters use the same core through npm workspaces. The standalone GPT repository hosts older releases, the walkthrough and public support links. New builds no longer download a separate core archive.

The generic MCP server exposes 17 tools. GPT adds the board. The directory build exposes 128 typed operations and the same board. Its workspace fallback only applies when the client supplies no roots. See [the GPT guide](plugins/dwguard-gpt-hmos/README.md).

## Release order

Publish DevEco before the CLI and core. DSH requires both CLI and core. The standalone MCP package requires core. Run `npm run verify:release-order` before tagging. The GPT workspace remains private and produces a separate dependency-free npm archive. Packaging is local. See [RELEASING.md](RELEASING.md).
