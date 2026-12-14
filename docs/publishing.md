# Publishing

## Bundles

The [`Build bundles`](../.github/workflows/build.yml) workflow runs on every push to `main`, on pull
requests, on `v*` tags, and manually from the Actions tab.

It produces:

| Artifact | Contents |
| --- | --- |
| `chrome-bundle` | `.output/tusalias-<version>-chrome.zip` |
| `firefox-bundle` | `.output/tusalias-<version>-firefox.zip` and `.output/tusalias-<version>-sources.zip` |
| `unpacked-builds` | `.output/chrome-mv3/` and `.output/firefox-mv3/` |

The same commands locally:

```bash
npm ci
npm run compile
npm test
npm run build          # Chrome MV3
npm run build:firefox  # Firefox MV3
npm run zip            # Chrome zip
npm run zip:firefox    # Firefox zip + source zip
```

Firefox requires the sources zip when submitting a built/bundled extension for review. The workflow
uploads it automatically.

## Releases

1. Update the version in `package.json` (the manifest version is derived from it) and add a
   `CHANGELOG.md` entry.
2. Commit, then tag and push:

   ```bash
   git tag v0.1.0
   git push origin v0.1.0
   ```

3. The workflow runs the checks, builds both bundles, and creates/updates the GitHub release with
   all `.output/*.zip` files attached.

## Store uploads

**Chrome Web Store**

- Upload `tusalias-<version>-chrome.zip`.
- Category: Productivity → Tools.
- Permission justifications and the description are in
  [`docs/store-listing.md`](store-listing.md).
- Host `PRIVACY.md` somewhere public and use that URL.

**Firefox AMO**

- Upload `tusalias-<version>-firefox.zip`.
- Upload `tusalias-<version>-sources.zip` when AMO asks for source code.
- The gecko id is `tusalias@xoconoch.dev`; the build targets MV3 and Firefox 115+.

## Versioning

`package.json` is the source of truth for the extension version. WXT copies it into the generated
manifest. The protocol client identifies itself as `tusalias/0.1.0 web`; bump that string in
`src/core/tuta/consts.ts` when the protocol identity should change.
