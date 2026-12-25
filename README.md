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

**v1.2.1** 强化轻量审计的可核对证据、资源指纹、预算来源和交付漏报指标。[变更记录](CHANGELOG.md)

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

### 完整验收先看机器结果

省略 `--light` 即使用完整模式。冻结任务包并预审、派发后，在工程根目录执行以下步骤。

1. 用 `dwguard_deveco` 分别运行前台 `build`、`lint`，编译版本（缺省取目标版本）和兼容版本不同时再运行整工程 `compat`。用 `dwguard_scan` 检查源码。带有根目录 `build-profile.json5` 的工程缺少本版构建和 lint 记录时不能通过。后台任务、局部模块和手工贴入的日志不替代整工程检查。
2. 启动独立审计会话。用模型判断设计与业务逻辑，保留四维取证。编译失败、lint 错误、未解决的 API 兼容性变更或过期结果会阻止通过。若 lint 报告检查了 0 个文件，须有零错误摘要和无 must 的补充源码扫描，报告保留覆盖未知的警告。
3. 协调者收集独立判据和证据，提交 `dwguard_audit`。通过后交给用户确认，失败时按剩余预算决定返工或转交人工。确认前再次核对源码和检查结果。

### 审计者只读独立材料

用相同的 stdio 命令把 `--light` 换成 `--review-only`，单独开一个干净会话。它只提供 `dwguard_review_packet`，不提供工作台、交付消息、任务写入或执行工具。需要 Git HEAD 和尚未提交的源码变更。审计包包括当前任务、相对 HEAD 的 .ets/.ts 修改及未跟踪源码、静态检查和当前构建日志。也可让协调者运行 `dwguard_scan` 的 `mode: "review"`，把生成的 JSON 单独交给审计者。

宿主支持时请选择不同于实现者的模型。不要共享实现会话、执行者自述或额外文件工具。此限制只作用于 DwGuard 服务，其他工具的权限和模型选择由宿主管理。日志与 diff 可能含有工程数据，向外部模型提交前先审查内容。

### 避免无限返工

默认每轮最多审计 5 次、32,000 tokens。stdio 可设置 `--max-audit-rounds 3 --max-audit-tokens 16000`，DSH 使用 `maxAuditRounds` 和 `maxAuditTokens`。不同宿主请使用相同限额。调用审计时用 `tokensUsed` 上报自上次审计以来执行和审计消耗的增量。宿主没有计量数据时，按本次审计参数的 UTF-8 字节数估算，仅约束 DwGuard 内的审计循环，无法计量或中断外部模型的实时消费。

预算报告分别显示：**宿主上报的实际 token**、**UTF-8 字节估算**和**来源未知的旧账本记录**。`dwguard_status` 和审计记录都会标明三类数值，不把估算当实际消耗。源码指纹现在包含源码、配置和 `resources/` 下的文案、颜色、尺寸、图片与页面注册；任一资源变化都会让旧 build/lint/compat 证据过期。

最后一次失败或超出预算会生成 `handoff-<编号>.md`，不再自动发返工单，派发和启动 DevEco Code 也会被阻止。改写同一任务的规格不能重置用量。由负责人复核证据、调整限额，或在确认完成后开启新任务。`dwguard_calibration --action report` 另外给出 **交付漏报占比**（有已确认漏报的已接受交付数 ÷ 已接受交付总数），并显示样本量和观察期；同一任务包版本只计一次。

## Downloads and package layout

[DwGuard HMOS v1.2.1](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/tag/v1.2.1) · [Codex Windows 0.3.1](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/download/v1.2.1/dwguard-gpt-hmos-0.3.1.zip) · [Release checksums](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/download/v1.2.1/SHA256SUMS.txt)

This release pairs DSH 1.2.1 and GPT 0.3.1 with Core and MCP 0.2.1, DevEco and CLI 0.1.0. The adapters share the same knowledge base and workflow engine.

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
