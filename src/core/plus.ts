/** `+` sub-address helpers. These never touch the network. */
import { randomSuffix } from "./random";
import { splitAddress } from "./validation";

export function normalizeSuffix(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 32);
}

/**
 * Build `local+suffix@domain` from a full base address. The suffix is required;
 * an empty one is rejected rather than silently generating one.
 */
export function buildPlusAddress(baseAddress: string, suffix: string): string {
  const { local, domain } = splitAddress(baseAddress);
  if (!local || !domain) throw new Error("Choose a valid base alias first.");
  const clean = normalizeSuffix(suffix);
  if (!clean) throw new Error("Enter a tag, or generate a random one.");
  return `${local}+${clean}@${domain}`;
}

export function buildRandomPlusAddress(baseAddress: string, length = 6): string {
  return buildPlusAddress(baseAddress, randomSuffix(length));
}

export function isPlusAddressOf(baseAddress: string, candidate: string): boolean {
  const base = splitAddress(baseAddress);
  const other = splitAddress(candidate);
  return (
    base.domain !== "" &&
    other.domain === base.domain &&
    other.local.startsWith(`${base.local}+`)
  );
}

export function tagOf(address: string): string {
  const { local } = splitAddress(address);
  const plus = local.indexOf("+");
  return plus >= 0 ? local.slice(plus + 1) : "";
}
