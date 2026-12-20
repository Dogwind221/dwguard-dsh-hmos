# dwguard-hmos-deveco

HarmonyOS 本地工具链库。当前为 0.1.0 本地候选版，使用 Node.js 20 以上版本。无需 MCP、DSH 或 Core 运行时依赖。

## 可独立使用的能力

- `planPipeline` 生成签名、构建、运行、截图、布局五步命令参数。`buildFallbackTiers` 提供备用命令。两者均只生成计划。
- `spawnRunner` 和 `defaultSpawn` 分别用于本地命令与 DevEco Code 执行。只允许可信调用方提供可执行文件、工程目录和参数。调用前确认目标设备、工程及权限。
- SDK 与工程信息读取、HAP 检查、媒体文件验证、无障碍布局分析、图像比较、日志、内存、帧率和轨迹分析可按需导入。

```js
import { planPipeline } from 'dwguard-hmos-deveco'

const steps = planPipeline({ module: 'entry', device: 'sim1', shotPath: 'artifacts/page.png' })
console.log(steps.map(step => step.name))
```

Core 负责工具参数校验、设备租约、业务权限、任务状态、证据登记和验收。直接调用底层执行函数会启动本地进程，调用者需要自行实现这些控制。

从仓库根目录运行 `npm test -w dwguard-hmos-deveco`。运行 `npm run verify:toolchain` 生成两个 TGZ，并在临时目录中离线安装，验证 Core 的兼容导出与工具工厂。
