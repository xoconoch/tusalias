# Changelog

## [0.1.1] — 2026-12-14

- Add signed Firefox release packages for self-distribution through AMO.
- Declare Firefox data collection permissions and require Firefox 140+.
- Add release signing automation and Firefox source-build documentation.

## [0.1.0] — 2026-12-14

Initial release.

- Direct Tuta REST client with Argon2id login, TOTP challenge and persistent sessions.
- Alias list grouped by domain, search, quota, create, disable/restore and copy.
- Configurable default domain for new aliases.
- Local notes and `+` sub-address generation.
- Popup, full manager tab and options page; content-script-free.
- Chrome MV3 and Firefox MV3 builds.
- Context-menu quick create, `Alt+Shift+A` command, Y2K desktop-window theme.
- Vitest unit coverage for the codec, crypto, HTTP, login and alias services.
- Playwright e2e coverage with a mocked Tuta account, including Argon2 in the browser.
- GPL-3.0-only, attribution to `tutao/tutanota` and `tdwgm/tuta-alias`.
