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
   - Bump `packages/core/package.json` version and keep the DSH/GPT pins exact (`verify:release-order` checks them).
   - `npm test -w @dwguard/hmos-core` and `npm run build -w @dwguard/hmos-core`.
   - **First publish of a new package cannot use OIDC:** npm requires the package to exist before a trusted publisher can be configured. For `@dwguard/hmos-core@0.1.0`, authenticate locally and publish once:
     ```powershell
     npm login
     npm publish -w @dwguard/hmos-core --access public
     ```
   - Then configure the trusted publisher for `publish-core.yml` on npmjs.com (Package → Settings → Trusted Publisher), or:
     ```powershell
     npm trust github @dwguard/hmos-core --file publish-core.yml --repo Dogwind221/dwguard-dsh-hmos --allow-publish
     ```
   - Future core releases: bump the version and tag `core-v<version>`; `.github/workflows/publish-core.yml` publishes via OIDC.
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

## CI workflow

The workflows run their commands at the repository root (workspace scripts) and check `packages/dsh-hmos/lib` plus the GPT dist for staleness. The `Publish npm` workflow also runs `verify:release-order` before publishing, so it refuses to release the DSH adapter while the pinned core version is not on npm. Updating `.github/workflows/*.yml` requires a token with the GitHub `workflow` scope:

```powershell
gh auth refresh -s workflow
```

Core's npm trusted-publisher configuration must be added before core can publish via OIDC.
