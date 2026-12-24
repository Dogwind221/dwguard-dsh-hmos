# DwGuard HMOS 变更记录

## 1.2.0 — 2026-12-24

- 为单文件小改动提供两步轻量审计，为外部审计者提供独立的 MCP 会话。新增[真实 ArkTS 缺陷示例](examples/arkts-label/README.md)。
- 完整审计关联当前任务的编译、lint 与 API 兼容性结果。重新确认前检查证据是否过期。
- 达到审计轮数或消耗限额且未通过时，停止自动返工，转交人工。
- 增加跨进程失败路径、证据有效性和工具隔离测试。

## 1.1.1

DSH 与 GPT 适配器移入 plugins。DevEco、Core、CLI 与通用 MCP 服务独立打包，两个宿主共用根知识库。详见[发布说明](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/tag/v1.1.1)。

## 1.1.0 的工作区迁移记录

历史阶段编号对应下表中的 GitHub 合并请求。原目录名称仅用于追溯。

| 阶段 | 内容 | GitHub |
| --- | --- | --- |
| PR-1 | 建立 npm workspaces 和共享核心骨架 | [#6](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/6) |
| PR-2 | DSH 适配器接入共享核心 | [#7](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/7) |
| PR-3 | 引入 GPT 和 MCP 适配器 | [#8](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/8) |
| PR-4 | 建立跨宿主协议测试 | [#9](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/9) |
| PR-5 | 将纯核心测试迁移到 packages/core | [#11](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/11) |
| PR-6 | 增加协议兼容性检查，拒绝未知的新版本 | [#12](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/12) |
| PR-7 | 增加核心先于适配器发布的依赖检查 | [#13](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/13) |
| PR-8 | 调整 CI 和发布工作流以支持工作区 | [#14](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/14) |
| PR-9 | 工具测试移入核心，移除适配器过渡层 | [#15](https://github.com/Dogwind221/dwguard-dsh-hmos/pull/15) |

更多版本详见 [DSH 历史变更记录](plugins/dwguard-dsh-hmos/CHANGELOG.md)。
