import { describe, expect, it } from "vitest";
import { groupByDomain } from "../../src/core/format";
import { buildPlusAddress, buildRandomPlusAddress, isPlusAddressOf, normalizeSuffix, tagOf } from "../../src/core/plus";
import { randomSuffix, suggestLocalPart } from "../../src/core/random";
import {
  domainOf,
  normalizeLocalPart,
  sanitizeHint,
  splitAddress,
  validateAddress,
  validateLocalPart,
} from "../../src/core/validation";

describe("local part validation", () => {
  it("accepts normal names", () => {
    for (const value of ["news", "a.b", "shop-2026", "my_alias", "x1"]) {
      expect(validateLocalPart(value), value).toBeNull();
    }
  });

  it("rejects invalid names", () => {
    expect(validateLocalPart("")).toMatch(/Enter/);
    expect(validateLocalPart(".leading")).toMatch(/start and end/);
    expect(validateLocalPart("trailing.")).toMatch(/start and end/);
    expect(validateLocalPart("two..dots")).toMatch(/Dots/);
    expect(validateLocalPart("has space")).toMatch(/letters/);
    expect(validateLocalPart("ümlaut")).toMatch(/letters/);
    expect(validateLocalPart("a".repeat(65))).toMatch(/64/);
  });

  it("normalizes case and whitespace", () => {
    expect(normalizeLocalPart("  News.Letter ")).toBe("news.letter");
  });

  it("splits addresses and extracts domains", () => {
    expect(splitAddress("a@b.com")).toEqual({ local: "a", domain: "b.com" });
    expect(domainOf("a@B.Com")).toBe("b.com");
    expect(validateAddress("a@b.com")).toBeNull();
    expect(validateAddress("a@localhost")).toMatch(/domain/);
  });
});

describe("plus addresses", () => {
  it("builds and normalizes sub-addresses", () => {
    expect(buildPlusAddress("news@example.com", "shop")).toBe("news+shop@example.com");
    expect(buildPlusAddress("news@example.com", " Shop 2026 ")).toBe(
      "news+shop-2026@example.com",
    );
    expect(normalizeSuffix("--A.b__")).toBe("a.b");
    expect(tagOf("news+shop@example.com")).toBe("shop");
  });

  it("requires a tag and a valid base", () => {
    expect(() => buildPlusAddress("news@example.com", "")).toThrow(/tag/);
    expect(() => buildPlusAddress("not-an-address", "x")).toThrow(/base/);
  });

  it("generates random tags", () => {
    const address = buildRandomPlusAddress("news@example.com", 8);
    expect(address).toMatch(/^news\+[a-z2-9]{8}@example\.com$/);
  });

  it("detects whether an address belongs to a base", () => {
    expect(isPlusAddressOf("news@example.com", "news+x@example.com")).toBe(true);
    expect(isPlusAddressOf("news@example.com", "other+x@example.com")).toBe(false);
    expect(isPlusAddressOf("news@example.com", "news@example.org")).toBe(false);
  });
});

describe("generators", () => {
  it("creates readable random suffixes", () => {
    const suffix = randomSuffix(10);
    expect(suffix).toHaveLength(10);
    expect(suffix).toMatch(/^[a-z2-9]+$/);
    expect(randomSuffix(10)).not.toBe(suffix);
  });

  it("builds a local part from a hint", () => {
    expect(suggestLocalPart("My Shop!")).toMatch(/^my-shop-[0-9a-f]{8}$/);
    expect(suggestLocalPart("")).toMatch(/^tuta-[0-9a-f]{8}$/);
    expect(suggestLocalPart("a".repeat(80))).toMatch(/^a+-[0-9a-f]{8}$/);
  });

  it("sanitizes selected text", () => {
    expect(sanitizeHint("  Hello World@example.com ")).toBe("hello-world");
    expect(sanitizeHint("...")).toBe("");
  });
});

describe("formatting", () => {
  it("groups aliases by domain and sorts them", () => {
    const groups = groupByDomain([
      { mailAddress: "b@z.dev", enabled: true },
      { mailAddress: "a@a.dev", enabled: true },
      { mailAddress: "c@z.dev", enabled: false },
    ]);

    expect(groups.map((group) => group.domain)).toEqual(["a.dev", "z.dev"]);
    expect(groups[1]?.entries.map((entry) => entry.mailAddress)).toEqual([
      "b@z.dev",
      "c@z.dev",
    ]);
  });
});
