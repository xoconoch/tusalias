# tusalias

[![Build bundles](https://github.com/xoconoch/tusalias/actions/workflows/build.yml/badge.svg)](https://github.com/xoconoch/tusalias/actions/workflows/build.yml)

An unofficial browser extension for managing **Tuta Mail aliases** without walking through
*Settings → Email → Email addresses → +* every time.

![tusalias popup](docs/screenshots/popup-aliases.png)

![tusalias + addresses](docs/screenshots/popup-plus.png)
![tusalias manager](docs/screenshots/manager.png)
![tusalias settings](docs/screenshots/options-login.png)

It talks to Tuta's REST API directly from the extension. There is no backend, no account on a
third-party server, and no UI automation that breaks whenever Tuta redesigns its settings page.

Screenshots use a demo account with `example.com` addresses.

## Features

- **Alias list** grouped by domain, with search across addresses and notes.
- **Create aliases** with a domain picker, a configurable default domain, a random-name button, and a quota guard.
- **Disable / restore** aliases (Tuta's "delete" only disables an address, so restoring matters).
- **Copy** any address with one click or <kbd>Enter</kbd> in the search box.
- **Per-alias notes** stored locally, so you remember which service an address belongs to.
- **`+` sub-addresses** generated and saved locally (`news+shop@example.com`). These route
  automatically on Tuta's side and never create a server-side alias.
- **Popup** for quick work and a **full manager tab** for bulk cleanup.
- **Quick create** from selected text (right-click menu) or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd>.
- A Y2K desktop-window theme (blue/black, glass title bar), keyboard shortcuts, Tuta quota display.
- Chrome/Chromium and Firefox (Manifest V3).

## What it does not do

- It does not read, send, search or decrypt mail. It only calls the alias/domain/quota services.
- It does not manage sender display names (those live in a separate, encrypted entity) or DNS.
- It does not support hardware-key (WebAuthn) 2FA yet. TOTP apps work.
- It does not sync notes or `+` addresses between devices.

## Install

### From a build

Prebuilt Chrome and Firefox bundles are attached to
[Releases](https://github.com/xoconoch/tusalias/releases).

```bash
npm install
npm run build          # Chrome → .output/chrome-mv3
npm run build:firefox  # Firefox → .output/firefox-mv3
```

**Chrome / Chromium:** open `chrome://extensions`, enable *Developer mode*, choose *Load unpacked*
and select `.output/chrome-mv3`.

**Firefox:** download the signed `tusalias.xpi` from [Releases](https://github.com/xoconoch/tusalias/releases)
and install it from `about:addons` (or open the file in Firefox). For development, open
`about:debugging#/runtime/this-firefox`, choose *Load Temporary Add-on* and pick
`.output/firefox-mv3/manifest.json`.

### First run

1. Click the toolbar icon and choose **Sign in to Tuta**.
2. Enter your email, password and, if enabled, a TOTP code.
3. The extension keeps a revocable Tuta session token. Your password and TOTP secret are never
   stored.

Sessions show up in Tuta's active sessions as `tusalias/0.1.0 web`. Use **Sign out** in the
extension settings to revoke the session server-side and delete the local copy.

## How it works

The extension ports the small, alias-related part of Tuta's protocol:

| Operation | Service |
| --- | --- |
| Fetch KDF salt | `GET sys/SaltService` |
| Log in | `POST sys/SessionService` (Argon2id verifier + persistent `accessKey`) |
| TOTP | `POST sys/SecondFactorAuthService`, then poll |
| Resolve groups | `GET sys/User`, `sys/Customer` |
| List aliases | `GET sys/GroupInfo` |
| Domains | `GET sys/CustomerInfo` |
| Quota | `GET sys/MailAddressAliasService` |
| Create / disable / restore | `POST` / `DELETE sys/MailAddressAliasService` |

Requests carry Tuta's `cv` client-version header and the `v=150` model version. A `474`
*InvalidSoftwareVersion* response triggers one refresh from `app.tuta.com/index.js` and a retry.
See [docs/protocol.md](docs/protocol.md) for details.

The session uses a persistent Tuta login (the same mechanism as "stay logged in") so the extension
does not need your password again. The token is stored in `storage.local` (or `storage.session` when
"Remember this browser" is off) — read [docs/security.md](docs/security.md) before using it on a
shared machine.

## Development

```bash
npm run dev            # Chrome dev build with HMR
npm run dev:firefox    # Firefox MV3 dev build
npm run compile        # tsc --noEmit
npm test               # Vitest unit tests
npm run test:e2e       # Playwright tests against the built extension
npm run icons          # re-render the shared logo and icons (needs Playwright Chromium or CHROME_PATH)
npm run check          # compile + unit tests + Chrome build
```

GitHub Actions builds Chrome and Firefox bundles on every push, pull request and `v*` tag. See
[docs/publishing.md](docs/publishing.md) for artifact names, releases and store uploads.

The e2e suite loads `.output/chrome-mv3`, mocks Tuta's API with Playwright routes, and exercises
login (including Argon2id in the browser), alias creation, notes, `+` addresses and logout. It needs
a Chromium that supports extensions:

```bash
npm run build
npx playwright install chromium
npm run test:e2e
# On NixOS or when the bundled browser lacks system libraries:
CHROME_PATH=/path/to/chromium npm run test:e2e
```

### Layout

```
src/entrypoints/    background, popup, manager, options (WXT)
src/core/tuta/      consts, type-model codec, HTTP, crypto, login, alias services
src/core/           storage, account operations, validation, notes/plus helpers
src/ui/             React components and styles
tests/unit/         Vitest suites for codec, crypto, HTTP, login, services, helpers
tests/e2e/          Playwright suites with a mocked Tuta account
docs/               protocol and security notes, screenshots
```

## Limitations and risks

- Tuta has **no public API**. This extension uses the internal API, just like
  [tuta-alias](https://github.com/tdwgm/tuta-alias) and the open-source client do. Tuta can change
  or block it at any time. The protocol layer is isolated in `src/core/tuta` with fixture tests to
  make updates manageable.
- The session token grants **full mailbox access**, not just alias management. Tuta has no scoped
  API keys, so treat the stored token like a logged-in browser tab.
- Tuta's terms prohibit reverse-engineering the software (section 12). This is an unofficial,
  good-faith interoperability project, but it is not endorsed by Tutao GmbH. Decide for yourself
  whether that is acceptable for your account.
- Alias create/disable is rate-limited by Tuta's server; errors are surfaced in the UI.
- No pre-flight availability check: an unavailable address is rejected by Tuta and the error is
  shown. Client-side syntax validation runs before the request.
- Notes and `+` addresses are stored per browser profile, not per Tuta account. If you sign into
  several Tuta accounts in the same profile, annotations are shared by address.

## Licence and attribution

GPL-3.0-only. See [LICENSE](LICENSE).

Protocol constants and type-model definitions are derived from the official open-source Tuta client
([`tutao/tutanota`](https://github.com/tutao/tutanota), GPL-3.0), with reference to
[`tdwgm/tuta-alias`](https://github.com/tdwgm/tuta-alias) (GPL-3.0). `tusalias` is an independent
third-party project and is **not affiliated with, endorsed by, or supported by Tutao GmbH**. Tuta®
is a registered trademark of Tutao GmbH.

Privacy: see [PRIVACY.md](PRIVACY.md).
