# DwGuard for HarmonyOS

Monorepo for the DwGuard HarmonyOS workflow.

| Package | Purpose |
| --- | --- |
| [`packages/dsh-hmos`](packages/dsh-hmos/README.md) | The DSH plugin, published to npm as **`dwguard-dsh-hmos`** (17 tools, 4 skills, the DshHoms board). |
| [`packages/core`](packages/core/README.md) | Host-independent core (`@dwguard/hmos-core`): task packs, gates, evidence, rules, design library and `.shared` protocol. |
| `packages/gpt-hmos` | Planned: the ChatGPT/Codex MCP adapter. Not part of this PR. |
| `packages/protocol-tests` | Planned: fixtures shared by both adapters. |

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

This is **PR-1** of the monorepo migration: the package layout is in place, but the DSH plugin still carries its own copy of the core modules. Wiring the adapter to `@dwguard/hmos-core`, splitting the test suite and adding `packages/protocol-tests` are the next PRs. Behaviour of the DSH plugin is unchanged by this PR.
