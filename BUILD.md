# Building the Firefox package

Requirements: Node.js 24 and npm 10 or newer.

```bash
npm ci
npm run compile
npm test
npm run build:firefox
```

The extension is written to `.output/firefox-mv3/`. The packaged build and source archive are
produced by:

```bash
npm run zip:firefox
```

This creates `.output/tusalias-<version>-firefox.zip` and
`.output/tusalias-<version>-sources.zip` from the checked-in sources.
