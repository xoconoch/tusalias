/** High-level account operations used by the UI. */
import { createClient } from "./client";
import {
  addAlias,
  availableDomains,
  loadAddresses,
  loadCustomDomains,
  loadQuota,
  setAliasEnabled as setAliasEnabledApi,
} from "./tuta/aliases";
import type { AccountSnapshot, Session } from "./tuta/types";

export async function fetchAccount(session: Session): Promise<AccountSnapshot> {
  const client = await createClient(session.accessToken);

  // The alias list is the point of the request; a failing quota or domain
  // lookup should not hide it.
  const [addressesResult, domainsResult, quotaResult] = await Promise.allSettled([
    loadAddresses(client, session),
    loadCustomDomains(client, session),
    loadQuota(client, session),
  ]);

  if (addressesResult.status === "rejected") throw addressesResult.reason;
  const addresses = addressesResult.value;
  const customDomains = domainsResult.status === "fulfilled" ? domainsResult.value : [];
  const quota =
    quotaResult.status === "fulfilled"
      ? quotaResult.value
      : { nbrOfFreeAliases: 0, totalAliases: 0, usedAliases: 0, enabledAliases: 0 };

  return {
    account: session.mailAddress,
    primary: addresses.primary,
    aliases: addresses.aliases,
    customDomains,
    availableDomains: availableDomains(session, customDomains),
    quota,
    fetchedAt: Date.now(),
  };
}

export async function createAlias(session: Session, mailAddress: string): Promise<void> {
  const client = await createClient(session.accessToken);
  await addAlias(client, session, mailAddress);
}

export async function setAliasEnabled(
  session: Session,
  mailAddress: string,
  enabled: boolean,
): Promise<void> {
  const client = await createClient(session.accessToken);
  await setAliasEnabledApi(client, session, mailAddress, enabled);
}
