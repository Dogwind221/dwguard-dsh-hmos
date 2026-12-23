# dwguard-hmos-mcp

本地源码构建支持 `--light`（只提供扫描和审计）和 `--review-only`（只提供独立审计包）。这两个选项互斥。使用 `--max-audit-rounds` 和 `--max-audit-tokens` 配置完整流程的预算。

独立 stdio MCP 服务 0.1.0，要求 Node.js 20 以上。默认提供 17 个工具，覆盖任务包、预审、派发、设备取证、设计库和验收。GPT 工作台、侧栏、目录版操作拆分由 GPT 适配器单独注册。

## 配置

从仓库根目录执行 npm ci 和 npm run build 后，在支持 stdio 的 MCP 客户端中使用以下配置。请替换服务和可信工程的绝对路径。

```json
{
  "mcpServers": {
    "dwguard-hmos": {
      "command": "node",
      "args": ["F:/dsh/Github/dwguard-dsh-hmos/packages/mcp-server/bin/mcp.mjs", "--workspace", "F:/HarmonyOS/MyApp"]
    }
  }
}
```

通过 npm 安装后也可以直接使用命令 dwguard-hmos-mcp。运行 --help 查看可选参数。stdio 模式会等待来自客户端的消息。避免在同一个客户端重复注册 GPT 插件提供的同名工具。

工程选择依次使用 --workspace、DWGUARD_WORKSPACE、客户端提供的唯一 file 根目录。缺少绑定或存在多个根目录时拒绝自动选择。通用服务不会读取 GPT 目录插件的 workspace.txt。

先调用 dwguard_status 核对工程。部分命令会修改 .shared、执行本地工具、启动模型或访问设备。调用前先确认权限与目标。SDK 客户端应读取 structuredContent.ok 判断业务结果。

## 开发

通过 createServer 创建未连接的服务，或使用 startStdio 启动进程。仅可信宿主代码可提供扩展与路由。通用服务依赖工作区 Core，不依赖 GPT、DSH 或桌面 UI。
