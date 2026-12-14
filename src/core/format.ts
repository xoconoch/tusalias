import type { AddressEntry } from "./tuta/types";
import { domainOf } from "./validation";

export interface DomainGroup {
  domain: string;
  entries: AddressEntry[];
}

/** Group aliases by domain, keeping the domains sorted alphabetically. */
export function groupByDomain(entries: AddressEntry[]): DomainGroup[] {
  const groups = new Map<string, AddressEntry[]>();
  for (const entry of entries) {
    const domain = domainOf(entry.mailAddress);
    const list = groups.get(domain);
    if (list) list.push(entry);
    else groups.set(domain, [entry]);
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([domain, list]) => ({
      domain,
      entries: list.sort((a, b) => a.mailAddress.localeCompare(b.mailAddress)),
    }));
}

export function formatTimestamp(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toISOString();
  }
}
