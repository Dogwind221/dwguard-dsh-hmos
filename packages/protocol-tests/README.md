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

## Fixture format

`fixtures/*.json` is data: `seed` files, `calls` (`tool`, `args`, `expect.ok` / `expect.isError`), `requires`, `requiresLocal`, and `expect` (`files`, `filesAbsent`, `phase`, `board`). The runner creates a fresh temp workspace per adapter, seeds `.shared`, executes the calls, and compares the final board phase and files.

## Capabilities

Each driver exposes a capability manifest (`tools`, `board`, `localOnly`). A fixture's `requires` list is checked before it runs: missing tools are reported as an explicit skip, never silently passed. `requiresLocal` skips a fixture when the driver has no local device/DevEco environment; `local-only/deveco` currently exercises this.

## Fixtures

- `spec/valid-minimal`, `spec/invalid-vague`, `spec/rejects-future-schema`
- `lifecycle/round-trip` (spec → prereview → dispatch → audit → confirm)
- `gate/missing-evidence`, `gate/assertion-mismatch`
- `idempotency/spec-command-id`
- `board/projection`
- `safety/path-escape`
- `local-only/deveco` (skipped explicitly in CI)

The test file also runs a writer/reader matrix: DSH writes and GPT reads, then GPT writes and DSH reads. Both must report phase `prereview` and answer `dwguard_status`.

## Notes

- A failed fixture is an adapter or core defect. The first run of `spec/rejects-future-schema` caught the DSH adapter accepting `schemaVersion: 2` because the core spec tool ignored extra arguments; core now rejects an unsupported schemaVersion before writing.
- Capability manifests, fixtures and the write/read checks are intentionally data-driven so more adapters can be added without changing the runner.
