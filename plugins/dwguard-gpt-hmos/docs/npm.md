# DwGuard HMOS

Local MCP server for HarmonyOS projects. Use 17 tools for task specification, review, DevEco workflows, design references, evidence and acceptance. The package includes a workbench for clients supporting MCP Apps.

## 使用方法

需要 Node.js 20 或更高版本。将以下配置加入支持 stdio 的 MCP 客户端，替换示例工程路径。

```json
{
  "mcpServers": {
    "dwguard-hmos": {
      "command": "npx",
      "args": ["-y", "dwguard-gpt-hmos@0.2.1", "--workspace", "F:/HarmonyOS/MyApp"]
    }
  }
}
```

也可先执行 `npm install -g dwguard-gpt-hmos`，然后用 `dwguard-gpt-hmos --help` 查看参数。服务启动后等待 MCP 消息。请先调用 `dwguard_status` 检查工程。未固定工程时需要设置 DWGUARD_WORKSPACE 或由客户端提供唯一的本地 MCP 根目录。

本包内置共享核心，无需另行安装。DevEco、HDC、设备和签名需要自行配置。只在可信工程下运行。工具可在工程的 .shared 中记录任务和证据，某些操作会启动外部编码模型、安装应用或读取设备画面。请确认目标与权限后使用，勿分享敏感证据。

如需 Codex 桌面端的侧栏入口，请安装 [Windows 插件包](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/tag/v1.1.1)。请避免在同一客户端重复注册服务。

[完整文档](https://github.com/Dogwind221/dwguard-gpt-hmos#readme) · [MIT License](https://github.com/Dogwind221/dwguard-gpt-hmos/blob/main/LICENSE)
