# Protocol notes

`tusalias` speaks Tuta's internal REST API directly from the extension. This document records
exactly what it uses, where it came from, and what it deliberately avoids.

## Sources

- [`tutao/tutanota`](https://github.com/tutao/tutanota) — the official open-source client
  (GPL-3.0). Type-model field ids, service semantics, domain rules and the `cv`/474 behaviour come
  from here.
- [`tdwgm/tuta-alias`](https://github.com/tdwgm/tuta-alias) — a Go CLI/TUI that ports the same
  alias subset (GPL-3.0). It is the working reference for the login and alias calls.

This project is not affiliated with Tutao GmbH.

## Transport

- Base URL: `https://app.tuta.com`.
- Headers on every API request:
  - `cv`: the web client version, e.g. `359.260904.0`.
  - `v`: type-model version for the `sys` app, `150`.
  - `Accept: application/json`.
  - `accessToken`: the session token (after login).
  - `Content-Type: application/json` when a body is present.
- `GET` requests that need input put the packed JSON in the `_body` query parameter.
- `POST`/`DELETE` put the packed JSON in the request body.
- Entities are loaded from `/rest/sys/<typename>/<id>` (two ids for list elements).

### Type model

Tuta's wire format uses numeric field ids and stringified scalar values. For example:

```
MailAddressAliasServiceData { mailAddress, group }
  → { "689": "0", "690": "new@example.com", "691": ["userGroupId"] }
```

`src/core/tuta/entities.ts` holds the field table; `codec.ts` packs/unpacks it. Booleans are `"1"`
/ `"0"`, bytes are standard base64, associations are arrays (`[id]`, `[[listId, elementId]]`).

## Login

1. `GET sys/SaltService` with `SaltData { mailAddress }` → `SaltReturn { salt, kdfVersion }`.
2. Derive the passphrase key:
   - `kdfVersion = 1`: Argon2id, 4 iterations, 32 MiB, parallelism 1, 32-byte output.
   - `kdfVersion = 0`: legacy bcrypt, unsupported (log in once via the web client to migrate).
3. `authVerifier = base64url(sha256(key))` (no padding).
4. `POST sys/SessionService` with `CreateSessionData`:
   - `mailAddress`, `authVerifier`, `clientIdentifier: "tusalias/0.1.1 web"`.
   - `accessKey`: 32 random bytes. Sending this makes the session persistent (the equivalent of
     "stay logged in"); without it, Tuta creates a temporary session that expires quickly.
   - Response `CreateSessionReturn { accessToken, challenges, user }`.
5. If `challenges` is non-empty, submit TOTP:
   - `accessToken` is split into `listId` (first 9 raw bytes, Tuta's sortable base64) and
     `elementId` (base64url SHA-256 of the rest).
   - `POST sys/SecondFactorAuthService` with `SecondFactorAuthData { type: 1, otpCode, session }`.
   - Poll `GET sys/SecondFactorAuthService` with `SecondFactorAuthGetData { accessToken }` until
     `secondFactorPending` is false, for up to 60 seconds.
6. Resolve account ids:
   - `GET sys/User/<userId>` → `userGroup` (user group id + groupInfo pair), `memberships`
     (mail group has `groupType = 5`; global admin has an Admin membership with `groupType = 1`),
     `accountType`, and `customer`.
   - `GET sys/Customer/<customerId>` → `customerInfo` pair.

Only `accessToken` and the resolved ids are stored. The password, passphrase key and TOTP secret
are discarded.

## Aliases

All requests are in the `sys` app.

| Action | Request |
| --- | --- |
| List primary + aliases | `GET sys/GroupInfo/<groupInfoId>`; read `mailAddress` and `mailAddressAliases` |
| Custom domains | `GET sys/CustomerInfo/<customerInfoId>`; read `domainInfos[].domain` |
| Quota | `GET sys/MailAddressAliasService` with `MailAddressAliasGetIn { targetGroup: userGroupId }` |
| Create | `POST sys/MailAddressAliasService` with `MailAddressAliasServiceData { mailAddress, group: userGroupId }` |
| Disable | `DELETE sys/MailAddressAliasService` with `...Delete { mailAddress, restore: false, group: userGroupId }` |
| Restore | same, with `restore: true` |

Notes:

- The `group` field is the **user group**, not the mail group (upstream contract).
- "Delete" in Tuta's settings only disables an alias; it stays in `mailAddressAliases` with
  `enabled = false`. The extension exposes this honestly as disable/restore.
- Domain choices mirror the web client's `getAvailableDomains`:
  - custom domains from `CustomerInfo`;
  - the primary address's domain;
  - Tuta domains (`tuta.com`, `tutamail.com`, `tuta.io`, `tutanota.com`, `tutanota.de`,
    `keemail.me`) when the account is not Starter/External and either has no custom domains or is a
    global admin.
- Sender display names are **not** part of `MailAddressAlias`. Tuta stores them separately in
  `MailboxProperties` (an encrypted entity). The extension does not read or write that entity.
- `hello@example.com` aliases and `hello+tag@example.com` sub-addresses are different things:
  sub-addresses are routed server-side by the mail system, so the extension only generates and
  stores them locally.

## Client version and errors

Tuta rejects clients older than a moving minimum with HTTP `474` (`InvalidSoftwareVersionError`).
On `474` the client:

1. fetches `https://app.tuta.com/index.js`,
2. extracts `"versionNumber":"x.y.z"`,
3. caches it, and
4. retries the request once if the new version is greater than the rejected one.

Other error responses carry a status, an `error` header (a symbolic code) and a short body, often
with an `error-id` header. `describeError` turns these into user-facing messages, with dedicated
copy for 400/401/403/409/429/440/471/474 and 5xx.

## Session lifetime

Persistent sessions do not expire on their own. Logout calls
`DELETE sys/Session/<listId>/<elementId>` (missing/expired sessions count as closed) and then removes
the local token. A token left in extension storage remains valid until it is revoked from another
Tuta client or the account.

## What is intentionally not implemented

- Mail, calendar, contacts, Drive, encryption/bucket keys.
- Sender names, signatures, auto-reply, rules.
- Domain purchase, DNS record management, custom-domain verification.
- WebAuthn/hardware-key 2FA. The second-factor payload contains a `webauthn` aggregation, but
  implementing it requires the full WebAuthn ceremony; TOTP is the supported path today.
- Alias availability pre-check (`MailAddressAvailabilityService`); creation errors are shown
  instead.
