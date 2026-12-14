import { randomBytes } from "./tuta/bytes";

const HEX = "0123456789abcdef";
/** No 0/o/1/l/i to keep generated suffixes easy to read aloud. */
const SUFFIX_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function randomHex(byteLength = 4): string {
  const bytes = randomBytes(byteLength);
  let out = "";
  for (const byte of bytes) {
    out += HEX[byte >> 4] ?? "0";
    out += HEX[byte & 0x0f] ?? "0";
  }
  return out;
}

export function randomSuffix(length = 6): string {
  const bytes = randomBytes(length);
  let out = "";
  for (const byte of bytes) out += SUFFIX_ALPHABET[byte % SUFFIX_ALPHABET.length]!;
  return out;
}

/** `hint-1a2b3c4d`, or `tuta-1a2b3c4d` when the hint has nothing usable. */
export function suggestLocalPart(hint = ""): string {
  const cleaned = hint
    .trim()
    .toLowerCase()
    .replace(/@.*$/, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
  return `${cleaned || "tuta"}-${randomHex(4)}`;
}
