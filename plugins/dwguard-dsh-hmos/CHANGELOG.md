# Changelog

All notable changes to this plugin are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> English summaries are included for 1.0.6 and later; earlier entries are Chinese-only.

## 1.3.0 — 2026-12-31

- 完整审计重新扫描源码并阻止覆盖不完整的交付。轻量模式支持提前指定回调实参。变更分析会沿资源键和相对导入定位页面，并在侧栏及离线 HTML 中列出问题变化和重验建议。
- Full audits recheck source coverage. Light reviews support a fixed call argument. The sidebar and offline reports show what changed and which pages to retest.

### 合并自 1.2.1 准备版本（2026-12-25）

- 轻量审计要求结构化证据并由工具核对源码位置和期望/实际值；拒绝空泛证据，区分 Verified / Reviewed / Unverified / Failed。源码指纹覆盖资源文件，预算区分实际/估算/未知，校准报告增加交付级漏报占比。
- Light audit requires structured evidence and rechecks source location and expected/actual values; vague evidence is rejected and results use Verified / Reviewed / Unverified / Failed. Source stamps cover resources; budget provenance is explicit; calibration reports delivery-level miss ratio.

## 1.2.0 — 2026-12-24

- 新增单文件轻量审计与独立审计包。完整审计核实构建、lint 和 API 兼容性证据，超出返工预算时交由人工复核。
- Adds single-file reviews and isolated review packets. Full reviews check current build, lint and API compatibility evidence. Budget limits stop automatic rework and request human review.

## 1.1.1 — 2026-12-20

- DSH 与 GPT 0.2.1共用核心 0.1.1。改进同进程锁等待、Windows 工具启动和无效布局取证处理。
- This release shares core 0.1.1 with GPT. It queues local lock requests, handles DevEco launch paths with spaces and rejects empty layout captures.

## 1.1.0 — 2026-12-14

Monorepo release: the HarmonyOS engine now lives in the shared `dwguard-hmos-core@0.1.0` package, the DSH plugin is a thin adapter, and the GPT/MCP adapter plus cross-adapter protocol fixtures live in the same workspace.

English summary: split the plugin into `dwguard-hmos-core`, `dwguard-dsh-hmos` and `dwguard-gpt-hmos` packages; the DSH adapter now imports core and pins it exactly; tests moved to the packages that own them; protocol fixtures run against both adapters.

### Added

- `packages/core` — `dwguard-hmos-core@0.1.0`: host-independent workflow engine (task packs, gates, evidence, rules, design library, `.shared` protocol, 17 tools, knowledge).
- `packages/gpt-hmos` — ChatGPT/Codex MCP adapter, bundled against the workspace core.
- `packages/protocol-tests` — cross-adapter fixtures and a DSH↔GPT writer/reader matrix.
- Root `verify:release-order` gate: DSH/GPT must pin the exact core version and the core version must be published before a DSH release.
- `.github/workflows/publish-core.yml` for core releases (`core-v*` tags / manual dispatch) once trusted publishing is configured.

### Changed

- The DSH package now depends on `dwguard-hmos-core@0.1.0`; core modules and their duplicate source are gone from the plugin (85 packed files instead of 181).
- DSH tools are thin wrappers that inject `HostServices` (session cwd + `harmony_ui_tree` bridge); tests use a test-only host shim.
- Tests are split: core 191, DSH 54, GPT 4, protocol 23 (21 pass + 2 explicit skips).
- CI runs root workspace scripts; the publish workflow reads versions from `packages/dsh-hmos` and gates on `verify:release-order`.

### Fixed

- `dwguard_spec` rejects an unsupported `schemaVersion` before writing (DSH previously accepted and ignored it; GPT rejected it at its schema boundary).

### Verification

- `npm run typecheck`, `npm run build`, `npm test`: core 191/191, DSH 54/54, GPT 4/4, protocol 21 pass + 2 explicit skips.
- `npm run verify:publish`: release gate ok, 85 files.
- CI (ubuntu / Windows / macOS) passed on the monorepo PR stack.

## 1.0.10 — 2026-12-14

兼容 DSH `0.3.0-rc.2`：看板路由改用 DSH WebServer 的 `auth: 'required'` 准入，
移除对已删除的 `ctx.connection.requestRejection` 的依赖；引擎与 peer 依赖切到 0.3 线。

### Changed

- `GET /dwguard/board` 通过 `webServer.register({ auth: 'required' })` 声明认证要求；
  不再查询 `connection.requestRejection`。DSH 0.3 在 WebServer 层完成 Host/Origin 围栏和
  浏览器会话认证后才调用 handler；handler 仍保留 loopback / `boardToken` / 已登记 workspace
  的纵深防御检查。
- `engines.dsh` 从 `>=0.2.1-rc.0 <0.3.0` 改为 `^0.3.0-rc.2`；不再声明 0.2.x 兼容。
- `peerDependencies` / `devDependencies` 对齐 0.3 线：`@deepseek-ai/dsh-tools@^0.3.0-rc.2`、
  `@deepseek-ai/cordis@~4.2.0`、`@deepseek-ai/schemastery@~3.20.0`。
- 安装文档的 DSH 版本示例更新为 `0.3.0-rc.2`。

### Verification

- `npm run typecheck`：通过；`npm test`：240/240。
- 隔离 DSH `0.3.0-rc.2` web profile：`GET /dwguard/board` 返回 200 JSON；
  built `lib/index.js` 的 apply 冒烟确认注册 17 个工具、4 个 skill、1 个系统提示词 section，
  路由声明 `auth: 'required'`。

## 1.0.9 — 2026-12-06

`dwguard_code` 输出采集加固：临时文件权限、失败清理、stderr 分离与测试稳定性。

### Changed

- 捕获文件改为 `0o600`（原为默认 `0o666 & umask`）：DevEco 输出可能包含 prompt 与源码，
  不应让同机其他用户读到。
- spawn 失败时（`child.on('error')` 或 spawn 抛错）停止 tail 定时器并删除临时文件，
  不再泄漏捕获文件。
- stdout 与 stderr 拆成两个捕获文件：stdout 仍按 JSONL 解析，stderr 恢复写入 job 日志的
  `# stderr:`，不会再混进 JSONL。
- `tests/code.test.mjs` 的等待从固定 `setTimeout(150)` 改为截止时间轮询，降低 CI 抖动；
  新增 `defaultSpawn` 真实子进程用例，校验 stdout/stderr 分离与临时文件清理。

### Verification

- `npm test`：242/242（新增 1 例）。
- 新用例用 Node 自身作为子进程：stdout 只含 `out-line`、stderr 只含 `err-line`，
  进程 close 后 tmpdir 中没有 `dwguard-code-*` 残留。

### English

Hardening for `dwguard_code` output capture.

- Capture files are created with mode `0o600` (previously default `0o666 & umask`); DevEco output may contain prompts and source.
- On spawn failure (`child.on('error')` or a synchronous spawn throw) the tails stop and the temp files are removed.
- stdout and stderr are captured separately: stdout stays JSONL, stderr goes back to the job log as `# stderr:`.
- Tests use deadline polling instead of fixed sleeps; a new `defaultSpawn` case checks stream separation and capture-file cleanup.
- Verification: 242/242 tests; the new case spawns Node itself and asserts no `dwguard-code-*` leftovers after close.

## 1.0.8 — 2026-12-06

两处运行时修复：内置 skill 首次加载正文时抛错，`dwguard_code` 在 Windows 上收不到
DevEco Code 的输出。

### Fixed

- 内置 skill 缺少 `source` 字段：`dsh-skill` 在注册时只做浅校验，首次加载正文时抛
  `loaded skill "<name>" source must be a string`，整个回合失败；`loadSkills()` 现在为
  每个 skill 提供 `source`，并补回归测试（#2 / #3，影响所有 1.0.x）。
- `dwguard_code` 在 Windows 下启动 DevEco Code 后 `events.jsonl` 只有表头、
  `eventCount` 恒为 0，job 挂到 `codeTimeoutMinutes` 超时：DevEco Code CLI 在 stdout
  为管道时不输出任何字节。执行器改为把子进程 stdout/stderr 指向临时文件并轮询
  tail，收到 NDJSON 后照常解析（#4）。

### Verification

- `npm test`：241/241（新增 skill source 2 例、file tail 1 例）。
- CI：PR #3 / #4 在 ubuntu / macOS / Windows 3/3 通过。
- PR #4 作者在真实 DevEco CLI（deveco 0.2.5，Windows）上验证：修改前后从 0 字节变为
  3 行 NDJSON，进程正常 exit 0。

### English

Two runtime fixes.

- Bundled skills were missing `source`; `dsh-skill` validates it when the body is first loaded, so the first `skill` call failed with `loaded skill "<name>" source must be a string`. `loadSkills()` now sets `source` for every skill, with regression tests (#2 / #3; affects all 1.0.x).
- `dwguard_code` on Windows received no output from the DevEco Code CLI (a bun binary that writes nothing when stdout is a pipe): `events.jsonl` stayed header-only and the job hung until `codeTimeoutMinutes`. The executor now points the child's stdout/stderr at temp files and tails them (#4).
- Verification: 241/241 tests; CI green on ubuntu / macOS / Windows for #3 and #4; the #4 author verified on a real DevEco CLI (deveco 0.2.5, Windows) — 0 bytes before, 3 NDJSON lines and exit 0 after.

## 1.0.7 — 2026-11-28

看板接口补上 DSH 的访问检查：`GET /dwguard/board` 先过
`ctx.connection.requestRejection`（Host/Origin 围栏 + 浏览器会话认证），
不再只靠 loopback / `boardToken` 兜底。

### Fixed

- `GET /dwguard/board` 此前没有 DSH 访问检查：任何网页只要能让浏览器发出请求，
  或本机进程直接连端口，就能读到工作区列表与看板投影。现在每个请求先调用
  `ctx.connection.requestRejection(request)`，返回 401/403 时原样拒绝；检查本身
  抛错按 403 处理（fail closed）。
- 组合里没有 `connection` 行时接口返回 503，而不是退回自带的 Host/Origin 白名单。
  标准 `web` / `desktop` 组合由 `@deepseek-ai/dsh-client-connection` 提供该服务，
  面板的同源 fetch 自带会话 cookie，行为不变。
- 原有 Host/Origin、`sec-fetch-site`、loopback/`boardToken` 与已登记 workspace
  校验保留，作为纵深防御。

### Verification

- `tests/security.test.mjs` 新增 5 条路径：无 connection → 503；`requestRejection`
  返回 401 / 403 → 原样返回；检查抛错 → 403；放行 → 200，且请求头传给 Connection。
- 修复前实测：无凭据 `GET http://127.0.0.1:52088/dwguard/board` 返回 200 与
  工作区/看板数据；修复后同一请求在无会话凭据时按 401 拒绝（单测覆盖）。
- `npm test`：238/238。

### English

The board endpoint now enforces DSH access checks: `GET /dwguard/board` calls `ctx.connection.requestRejection` (Host/Origin fence plus browser-session authentication) before serving.

- Unauthenticated or cross-site requests get 401/403; an access-check error fails closed with 403.
- A composition without a `connection` row answers 503 instead of falling back to the plugin's own allowlist. Standard `web` / `desktop` compositions mount `@deepseek-ai/dsh-client-connection`.
- The existing Host/Origin, `sec-fetch-site`, loopback/`boardToken` and registered-workspace checks remain as defence in depth.
- Verification: 238/238 tests; five new security cases (401 / 403 / 503 / 200 and header forwarding). Before the fix an unauthenticated request returned workspace and board data; after it, 401.

## 1.0.6 — 2026-11-22

发布包瘦身：`docs/` 不再随 npm 包发布；扫描规则在真实第三方工程上修掉三处误报。

### Changed

- `package.json` 的 `files` 白名单移除 `docs/`：55 个文件 / 1.86MB（其中
  `docs/design-guide/index.json` 单独 1.2MB）不再进入 tarball，解包体积
  3490KB → 1633KB、下载体积 1143KB → 462KB，文件数 233 → 179。文档仍保留在仓库里，GitHub 上照常可读。
- 明确 `design:guide` / `design:foundations` / `design:search` 是**仓库内开发命令**
  （它们依赖 `docs/` 下的设计索引），安装后的包不再附带这些索引，因此这三个命令
  只能在仓库检出中运行。
- 新增 `scripts/scan-path.mjs`：`dwguard_scan` 只接受工作区内路径，这个脚本可以直接
  扫任意目录（试跑第三方工程时用）。

### Fixed

三个误报是在真实第三方工程上跑出来的，每个都补了回归用例（`tests/scan.test.mjs`）：

- `STATE-NESTED-01` 把比较当赋值：`this.post.imageColors.length === 0` 这类只读比较被
  报成「嵌套属性被赋值，UI 不会刷新」（WindwindLure 3/3 误报）。赋值号两侧现在排除
  `= ! < >`，`+=` 等复合赋值仍然会报。
- `A11Y-TEXT-001` 把 `@Builder bottomButton()` 当成 `Button(`（TournamentDetailPage:110）。
  正则加了 `\b`。
- `PERF-LIST-FOREACH` 改成按花括号区间判断 `ForEach` 是否真的在 `List` / `Grid` /
  `WaterFlow` 内；此前文件里只要出现过 `List(`，全部 `ForEach` 都会被报
  （GearPage 指到了 Row 里的四标签 Tab）。

### Verification

- `npm test`：237/237（新增 2 个真实工程形态的回归用例）。
- `npm pack --dry-run`：179 files / 1633KB（改前 233 files / 3490KB）。
- `npm run verify:publish`：发布闸门通过（`lib/`、`knowledge/`、`preset/` 均在包内）。
- 外部样本复核见 `docs/1.0.6-external-scan.md`：WindwindLure 33 → 29 条、
  previewProject 0 条、previewProjectTemplate 1 条，误报率 3/34。

### English

Smaller npm package plus scan false-positive fixes.

- Removed `docs/` from the npm package (`files` whitelist): 233 → 179 files, unpacked 3490KB → 1633KB, download 1143KB → 462KB. The docs stay in the repository.
- `design:guide` / `design:foundations` / `design:search` are now explicitly repository-only dev commands (they depend on the design index under `docs/`).
- Added `scripts/scan-path.mjs` to scan arbitrary directories, since `dwguard_scan` only accepts workspace paths.
- Fixed three scan false positives found on real third-party HarmonyOS projects, each with a regression test: `STATE-NESTED-01` no longer reports read-only comparisons as nested assignments; `A11Y-TEXT-001` no longer matches `@Builder bottomButton()` as `Button(`; `PERF-LIST-FOREACH` now checks the actual `List` / `Grid` / `WaterFlow` brace range.
- Verification: 237/237 tests; `npm pack --dry-run` 179 files / 1633KB; external-sample false-positive rate 3/34.

## 1.0.5 — 2026-11-22

验收六件套：截图回归、性能采样、场景回放、运行时无障碍、包/权限审计、稳定性门禁。

### Added

- `dwguard_aesthetic compare` 截图回归：可选 `screenshot`，与基线截图做 pHash +
  变化像素比例 + 4×4 区域 + `diff-*.png`；与数值基线一起判定（`imageDiff` 写入
  `compare-latest.json`，验收报告渲染截图差异小节）。
- `dwguard_deveco perf`：`startup`（aa start 墙钟采样）/ `memory`
  （hidumper Total Pss）/ `frame`（RenderService fpsCount → fps 或 Hz），输出
  `perf.json`（samples / mean / min / max / p95）。
- `dwguard_deveco scenario`：JSON 步骤 `click / text / swipe / sleep / screenshot /
  assert` 顺序回放，每步写 `step-<i>.json`，汇总 `scenario-run.json`；支持
  `continueOnFailure` 与 `stability`（场景后自动收集 crash/hilog）。
- `a11y op=runtime`：布局树 + 截图，检查最小触控尺寸与文本区域对比度估算，
  写 `a11y-runtime.json`。
- `project op=audit`：声明 vs 引用权限差异、隐私字段（reason/usedScene）、HAP
  体积预算、`META-INF` 签名结构检查，写 `project-audit.json`。
- `stability`：`log --crash` + `log --tail` 窗口，产出 `stability.json`（crash /
  freeze / errorCount / passed）。
- 文档：`docs/1.0.5-quality.md`；测试新增 `imageDiff` / `a11yRuntime` /
  `packageAudit` / `perf` / `scenario` / `stability` 用例。
- `dwguard_deveco` 动作数 26 → 29（新增 `perf` / `scenario` / `stability`）。

### Verification

- `npm test`：235/235。
- Mate X7 模拟器（HarmonyOS 6.1.1）实测：
  - `a11y op=runtime`：58 个节点，触控/对比度风险各 0；
  - `scenario` 3 步（sleep + assert + screenshot）通过，且 `stability: true`
    未发现崩溃；
  - `stability` 独立运行：未发现崩溃（hilog 错误 44 条，仅统计）；
  - `perf op=memory`（`com.ohos.sceneboard`）486425KB；`perf op=frame` 60Hz
    （fpsCount 的刷新率计数，不冒充 app 帧率）。

### Compatibility

- 工具数仍是 17；新增 action 与参数均为 additive；旧 action 行为不变。
- 截图 diff 仅在 compare 显式传 `screenshot` 时生效；不传则仍是纯数值对比。

## 1.0.4 — 2026-11-22

工作台补全与性能切片：trace 统计、`device=all` 扩展、`db`、模拟器状态注入、hilog follow。

### Added

- `trace` 切片统计：解析 hitrace 的 B/E 标记，按 pid 栈配对计算时长，输出
  `trace-summary.json`（事件数 / 函数数 / 总时长 / 最长切片 / 跨度 / topFunctions /
  slowest / topPids；数字归一化后跨运行稳定）。
- `trace device=all`：逐台抓取，写 `trace-<i>-<sn>.txt` + 每台 summary +
  `trace-matrix.json`；每台通过时生成 observation。
- `app device=all`：对 `list / foreground / info` 逐台查询，写
  `app-<i>-<sn>.json` + `app-matrix.json`；写操作仍要求逐台指定设备。
- **新增 `db` action**：`devecocli device sqlite3 <db> <sql>`，只允许
  `SELECT` / `WITH` / `EXPLAIN` 单条语句，写 `db-query.json`。
- `emulator` 结构化状态注入：`foldState` / `batteryLevel` / `batteryStatus` /
  `latitude` / `longitude` / `sensor`（key=value 白名单），映射到 devecocli 参数。
- `log op=hilog` 新增 `follow`（自动后台任务）与 `keyword` 过滤；`regex` / `pid`
  仍在插件侧过滤。
- 文档：`docs/1.0.4-workbench.md`；测试新增 6 个用例。

### Verification

- `npm test`：225/225。
- Mate X7 模拟器实测：`trace` 2s → 185 行 / 170 事件 / 36 函数 / 1965ms 跨度，
  切片统计正确；`emulator fold half-open`、`battery --level 80 --status charging`
  生效；`log op=hilog follow` 后台启动成功（job + `output.log`）。
- `db` 设备侧 live 受模拟器 SELinux 限制（shell 域无法打开 SQLite 文件），
  单测覆盖命令与只读校验；文档给出 `file recv` 到主机分析的兜底路径。

### Compatibility

- 工具数仍是 17；`dwguard_deveco` 动作数 25 → 26（新增 `db`）。
- 旧 action / 旧参数行为不变；`trace.txt` 仍保留，summary 为新增文件。

## 1.0.3 — 2026-11-22

取证闭环：把崩溃、日志、UI 指纹、废弃 API 变成结构化证据，并让审计自动复核 UI 断言。

### Added

- `dwguard_deveco` `log op=crash`：解析 jscrash / cppcrash / appfreeze
  （JSON 或 faultlog 文本），提取 pid / process / faultTime / reason / signal /
  `frames` / `topFrame`，写 `crash.json`。
- `dwguard_deveco` `log op=hilog`：结构化摘要（级别 / pid / tag 分布，重复消息
  折叠，错误模板），支持 `regex` 与 `pid` 插件侧过滤，写 `hilog-summary.json`；
  `--tail` / `--keyword` / `--from` / `--to` 通过 `args` 透传。
- `uiassert expect=fingerprint`：布局树归一化指纹（保留 id/type/text/
  accessibilityId/交互标志/子节点顺序，丢弃 bounds），支持采集与复核。
- `uiassert device=all`：按 `device.pool` 逐台执行同一断言，输出逐台表格 +
  `uiassert-matrix.json`（每台另有 `uiassert-<i>-<sn>.json` 与 observation）。
- `api op=scan`：扫描工程源码中 `@deprecated` SDK API 的调用点，写
  `api-scan.json`；附兼容性判据模板（见 `docs/1.0.3-forensics.md`）。
- `dwguard_audit`：自动复核 `uiassert` 证据（observationRef 或 evidenceFiles 中的
  `uiassert*.json`），`passed !== true` 的断言直接判失败，不进入四维闸门。
- 文档：`docs/1.0.3-forensics.md`。
- 测试：`tests/audit-uiassert.test.mjs` + `tests/deveco-actions.test.mjs` 新增用例。

### Verification

- `npm test`：219/219。
- 本机 Mate X7 模拟器（HarmonyOS 6.1.1）实测：`log op=hilog --tail 200` 解析
  199 行 / 46 条错误 / 30 类模板；`log op=crash` 无崩溃时返回空记录而非报错；
  `uiassert` 指纹采集与 `device=all` 逐台表由单元测试覆盖。

### Compatibility

- 工具数仍是 17，动作数仍是 25；新增字段与子动作均为 additive。
- `log` 的 `op` 缺省仍是 `raw`，旧用法（`crash: true`）保持不变。

## 1.0.2 — 2026-11-22

`dwguard_deveco` 扩展到 25 个 action（工具数仍是 17）：补上设备/工程/SDK 侧的工作台动作。

### Added

- `emulator`：模拟器 `list / start / stop / create / delete / rotate / volume /
  fold / battery / geolocation / scene / sensor / power / shake`，`start` 可用
  `background: true` 后台启动。
- `app`：应用生命周期 `list / foreground / info / start / install / uninstall /
  stop / clearcache / cleardata`。
- `file`：`send / recv / exist / delete`，本地侧必须落在工作区内。
- `uiassert`：确定性 UI 断言 `present / absent / count`（基于 `ui find` /
  `ui wait`），写 `uiassert.json`，通过时可作 observation 证据。
- `trace`：`hdc shell hitrace` 抓原始 trace 到 `trace.txt`；只抓取，不做
  fps/jank 判定。
- `project`：只读解析 `build-profile.json5` / `AppScope/app.json5` /
  `module.json5` / `oh-package.json5` 与磁盘 HAP 产物。
- `api`：只读查询本机 SDK `.d.ts`（模块解析 + `@since` / `@deprecated` /
  `@syscap` + 声明片段），`op=versions / list`。
- `compat`：`devecocli check compat` 源→目标 SDK 兼容性检查，缺省从工程
  `build-profile.json5` 推断版本。
- 配置：`harmonySdkPath`（空 = 自动探测 `DEVECO_SDK_HOME` / `HOS_SDK_HOME` /
  DevEco Studio 默认目录）。
- 测试：`tests/deveco-actions.test.mjs`（10 个用例）。
- 文档：`docs/1.0.2-deveco-actions.md`。

### Verification

- `npm test`：212/212。
- 本机真机链实测（真实 SDK 26.0.0.105 + devecocli 1.3.10）：
  `project` 解析真实 DevEco 工程夹具通过；`api versions` 返回 SDK API 26；
  `api lookup @ohos.promptAction` 返回 20 个标签；`compat op=versions` 返回
  HarmonyOS 版本清单；`emulator op=list` 返回 4 个本机实例。
- Mate X7 模拟器（127.0.0.1:5555，HarmonyOS 6.1.1(24)）实测：`app list` 返回
  62 个应用；`file send`/`recv` 内容一致；`uiassert`（`type=Text`）通过并产生
  observation；`emulator fold`/`battery` 生效；`trace` 合法分类通过，而非法分类
  （`gfx`）即使 hdc 退出码为 0 也被识别为失败并列出可用分类。

### Compatibility

- 工具数仍是 17；新增 action 均为 additive，旧 action 行为不变。
- `uiassert` 通过不替代 `dwguard_audit`；`trace` 只是原始素材。

## 1.0.1 — 2026-11-22

零点击执行：`dwguard_code` 把冻结的 Goal 简报直接交给 DevEco Code CLI 后台执行。

### Added

- `dwguard_code`（第 17 个工具）：`run` 读取 `tasks/goal-brief.md`，在工程目录后台启动
  `deveco run --dir <dir> --format json [--auto] [--model …] [--agent …] <prompt>`，
  JSON 事件流写入 `artifacts/code-<n>/events.jsonl`，job 状态写入
  `artifacts/code-<n>/meta.json`；`status` / `stop` / `list` 管理 job；
  单工程目录同一时间只允许一个 job；默认超时 45 分钟，超时或 stop 会终止进程树。
- 配置：`devecoCodePath`、`codeProjectDir`、`codeModel`、`codeAgent`、
  `codeAuto`（默认 **false**，显式开启才给 `deveco run` 传 `--auto`）、
  `codeTimeoutMinutes`（1–240）。
- 测试：`tests/code.test.mjs`（参数拼装、二进制解析、run/status/stop/list、
  单目录并发限制、超时、失败退出码）。
- 文档：`docs/1.0.1-code-cli.md`；README 工具表与配置块同步更新。

### Credits

- 该功能的提案与设计来自 [@chenchen-008](https://github.com/chenchen-008) 的
  [#1](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/1)。1.0.1 为独立实现，
  未直接合并该 PR；`codeAuto` 默认关闭、测试覆盖与状态持久化由本项目补齐。

### Docs

- `docs/design-tradeoffs.md`：记录十项设计取舍。

### Verification

- `npm test`：201/201（新增 10 个 `dwguard_code` 用例）。
- 独立审计仍是唯一验收来源：`dwguard_code` 只产出执行证据，自述不转 `pass`。

### Compatibility

- 向后兼容：新增工具与配置均为 additive，旧任务包/旧审计行为不变。

## 1.0.0 — 2026-11-16

First public baseline for other developers.

### Added

- Coverage baseline: 86.92% line / 72.48% branch / 86.56% functions.
- Scan benchmark baseline: 40 deterministic files, p50 18.07ms, p95 19.51ms.
- Concurrency stress suite: 64 state updates, 64 index reservations, 24 queue claims.
- Clean-install checklist and temporary-profile boot evidence.
- `docs/1.0.0-plan.md`, `docs/coverage-and-benchmark.md`,
  `docs/clean-install-checklist.md`.

### Fixed

- Queue enqueue/claim/complete/fail now serialise through a file lock; the stress
  test previously observed one task instead of 24.

### Verification

- `npm test`: 191/191.
- `npm run coverage`: 86.92% line.
- `node scripts/bench-scan.mjs`: p95 19.51ms.
- Clean temporary profile: install + `CLEAN-INSTALL-1.0.0`, exit 0.
- Quickstart: clean project, build ok.
- Publish gate: `release gate ok`.
- Released: tag `v1.0.0`, npm latest 1.0.0; CI 43865003901; publish 43865234622.
- npm-installed temporary profile: install 1.0.0 + boot `NPM-INSTALL-1.0.0`.

### Boundaries

- Single-user/self-use scale; no production operations, monitoring, backup, SLO
  or on-call.
- No physical HarmonyOS device: `bench --device --require-physical` is blocked.
- CLIP live endpoints and marketplace catalog refresh are not guaranteed.
- Design guides remain citation/summary-only; no official bodies/images/assets.
- No Go runtime; Go test/vet/race metrics do not apply to this TypeScript plugin.

## 0.9.9 — 2026-11-16

P0 release candidate: known limitations + verified 0.9.8 review fixes.

### Added

- `docs/known-limitations.md` and README links (CLIP live/offline,
  single-user scale, no production operations, physical-device blocked,
  marketplace delay, citation-only design guides).
- AI review record for the 0.9.6 evidence layer.

### Fixed

- Matrix families no longer share typed-evidence coverage; `missing` carries
  the optional `family` and gate messages identify it.
- `dwguard checker` now stats every `evidenceRefs` path and reports missing or
  non-regular files instead of trusting the audit JSON alone.
- Invalid `requiredEvidence` values are preserved through `parseTaskPack` so
  `validateTaskPack` rejects them instead of silently dropping the requirement.
- Queue enqueue/claim/complete/fail now share a file lock; 24 concurrent claims
  no longer overwrite each other with a single leased task.

### Verification

- Build and typecheck clean.
- `npm test`: 191/191.
- Coverage: 86.92% line / 72.48% branch / 86.56% funcs.
- Scan benchmark: 40 files, p50 18.07ms, p95 19.51ms.
- Clean temporary profile: install + `CLEAN-INSTALL-0.9.9`, exit 0.
- Publish gate: `release gate ok` with 202 files.
- This is a release candidate, not the 1.0.0 public baseline.

## 0.9.7 — 2026-11-16

Known-limitations documentation (local only; not pushed/published).

### Added

- `docs/known-limitations.md`: CLIP live/offline behavior, single-user scale,
  no production operations, physical-device blocked state, marketplace catalog
  delay, and citation-only design-guide storage.
- README links to the limitations list.
- The list uses 0.9.2 as the behavior baseline; package version is 0.9.7.

### Compatibility

- No runtime code or schema change.
- 186/186 tests remain the last verified suite; no publish.

## 0.9.6 — 2026-11-11

Non-breaking evidence contract (local only; not pushed).

### Added

- Optional `Criterion.requiredEvidence` with nine media types:
  `screenshot`, `screenshot_before`, `screenshot_after`, `layout_tree`,
  `hilog`, `measurement`, `video`, `a11y_tree`, `text`.
- Optional `Check.evidenceRefs` typed view over the existing `evidenceFiles`
  string array; a ref path must also be listed in `evidenceFiles`.
- Missing declared evidence downgrades a `pass` to `unverified` before the
  existing gate; must criteria then fail as before.
- Optional `coverage.evidence { required, satisfied, missing }`; omitted when
  the pack declares no required evidence.
- Read-only `node bin/dwguard.mjs checker` reports required-evidence gaps and
  coverage without writing acceptance/rework or touching `gate.pass`.
- `screenshot_before` / `screenshot_after` are opt-in for visual-change
  criteria; they do not apply retroactively to old aesthetic criteria.
- Tests: `tests/evidence-contract.test.mjs`, checker test in `tests/cli.test.mjs`.
- Docs: `docs/0.9.6-evidence-contract.md`.

### Compatibility

- `evidenceFiles` remains `string[]`; `schemaVersion` stays 1.
- Legacy packs without `requiredEvidence` and legacy audits without typed refs
  behave exactly as before.
- 186/186 tests; typecheck clean.

## 0.9.5 — 2026-11-11

Section-level design-guide indexing (local only; not pushed).

### Added

- `docs/design-guide/index.json` now includes `sections[]` for every document:
  heading path, level, short summary, `HW-UX-*`, `ruleRefs`, `mappingStatus`,
  heading-fragment anchor and `contentStored: false`.
- 1,164 subsections across 167 documents, without storing bodies/images/assets.
- `HW-UX-031` (`convenient-life`) covers all 25 subsections and maps every one
  to at least one `DW-AES-*` / `DW-A11Y-*` rule.
- Parent sections with no prose inherit descendant rules; sections with no
  honest mapping remain `unbound` rather than inventing evidence.
- `tests/design-knowledge.test.mjs` validates section shape, target coverage,
  rule closure and no-body fields.
- `docs/0.9.5-plan.md`.

## 0.9.4 — 2026-11-10

Design-knowledge ingestion (local only; not pushed).

### Added

- `docs/design-guide/index.json`: 167 official Huawei UX documents indexed from
  `llms/docs-ux-design.txt`, each with source URL, markdown sha256, byte count,
  fetch date, short summary, outline and `DW-*` rule references. **No document
  bodies, images or downloadable assets are stored.**
- `scripts/fetch-design-guide.mjs` for reproducible refresh.
- `docs/design-resources/index.json`: link-only cards for official design
  portal/resources, component/icon/template guidance, DevEco toolchain and
  accessibility; each card declares license, scope, usage and not-for.
- `docs/design-foundations.json` + generated `docs/design-foundations.md`:
  principles/layout/color/type/icon/motion/accessibility checklist, every item
  bound to an existing measurable `DW-AES-*` / `DW-A11Y-*` rule plus official
  guide references.
- `tests/design-knowledge.test.mjs`: citation-only/no-body checks, resource
  license/scope checks, rule/guide-reference closure and rendered-doc coverage.
- `npm run design:guide`, `design:foundations`, `design:check`.

## 0.9.2 — 2026-11-10

0.2.2 runtime peer alignment and boot verification.

### Changed

- `@deepseek-ai/cordis` peer: `~4.0.5 || ~4.1.0`.
- `@deepseek-ai/schemastery` peer: `~3.18.5 || ~3.19.0`.
- Dev dependencies pinned to the actually booted 0.2.2 pair:
  `@deepseek-ai/cordis@4.1.0`, `@deepseek-ai/dsh-tools@0.2.2-rc.1`,
  `@deepseek-ai/schemastery@3.19.0`.
- `@deepseek-ai/dsh-tools` peer stays `^0.2.1-rc.5` (host/market compatible
  with 0.2.1-rc.5 and 0.2.2-rc.1; rejects 0.3.0-rc.1).
- README install commands now use DSH `0.2.2-rc.1` and the engines range
  `>=0.2.1-rc.0 <0.3.0`.

### Changed tests

- `tests/market-compat.test.mjs` now evaluates the real verdict matrix with
  semver prereleases: compatible on 0.2.1-rc.5 and 0.2.2-rc.1, incompatible
  on 0.1.2 and 0.3.0-rc.1, old exact pin incompatible on 0.2.2-rc.1, and the
  handwritten `<0.3.0` peer admits 0.3.0-rc.1 while the caret does not.

### Verified

- Typecheck and build against `@deepseek-ai/dsh-tools@0.2.2-rc.1`.
- DSH boot on `0.2.2-rc.1` with this package (see `docs/0.9.2-runtime.md`).
- npm package `0.9.2`.

## 0.9.1 — 2026-11-10

DSH Market compatibility fix.

### Fixed

- `peerDependencies["@deepseek-ai/dsh-tools"]` changed from exact
  `0.2.1-rc.5` to `^0.2.1-rc.5`. DSH Market compares every
  `@deepseek-ai/dsh-*` peer against the **host** DSH version; the exact pin
  was classified as `aboveMax` on DSH `0.2.2-rc.1`, hiding the plugin as
  incompatible in discovery/install preflight.
- Added the missing catalog submission metadata instructions/doc; npm publish
  alone does not list a plugin in DSH Market (the catalog is curated by
  `awesome-dsh-plugin`).

## 0.9.0 — 2026-11-09

Device/automation foundations.

### Added

- Standalone CLI `bin/dwguard.mjs` (`dwguard-hmos`), no DSH process required:
  - `doctor`: Node, project structure, `.shared`, disk, `devecocli`, `hdc`,
    device/physical-device, device leases.
  - `review`: recompute evidence SHA-256/size, storedAs/path containment,
    manifest/audit/specVersion consistency, acceptance/rework consistency.
  - `bridge`: parse DevEco `outbox-deveco.md`, append events, enqueue
    `delivery-review` harness tasks with idempotent cursor.
  - `bench --faults`: built-in fault cases; `bench --device` runs device smoke
    (version/build/screenshot/layout) or reports `blocked` with exit 2.
  - `quickstart`: `devecocli create` + build a 10-minute sample project without
    hand-writing `entry/` or `AppScope/`.
- Tests for doctor, review hash tampering, bridge idempotency and fault bench.
- Docs: `docs/0.9.0-plan.md`, `docs/quickstart-10min.md`.

### Boundaries

- Physical-device evidence is only produced when a real device is connected;
  emulator-only runs report the device kind and do not claim physical coverage.
- `bridge` is a local file bridge; scheduling is left to Task Scheduler/cron or
  `scripts/harness-worker.mjs`.
- No cross-machine distributed state.

## 0.8.8 — 2026-11-08

DshHoms visual redesign — direction A, "precision console".

### Changed

- Client UI (`lib/client.js`, no data/flow changes):
  - near-black blue canvas with a subtle 24px grid behind the flow;
  - header actions grouped into one segmented control (workspace / 中-EN / refresh);
  - phase bar with semantic dot and mono workspace/version/round info;
  - next-action callout with a 2px accent rail;
  - refined node states (done/active/failed/pending), chips and live pulse;
  - history card with a timeline rail and mono timestamps;
  - monospace data/path/timestamp styling and improved secondary contrast;
  - `prefers-reduced-motion` still disables all motion.
- Palette moved to slate/cyan/emerald/amber/violet tokens.
- Docs: `docs/0.8.8-ui.md` + static preview `docs/assets/dshhoms-0.8.8.png`.

### Unchanged

- Workspace selection, language dictionaries/localStorage, 15s refresh, flow
  coordinates/rework loops, tools and audit logic.

## 0.8.7 — 2026-11-08

L4 evidence engineering (not an L4 certification).

### Added

- CI matrix: Ubuntu / Windows / macOS × Node 24, with `npm ci`, typecheck,
  build, stale-`lib/` check, tests and `npm pack` gate.
- `npm run soak:100`: sequential full-suite repeatability run with isolated
  `DSH_HOME` per round; writes `artifacts/soak/summary.json` and keeps failure
  logs as `artifacts/soak/round-<n>.log`. Result: 100/100 rounds, 16,800 test
  executions, 0 failures.
- Soak runner caps captured output and kills the process tree on timeout/overflow.
- Windows lock retry: `EPERM`/`EACCES` from an `open(..., 'wx')` lock race are
  treated as contention (found by soak round 6), not a fatal command error.
- `artifacts/` is ignored; soak evidence stays local.

### Notes

- CI matrix and soak close the repeatability/cross-platform/release-content
  evidence gap; real projects, physical devices, independent audit and external
  adoption are still required for L4.

## 0.8.6 — 2026-11-08

Release-pipeline and runtime hardening.

### Added

- Publish workflow now installs (`npm ci`), typechecks, builds, rejects stale
  committed `lib/` (`git diff --exit-code`), tests, verifies `tag ===
  package.json.version`, validates `npm pack` contents, then publishes.
- `pretest` builds before running tests; `prepublishOnly` runs
  typecheck/build/test/pack gate; `scripts/verify-publish.mjs` checks runtime
  assets and rejects `tests/` / `node_modules/` in the package.
- `scripts/verify-publish.mjs --tag=vX.Y.Z` for local/CI release checks.
- Bounded subprocess output (4MB total), process-tree kill on timeout/overflow.
- Screenshot validation (existence, non-empty, size, PNG/JPEG magic) for
  `screenshot` and pipeline screenshot/layout artifacts.
- Evidence `realpath` containment, rejecting symlink/Junction escapes.
- PNG decoder limits and 4MB HTTP response reader.
- Embedding/CLIP cache identity: provider + endpoint + model + modelVersion.
- Background `run/log` guard: checks every 5s, snapshots to `output.log.1` and
  truncates above `maxDevecoLogBytes` (default 10MB); `jobs`/`stop` clear it.

### Changed (breaking)

- Windows `cmd.exe` arguments containing `& | < > ^ % !` or newlines are
  rejected.
- Screenshot exit code 0 without a valid image is now a failure.
- Embedding cache schema is 2; old model-only caches are invalidated.
- `designEmbeddingModelVersion` / `designClipModelVersion` config added.

### Tests

- 168/168; added shell-metachar, screenshot-without-file, symlink evidence,
  PNG-dimension bomb, HTTP body cap, cache identity and publish-gate checks.

## 0.8.5 — 2026-11-08

Security hardening for the six release blockers found in the 0.8.0 review.

### Changed (breaking)

- `strictEvidence` defaults to `true`: must + pass requires `evidenceFiles` or a
  collector `observationRef`; self-report text is now an error, not a warning.
- `actual` must be structured for numeric assertions:
  `{ value, unit?, samples?, aggregation? }`. Free-text extraction of the first
  number is removed; unit mismatches fail; multi-sample performance values need
  `max` / `p95` / `mean`.
- Matrix audits validate `device` against `devicePool` and require the family to
  match; matrix must+pass also requires a collector `observationRef`, which
  validates the collector device and spec version.
- Board responses return workspace ids instead of absolute paths; the client uses
  `?workspace=<id>`.

### Added

- Design-pack import hardening: requested name must equal `pack.json.name`;
  `resolve`/`relative`/`realpath` containment; image sha256 validation; all paths
  are validated before any copy/write.
- Evidence bundle names are `evidence/000001-<sha256>.<ext>` and are created with
  `wx`; destination bytes are re-hashed.
- Per-device leases in `.device-locks/<hash>.json` with `token`, `jobId`,
  `acquiredAt`, `heartbeatAt`, `expiresAt`; `wx` acquisition, token-checked
  renew/release, background heartbeat, and different devices run independently.
- State `revision` + lock-protected updates; atomic id reservation; per-dimension
  progress files `audit-progress/<specVersion>/<dimension>.json`.
- `commandId` on every tool via the idempotency ledger; re-submitting an id
  returns the first result instead of repeating bookkeeping.
- Board: loopback-only by default, optional `boardToken` (`x-dwguard-token`),
  Host/Origin checks, registered-workspace allowlist, no absolute workspace
  paths in responses.
- `observationRef` support for collector evidence.

### Tests

- 161/161; added collision/path-traversal, strict evidence, structured actual,
  device pool, per-device lease/background lifecycle, state CAS, index
  reservation, progress split, commandId replay and board auth regressions.

## 0.8.0 — 2026-11-06

The recovery/knowledge/execution release. This is a developer-side AI-native
harness; app-side AI is explicitly out of scope (a phone is not a development
runtime).

### Added

- **`dwguard_harness`** (16th tool): durable `.shared/harness/run.json` with
  `checkpoint` / `resume` / `retry` / `fail` / `fallback` / `close`; a persistent
  `.shared/harness/queue.json` with `enqueue` / `queue` / `claim` / `complete` /
  `task-fail` and lease expiry. `scripts/harness-worker.mjs` can be scheduled by
  Windows Task Scheduler/cron to claim/resume without a human opening a round.
  Resume checks specVersion/iteration and marks stale runs; retry stops at
  `harnessMaxRetries` and turns into a human decision.
- **Knowledge/SOP library**: 14 SOPs (`knowledge/sops.json`) + 32 engineering
  facts (`knowledge/engineering.json`), searchable through
  `dwguard_knowledge action:"sops" / "sop" / "engineering"`. Covers environment,
  build/sign, install/launch, functional/aesthetic/accessibility/performance,
  regression, release/AGC and bugfix.
- **Execution pipeline**: `dwguard_deveco action:"pipeline"` runs
  `sign → build → run → screenshot → layout`, writes per-step evidence to
  `artifacts/deveco-<n>/pipeline.json`, stops at the first failure, supports
  `resume: true`, and automatically tries `devecocli → deveco-mcp → hdc+hvigor`
  (hdc screenshot/layout adapters verified on the emulator; every tier attempt is
  recorded). `sign` runs `devecocli signature generate`.
- **CLI/device verification**: `docs/0.8.0-verification.md` records the real
  `devecocli 1.3.10` + Pura 90 emulator run, including the API-level mismatch,
  sign-before-build fix, device-name quoting fix and layout-notice parsing.
- `harnessMaxRetries` (default 3), `devecoMcpCommand`, `hdcPath`,
  `hvigorPath` config.

### Boundaries

- Pipeline output is execution evidence, not acceptance; `dwguard_audit` still
  decides.
- No app-side AI / Intent / on-device model integration.
- No cross-machine distributed run state; multi-project runs isolate their
  `.shared` and serialise device access via the existing device lock.
- `deveco-mcp` is a configurable tier; its concrete command interface was not
  available on this machine.

### Tests

- Harness recovery (cross-instance resume, stale run, retry budget, fallback),
  queue lease/expiry/worker, knowledge/SOP counts/search, pipeline order/failure/
  resume/automatic hdc fallback and tool registration; suite is now 147/147.

## 0.7.1 — 2026-11-04

Documentation patch only. No runtime, API, schema or recommendation behavior changed.

### Fixed

- Architecture diagram now includes the design-reference/paradigm-pack branch above
  `## 安装`; the acceptance-only ASCII flow and DshHoms screenshot are labelled as
  the acceptance main loop (not the full current map).
- Stale “three skills” comments in `cordis.patch.yml`, the agent preset and the
  plugin entry comment are now “four skills”.
- `docs/benchmark-integrations.md` and `docs/learning-backlog.md` are clearly
  marked as 0.3 baseline snapshots, so their old tool counts/“weakness” notes are
  not read as 0.7.x behavior.
- Install/publish notes updated for the published 0.7.x packages.

### Tests

- No code change; suite remains 135/135.

## 0.7.0 — 2026-11-04

The pack lifecycle release: paradigm packs get a registry, supersedes, schema v2
and migration, portable import, pack-level feedback, and a top-3 benchmark.

### Added

- **Pack registry**: `.shared/design-packs/index.json` records status
  (`draft`/`paradigm`/`superseded`), module/tone/density, card ids, evidence,
  supersede links and feedback. `pack registry` prints it; `pack list` shows v2
  status/module columns.
- **`supersedes`**: `capture-pack supersedes:"old-pack"` marks the old pack
  `superseded`, records `supersededBy`, blocks its learned card, and keeps the
  old pack files for audit trail.
- **Schema v2 + migration**: packs are written as `schemaVersion: 2` with
  `status`, `cardFiles`, audit/confirmation evidence, preview, why/cost and
  `feedback`. `pack migrate packName:"..."` upgrades v1 packs to inbox-compatible
  cards + v2 metadata; without evidence the migrated pack stays `draft`.
- **Import path rewrite**: `pack import` copies the pack preview into the target
  project and rewrites card preview paths to
  `design-packs/<name>/preview/index.html`; missing previews are dropped instead
  of leaving broken paths.
- **Pack-level feedback**: `pack-feedback packName:"..." verdict:"useful"|"off"`
  updates registry counts/score and the learned card weight (bounded), and
  appends to `.shared/design-packs/feedback.jsonl`; `recommend` includes the
  feedback score in pack ranking.
- **Recommendation benchmark**: `benchmark suite:"design-library/benchmarks/recommend.json"`
  evaluates top-3 pack hits and writes `artifacts/recommend-benchmark.md`;
  `benchmarks/recommend-2026.json` is the template.
- Brief/recommend output now understands `packRef`/`componentIds` and
  `supersededBy`.

### Tests

- Registry/supersedes, pack feedback, v2 migration, import preview rewrite and
  benchmark cases added; suite is now 135/135.

## 0.6.8 — 2026-11-04

The recommendation loop: cards now know their module, tone and density, can carry
an HTML visual reference, and the accepted design freezes into a reusable pack.

### Added

- **Card metadata**: `moduleTags`, `tone`, `density` (`low|medium|high`) and a
  `preview` path (`.shared`-relative HTML, visual reference only). `colorProfile`
  (`temperature` / `contrast`) is derived from `tokens.palette`, never hand-written.
  Ingest normalizes tags, ignores invalid density/preview fields with warnings, and
  the new fields participate in `search` filters and ranking context.
- **`recommend`**: builds up to 3 diverse, explainable options from requirement,
  module, app type, platform, tone, density and brand colours; each option carries
  anchor/principle/anti-pattern ids, tokens, why, cost and preview. Writes
  `tasks/design-options.md` + `.shared/design-library/recommendations.json`.
- **`capture-pack`**: with `confirmed: true` **and** a passed four-dimension audit
  plus a matching `dwguard_confirm` record, freezes the selected option into
  `.shared/design-packs/<name>/` (`README.md`, inbox-compatible
  `cards/*.meta.json`, `pack.json` with audit/confirmation hashes, optional
  `preview/index.html`), then appends a `paradigm` card (`范式包 · <name>`,
  weight 1.2, `packRef`/`componentIds`) so later recommendations can learn from
  the accepted version. Without the gates, capture-pack refuses.
- Brief card details now render module/tone/density/color profile and the preview
  path, with an explicit “visual reference, do not copy code” note.
- `dwguard_design` description/params updated; the recommendation and capture flow
  is covered by two new tests.

### Tests

- New metadata/colour-profile/filter case and a recommend → capture-pack → learned
  project-card case; suite is now 133/133.

## 0.6.7 — 2026-11-04

The principle-layer release: abstract aesthetics from art/award curation become a
first-class card type with measurable proxies, while pattern cards keep owning
implementation and anti-patterns keep owning the hard gate.

### Added

- **`kind: principle` cards** (`PR-*` namespace) with `principle`,
  `perceptualEffect`, `proxies`, `applications`, `misuses` and optional
  `checklist`/`antiPatterns`. Ingest refuses a principle without at least one
  proxy/checklist item, so an unfalsifiable adjective cannot enter the library.
- **Dual-channel brief**: `tasks/design-brief.md` now has
  「0.2 设计原则（方向）」 (up to `designPrincipleCards`, default 3) next to brand
  constraints and pattern cards; principles never mix into the pattern result
  list, and dispatch inherits the same brief.
- **`principleRefs`**: aesthetic criteria/checks can reference `PR-*` cards as
  direction/contrast. Spec/audit validate reference integrity (format, existence,
  active status) and render a 「原则对照」 column plus
  `audit-<n>.json`'s `design.principles[]`; principle text itself is **not** a
  hard pass/fail criterion.
- **`awards-curation` skill** (4th bundled skill) and
  `benchmarks/awards-2026.json` with 20 benchmark queries for recall evaluation.
- `DESIGN_ENGINE_VERSION` → `0.6.7`.

### Tests

- New principle round-trip/brief/spec/audit case plus a benchmark schema test;
  suite is now 131/131.

## 0.6.6 — 2026-11-03

The multimodal-embedding release: DashScope native multimodal embeddings become a
first-class provider, one model can embed both text and images, and hybrid search
now expands recall semantically instead of only reranking lexical hits.

### Added

- **DashScope multimodal provider**: `designEmbeddingProvider` / `designClipProvider`
  accept `dashscope`; native endpoint
  `POST /api/v1/services/embeddings/multimodal-embedding/multimodal-embedding`
  with `{model, input:{contents:[{text}|{image}]}}` →
  `{output:{embeddings:[{index,embedding}]}}`. Images are sent as
  `data:image/png;base64,…`; text hybrid uses the same native contents protocol,
  so `qwen3-vl-embedding` / `tongyi-embedding-vision-flash` can serve both text
  and image spaces. Endpoint defaults to the official native URL when the
  provider is `dashscope`; keys still come from env vars.
- **Semantic recall expansion**: hybrid now embeds every eligible card
  (title/summary/rationale/tokens/tags/stylePriority/donts, cached), takes a
  semantic top-30, unions it with the BM25 top-30, and only then blends
  `(1-w)×BM25 + w×cosine`. Cards with zero lexical overlap are now reachable.
  Successful runs report `hybrid 召回：lexical X + semantic Y（并集 Z）` and no
  longer keep the stale “not configured/fallback” note.
- `qwen3.7-text-embedding-flash` is no longer part of the recommended stack; the
  same multimodal model can serve text and image embeddings.
- `DESIGN_ENGINE_VERSION` → `0.6.6`.

### Tests

- Two DashScope native-contract cases (text hybrid + imageText) run against
  loopback stubs, plus a zero-lexical-overlap recall case; suite is now 129/129.
- Live native multimodal calls are **not** claimed: the test account currently
  returns HTTP 400 (account good-standing/overdue) for
  `tongyi-embedding-vision-flash` and HTTP 403 (free quota exhausted) for
  `qwen3-vl-embedding`. The models/endpoint exist; quota must be enabled for
  live verification.

## 0.6.5 — 2026-11-03

The inheritance + portability release: anti-patterns follow their design cards
into the audit checklist, image search gains an optional multimodal ranker, and
whole card libraries can move between projects.

### Added

- **AP auto-inheritance**: referencing a `DSG-*` card now pulls that card's
  `antiPatterns` into the spec validation and audit checklist (derived, not
  frozen into `spec.json`). `spec.md` lists `criterion ← designRef → AP`; reports
  mark inherited refs as 「（继承 DSG-xxxx）」; `audit-<n>.json` adds
  `source: explicit|inherited` and `inheritedFrom`. Missing/blocked APs anywhere
  in the chain fail both spec and audit.
- **CLIP / multimodal search**: optional `designClipEndpoint` (documented
  `POST {model, images?, texts?}` → `{imageEmbeddings?, textEmbeddings?}`
  contract), `designClipModel`, `designClipApiKeyEnv`, `designClipTimeoutMs`,
  `designClipWeight`. `search image:` blends perceptual and CLIP scores;
  `search imageText:` does text→image. Vectors cache in `clip-embeddings.json`;
  image search falls back to pHash if CLIP fails, text→image reports a clear
  error. `query.mjs` stays lexical.
- **Design card packs**: `dwguard_design pack list/export/import` with a global
  `designPacksDir` (default `~/.dsh/dwguard/design-packs`). Export writes
  `pack.json` + `refs/<sha>` for active cards; import (requires
  `confirmed: true`) assigns fresh ids, preserves kind/brand/tokens/source,
  dedupes semantically, copies images and rebuilds the index.
- `DESIGN_ENGINE_VERSION` → `0.6.5`.

### Tests

- `tests/design.test.mjs` gains AP inheritance, pack export/import and CLIP
  text→image/image-search/fallback/cache cases; suite is now 127/127.

## 0.6.4 — 2026-11-03

The adversarial-knowledge release: anti-patterns become first-class acceptance
gates, retrieval can rerank semantically or by image, and a project's aesthetic
profile can be exported as a reusable template.

### Added

- **Anti-pattern gate**: criteria/checks accept `antiPatternRefs` (`AP-*` only,
  aesthetic criteria only); `dwguard_spec` and `dwguard_audit` reject missing or
  blocked refs, reports render a 「反模式对照」 column, and
  `audit-<n>.json` records `design.antiPatterns`. `library ingest` warns when a
  pattern references an AP card that has not been ingested yet.
- **Hybrid semantic rerank**: optional OpenAI-compatible embedding endpoint
  (`designEmbeddingEndpoint`, `designEmbeddingModel`,
  `designEmbeddingApiKeyEnv`, `designEmbeddingTimeoutMs`,
  `designEmbeddingWeight`). Lexical top-30 candidates are reranked by cosine
  similarity, cached in `design-library/embeddings.json`; missing timeout/errors
  fall back to lexical with an explicit note. `query.mjs` stays lexical and the
  brief marks the DSH ranking as authoritative.
- **Search by image**: zero-dependency PNG decoder (`src/image.ts`, 8-bit
  non-interlaced gray/RGB/palette/GA/RGBA) computing a DCT pHash plus a 64-bin
  RGB histogram; `dwguard_design search` accepts `image` (a `.shared/` PNG) and
  ranks cards by `0.6 × pHash similarity + 0.4 × histogram intersection`.
  Features are cached in `image-features.json`; unsupported/corrupt images and
  path escapes are refused. DSH-only (the CLI stays text-only).
- **Cross-project aesthetic templates**: `dwguard_aesthetic template
  list/get/export/import` with a global directory
  (`aestheticTemplatesDir`, default `~/.dsh/dwguard/aesthetic-templates`).
  `import` requires `confirmed: true`; `merge` supersedes conflicting local
  entries and skips duplicates, `replace` swaps the whole profile; history is
  appended to `knowledge/aesthetic-history.jsonl`.
- `DESIGN_ENGINE_VERSION` → `0.6.4`.

### Tests

- `tests/design.test.mjs` gains eight 0.6.4 cases (AP spec/audit gates + report,
  hybrid rerank unit + cache + loopback HTTP + fallback, PNG pHash/histogram,
  image search, template export/import); suite is now 124/124.

## 0.6.3 — 2026-11-03

The structured-knowledge release: design cards get business dimensions and
anti-pattern references, brand constraints are injected into every brief, the
round has hard retrieval/audit budgets, and a failed aesthetic audit now feeds
the next brief's retrieval instead of only listing what went wrong.

### Added

- **Structured cards (A)**: `DesignCard` accepts `stylePriority`,
  `antiPatterns` (`AP-*` refs), `checklist` and `dimensions`
  (`appType` / `platform` / `style`); `search`/`query.mjs` gain matching
  filters (`appType`, `platform`, `style`, `kind`), with `kind: anti-pattern`
  cards in the `AP-*` namespace and the default search restricted to patterns.
- **Brand / business cards (B)**: `source.kind: brand` cards carry
  `positioning`, `audience`, `constraints`, `bannedStyles`; `generateDesignBrief`
  force-injects up to `designBrandCards` active brand cards into a
  「品牌与业务约束（强制注入）」 section, regardless of retrieval score. Brand
  cards are excluded from normal pattern search and queried explicitly with
  `kind: brand`.
- **Orchestration budgets (C)**: `maxAuditRounds` (default 5) and
  `maxDesignSearches` (default 12); state tracks `roundAudits`,
  `roundDesignSearches` and lifetime `designSearches`; `dwguard_spec` resets the
  per-round counters, `dwguard_audit`/`dwguard_design` refuse past the cap, and
  `dwguard_status` shows 「本轮预算：审计 N/M · 设计检索 N/M」 plus a stop action.
- **Rework → retrieval bridge (F)**: a failed audit writes
  `design-library/rework-suggestions.json` (one query + refs per failed
  aesthetic criterion), the rework order gets a 「2.5 设计参考建议」 section, and
  the next `brief` renders 「0.5 上一轮返工定向参考」 with targeted top-2 hits;
  a passing audit clears the queue.
- `DESIGN_ENGINE_VERSION` → `0.6.3`; card chunks include the title, and search
  results/list/stats expose the effective card kind.

### Tests

- `tests/design.test.mjs` gains five 0.6.3 cases (A schema+filters+CLI parity,
  B brand validation/forced brief injection, C search budget + reset, C audit
  budget + status, F rework queue → brief → clear); suite is now 116/116.

## 0.6.2 — 2026-11-03

The design-reference release: "what should it look like" becomes a shared,
retrievable and citable asset — one deterministic index read by both agents,
with design references wired into the four-dimension gate.

### Added

- **`dwguard_design`** (the 15th tool): `library init` writes
  `.shared/design-library/` (manifest / chunks / index) and generates a
  dependency-free read-only `query.mjs`; `library ingest` seeds cards from the
  aesthetic rule catalog and `inbox/*.meta.json` (images are copied into `refs/`
  by sha256); `library list`, `search` (deterministic BM25 + token/tag/profile
  boosts), `stats`.
- **Design brief + dual-agent channel (P1)**: `brief` writes
  `tasks/design-brief.md` and appends an `inspiration` outbox record;
  `dwguard_dispatch` generates and embeds the brief automatically; DevEco can
  append a `design-request` and `brief --request q-1` answers it;
  `dwguard_status` lists unanswered design requests in its next action.
- **Protocol v2.1**: new outbox kinds `inspiration` and `design-request`
  (append-only, `inspiration` answers carry `re=#q-N`).
- **`designRefs` gate (P2)**: criteria/checks may reference `DSG-*` cards;
  `dwguard_spec` validates they exist and are active (unknown/blocked are
  errors), the audit gate rejects missing/blocked refs, and audit/acceptance
  reports render a 「参考对照」 column; `audit-<n>.json` records
  `design.refs` (title/license/tokens).
- **Feedback + capture (P3)**: `feedback` applies `useful / off / block /
  unblock` (weight ×1.1 / ×0.8 inside 0.5–1.5, block hides the card, ledger in
  `feedback.jsonl`); `capture` (after a passing audit + user confirmation)
  stores the visual baseline as a `project` card, deduped by baseline hash.
- Config: `designTopK`, `designMaxChunks`, `designRanker` (`lexical` default,
  `hybrid` reserved with explicit fallback), `designBriefCards`,
  `designLicenseRequired`; paths for `design-library/` and `design-brief.md`.
- `hybrid` is accepted by the interface but falls back to lexical in 0.6.2 and
  says so in the result notes; no vector database, no model calls, no network.

### Tests

- `tests/design.test.mjs` (18 cases): RAG-A deterministic re-ingest, RAG-B
  24-card/8-query top-3 + stability, RAG-C path isolation + read-only search,
  RAG-E CLI parity, standalone CLI/licence/empty-query, hybrid fallback,
  P1 brief + design-request round-trip + dispatch embedding + empty-library
  behaviour, P2 spec/audit designRefs gates and report column, P3
  feedback block/unblock/weight and capture prerequisites/dedup.
- Full suite: 111/111.

## 0.6.1 — 2026-11-03

The aesthetic-learning release: preferences become a first-class, auditable
record instead of a fresh argument every round. `learn` only proposes; the user
chooses; only then is the profile written.

### Added

- **`dwguard_aesthetic`** (the 14th tool), four actions:
  - `profile` (`list` / `get` / `write` / `remove`): writes require a `source`
    and a `confidence`; a write without a source is rejected. `remove` only
    marks the entry `superseded` — history is never deleted.
  - `learn`: deterministic extraction (clause split, area keywords, numbers,
    units, colours). Default returns proposals/conflicts and writes nothing;
    `apply` requires `confirmed: true`; a same-area value conflict requires a
    `choice`, the loser is marked `superseded` and the decision is appended to
    `aesthetic-history.jsonl`. Confidence: confirm +0.1 / reject −0.2 / repeat
    +0.05, clamped to 0–1.
  - `baseline` (`save` / `list`): saving is refused unless the current pack has
    a passing audit **and** a user confirmation; bounds JSON and an optional
    screenshot are copied into `artifacts/visual-baseline/<specVersion>/` with
    their SHA-256.
  - `compare`: numeric layout-tree diff — spacing/radius ±2vp, font size and
    colours zero tolerance; result is written to
    `artifacts/aesthetic/compare-latest.json`.
- **`profileRef` on criteria/checks**: `dwguard_spec` accepts an aesthetic
  profile reference (`AES-RADIUS-01`) and warns (`W_AEST_PROFILE_HINT`) when an
  aesthetic criterion ignores an existing preference; malformed refs are
  rejected. The audit gate refuses a `profileRef` that is missing or
  `superseded`, and both the audit and acceptance reports render an
  「审美档案」 column plus a 「审美基线差异」 section; `audit-<n>.json` records
  `aesthetic.profileRefs` and the latest `compare`.
- **Cold start**: `learn` (`coldStart: true`) seeds palette / spacing / radius /
  type from the project's `resources/base/element/color.json` and `float.json`.

### Fixed

- `learn` no longer mis-assigns numbers when a sentence mixes areas with `、`
  or an ASCII comma: the clause splitter handles those separators and each
  number binds to the nearest preceding keyword (falling back to the nearest
  following one), not to whichever keyword sits furthest right.
- Conflicts are resolved per area: `choices: { radius: "20vp", spacing: "12vp" }`
  resolves several conflicts in one confirmed call, while a single `choice` that
  matches more than one conflict is refused instead of silently replacing a
  preference the user never chose.
- Rejection evidence naming the value the profile already holds now lowers
  confidence (−0.2) instead of raising it (+0.05); `AEST-C`'s negative delta is
  reachable from product code.
- `profile write` refuses to overwrite an unparseable profile, requires
  `confirmed: true` when it would replace an active value, and the JSON block is
  written as marker + single line so backticks in a decision can no longer close
  the fence early and silently empty the profile.
- `compare` is unit-aware: `vp` and `dp` are equivalent, any other mismatch
  (`px`/`pt`/`fp` vs `vp`) fails with 「单位不一致」; a baseline with no
  measurable fields fails instead of passing zero rows; results are kept per
  page/state and every comparison is attached to the audit, whose report now
  states failed compares in the conclusion and the residual-risk section
  (no more “通过 + 未通过” contradiction, no duplicated heading).
- Baseline index entries with `.` / `..` names are rejected, and file stems carry
  a short hash so `a.b` and `a_b` cannot overwrite each other.
- Cold start scans `<module>/src/main/resources/base/element`,
  `entry/src/main/resources/...` and `AppScope/resources/...`, and lists the
  searched roots when nothing is found.
- Release helper: syncs the lockfile's version fields, builds before writing the
  bumped version files, and a dry run prints the computed version even when the
  CHANGELOG section is missing (`npm run release:dry` no longer always exits 1).

### Tests

- `tests/aesthetic.test.mjs`: all eleven acceptance criteria (AEST-A … AEST-K)
  plus deterministic extraction — profile write/read, learn-never-writes,
  confidence deltas, same-area conflicts, apply-with-choice, baseline
  prerequisites, compare thresholds, `profileRef` gate, cold start, report
  rendering, no-source rejection.
- `tests/version.test.mjs` + `tests/release.test.mjs`: release hygiene — README
  version pins and package-name spelling must track `package.json`, and a bump
  must find a CHANGELOG section for the target version.
- `npm test` is now self-contained: the host test packages are devDependencies,
  a committed `package-lock.json` pins the tree (`npm ci` in CI), and the
  `pretest` preflight prints the exact install command instead of an
  `ERR_MODULE_NOT_FOUND` stack when they are missing.

### Changed

- Tool count 13 → 14; README, preset comment and the `dwguard-hmos` skill are
  updated. `scripts/release.mjs` now syncs README version references on bump.

## 0.6.0 — 2026-11-02

Device-matrix release: every verdict now records **which device and screen family**
it came from, and adaptation criteria cannot be certified on a single screen.

### Added

- **Host-memory-aware device policy**: `hostMemoryGb` (0 = auto-detect via
  `os.totalmem()`), `deviceMode` (`auto` / `single` / `matrix`),
  `matrixMinMemoryGb` (default 32). `< 32GB` forces single-device verification
  (16GB machines get a warning if a matrix is configured); `>= 32GB` enables the
  matrix. Auto concurrency is memory-scaled (32GB → 2, 64GB → 4).
- **Huawei screen-family matrix**: `phone` / `widefold` / `foldable` /
  `triplefold`. `matrixScope` defaults to function/performance on the bar phone
  and aesthetic/accessibility across all four families.
- **Audit evidence carries the device**: `dwguard_audit` checks accept `device`
  and `family`; in matrix mode both are required, and the gate refuses a missing
  family (`allowMissingMatrixFamilies: true` downgrades it to a warning written
  into the report).
- **Reports**: `audit.json` records `devices[]`; audit and acceptance reports
  render a 判据 × 屏幕族 matrix and a device list.
- **Serial device access**: `dwguard_deveco` defaults to the pool's bar phone and
  serialises device actions through `.shared/.device-lock.json`; a lock older
  than `deviceLockTimeoutMs` is reclaimed.
- **Status**: `dwguard_status` shows host memory, effective mode, matrix gaps and
  the current device lock.

### Changed

- Coverage rolls up one verdict per criterion (single mode) or one per
  criterion × screen family (matrix mode).

### Compatibility

- Empty `devicePool` + `single` mode behaves like 0.5.0; packs written earlier
  need no migration. `checks[].device/family` are optional outside matrix mode.

## 0.5.0 — 2026-11-02

The "assertions" release: a criterion that states a number can now be judged by
the audit gate itself instead of by an auditor's prose, and evidence gathering
gets a repeatable script template plus external interaction-trace recipes.

### Added

- `dwguard_spec` criteria accept an optional `assertion`: `matcher` (`equals` /
  `contains` / `regex` / `range` / `gte` / `lte` / `oneOf` / `present`) plus
  `expected` / `min` / `max` / `unit` / `source`. Invalid assertions (unknown
  matcher, `range` without bounds, bad regex…) are rejected before the pack is
  frozen.
- `dwguard_audit` checks accept `actual` (the measured value). For a criterion
  with an assertion the gate recomputes the verdict, stores it in
  `assertionVerdict`, refuses a `pass` that contradicts the assertion or omits
  `actual`, and warns when a `fail` contradicts a passing assertion.
- `tasks/spec.md` and the Goal brief render an「断言」column; audit, acceptance
  and rework documents render 断言 / 实测值 / 断言判定 columns.
- Proposal + migration notes: `docs/0.5.0-assertion-plan.md`; guidance added to
  the `hmos-acceptance-rubric` and `hmos-audit-playbook` skills.
- **P1** — evidence-gathering script template in `skills/hmos-audit-playbook.md`
  §12: beforeAll / afterAll, `waitForIdle` (layout-stability check), retry budget
  (`attempt=n/3`), and a popup rule table (privacy / permission / upgrade / lock
  screen).
- **P2** — interaction-trace recipe in `docs/perf-baseline.md` §4: external fps
  and jank buckets (`hidumper -s RenderService -a 'fps|hitchs <bundle>'`),
  `hitrace` capture as review material, and click→usable-layout timing as
  `actual` (app-side `hiTraceMeter` marks are auxiliary only).

### Changed

- Rework orders now include a「闸门问题」section so gate errors (not only failed
  criteria) reach the executor.
- `W_CRITERION_NO_ASSERTION` nudges `must` criteria that state a number but carry
  no assertion.

### Compatibility

- `assertion` / `actual` are optional: packs written by 0.4.x keep working
  unchanged, and older readers simply ignore the new fields.

## 0.4.2 — 2026-11-01

Documentation sync release — no code changes. Brings the npm README up to date
with the actual tool count.

### Fixed

- README (zh/en) and the preset comment now say **13 tools**: `dwguard_audit_dimension`
  was missing from the count (`dwguard_spec`, `prereview`, `dispatch`, `shadow`,
  `scan`, `rules`, `deveco`, `audit_dimension`, `audit`, `calibration`, `confirm`,
  `knowledge`, `status`).
- README version pins and npm links point at 0.4.2.

### Changed

- `publish.yml` now checks the registry first and **skips publishing when the
  version already exists**, so re-tagging / force-moving an already published
  release no longer produces a failed workflow (and a failure email).

## 0.4.1 — 2026-11-01

The install-path release: the plugin ships on npm, and the install docs now match
how DSH actually manages profiles.

### Added

- npm publication (`dwguard-dsh-hmos` on the public registry; installed with
  `dsh plugin add dwguard-dsh-hmos` in CLI profiles or the **Plugins → Add
  plugin** dialog in the desktop app) plus an npm badge in both READMEs.
- Trusted publishing (OIDC) for the tag-triggered publish workflow: no
  long-lived `NPM_TOKEN` secret, and provenance is attached to every publish.

### Fixed

- Install/uninstall docs: `desktop` is managed exclusively by the Desktop app and
  `dsh plugin --profile desktop …` is rejected by the CLI. Desktop users install
  from the sidebar **Plugins → Add plugin** dialog; CLI profiles (`web` / `tui` /
  `headless`) keep using `dsh plugin --profile <name> add …`. Verified end-to-end
  against DSH `0.2.1-rc.5`: registry install, profile bundle reconciliation
  (`dsh.profile.bundles` gains the package), no `--allow-version` exemption
  needed (`engines.dsh` matches).

## 0.4.0 — 2026-11-01

The "learn the docs" release: backlog items become cited rules or explicit
documentation, and the rule catalog grows to 75 entries (66 with official
citations).

### Added

- **ArkUI V2 rules** — `STATE-06` @Monitor scope, `STATE-07` @Computed purity,
  `STATE-08` @Provider/@Consumer constraints, `STATE-09` V1→V2 component-by-component
  migration.
- **Accessibility depth** — `A11Y-13` 2x font layout; `scripts/a11y-walkthrough.md`
  (screen-reader walkthrough with evidence naming); `dwguard_deveco a11y`
  snapshot (layout tree + accessibilityId + static accessibility scan).
- **Design components** — `AES-13~21`: list row heights, text box, dialog,
  title bar, bottom tabs, switch, progress, Symbol icons, card-style lists.
- **Performance templates** — `docs/perf-baseline.md`: device matrix, cold-start
  five stages, long-frame collection, memory/package-size templates.
- **AGC + privacy** — `AGC-01~09`: release signing/debuggable, first-launch
  privacy policy, permission denial behavior, sensitive-permission purpose &
  minimization, store-listing consistency, test account, privacy "double list",
  no review-bypass updates, ad-law wording. Checklist in
  `docs/agc-publishing.md`, sourced from Huawei `50104` / `50170` / `faq-05`.

### Changed

- Rule catalog: 52 → **75** rules; cited 43 → **66** (function 30, aesthetic 21,
  performance 11, accessibility 13).
- Test suite 49; docs/rule-sources, learning-backlog and 0.4.0-plan updated.
- npm publish workflow now skips publishing when `NPM_TOKEN` is absent (tagging
  no longer fails on a missing secret).

## 0.3.0 — 2026-11-01

The hybrid-executor release: the IDE agent stays the visual judge, a CLI agent
can implement, and DevEco CLI becomes a first-class evidence source.

### Added

- **IDE-first executor routing** — `executor: auto` (default) keeps DevEco Code
  first; CLI only takes over when the pack has no visual `must` criterion and the
  requirement/spec/constraints clearly ask for batch / regression / CI work.
  A pack can pin `executor: ide | cli`; explicit options still win.
- **Executor modes** — `executor: ide | cli`. In `cli` mode `dwguard_dispatch`
  also writes `tasks/cli-brief.md` with the `devecocli` command contract
  (`build` / `run` / `run --apply` / `log` / `device`), while visual evidence
  stays on DSH's side.
- **`dwguard_deveco`** — evidence adapter over DevEco CLI:
  `env / build / run / log / lint / device / uiHelp / ui / attach / jobs / stop`.
  Every run records the exact command, exit code, duration and output under
  `artifacts/deveco-<n>/` (`result.json` + `output.log`) and can be cited from
  `checks[].evidenceFiles`.
- **Device evidence** — `screenshot` / `layout` / `verify` run the real
  `devecocli ui screenshot|layout` and `devecocli verify --test-plan` commands;
  screenshots land in `artifacts/devshots/`, layout JSON in
  `artifacts/deveco-<n>/layout.json`. Verified against `devecocli 1.3.10` on
  Windows (`env`, `device list`).
- **Async jobs** — `background: true` on build/run/log starts `devecocli`
  detached, returns a job id immediately, and `jobs` / `stop` manage it — long
  builds no longer block the DSH conversation.
- **Auto-detect binary** — `devecocli` is resolved from `devecocliPath`, the npm
  global bin (`%LOCALAPPDATA%\Programs\nodejs\devecocli.cmd`,
  `%APPDATA%\npm\devecocli.cmd`), then PATH.
- **Evidence reuse** — `dwguard_deveco attach` registers an existing build/deploy
  log as evidence without rebuilding, avoiding duplicate builds.
- **Watchdog** — `dwguard_status` flags a dispatched round with no ack/delivery
  after `stallMinutes` (default 30), in both Chinese and English next actions.
- **Event wait** — `dwguard_status waitSeconds` long-polls for a new delivery
  (0–120s), a lightweight "delivery event" subscription.
- **Panel language toggle** — `中 / EN` button before refresh, persisted in
  `localStorage`; phase, next action and history labels switch together
  (`board.nextEn`, `history[].labelEn`), with host-language default.
- **Device UI probe** — `uiHelp` captures `devecocli ui --help` so the agent can
  learn the installed CLI's UI interface before calling `ui`.

### Changed

- README (zh + en) documents the hybrid mode and the new tool; config gains
  `executor` and `devecocliPath`.
- Test suite 39 → 48 (CLI brief, deveco env/failure/missing binary, unsafe args,
  IDE-first routing, attach reuse, background jobs, device actions, stall watchdog).

## 0.2.0 — 2026-11-01

The hardening release: the framework stops trusting prose and starts recording
evidence, rules, round boundaries and gate accuracy.

### Added

- **Evidence bundles** — `dwguard_audit` accepts `checks[].evidenceFiles`
  (relative to `.shared/`), copies them into `artifacts/audit-<n>/evidence/`,
  records SHA-256 in `manifest.json`, and refuses missing or oversized files
  (20 MB per file, 100 MB per bundle).
- **Independent static scan** — `dwguard_scan` with eight rules and stable IDs
  (`STATE-NESTED-01`, `ARKTS-ANY-001`, `ARKTS-IMPORT-KIT`, `ARKTS-V1V2-MIX`,
  `OHPM-FAKE-001`, `PERF-LIST-FOREACH`, `LIFECYCLE-TIMER`, `A11Y-TEXT-001`).
- **Rule catalog** — 41 rules with `citation` (official URL + section + version);
  `dwguard_spec` validates `ruleId`, findings reject unknown IDs.
- **Rules + corpus tool** — `dwguard_rules list|get|search` over the catalog and
  a local official-docs corpus (`docsDir` / `DWG_DOCS_DIR`).
- **Protocol v2** — outbox records carry `kind · #id · from/to · re`; `ack` and
  deliver records are matched by `re=`; un-acked dispatches are reported for the
  current round only.
- **Shadow review** — `dwguard_shadow` runs during `dispatched`/`rework`
  (incremental scan, optional UI tree via a manual path or the host's
  `harmony_ui_tree`), writes `artifacts/shadow-<n>.json`, and sends only **new**
  must-level risks to the outbox.
- **User confirmation as state** — `dwguard_confirm` records `accept` /
  `new_round`, bumps the iteration, and adds a `confirmed` phase.
- **Calibration ledger** — every audit/confirmation appends to
  `knowledge/calibration.jsonl`; `dwguard_calibration report|miss` shows the
  per-dimension miss rate.
- **Board history timeline** — the panel lists recent prereview / dispatch /
  audit / rework / shadow / confirmation events.
- **Panel polish** — English dictionary (host language), `role="status"`
  announcements, `prefers-reduced-motion` support.
- **Engineering** — CI workflow, release script, English README, client wiring
  tests.

### Changed

- Round isolation: a new task pack version no longer inherits the previous
  round's prereview/audit verdicts (`specVersion` scoping + per-round counters).
- `dwguard_dispatch` requires a passing prereview **for the current pack**.
- `STATE-002` was removed: current ArkUI observes `@State` array APIs
  (`push`/`pop`/`splice`…). The real trap is nested property assignment, now
  `STATE-NESTED-01`.
- The sidebar entry and board are documented as `DshHoms`; the board runs
  top-to-bottom with parallel rows and return edges.

### Fixed

- The scaffold `outbox-deveco.md` header no longer counts as an unread delivery.
- Deleted workspaces are pruned from the panel's workspace selector.

## 0.1.0 — 2026-10-30

First working loop.

### Added

- Six tools: `dwguard_spec`, `dwguard_prereview`, `dwguard_dispatch`,
  `dwguard_audit`, `dwguard_knowledge`, `dwguard_status`.
- Four-dimension task packs with a hard acceptance gate (must criteria covered,
  all dimensions assessed, no open blocker/major, no `unverified` on must).
- Pre-review gate (a blocker needs an attempted rebuttal), rework orders,
  knowledge sediment, status derivation from artifacts.
- Three skills (`dwguard-hmos`, `hmos-acceptance-rubric`, `hmos-audit-playbook`).
- Right-sidebar board entry `DshHoms` with the live flow map.
