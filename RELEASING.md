# Releasing

The workspace produces these distributions.

| Package | Release method | Registry |
| --- | --- | --- |
| `packages/deveco` (`dwguard-hmos-deveco`) | Workspace package | npm |
| `packages/cli` (`dwguard-hmos-cli`) | Workspace package | npm |
| `packages/mcp-server` (`dwguard-hmos-mcp`) | Workspace package | npm |
| `packages/core` (`dwguard-hmos-core`) | Workspace package | npm |
| `plugins/dwguard-dsh-hmos` (`dwguard-dsh-hmos`) | Workspace package | npm |
| `plugins/dwguard-gpt-hmos` (`dwguard-gpt-hmos`) | Generated TGZ only, workspace stays private | npm |

## Mandatory order

**DevEco → CLI and core → DSH.** Publish the standalone MCP server after core. GPT bundles the workspace MCP implementation. Core pins the exact DevEco version. The core publish workflow checks that this version is public.

1. **DevEco**
   - Update the version and the exact dependency in `packages/core/package.json`. Refresh the root lockfile. Run `npm run verify:toolchain` to test the local package archives.
   - For an approved release, publish `dwguard-hmos-deveco` from its workspace before tagging core. Verify the registry version first.
2. **Core**
   - Bump `packages/core/package.json` version and keep the DSH/GPT pins exact (`verify:release-order` checks them).
   - `npm test -w dwguard-hmos-core` and `npm run build -w dwguard-hmos-core`.
   - Configure the npm trusted publisher for `publish-core.yml` before tagging.
   - Future core releases: bump the version and tag `core-v<version>`; `.github/workflows/publish-core.yml` publishes via OIDC.
   - Verify `npm view dwguard-hmos-core@<version> version` succeeds.
3. **CLI and generic MCP**
   - Verify the CLI pin on DevEco and the MCP pin on core. For an approved release, publish each workspace package after its runtime dependency is available. Check the DSH pin on the CLI and GPT pin on MCP.
4. **DSH adapter**
   - Set `plugins/dwguard-dsh-hmos/package.json`'s `dwguard-hmos-core` dependency to the exact core version just published.
   - Bump the DSH version + CHANGELOG, rebuild (`npm run build`), run `npm test` and `npm run verify:publish`.
   - Tag `v<version>` to trigger `.github/workflows/publish.yml`; the workflow also runs the full workspace test suite.
   - Run `npm run verify:release-order` before tagging; it fails if the exact core version is not on npm.
5. **GPT adapter**
   - Keep the version in `plugins/dwguard-gpt-hmos/package.json` and `plugins/dwguard-gpt-hmos/plugin.json` inside that package in sync. Check the public links and preview any listing changes.
   - Run `npm run verify:gpt` at the root after building. The script verifies the local TGZ, the Windows ZIP, the directory ZIP, the tool catalog and cross-adapter handoff. It never uploads files.
   - Use only the verified archive in `.scratch/gpt/npm/` for npm releases. Keep the source workspace private. The desktop ZIP under `.scratch/gpt/zip/` includes the local marketplace. The separate `-openai.zip` has root-level manifests and is reserved for authorized directory submission. Neither ZIP contains personal project bindings.

## Check

After changing the root knowledge files, run `npm run build` and `npm run verify:layout`. Commit the updated GPT bundle with the source changes. Core and DSH copy the two data files during their builds. The root marketplace and the desktop installer share one plugin manifest.


```powershell
npm run verify:release-order
```

Set `RELEASE_ORDER_SKIP_NETWORK=1` to check only the local version/pin consistency when offline.

## CI workflow

The workflows run their commands at the repository root (workspace scripts) and check `plugins/dwguard-dsh-hmos/lib` plus the GPT dist for staleness. The `Publish npm` workflow also runs `verify:release-order` before publishing, so it refuses to release the DSH adapter while the pinned core version is not on npm. Updating `.github/workflows/*.yml` requires a token with the GitHub `workflow` scope:

```powershell
gh auth refresh -s workflow
```

Core's npm trusted-publisher configuration must be added before core can publish via OIDC.
