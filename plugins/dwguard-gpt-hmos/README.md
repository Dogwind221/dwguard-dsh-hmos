# DwGuard HMOS · Codex 插件 0.2.1

DwGuard 帮你在交付前发现鸿蒙应用里编译不过、行为不符或缺少验收证据的改动。
它适合用 Codex、DeepSeek Harness 或其他 MCP 客户端编写 ArkTS 的开发者和团队。
直接让 Agent 写代码时，你还得自己核对结果，DwGuard 会先用工具检查，再让独立审计者按事先约定的要求复核，列出哪里没通过、为什么以及如何重验。

[查看轻量模式和真实 ArkTS 复现步骤](https://github.com/Dogwind221/dwguard-dsh-hmos#readme)。以下功能以本地源码构建为准。

[Windows 0.2.1 安装包](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/download/v1.1.1/dwguard-gpt-hmos-0.2.1.zip) · [版本说明与校验文件](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/tag/v1.1.1) · [共享核心源码](https://github.com/Dogwind221/dwguard-dsh-hmos/tree/v1.1.1/packages/core) · [DSH 插件](https://github.com/Dogwind221/dwguard-dsh-hmos/tree/v1.1.1/plugins/dwguard-dsh-hmos)

[隐私说明](docs/privacy.md) · [使用条款](docs/terms.md) · [目录版演示录像](https://github.com/Dogwind221/dwguard-gpt-hmos/releases/download/v0.2.0/DwGuard-HMOS-walkthrough.mp4)

![本地样例工作台，所有数据来自自动化测试](docs/desktop.png)

## 从仓库根目录安装

从旧版升级时，如果 Codex 提示本地安装源已存在，请先通过 `codex plugin marketplace list` 核对旧路径。固定工程模式可执行 `codex plugin marketplace remove dwguard-local`，再从新目录运行 Install.ps1 并传入原工程路径。保留新的解压目录供后续更新使用。

源码仓库与 Windows 解压包均支持以下两种方式。请选择一个，避免重复注册同名服务。所有安装命令都在包含 `.agents/plugins/marketplace.json` 的根目录执行。

支持 MCP Roots 的客户端可运行以下命令，使用唯一的本地工程目录。

```powershell
codex plugin marketplace add .
codex plugin add dwguard-gpt-hmos@dwguard
```

## 在 Windows 固定工程

需要 Node.js 20 以上和支持本地插件的 Codex CLI。安装包已带服务端、工作台与知识库，无需 npm install。解压到长期保留的目录。打开 PowerShell，进入解压后的目录，替换下面的示例工程路径。

```powershell
.\Install.ps1 -Workspace 'F:\HarmonyOS\MyApp'
```

若找不到 Codex，可追加 `-CodexPath '实际的 codex.exe 绝对路径'`。如果系统只允许签名脚本，可按下面的手动方式安装。安装脚本在当前用户的 Codex 配置中添加本地插件源并启用插件，最后核对 MCP 的工程参数。没有网络发布步骤。

**打开工作台**　在本机 Windows 版 Codex 中，已确认入口位于左上角的「更多 → DwGuard HMOS」。使用固定工程版时，也可直接双击解压目录下的 [Open-DwGuard.url](Open-DwGuard.url)。其他版本的排列可能不同。

**固定工程模式**绑定的是整个插件实例。切到其他对话不会自动切换工程。不要并装固定版和自动版。更换绑定前先卸载旧版，重新生成配置并安装。首次请使用测试工程。操作前运行 dwguard_status 核对工程。

### 手动安装或使用其他本地客户端

1. 在解压目录执行 `node scripts/configure.mjs "F:/HarmonyOS/MyApp"`。工具只生成 .scratch/local 下的私有安装源，里面包含本机路径，请勿分享。
2. 按终端打印的两条 codex 命令添加本地源并安装。重新打开桌面端，新建本地对话。
3. 在插件目录确认 DwGuard HMOS 已启用。尝试从侧栏或会话面板打开。也可直接在对话中要求“调用 dwguard_status，告诉我该工程当前的验收阶段和下一步”。
4. 卸载固定版用 `codex plugin remove dwguard-gpt-hmos@dwguard-local` 和 `codex plugin marketplace remove dwguard-local`。不会删除工程中的 .shared。

支持 MCP Roots 的客户端可以直接添加解压根目录为市场并安装 `dwguard-gpt-hmos@dwguard`，用唯一的 file: 工程根目录自动选择工作区。未提供目录或有多个目录时拒绝写入。工作区优先级为服务端参数 --workspace、环境变量 DWGUARD_WORKSPACE、客户端唯一根目录。禁止按模型单次传参换目录。

### 在「插件」里看得到，但「更多」里找不到

1. 保存进行中的工作，完全退出并重新打开桌面应用。在「插件」的已安装列表中核对 DwGuard HMOS 已启用，再打开新的本地对话。[本地插件安装文档](https://developers.openai.com/plugins/build/plugins)建议添加本地来源后重启。
2. 在安装包目录用 PowerShell 运行 `node scripts/check-desktop.mjs`，也可以将桌面应用自带的 codex.exe 的绝对路径作为第一个参数。脚本通过 Codex app-server 核对插件归属、启用状态、工作台入口和页面哈希，只输出 DwGuard 的检查结果。脚本使用的接口随客户端版本可能变化。通过检查仅说明后端能找到面板。
3. 使用 Install.ps1 安装的固定工程版可双击 `Open-DwGuard.url`，或在 Windows 的「运行」中输入 `codex://plugins/dwguard-gpt-hmos@dwguard-local/app/dwguard_board`。自动版使用 `@dwguard`。这是按[官方深链接规范](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#deep-links)生成的打开请求，客户端决定如何处理，也不保证固定到左上角。
4. 若界面仍无入口，可在新建本地对话中提及 DwGuard HMOS 并要求「调用 dwguard_status 核对绑定的工程，然后用 dwguard_design 查看设计库统计」。工作台渲染与对话工具调用可分别验证。

通用 MCP 客户端可使用以下示例，按实际安装位置调整。不要把含个人目录的配置提交到 Git。

```json
{
  "mcpServers": {
    "dwguard-hmos": {
      "command": "node",
      "args": ["F:/DwGuard/plugins/dwguard-gpt-hmos/dist/server.mjs", "--workspace", "F:/HarmonyOS/MyApp"]
    }
  }
}
```

## 从 npm 使用 MCP 服务

支持 stdio 的客户端可以直接使用 [dwguard-gpt-hmos@0.2.1](https://www.npmjs.com/package/dwguard-gpt-hmos/v/0.2.1)。安装前可先运行以下命令查看参数。

```sh
npx -y dwguard-gpt-hmos@0.2.1 --help
```

在客户端的 MCP 配置中指定可信工程的绝对路径，参见 [npm 配置示例](docs/npm.md)。插件已内置核心，无需另装依赖。要使用 Codex 左上角「更多」中的工作台入口，请按上面的 Windows 插件安装步骤操作，避免重复注册。

本版内置共享核心 0.1.1。它和 DSH 1.1.1 使用同一份工作区源码。

## 试用流程

| 场景 | 工具 | 行为 |
| --- | --- | --- |
| 接手工程 | dwguard_status | 检查阶段、未读交付与下一步 |
| 查规则和经验 | dwguard_rules、dwguard_knowledge | 查询规则、别名、SOP，按需沉淀经验 |
| 定义任务 | dwguard_spec | 写入、读取、复检四维任务包 |
| 预审和交接 | dwguard_prereview、dwguard_dispatch | 记录问题与反驳，通过后写入简报和 outbox |
| 编码期间 | dwguard_scan、dwguard_shadow | ArkTS 静态扫描与执行期影子审查 |
| 独立验收 | dwguard_audit_dimension、dwguard_audit | 先记录各维进度，再核验证据、生成返工单或验收报告 |
| 用户决定 | dwguard_confirm | 用户明确认可后确认交付或开启下一轮 |
| 工作台 | dwguard_board | 仅 App 使用，注册 global 和 thread，支持空参数打开 |
| DevEco Code | dwguard_code | 根据本轮 Goal 简报运行、查询、列出或停止后台任务 |
| 工具链和设备 | dwguard_deveco | 29 种动作，包括构建、设备列表、截图、布局、无障碍和性能采集 |
| 设计参考 | dwguard_design | 设计库、检索、推荐、简报、范式包和反馈 |
| 审美和回归 | dwguard_aesthetic | 设计偏好、模板、视觉基线、布局和图像对比 |
| 跨会话任务 | dwguard_harness | 检查点、重试、任务队列和租约 |
| 漏检跟踪 | dwguard_calibration | 漏检反馈与四维校准报告 |

控制台错误或参数非法返回 isError。审计未通过属于正常业务输出，检查 structuredContent.ok、detail 和 next。写操作重试请复用 commandId，不同请求请换 ID。验收默认严格取证，文字自述无法单独证明 must 判据。设备策略默认 auto，需要与 DSH 使用相同配置时可给服务端传入 --device-mode single 或 matrix。首版只对齐默认 .shared 路径，暂未开放其他自定义 DSH 配置。

## 执行、取证与复核

1. 先用 `dwguard_deveco` 的 env、project、device 依次核对命令行、项目与设备。设备列表命令成功只表示查询成功。实际设备类型、序列号和连接状态必须另行核实。
2. 完成本轮 spec、prereview、dispatch 后才运行 `dwguard_code`。DevEco Code 需要另行安装和登录，可能使用已配置的云模型。获得授权后执行 run，随后用 status 查询到终态。默认关闭 auto。长构建可使用 `dwguard_deveco` 的 background 和 jobs。
3. 在授权的设备上打开测试页，传入具体 device，分别执行 screenshot 和 layout。核查返回文件与 observationRef。审计使用相对 .shared 的证据路径，核对任务包版本、哈希和目标设备。缺少真机时记录缺口。设备操作可能安装、卸载、清除数据或读取屏幕，执行前请确认目标和必要性。
4. 设计库通过 library 的 init、ingest、list 初始化、导入和列举。可只导入 sources 为 ["rules"] 的内置规则。用 search 检索，写任务包后用 recommend 生成参考。审美基线需先审计通过并由用户确认才可保存。工具箱中的数值是本地累计数据，点击按钮会将查询发给对话助手。

高级启动参数可放入 mcp.json 的 args 中。--deveco-bin、--code-bin、--hdc-bin 只接受可信的绝对路径。--device-pool 接收 JSON 数组，示例为 `[{"sn":"你的设备序列号","family":"phone","kind":"real"}]`。不要分享写入了个人路径或设备信息的配置。日常使用默认自动查找工具链。

![六项本地工具](docs/tools.png)

## 范围和限制

- 工作台点击刷新后重读本地状态。每格代表一条判据，进度不能替代最终审计。点击操作按钮会把固定提示发给对话助手，客户端不支持时提供可复制的内容。截图为测试夹具，未使用真实设备。
- 本版提供 17 个业务工具和 1 个工作台入口。插件自身不提供 HTTP 服务、云端托管或普通网页端直连。CLI 和本地设备能力依赖开发机实际环境。
- 只在可信工程中运行。共享状态和证据保存在工程的 .shared 目录，建议两端轮流写入。模型能看到工具返回的内容，客户端的数据处理规则仍适用。工作台不会把完整工作区、配置或规则目录写入模型正文。规则语料搜索遵循 core 的本地语料路径设置。
- 本地开发版尚未提交官方目录。[官方桌面插件打包说明](https://developers.openai.com/plugins/deploy/desktop-only)和[侧栏扩展规范](https://developers.openai.com/plugins/build/extensions)说明了接入方式。已在一台 Windows 桌面端确认「更多」入口，未验证所有版本或会话侧面板的位置。

## 源码开发

从 dwguard-dsh-hmos 仓库根目录执行以下命令。插件只在构建阶段读取工作区核心，安装后可独立运行。

```sh
npm ci
npm run build
npm test
npm run verify:gpt
```

最后一步会打包并检查两种 ZIP、npm TGZ、双向交接和送审用例。打包不会发布，也不会修改已安装的插件。桌面安装包和送审包位于 仓库根目录的 .scratch/gpt/zip，npm 包在同级的 npm 目录。

进入 plugins/dwguard-gpt-hmos 后可用 `node tests/browser.mjs` 运行可选的工作台测试。测试需要本地 Playwright 和 Chromium，可用 PLAYWRIGHT_PACKAGE 和 CHROMIUM_PATH 指定路径。

### 其他分发包

- `npm run pack:npm` 在仓库根目录 .scratch/gpt/npm 生成带命令行入口的独立 TGZ，工作区保留 private 标志。可用 `npm install -g <本地TGZ路径>` 安装，再用 `dwguard-gpt-hmos --help` 检查。生成本地包不会上传到注册表。
- `npm run pack:directory` 生成 OpenAI 目录候选 ZIP。该版本按操作显式列出参数和副作用，保留共用的工作台和核心实现，不开放任意 UI 命令参数。
- 仅在目录候选版中，如果客户端没有传入任何工作区，可以手动创建 UTF-8 文件 `~/.dwguard-hmos/workspace.txt`，写入一行可信工程的绝对路径。在 Windows 上，`~` 是当前用户的主目录。所有没有指定工程的会话共用此设置。刷新后先核对工程名，删除文件即可解除绑定。遇到多个根目录时会拒绝自动选择。
- `node tests/directory.mjs` 检查工具目录、5 个正常场景、3 个拒绝场景和审计返工。添加 `--video` 可用 Playwright 录制演示。视频使用本地 MCP Apps 测试宿主与示例数据。正式发布仍需 [OpenAI 授权与审核](https://developers.openai.com/plugins/deploy/desktop-only)。
