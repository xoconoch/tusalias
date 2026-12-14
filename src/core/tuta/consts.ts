/**
 * Protocol constants for the Tuta Mail REST API.
 *
 * The values and the type-model field ids are derived from the official
 * open-source Tuta client (github.com/tutao/tutanota, GPL-3.0) and from
 * github.com/tdwgm/tuta-alias. See docs/protocol.md for attribution.
 */
export const BASE_URL = "https://app.tuta.com";

/**
 * Fallback `cv` header. Tuta rejects stale clients with HTTP 474, so the
 * client resolves the live version from app.tuta.com/index.js at runtime.
 */
export const CLIENT_VERSION_FALLBACK = "359.260904.0";

export const SYS_APP = "sys";
export const SYS_MODEL_VERSION = 150;

export const KDF_BCRYPT = 0;
export const KDF_ARGON2ID = 1;

export const SECOND_FACTOR_TYPE_TOTP = 1;

export const GROUP_TYPE_ADMIN = 1;
export const GROUP_TYPE_MAIL = 5;

export const ACCOUNT_TYPE_SYSTEM = 0;
export const ACCOUNT_TYPE_FREE = 1;
export const ACCOUNT_TYPE_STARTER = 2;
export const ACCOUNT_TYPE_PAID = 3;
export const ACCOUNT_TYPE_EXTERNAL = 5;

/** Argon2id parameters used by the Tuta login flow. */
export const ARGON2_ITERATIONS = 4;
export const ARGON2_MEMORY_KIB = 32 * 1024;
export const ARGON2_PARALLELISM = 1;
export const ARGON2_KEY_LENGTH = 32;

/**
 * Identifies this client in Tuta's session list. Keep the trailing word so a
 * user can tell an extension session from the web app or tuta-alias.
 */
export const CLIENT_IDENTIFIER = "tusalias/0.1.1 web";

/** Addresses Tuta can host itself. Only offered on plans that allow them. */
export const TUTA_MAIL_DOMAINS = [
  "tuta.com",
  "tutamail.com",
  "tuta.io",
  "tutanota.com",
  "tutanota.de",
  "keemail.me",
] as const;

export const SECOND_FACTOR_POLL_TIMEOUT_MS = 60_000;
export const SECOND_FACTOR_POLL_INTERVAL_MS = 1_000;
