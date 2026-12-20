# dwguard-hmos-core

供 DwGuard DSH 和 GPT 适配器共用的 HarmonyOS 工作流与验收实现。基于 [dwguard-dsh-hmos 1.0.9](https://github.com/Dogwind221/dwguard-dsh-hmos/tree/2db0742f5ae3400f35c69bda51c425521aafb8cb) 抽取。保留原 MIT 许可。[npm 0.1.0](https://www.npmjs.com/package/dwguard-hmos-core/v/0.1.0) 已发布。本工作区的 0.1.1 为本地候选版本。

## 开发

使用 Node 20 以上版本，建议 Node 24。执行 `npm ci` 和 `npm test`。构建命令为 `npm run build`。构建结果写到 lib，工程知识数据由 knowledge 提供。

```js
import { createStatusTool, resolveOptions } from 'dwguard-hmos-core'
const host = { workspace: () => process.cwd() }
const tool = createStatusTool(resolveOptions({}), host)
const result = await tool.execute({}, { signal: new AbortController().signal })
console.log(result.summary)
```

## 维护边界

- 17 个工具工厂共用纯 TypeScript 接口，运行期依赖 Node 内置模块和工作区工具链 `dwguard-hmos-deveco`。宿主提供 workspace，可选注入 captureUiTree。插件注册、UI 路由、会话目录查找及 SDK 依赖留在对应适配器。
- src/paths.ts、src/rules.ts、src/review.ts、src/tools/ 和 knowledge 是协议路径、规则、判定、执行及语料的维护入口。请只在这里改业务逻辑。
- 执行方决定暴露哪些命令。code 和 deveco 可触发本地进程，不默认授权给 GPT 服务。
- 本仓库位于 monorepo 的 `packages/core`；DSH 在 `packages/dsh-hmos`、GPT 在 `packages/gpt-hmos`，都通过 workspace 依赖 `dwguard-hmos-core` 联调。构建 GPT 时会检查两个适配器使用相同的本地核心。版本变更时请同步两个精确依赖和根锁文件，按[发布说明](../../RELEASING.md)先发布工具链，再发布核心。

## 回归验证

本库测试检查独立加载、宿主依赖、规则别名、工作区和幂等性。DSH / GPT 适配器回归在各自包测试；跨端用例在 `packages/protocol-tests`。测试使用独立临时文件夹。
