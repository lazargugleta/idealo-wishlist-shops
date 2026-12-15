# Store updates

The first version (1.6.0) was submitted manually. Wait for both stores to approve it before making the first automated release.

1. Increase `version` in `extension/manifest.json`. Merge the tested change to `main`.
2. Run [Test and release](https://github.com/lazargugleta/idealo-wishlist-shops/actions/workflows/release.yml) on `main` to check the build and secret availability. This manual run never uploads to a store. It cannot verify whether a key has expired.
3. Check that neither store has a pending review or an unrelated draft. Edge publishes the current draft, including any pending listing edits.
4. Publish a stable GitHub release from that commit with the matching tag, for example `v1.6.1`. The two store jobs submit independently after tests pass. Pull requests, branch pushes and prereleases do not submit updates.
5. Check each developer dashboard for the review result. If one job fails, check whether the store already received it before rerunning only the failed job.

## Credentials

Use GitHub **Settings → Environments**. Allow only the `main` branch and version tags (`v*.*.*`). Keep keys out of code, logs and issues.

| Environment | GitHub environment secrets | Provider |
| --- | --- | --- |
| `firefox` | `WEB_EXT_API_KEY` (JWT issuer), `WEB_EXT_API_SECRET` (JWT secret) | [Mozilla API keys](https://addons.mozilla.org/en-US/developers/addon/api/key/) |
| `edge` | `EDGE_CLIENT_ID`, `EDGE_API_KEY` | [Microsoft Publish API](https://partner.microsoft.com/en-us/dashboard/microsoftedge/publishapi) |

Replace expiring keys before the date shown by the provider. The Edge product ID in `scripts/publish-edge.cjs` identifies this listing. It differs from the public Store ID.

## Reproduce the packages

Use Node.js 24. From the extracted source archive, run `node build-firefox.cjs`. The generated Firefox files are in `dist/firefox`. The Edge files are the original files in `extension`. Each ZIP has its manifest at the root.

The workflow uses [Mozilla web-ext](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/#web-ext-sign) for listed updates with source code and the [Edge Add-ons API](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/addons-api-reference) for Edge. Run `node --test test/publish-edge.cjs` to test the Edge requests offline.
