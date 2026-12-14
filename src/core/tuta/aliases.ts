/** Alias, domain and quota operations. */
import {
  ACCOUNT_TYPE_EXTERNAL,
  ACCOUNT_TYPE_STARTER,
  SYS_APP,
  TUTA_MAIL_DOMAINS,
} from "./consts";
import type { TutaClient } from "./http";
import type { AddressEntry, AliasQuota, Session } from "./types";

function asObject(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export async function loadAddresses(
  client: TutaClient,
  session: Session,
): Promise<{ primary: string; aliases: AddressEntry[] }> {
  if (session.groupInfoId[0] === "") {
    throw new Error("This session has no group info; sign in again.");
  }
  const info = await client.entityLoad(SYS_APP, "GroupInfo", "GroupInfo", ...session.groupInfoId);
  const primary = typeof info.mailAddress === "string" ? info.mailAddress : "";

  const aliases: AddressEntry[] = [];
  for (const raw of asArray(info.mailAddressAliases)) {
    const entry = asObject(raw);
    if (!entry) continue;
    const mailAddress = typeof entry.mailAddress === "string" ? entry.mailAddress : "";
    if (!mailAddress) continue;
    aliases.push({ mailAddress, enabled: entry.enabled !== false });
  }

  aliases.sort((a, b) => a.mailAddress.localeCompare(b.mailAddress));
  return { primary, aliases };
}

export async function loadCustomDomains(
  client: TutaClient,
  session: Session,
): Promise<string[]> {
  if (session.customerInfoId[0] === "") return [];
  const info = await client.entityLoad(
    SYS_APP,
    "CustomerInfo",
    "CustomerInfo",
    ...session.customerInfoId,
  );

  const domains: string[] = [];
  for (const raw of asArray(info.domainInfos)) {
    const entry = asObject(raw);
    const domain = typeof entry?.domain === "string" ? entry.domain.toLowerCase() : "";
    if (domain && !domains.includes(domain)) domains.push(domain);
  }
  return domains;
}

export async function loadQuota(client: TutaClient, session: Session): Promise<AliasQuota> {
  const result = await client.serviceRequest(
    "GET",
    SYS_APP,
    "MailAddressAliasService",
    "MailAddressAliasGetIn",
    { _format: 0, targetGroup: session.userGroupId },
    "MailAddressAliasServiceReturn",
  );

  const num = (value: unknown): number => (typeof value === "number" ? value : 0);
  return {
    nbrOfFreeAliases: num(result?.nbrOfFreeAliases),
    totalAliases: num(result?.totalAliases),
    usedAliases: num(result?.usedAliases),
    enabledAliases: num(result?.enabledAliases),
  };
}

/**
 * Domains Tuta will accept for a new alias, mirroring the web client's
 * getAvailableDomains: custom domains first, then Tuta domains when the plan
 * allows them and the user is allowed to add addresses there.
 */
export function availableDomains(session: Session, customDomains: string[]): string[] {
  const result: string[] = [];
  const add = (domain: string) => {
    const normalized = domain.toLowerCase();
    if (normalized && !result.includes(normalized)) result.push(normalized);
  };

  add(session.mailAddress.split("@")[1] ?? "");
  for (const domain of customDomains) add(domain);

  const internalUser = session.accountType !== ACCOUNT_TYPE_EXTERNAL;
  const planAllowsTutaDomains = session.accountType !== ACCOUNT_TYPE_STARTER;
  const canAddOnTutaDomains = customDomains.length === 0 || session.isGlobalAdmin;
  if (internalUser && planAllowsTutaDomains && canAddOnTutaDomains) {
    for (const domain of TUTA_MAIL_DOMAINS) add(domain);
  }

  return result;
}

export async function addAlias(
  client: TutaClient,
  session: Session,
  mailAddress: string,
): Promise<void> {
  await client.serviceRequest(
    "POST",
    SYS_APP,
    "MailAddressAliasService",
    "MailAddressAliasServiceData",
    {
      _format: 0,
      mailAddress: mailAddress.trim().toLowerCase(),
      // Upstream contract: the alias belongs to the user group, not the mail group.
      group: session.userGroupId,
    },
    null,
  );
}

/** Tuta "deletes" aliases by disabling them; restore re-enables the address. */
export async function setAliasEnabled(
  client: TutaClient,
  session: Session,
  mailAddress: string,
  enabled: boolean,
): Promise<void> {
  await client.serviceRequest(
    "DELETE",
    SYS_APP,
    "MailAddressAliasService",
    "MailAddressAliasServiceDataDelete",
    {
      _format: 0,
      mailAddress: mailAddress.trim().toLowerCase(),
      restore: enabled,
      group: session.userGroupId,
    },
    null,
  );
}
