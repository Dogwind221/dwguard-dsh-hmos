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

- `npm run build` builds core, DSH and GPT in order.
- `npm test` runs all workspace suites: core (29), DSH (216), GPT (4) and protocol (21 pass, 2 explicit skips). All must stay green.
- `npm run release` and `npm run verify:publish` delegate to `packages/dsh-hmos`.
- The DSH plugin still commits its built `lib/`; CI rejects a stale `packages/dsh-hmos/lib`.

## Release order

`@dwguard/hmos-core` must be published before `dwguard-dsh-hmos`: the DSH adapter pins the exact core version at runtime. Run `npm run verify:release-order` before tagging; see [RELEASING.md](RELEASING.md). The GPT adapter is private and is not published to npm.

## Status

PR-1 moved the package layout into this workspace; PR-2 wired the DSH adapter to `@dwguard/hmos-core`; PR-3 moved the GPT/MCP adapter into `packages/gpt-hmos`; PR-4 added the first cross-adapter protocol fixtures; PR-5 moved the first pure-core test suite (28 tests) into `packages/core/tests`; PR-6 extends the protocol suite with capability manifests, gate/idempotency/board/schemaVersion fixtures and a DSH↔GPT writer/reader matrix. The remaining 216 DSH/tool tests stay in the adapter, and the core modules there are still re-export shims.
