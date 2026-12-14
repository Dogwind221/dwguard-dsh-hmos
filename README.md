# DwGuard for HarmonyOS

Monorepo for the DwGuard HarmonyOS workflow.

| Package | Purpose |
| --- | --- |
| [`packages/dsh-hmos`](packages/dsh-hmos/README.md) | The DSH plugin, published to npm as **`dwguard-dsh-hmos`** (17 tools, 4 skills, the DshHoms board). |
| [`packages/core`](packages/core/README.md) | Host-independent core (`@dwguard/hmos-core`): task packs, gates, evidence, rules, design library and `.shared` protocol. |
| [`packages/gpt-hmos`](packages/gpt-hmos/README.md) | The ChatGPT/Codex MCP adapter (`dwguard-gpt-hmos`), bundled against the workspace core. |
| [`packages/protocol-tests`](packages/protocol-tests/README.md) | Cross-adapter fixtures run against both the DSH and the GPT/MCP adapters. |

## Development

```powershell
npm ci
npm run build
npm test
```

- `npm run build` builds `packages/core` first, then the DSH plugin.
- `npm test` builds and tests both packages. The DSH plugin's 242 tests and the core's tests must stay green.
- `npm run release` and `npm run verify:publish` delegate to `packages/dsh-hmos`.
- The DSH plugin still commits its built `lib/`; CI rejects a stale `packages/dsh-hmos/lib`.

## Status

PR-1 moved the package layout into this workspace; PR-2 wired the DSH adapter to `@dwguard/hmos-core`; PR-3 moved the GPT/MCP adapter into `packages/gpt-hmos`; PR-4 adds the first cross-adapter protocol fixtures. The 242 DSH tests still live in the adapter (core modules are re-export shims); splitting them into `packages/core/tests` is still open.
