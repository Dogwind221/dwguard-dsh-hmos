# Releasing

The workspace produces these distributions.

| Package | Release method | Registry |
| --- | --- | --- |
| `packages/deveco` (`dwguard-hmos-deveco`) | Workspace package | npm |
| `packages/core` (`dwguard-hmos-core`) | Workspace package | npm |
| `packages/dsh-hmos` (`dwguard-dsh-hmos`) | Workspace package | npm |
| `packages/gpt-hmos` (`dwguard-gpt-hmos`) | Generated TGZ only, workspace stays private | npm |

## Mandatory order

**DevEco → core → DSH.** Core pins the exact DevEco version. The core publish workflow checks that this version is public.

1. **DevEco**
   - Update the version and the exact dependency in `packages/core/package.json`. Refresh the root lockfile. Run `npm run verify:toolchain` to install both local packages offline.
   - For an approved release, publish `dwguard-hmos-deveco` from its workspace before tagging core. Verify the registry version first.
2. **Core**
   - Bump `packages/core/package.json` version and keep the DSH/GPT pins exact (`verify:release-order` checks them).
   - `npm test -w dwguard-hmos-core` and `npm run build -w dwguard-hmos-core`.
   - Configure the npm trusted publisher for `publish-core.yml` before tagging.
   - Future core releases: bump the version and tag `core-v<version>`; `.github/workflows/publish-core.yml` publishes via OIDC.
   - Verify `npm view dwguard-hmos-core@<version> version` succeeds.
3. **DSH adapter**
   - Set `packages/dsh-hmos/package.json`'s `dwguard-hmos-core` dependency to the exact core version just published.
   - Bump the DSH version + CHANGELOG, rebuild (`npm run build`), run `npm test` and `npm run verify:publish`.
   - Tag `v<version>` to trigger `.github/workflows/publish.yml`; the workflow also runs the full workspace test suite.
   - Run `npm run verify:release-order` before tagging; it fails if the exact core version is not on npm.
4. **GPT adapter**
   - Keep the version in `packages/gpt-hmos/package.json` and `plugins/dwguard-gpt-hmos/plugin.json` inside that package in sync. Check the public links and preview any listing changes.
   - Run `npm run verify:gpt` at the root after building. The script verifies the local TGZ, the Windows ZIP, the directory ZIP, the tool catalog and cross-adapter handoff. It never uploads files.
   - Use only the verified archive in `packages/gpt-hmos/.scratch/npm/` for npm releases. Keep the source workspace private. The desktop ZIP under `.scratch/zip/` includes the local marketplace. The separate `-openai.zip` has root-level manifests and is reserved for authorized directory submission. Neither ZIP contains personal project bindings.

## Check

```powershell
npm run verify:release-order
```

Set `RELEASE_ORDER_SKIP_NETWORK=1` to check only the local version/pin consistency when offline.

## CI workflow

The workflows run their commands at the repository root (workspace scripts) and check `packages/dsh-hmos/lib` plus the GPT dist for staleness. The `Publish npm` workflow also runs `verify:release-order` before publishing, so it refuses to release the DSH adapter while the pinned core version is not on npm. Updating `.github/workflows/*.yml` requires a token with the GitHub `workflow` scope:

```powershell
gh auth refresh -s workflow
```

Core's npm trusted-publisher configuration must be added before core can publish via OIDC.
