# Releasing

This monorepo contains two publishable packages and one private package:

| Package | Published | Registry |
| --- | --- | --- |
| `packages/core` (`@dwguard/hmos-core`) | yes | npm |
| `packages/dsh-hmos` (`dwguard-dsh-hmos`) | yes | npm |
| `packages/gpt-hmos` (`dwguard-gpt-hmos`) | no (`private: true`) | — |

## Mandatory order

**Core first, then the DSH adapter. Never publish the DSH adapter while the core version it depends on is unpublished.**

1. **Core**
   - Bump `packages/core/package.json` version.
   - `npm test -w @dwguard/hmos-core` and `npm run build -w @dwguard/hmos-core`.
   - Publish `@dwguard/hmos-core@<version>` (`npm publish -w @dwguard/hmos-core --access public --provenance`).
   - Verify `npm view @dwguard/hmos-core@<version> version` succeeds.
2. **DSH adapter**
   - Set `packages/dsh-hmos/package.json`'s `@dwguard/hmos-core` dependency to the exact core version just published (currently `0.1.0`; policy is exact pins).
   - Bump the DSH version + CHANGELOG, rebuild (`npm run build`), run `npm test` and `npm run verify:publish`.
   - Tag `v<version>` to trigger `.github/workflows/publish.yml`; the workflow also runs the full workspace test suite.
   - Run `npm run verify:release-order` before tagging; it fails if the exact core version is not on npm.
3. **GPT adapter** — private; rebuild `packages/gpt-hmos` (`npm run build -w dwguard-gpt-hmos`) and repackage the desktop zip if needed. It is not published to npm.

## Check

```powershell
npm run verify:release-order
```

Set `RELEASE_ORDER_SKIP_NETWORK=1` to check only the local version/pin consistency when offline.

## CI workflow status

The workflow files still use the pre-monorepo paths and are kept green by the root `scripts/verify-publish.mjs` shim. Updating `.github/workflows/*.yml` requires a token with the GitHub `workflow` scope:

```powershell
gh auth refresh -s workflow
```

Once available, update both workflows to run the root workspace scripts (`npm ci`, `npm run typecheck`, `npm run build`, `npm test`, `npm run verify:publish`), check `packages/dsh-hmos/lib` for staleness, and publish with `npm publish -w dwguard-dsh-hmos`. Core's npm trusted-publisher configuration must be added before core can publish via OIDC.
