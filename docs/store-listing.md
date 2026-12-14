# Store listing notes

Draft copy for Chrome Web Store / Firefox AMO submission. Keep the description under the store
limits and the permission justifications honest and specific.

## Name

`tusalias — Tuta alias manager (unofficial)`

## Short description (≤132 chars)

Manage Tuta Mail aliases in one click: list, search, create, disable, copy and annotate addresses. Unofficial.

## Detailed description

> tusalias makes Tuta Mail aliases quick to manage. Open the toolbar popup, search your addresses,
> create a new one with a domain picker, copy it, or disable/restore an address — without walking
> through Settings → Email → Email addresses every time.
>
> • Alias list grouped by domain, with search across addresses and your notes
> • Create aliases with random-name suggestions and a quota display
> • Copy any address with one click; Enter in search copies the top match
> • Disable/restore aliases (Tuta's "delete" only disables them)
> • Local notes so you remember which service each address belongs to
> • Local `+` sub-addresses (`news+shop@example.com`) generated and copied for you
> • Full manager tab, context-menu quick create and Alt+Shift+A
> • Y2K desktop-window theme, no telemetry, no third-party server
>
> tusalias talks directly to app.tuta.com. Your password and TOTP code are sent only to Tuta and are
> never stored; the extension keeps a revocable session token. This is an independent project and
> is not affiliated with, endorsed by, or supported by Tutao GmbH. Tuta is a registered trademark
> of Tutao GmbH. Uses Tuta's internal API, which may change without notice.

## Category

Productivity → Tools (Chrome), Productivity (Firefox).

## Single purpose

Manage aliases for the user's own Tuta Mail account.

## Permission justifications

| Permission | Justification |
| --- | --- |
| `storage` | Save the session token, settings, local notes, `+` addresses and a cache of the alias list. |
| `contextMenus` | Add a right-click item to create an alias from selected text. |
| `host_permissions: https://app.tuta.com/*` | Call the Tuta REST API directly to sign in and manage aliases. No other host is contacted. |

No remote code; the Argon2 WASM is bundled in the extension package. CSP adds
`'wasm-unsafe-eval'` for that bundled WASM only.

## Data usage disclosures

- Does not collect or transmit personal data to the developer.
- Authentication information is sent only to the service provider (Tuta) and stored locally only as
  a revocable session token.
- No analytics, advertising, tracking or sale of data.
- Notes and `+` addresses stay in the browser.

## Privacy policy URL

Host `PRIVACY.md` from the repository (or the project site) and use that URL.

## Support URL / homepage

Use the repository URL.

## Review notes

- The extension only works with a Tuta account that has aliases; reviewers can create a free account
  or test the signed-out screens.
- The email/password form performs a real login against `app.tuta.com`; no credentials are bundled.
- To test without an account, load the extension and confirm the popup/manager/options pages render.
