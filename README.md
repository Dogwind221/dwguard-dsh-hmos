# DwGuard for HarmonyOS

[DwGuard HMOS v1.1.1](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/tag/v1.1.1) · [Codex Windows 0.2.1](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/download/v1.1.1/dwguard-gpt-hmos-0.2.1.zip) · [Release checksums](https://github.com/Dogwind221/dwguard-dsh-hmos/releases/download/v1.1.1/SHA256SUMS.txt)

This release pairs DSH 1.1.1 and GPT 0.2.1 with Core 0.1.1 and DevEco, CLI and MCP 0.1.0. The adapters share the same knowledge base and workflow engine.

| Package | Purpose |
| --- | --- |
| [`packages/deveco`](packages/deveco/README.md) | Local process runners, device command plans, SDK discovery and capture analysis. |
| [`packages/cli`](packages/cli/README.md) | Standalone CLI. The existing DSH bin delegates to the same implementation. |
| [`packages/mcp-server`](packages/mcp-server/README.md) | Generic stdio server with 17 tools and host extension points. |
| [`plugins/dwguard-dsh-hmos`](plugins/dwguard-dsh-hmos/README.md) | The DSH plugin, published to npm as **`dwguard-dsh-hmos`** (17 tools, 4 skills, the DshHoms board). |
| [`packages/core`](packages/core/README.md) | Host-independent core (`dwguard-hmos-core`): task packs, gates, evidence, rules, design library and `.shared` protocol. |
| [`plugins/dwguard-gpt-hmos`](plugins/dwguard-gpt-hmos/README.md) | The ChatGPT/Codex MCP adapter (`dwguard-gpt-hmos`), bundled against the workspace core. |
| [`packages/protocol-tests`](packages/protocol-tests/README.md) | Cross-adapter fixtures run against both the DSH and the GPT/MCP adapters. |

## Local Codex installation

Use the repository root as the marketplace. The [catalog](.agents/plugins/marketplace.json) loads [the desktop plugin](plugins/dwguard-gpt-hmos/plugin.json) directly. The checked-in server and workbench require Node.js 20 or later. The DSH plugin uses its own host and npm package.

For clients providing one local MCP root, run these commands from the repository root.

```powershell
codex plugin marketplace add .
codex plugin add dwguard-gpt-hmos@dwguard
```

For a fixed project use `.\Install.ps1 -Workspace 'F:\HarmonyOS\MyApp'` instead. It creates a private marketplace under `.scratch/local`. Use one installation mode per client. Keep the fixed project's local files private.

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

Run `npm run verify:layout` after a build to check the marketplace, private bindings, package data and embedded SOPs. The packaging scripts write GPT artifacts to `.scratch/gpt/`, outside the plugin directory.

## Source of truth

Edit the shared engineering entries and SOPs only in [knowledge](knowledge/README.md). Build scripts validate the data and generate the copies for local npm packages. The desktop server embeds this library so a checkout works without running an install in the repository.

Maintain toolchain and diagnostic code in [packages/deveco](packages/deveco). Make shared workflow changes in [packages/core](packages/core) and GPT changes in [plugins/dwguard-gpt-hmos](plugins/dwguard-gpt-hmos). Both adapters use the same core through npm workspaces. The standalone GPT repository hosts older releases, the walkthrough and public support links. New builds no longer download a separate core archive.

The generic MCP server exposes 17 tools. GPT adds the board. The directory build exposes 128 typed operations and the same board. Its workspace fallback only applies when the client supplies no roots. See [the GPT guide](plugins/dwguard-gpt-hmos/README.md).

## Release order

Publish DevEco before the CLI and core. DSH requires both CLI and core. The standalone MCP package requires core. Run `npm run verify:release-order` before tagging. The GPT workspace remains private and produces a separate dependency-free npm archive. Packaging is local. See [RELEASING.md](RELEASING.md).
