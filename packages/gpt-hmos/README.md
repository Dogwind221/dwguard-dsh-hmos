# DwGuard HMOS · 本地预览版 0.1.0

面向 Codex 和支持本地插件的 ChatGPT 桌面端。通过 stdio MCP 复用 DwGuard 的任务包、预审、派发、四维独立验收、返工和确认流程。左侧全局工作台及会话侧面板共用一个 MCP App。客户端决定是否显示入口和具体位置。

![本地样例工作台，所有数据来自自动化测试](docs/desktop.png)

## 在 Windows 安装

需要 Node.js 20 以上和支持本地插件的 Codex CLI。安装包已带服务端、工作台与知识库，无需 npm install。解压到长期保留的目录。打开 PowerShell，进入解压后的目录，替换下面的示例工程路径。

```powershell
.\Install.ps1 -Workspace 'F:\HarmonyOS\MyApp'
```

若找不到 Codex，可追加 `-CodexPath '实际的 codex.exe 绝对路径'`。如果系统只允许签名脚本，可按下面的手动方式安装。安装脚本在当前用户的 Codex 配置中添加本地插件源并启用插件，最后核对 MCP 的工程参数。没有网络发布步骤。

**固定工程模式**绑定的是整个插件实例。切到其他对话不会自动切换工程。不要并装固定版和自动版。更换绑定前先卸载旧版，重新生成配置并安装。首次请使用测试工程。操作前运行 dwguard_status 核对工程。

### 手动安装或使用其他本地客户端

1. 在解压目录执行 `node scripts/configure.mjs "F:/HarmonyOS/MyApp"`。工具只生成 .scratch/local 下的私有安装源，里面包含本机路径，请勿分享。
2. 按终端打印的两条 codex 命令添加本地源并安装。重新打开桌面端，新建本地对话。
3. 在插件目录确认 DwGuard HMOS 已启用。尝试从侧栏或会话面板打开。也可直接在对话中要求“调用 dwguard_status，告诉我该工程当前的验收阶段和下一步”。
4. 卸载固定版用 `codex plugin remove dwguard-gpt-hmos@dwguard-local` 和 `codex plugin marketplace remove dwguard-local`。不会删除工程中的 .shared。

支持 MCP Roots 的客户端可以直接添加解压根目录为市场并安装 `dwguard-gpt-hmos@dwguard`，用唯一的 file: 工程根目录自动选择工作区。未提供目录或有多个目录时拒绝写入。工作区优先级为服务端参数 --workspace、环境变量 DWGUARD_WORKSPACE、客户端唯一根目录。禁止按模型单次传参换目录。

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

控制台错误或参数非法返回 isError。审计未通过属于正常业务输出，检查 structuredContent.ok、detail 和 next。写操作重试请复用 commandId，不同请求请换 ID。验收默认严格取证，文字自述无法单独证明 must 判据。设备策略默认 auto，需要与 DSH 使用相同配置时可给服务端传入 --device-mode single 或 matrix。首版只对齐默认 .shared 路径，暂未开放其他自定义 DSH 配置。

## 范围和限制

- 工作台点击刷新后重读本地状态。每格代表一条判据，进度不能替代最终审计。点击操作按钮会把固定提示发给对话助手，客户端不支持时提供可复制的内容。截图为测试夹具，未使用真实设备。
- 本版提供 11 个业务工具和 1 个工作台入口。暂未接入 code、deveco、aesthetic、design、harness、calibration。派发会写文件，执行和设备证据采集由现有 DevEco 或 DSH 工作流处理。无 HTTP 服务、云端托管或普通网页端直连。
- 只在可信工程中运行。共享状态和证据保存在工程的 .shared 目录；两端轮流写入。模型能看到工具返回的内容，客户端的数据处理规则仍适用。工作台不会把完整工作区、配置或规则目录写入模型正文。规则语料搜索遵循 core 的本地语料路径设置。
- 本地开发版尚未提交官方目录。[官方桌面插件打包说明](https://developers.openai.com/plugins/deploy/desktop-only)和[侧栏扩展规范](https://developers.openai.com/plugins/build/extensions)说明了接入方式。桌面原生入口和客户端最终排序需要在目标客户端确认。

## 源码开发

安装压缩包仅包含运行所需文件和说明。源码位于 monorepo 的 `packages/gpt-hmos`，core 在 `packages/core`（`@dwguard/hmos-core` 0.1.0，通过 workspace 解析）。在仓库根运行 `npm ci`、`npm run build`、`npm test`；core 变化后重新构建即可。已构建的运行包不依赖相邻仓库。

- `npm run build` 用 esbuild 生成独立 Node 服务和浏览器页面，同步知识资源、许可证。业务逻辑在 core，GPT 层做参数转换、工作区选择、MCP 注册和页面渲染。
- `npm test` 通过官方 SDK 启动真实 stdio 服务，覆盖嵌套参数校验、严格验收、重复提交、路径、回归与工作区选择。Windows 的目录链接测试需要允许创建临时 junction。
- 设置 DWG_DSH_DIR 为已构建的 DSH 1.0.9 目录，执行 `node --test tests/interop.mjs`，检查两个方向交接及一致判定。
- 可选 UI 测试用 `node tests/browser.mjs`，需要本地 Playwright 和 Chromium，可传 PLAYWRIGHT_PACKAGE 和 CHROMIUM_PATH。它通过 MCP AppBridge 在沙箱 iframe 中打开真实服务资源，验证宽窄屏、消息、筛选和刷新。
