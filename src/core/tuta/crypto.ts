/** Tuta's KDF and session-id derivation. */
import { argon2id } from "hash-wasm";
import { base64UrlToBytes, bytesToBase64, bytesToBase64Url, textToBytes } from "./bytes";
import {
  ARGON2_ITERATIONS,
  ARGON2_KEY_LENGTH,
  ARGON2_MEMORY_KIB,
  ARGON2_PARALLELISM,
  KDF_ARGON2ID,
  KDF_BCRYPT,
} from "./consts";

/** Sortable base64 variant Tuta uses for generated list ids. */
const BASE64_EXT_ALPHABET = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";
const BASE64_STD_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const STD_TO_EXT = new Uint8Array(256);
for (let i = 0; i < 256; i++) STD_TO_EXT[i] = i;
for (let i = 0; i < BASE64_STD_ALPHABET.length; i++) {
  STD_TO_EXT[BASE64_STD_ALPHABET.charCodeAt(i)] = BASE64_EXT_ALPHABET.charCodeAt(i);
}

export async function sha256Bytes(data: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", data as unknown as BufferSource);
  return new Uint8Array(digest);
}

/**
 * Derive the user passphrase key: Argon2id for kdfVersion 1, bcrypt (legacy,
 * unsupported) for 0.
 */
export async function deriveUserPassphraseKey(
  passphrase: string,
  salt: Uint8Array,
  kdfVersion: number,
): Promise<Uint8Array> {
  if (kdfVersion === KDF_BCRYPT) {
    throw new Error(
      "This account still uses the legacy bcrypt KDF. Log in once in the Tuta web client to migrate it to Argon2id, then try again.",
    );
  }
  if (kdfVersion !== KDF_ARGON2ID) {
    throw new Error(`Unsupported KDF version ${kdfVersion}.`);
  }
  return argon2id({
    password: passphrase,
    salt,
    iterations: ARGON2_ITERATIONS,
    memorySize: ARGON2_MEMORY_KIB,
    parallelism: ARGON2_PARALLELISM,
    hashLength: ARGON2_KEY_LENGTH,
    outputType: "binary",
  });
}

/** SHA-256(passphraseKey), base64url without padding. */
export async function authVerifierB64Url(passphraseKey: Uint8Array): Promise<string> {
  return bytesToBase64Url(await sha256Bytes(passphraseKey));
}

function base64ExtEncode(bytes: Uint8Array): string {
  const std = bytesToBase64(bytes);
  const chars = new Array<string>(std.length);
  for (let i = 0; i < std.length; i++) {
    chars[i] = String.fromCharCode(STD_TO_EXT[std.charCodeAt(i)]!);
  }
  return chars.join("");
}

/**
 * Split an access token into the session list id and element id, used to
 * address the session entity (e.g. for logout or TOTP).
 */
export async function parseSessionId(
  accessToken: string,
): Promise<{ listId: string; elementId: string }> {
  const raw = base64UrlToBytes(accessToken);
  if (raw.length < 9) throw new Error("Access token is too short.");
  const listId = base64ExtEncode(raw.subarray(0, 9));
  const elementId = bytesToBase64Url(await sha256Bytes(raw.subarray(9)));
  return { listId, elementId };
}

export { textToBytes };
