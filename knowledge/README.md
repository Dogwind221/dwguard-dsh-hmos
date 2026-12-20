# DwGuard 共享知识库

只在本目录编辑工程知识和标准操作流程。两个文件的 schemaVersion 均为 1，每个条目需要唯一的非空 id。

| 文件 | 数据 |
| --- | --- |
| [engineering.json](engineering.json) | 工程条目 entries |
| [sops.json](sops.json) | 标准操作流程 sops |

在仓库根目录运行 `npm run build` 后执行 `npm run verify:layout`。Core 和 DSH 的包内 JSON 由构建生成，不需要提交。GPT 的 dist/server.mjs 供 Marketplace 直接加载，内置知识库，需要与本目录的修改一起提交。桌面 ZIP、送审 ZIP 和 GPT npm 包仍包含原路径的知识文件。

各用户工程的 .shared/knowledge 存放该工程的决策、经验和审计反馈。构建脚本不会从用户工程采集数据。
