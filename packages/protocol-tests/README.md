# dwguard-protocol-tests

Cross-adapter protocol fixtures for DwGuard. Each fixture runs against:

- **DSH** — the adapter tools in `packages/dsh-hmos/lib`, with a DSH-style `exec.agent.session.header.cwd`;
- **GPT/MCP** — the built stdio server in `packages/gpt-hmos/plugins/dwguard-gpt-hmos/dist/server.mjs`.

## Run

```powershell
npm run build
npm test -w dwguard-protocol-tests
```

The root `npm test` also runs this package after building core, DSH and GPT.

## Fixtures

`fixtures/*.json` is data: `seed` files, `calls` (`tool`, `args`, `expect.ok` / `expect.isError`), and `expect` (`files`, `filesAbsent`, `phase`). The runner creates a fresh temp workspace per adapter, seeds `.shared`, executes the calls, and compares the final board phase and files.

Current MVP fixtures: `spec/valid-minimal`, `spec/invalid-vague`, `lifecycle/round-trip` (spec → prereview → dispatch → audit → confirm), `safety/path-escape` (scan outside the workspace). More fixtures, capability manifests and writer/reader matrix are planned in `docs/monorepo/protocol-tests-design.md`.
