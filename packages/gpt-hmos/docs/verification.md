# DwGuard HMOS 0.1.0 预览版验证记录

2026-12-14，Windows，Node.js 24.18.0，npm 11.16.0，Codex CLI 0.177.4。使用隔离的配置、临时工程和测试证据。本次未操作用户实际鸿蒙工程。

| 验证项 | 本地结果 |
| --- | --- |
| 共享 core | 类型检查通过，2/2 项测试通过，17 个命令工厂无需加载 DSH 或 OpenAI SDK |
| DSH 集成分支 | 类型检查通过，242/242 回归测试通过。verify:publish 清单检查通过，共 182 个文件。两轮构建的 153 个 lib 和 knowledge 文件内容一致 |
| MCP 协议 | 4/4 项通过。涵盖工具输入输出 schema、资源注册、幂等重试、拒绝未预审派发、证据缺失、返工、确认、换版、单根目录选择、多根拒绝与目录链接限制 |
| 旧版交接 | 对照 1.0.9 的未迁移版本，分别由 GPT 和 DSH 先写任务包，另一侧读状态、预审和审计。严格模式下缺证据拒绝、补证据通过，两个方向的 gate 对象一致 |
| 共享 core 交接 | 对照新 DSH 适配副本执行同一套双向测试，结果一致 |
| 工作台 | Chromium 通过官方 MCP AppBridge 加载真正的 resources/read 返回值。验证空工作区、发起对话、刷新、返工、按维度查证据、规则别名搜索与 360px 深色面板 |
| ZIP 安装 | 全新临时 CODEX_HOME，目录含中文与空格。Install.ps1 注册本地源并启用插件，codex mcp list 核验 stdio 入口和项目参数。启动安装缓存里的服务，列出 11 项业务工具与 1 个工作台，从缓存重跑协议与两套交接测试，全部通过 |

## 尚未验证或发布

- 尚未在个人账号桌面 UI 验证入口出现与排序。CLI 安装记录、AppBridge 页面截图无法证明宿主的最终布局。
- 交接测试使用 single 设备策略及合成夹具。未连接真机、模拟器或启动 DevEco。截图中的性能结果是测试样例。
- 未执行多平台 CI、远程推送、npm 发布和目录上架。开发依赖是相邻目录；独立运行包已内置所需代码。
- 本地服务不保证多个不同进程同时写入同一轮时所有文件构成单个事务，建议交替操作。

[宽屏截图](desktop.png) · [深色窄屏截图](panel.png) · [DSH 回归日志](../.scratch/dwguard-integration-tests.log)

## 文件校验

| 文件 | SHA-256 |
| --- | --- |
| dwguard-gpt-hmos-0.1.0.zip | `9cb512c85da641c92eef031e163510929f6a07c4fdbc18680bd63cbe55632267` |
| dist/server.mjs | `bdf43cb4b2b2878014fa5a3a5a6dfd7ebc19f5c15bdb18d6fe6bd710f2905e9d` |
| dist/workbench.html | `1e148be2d847592e92c7257567ab0b5bdb4527343cce2d78628f77f4eed020d7` |
