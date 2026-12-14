import { describe, expect, it } from "vitest";
import {
  authVerifierB64Url,
  deriveUserPassphraseKey,
  parseSessionId,
  sha256Bytes,
} from "../../src/core/tuta/crypto";
import { bytesToBase64Url, textToBytes } from "../../src/core/tuta/bytes";
import { makeAccessToken, toBase64Url, bytes } from "./helpers";

describe("Tuta crypto", () => {
  it("derives the auth verifier as base64url(sha256(key))", async () => {
    // Well-known SHA-256("abc") in base64url, no padding.
    expect(await authVerifierB64Url(textToBytes("abc"))).toBe(
      "ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0",
    );
  });

  it("computes SHA-256 over raw bytes", async () => {
    const digest = await sha256Bytes(textToBytes("abc"));
    expect(digest).toHaveLength(32);
    expect(bytesToBase64Url(digest)).toBe("ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0");
  });

  it("splits an access token into list and element ids", async () => {
    const raw = bytes(1, 25);
    const token = makeAccessToken(1);
    const parsed = await parseSessionId(token);

    expect(parsed.listId).toHaveLength(12);
    expect(parsed.elementId).toBe(bytesToBase64Url(await sha256Bytes(raw.subarray(9))));
    // Deterministic.
    expect(await parseSessionId(token)).toEqual(parsed);
  });

  it("accepts padded base64 tokens", async () => {
    const token = makeAccessToken(2);
    const padded = token.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (token.length % 4)) % 4);
    expect((await parseSessionId(padded)).listId).toBe((await parseSessionId(token)).listId);
  });

  it("rejects a too-short token", async () => {
    await expect(parseSessionId(toBase64Url(Uint8Array.from([1, 2, 3])))).rejects.toThrow(
      /too short/,
    );
  });

  it("derives a deterministic Argon2id key of 32 bytes", async () => {
    const salt = Uint8Array.from({ length: 16 }, (_, index) => index + 1);
    const first = await deriveUserPassphraseKey("correct horse", salt, 1);
    const second = await deriveUserPassphraseKey("correct horse", salt, 1);

    expect(first).toHaveLength(32);
    expect(Buffer.from(first).toString("hex")).toBe(Buffer.from(second).toString("hex"));

    const differentSalt = await deriveUserPassphraseKey("correct horse", salt.slice().reverse(), 1);
    expect(Buffer.from(first).toString("hex")).not.toBe(
      Buffer.from(differentSalt).toString("hex"),
    );
  });

  it("explains the unsupported legacy bcrypt KDF", async () => {
    await expect(deriveUserPassphraseKey("x", new Uint8Array(16), 0)).rejects.toThrow(/bcrypt/);
    await expect(deriveUserPassphraseKey("x", new Uint8Array(16), 9)).rejects.toThrow(
      /Unsupported KDF/,
    );
  });
});
