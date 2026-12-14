/** Shared domain types. Keep these free of browser APIs so they are testable. */

export interface Session {
  version: 1;
  mailAddress: string;
  userId: string;
  accessToken: string;
  userGroupId: string;
  groupInfoId: [string, string];
  mailGroupId: string;
  customerId: string;
  customerInfoId: [string, string];
  accountType: number;
  isGlobalAdmin: boolean;
  savedAt: string;
}

export interface AddressEntry {
  mailAddress: string;
  enabled: boolean;
  primary?: boolean;
}

export interface AliasQuota {
  nbrOfFreeAliases: number;
  totalAliases: number;
  usedAliases: number;
  enabledAliases: number;
}

export function remainingAliases(quota: AliasQuota): number {
  return Math.max(quota.totalAliases - quota.usedAliases, 0);
}

export interface AccountSnapshot {
  account: string;
  primary: string;
  aliases: AddressEntry[];
  customDomains: string[];
  availableDomains: string[];
  quota: AliasQuota;
  fetchedAt: number;
}
