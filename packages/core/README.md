# @dwguard/hmos-core

供 DwGuard DSH 和 GPT 适配器共用的 HarmonyOS 工作流与验收实现。基于 [dwguard-dsh-hmos 1.0.9](https://github.com/Dogwind221/dwguard-dsh-hmos/tree/2db0742f5ae3400f35c69bda51c425521aafb8cb) 抽取。保留原 MIT 许可。本地包名暂定，未在 npm 发布。

## 开发

使用 Node 20 以上版本，建议 Node 24。执行 `npm ci` 和 `npm test`。构建命令为 `npm run build`。构建结果写到 lib，工程知识数据由 knowledge 提供。

```js
import { createStatusTool, resolveOptions } from '@dwguard/hmos-core'
const host = { workspace: () => process.cwd() }
const tool = createStatusTool(resolveOptions({}), host)
const result = await tool.execute({}, { signal: new AbortController().signal })
console.log(result.summary)
```

## 维护边界

- 17 个工具工厂共用纯 TypeScript 接口，运行期仅依赖 Node 内置模块。宿主提供 workspace，可选注入 captureUiTree。插件注册、UI 路由、会话目录查找及 SDK 依赖留在对应适配器。
- src/paths.ts、src/rules.ts、src/review.ts、src/tools/ 和 knowledge 是协议路径、规则、判定、执行及语料的维护入口。请只在这里改业务逻辑。
- 执行方决定暴露哪些命令。code 和 deveco 可触发本地进程，不默认授权给 GPT 服务。
- 同级的 dwguard-gpt-hmos 与 dwguard-dsh-hmos-integration 通过 file:../dwguard-hmos-core 开发联调。改动后先重建 core，再重建并测试两端。独立发布前需要先选择可用的包名和来源，替换相对依赖并更新锁文件。

## 回归验证

本库测试检查独立加载、宿主依赖、规则别名、工作区和幂等性。原始 DSH 的行为回归在独立集成副本执行。跨端用例在 GPT 仓库的 tests/interop.mjs，配置 DWG_DSH_DIR 指向已构建且装好依赖的 DSH 目录。测试使用独立临时文件夹。
