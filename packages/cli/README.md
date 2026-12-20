# dwguard-hmos-cli

独立命令行候选版 0.1.0。需要 Node.js 20 或更高版本，依赖同版本的 dwguard-hmos-deveco。无需 DSH 桌面端或 MCP 客户端。

从仓库根目录完成 npm ci 和 npm run build 后可运行以下命令。

```sh
node packages/cli/bin/cli.mjs --help
node packages/cli/bin/cli.mjs checker --workspace "F:/HarmonyOS/MyApp" --json
```

安装 CLI 后使用 `dwguard-hmos-cli`。DSH 保留 `dwguard-hmos` 命令并委托给本包。两个入口使用同一份实现。

| 命令 | 用途 |
| --- | --- |
| doctor | 检查工程、工具链和设备就绪情况 |
| review | 校验证据清单与文件哈希 |
| checker | 只读检查验收结果和证据缺口 |
| bridge | 接收交付并更新队列，单次执行加 --once |
| bench | 基准测试，--faults 使用模拟故障，--device 会访问设备 |
| quickstart | 在新目录创建并构建示例工程 |

运行前核对工程路径。涉及设备、写入队列和创建工程的命令需先获得相应权限。CLI 的 --version 显示独立 CLI 版本。
