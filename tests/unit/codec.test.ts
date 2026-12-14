import { describe, expect, it } from "vitest";
import { pack, unpack } from "../../src/core/tuta/codec";
import { bytesToBase64 } from "../../src/core/tuta/bytes";

describe("type-model codec", () => {
  it("packs scalar fields as strings under numeric ids", () => {
    const packed = pack("SaltData", { _format: 0, mailAddress: "a@b.com" });
    expect(packed).toEqual({ "418": "0", "419": "a@b.com" });
  });

  it("packs booleans and bytes", () => {
    const packed = pack("MailAddressAliasServiceDataDelete", {
      _format: 0,
      mailAddress: "a@b.com",
      restore: true,
      group: "group-id",
    });
    expect(packed["788"]).toBe("1");
    expect(packed["789"]).toEqual(["group-id"]);

    const salt = Uint8Array.from([1, 2, 3]);
    const saltPacked = pack("SaltReturn", { _format: 0, salt, kdfVersion: 1 });
    expect(saltPacked["422"]).toBe(bytesToBase64(salt));
  });

  it("requires cardinality-One fields", () => {
    expect(() => pack("SaltData", { _format: 0 })).toThrow(/mailAddress/);
  });

  it("unpacks salt bytes and numbers", () => {
    const decoded = unpack("SaltReturn", {
      "421": "0",
      "422": bytesToBase64(Uint8Array.from([9, 8, 7])),
      "2133": "1",
    });
    expect(decoded.salt).toBeInstanceOf(Uint8Array);
    expect([...(decoded.salt as Uint8Array)]).toEqual([9, 8, 7]);
    expect(decoded.kdfVersion).toBe(1);
  });

  it("unpacks GroupInfo with nested aliases and booleans", () => {
    const decoded = unpack("GroupInfo", {
      "16": "groupInfoId",
      "18": "0",
      "22": "me@example.com",
      "20": ["userGroup"],
      "687": [
        { "685": "a", "686": "one@example.com", "784": "1" },
        { "685": "b", "686": "two@example.com", "784": "0" },
      ],
    });

    expect(decoded.mailAddress).toBe("me@example.com");
    expect(decoded.group).toBe("userGroup");
    expect(decoded.mailAddressAliases).toEqual([
      { _id: "a", mailAddress: "one@example.com", enabled: true },
      { _id: "b", mailAddress: "two@example.com", enabled: false },
    ]);
  });

  it("unpacks list-element associations and element associations", () => {
    const decoded = unpack("GroupMembership", {
      "26": "membership",
      "28": "0",
      "1030": "5",
      "29": ["mailGroup"],
      "30": [["listId", "elementId"]],
    });

    expect(decoded.groupType).toBe(5);
    expect(decoded.group).toBe("mailGroup");
    expect(decoded.groupInfo).toEqual(["listId", "elementId"]);
  });

  it("decodes a missing ZeroOrOne association as null", () => {
    const decoded = unpack("User", {
      "86": "id",
      "88": "0",
      "92": "3",
      "93": "1",
      "2132": "1",
      "95": [],
      "96": [],
      "99": [],
    });
    expect(decoded.customer).toBeNull();
  });

  it("rejects unknown entities", () => {
    expect(() => pack("Nope", {})).toThrow(/unknown entity/);
    expect(() => unpack("Nope", {})).toThrow(/unknown entity/);
  });
});
