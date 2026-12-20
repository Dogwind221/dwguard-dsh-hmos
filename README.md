# DwGuard for HarmonyOS

Monorepo for the DwGuard HarmonyOS workflow.

| Package | Purpose |
| --- | --- |
| [`packages/deveco`](packages/deveco/README.md) | Local process runners, device command plans, SDK discovery and capture analysis. |
| [`packages/cli`](packages/cli/README.md) | Standalone CLI. The existing DSH bin delegates to the same implementation. |
| [`packages/mcp-server`](packages/mcp-server/README.md) | Generic stdio server with 17 tools and host extension points. |
| [`packages/dsh-hmos`](packages/dsh-hmos/README.md) | The DSH plugin, published to npm as **`dwguard-dsh-hmos`** (17 tools, 4 skills, the DshHoms board). |
| [`packages/core`](packages/core/README.md) | Host-independent core (`dwguard-hmos-core`): task packs, gates, evidence, rules, design library and `.shared` protocol. |
| [`packages/gpt-hmos`](packages/gpt-hmos/README.md) | The ChatGPT/Codex MCP adapter (`dwguard-gpt-hmos`), bundled against the workspace core. |
| [`packages/protocol-tests`](packages/protocol-tests/README.md) | Cross-adapter fixtures run against both the DSH and the GPT/MCP adapters. |

## Development

```powershell
npm ci
npm run build
npm test
```

- `npm run build` builds DevEco, core, DSH and GPT in order. The GPT build checks that both adapters resolve the same workspace core and pin its exact version.
- `npm test` runs the DevEco, core, CLI, generic MCP, DSH, GPT and cross-adapter suites. Two local DevEco fixtures require a device and are explicitly skipped in the automated suite.
- `npm run verify:toolchain` installs DevEco, core and CLI tarballs offline, then installs and tests the packed MCP service with its npm dependencies.
- `npm run verify:gpt` creates and checks the desktop ZIP, npm TGZ and OpenAI directory ZIP. It also checks two-way handoff and all eight directory review cases.
- `npm run verify:publish` checks the DSH tarball. CI compares the committed DSH library and GPT desktop output to a clean build.

## Source of truth

Maintain toolchain and diagnostic code in [packages/deveco](packages/deveco). Make shared workflow changes in [packages/core](packages/core) and GPT changes in [packages/gpt-hmos](packages/gpt-hmos). Both adapters use the same core through npm workspaces. The standalone GPT repository hosts older releases, the walkthrough and public support links. New builds no longer download a separate core archive.

The ordinary MCP server provides 17 grouped tools and the board. The directory build exposes 128 typed operations and the same board. Its workspace fallback only applies when the client supplies no roots. See [the GPT guide](packages/gpt-hmos/README.md).

## Release order

Publish DevEco before the CLI and core. DSH requires both CLI and core. The standalone MCP package requires core. Run `npm run verify:release-order` before tagging. The GPT workspace remains private and produces a separate dependency-free npm archive. Packaging is local. See [RELEASING.md](RELEASING.md).
