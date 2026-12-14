# Security model

This extension handles a credential that can read your mail, so the trade-offs are explicit rather
than hidden.

## What is stored

| Data | Where | Notes |
| --- | --- | --- |
| Tuta session token + resolved account ids | `storage.local` normally, `storage.session` when "Remember this browser" is off | Revocable from Tuta; never encrypted at rest by the extension |
| Settings (remember flag, last email) | `storage.local` | Non-sensitive |
| Notes for aliases and `+` addresses | `storage.local` | Local only, never sent anywhere |
| Generated `+` addresses | `storage.local` | Local only |
| Last alias list + quota | `storage.local` | Local cache for instant loading |
| Live client version (`cv`) | `storage.local` | Public version string |

**Never stored:** password, Argon2id key, auth verifier, TOTP secret or TOTP code. The TOTP code is
sent once to Tuta and forgotten.

## Why a session token

Tuta has no scoped API keys or app passwords. The only way to call the alias API is a normal login,
which yields an account-wide access token. Tuta's own web client calls this "stay logged in"; this
extension does the same with a separate, identifiable session (`tusalias/0.1.0 web`), so it can be
revoked independently.

Consequences:

- Anyone who can read the extension's storage (local filesystem access, a malicious extension with
  broad permissions, a shared browser profile) can use the token like a logged-in tab.
- "Remember this browser" is on by default for daily usability. Turn it off to keep the token in
  memory-only `storage.session` (Chrome 102+, Firefox 115+); the browser drops it on restart.
- **Sign out** revokes the session on Tuta's servers (best effort when offline) and deletes the
  local copy. Revoking from another Tuta client also invalidates this extension's token; the next
  request clears the local copy and asks you to sign in again.
- The extension never displays or logs the token. Error messages do not include request URLs (which
  can contain packed bodies for `GET` requests).

## Network boundary

- The only host contacted is `https://app.tuta.com` (API and `index.js` version lookup).
- No analytics, telemetry, crash reporting, remote configuration or remote code.
- The extension has no content scripts, so it cannot read the pages you browse.
- Host permission is limited to `https://app.tuta.com/*`.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Session, settings, notes, `+` addresses, cache |
| `contextMenus` | "Create tusalias alias from …" on selected text |
| `https://app.tuta.com/*` | Make the API requests directly |

No `tabs`, `activeTab`, `cookies`, `webRequest`, `scripting` or `<all_urls>`.

## Limitations

- **Hardware-key (WebAuthn) 2FA is unsupported.** TOTP apps work. If the account requires a security
  key, login will fail with a clear message.
- The session token is account-wide; the extension's code only calls alias/domain/quota endpoints.
- Notes and `+` addresses are not encrypted. They are mundane data, but do not put secrets there.
- The extension depends on an undocumented API. A malicious or compromised Tuta endpoint is outside
  this project's threat model; TLS and the browser's certificate checks apply as usual.

## Recommendations

- Use a TOTP authenticator; keep a recovery code offline.
- On a shared computer, uncheck "Remember this browser" and sign out when done.
- Periodically review active sessions in Tuta's settings.
- If you suspect the token leaked, revoke the `tusalias` session in Tuta and sign in again.

## Legal

Tuta's terms of service prohibit reverse-engineering the software (section 12), and there is no
public API. This is an unofficial interoperability project, not endorsed by Tutao GmbH. You are
responsible for deciding whether using it complies with your agreement with Tuta.
