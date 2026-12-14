/** Client-side address validation. The server remains the final authority. */

const LOCAL_PART_RE = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/;
const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/;

export function splitAddress(address: string): { local: string; domain: string } {
  const trimmed = address.trim();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0) return { local: trimmed, domain: "" };
  return { local: trimmed.slice(0, at), domain: trimmed.slice(at + 1) };
}

export function domainOf(address: string): string {
  return splitAddress(address).domain.toLowerCase();
}

export function normalizeLocalPart(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Validate the part before the @. Tuta accepts letters, digits, dots, dashes
 * and underscores; dots may not lead, trail or repeat.
 */
export function validateLocalPart(value: string): string | null {
  const local = normalizeLocalPart(value);
  if (local === "") return "Enter a name for the alias.";
  if (local.length > 64) return "Names can be at most 64 characters.";
  if (local.includes("..")) return "Dots cannot appear twice in a row.";
  if (!LOCAL_PART_RE.test(local)) {
    return "Use letters, numbers, dots, dashes or underscores; start and end with a letter or number.";
  }
  return null;
}

export function validateAddress(address: string): string | null {
  const { local, domain } = splitAddress(address);
  const localError = validateLocalPart(local);
  if (localError) return localError;
  if (!DOMAIN_RE.test(domain.toLowerCase())) return "Pick a valid domain.";
  return null;
}

/** Turn arbitrary selected text into something usable as a local part. */
export function sanitizeHint(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/@.*$/, "")
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 40);
}
