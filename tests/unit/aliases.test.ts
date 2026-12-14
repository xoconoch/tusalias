import { describe, expect, it, vi } from "vitest";
import {
  addAlias,
  availableDomains,
  loadAddresses,
  loadCustomDomains,
  loadQuota,
  setAliasEnabled,
} from "../../src/core/tuta/aliases";
import type { TutaClient } from "../../src/core/tuta/http";
import { makeSession } from "./helpers";

describe("alias services", () => {
  it("loads and sorts aliases from GroupInfo", async () => {
    const entityLoad = vi.fn(async () => ({
      mailAddress: "me@example.com",
      mailAddressAliases: [
        { mailAddress: "zeta@example.com", enabled: true },
        { mailAddress: "alpha@example.com", enabled: false },
      ],
    }));
    const client = { entityLoad } as unknown as TutaClient;
    const session = makeSession();

    const result = await loadAddresses(client, session);

    expect(result.primary).toBe("me@example.com");
    expect(result.aliases).toEqual([
      { mailAddress: "alpha@example.com", enabled: false },
      { mailAddress: "zeta@example.com", enabled: true },
    ]);
    expect(entityLoad).toHaveBeenCalledWith(
      "sys",
      "GroupInfo",
      "GroupInfo",
      "groupInfoList",
      "groupInfoElement",
    );
  });

  it("treats a missing enabled flag as enabled", async () => {
    const entityLoad = vi.fn(async () => ({
      mailAddress: "me@example.com",
      mailAddressAliases: [{ mailAddress: "a@example.com", enabled: null }],
    }));
    const client = { entityLoad } as unknown as TutaClient;

    const result = await loadAddresses(client, makeSession());
    expect(result.aliases[0]?.enabled).toBe(true);
  });

  it("loads unique custom domains", async () => {
    const entityLoad = vi.fn(async () => ({
      domainInfos: [
        { domain: "Example.com" },
        { domain: "example.com" },
        { domain: "" },
        { domain: "other.dev" },
      ],
    }));
    const client = { entityLoad } as unknown as TutaClient;

    expect(await loadCustomDomains(client, makeSession())).toEqual([
      "example.com",
      "other.dev",
    ]);
  });

  it("returns no domains when the session lacks customer info", async () => {
    const entityLoad = vi.fn();
    const client = { entityLoad } as unknown as TutaClient;
    const session = makeSession({ customerInfoId: ["", ""] });

    expect(await loadCustomDomains(client, session)).toEqual([]);
    expect(entityLoad).not.toHaveBeenCalled();
  });

  it("maps quota fields", async () => {
    const serviceRequest = vi.fn(async () => ({
      nbrOfFreeAliases: 1,
      totalAliases: 30,
      usedAliases: 12,
      enabledAliases: 9,
    }));
    const client = { serviceRequest } as unknown as TutaClient;

    const quota = await loadQuota(client, makeSession());

    expect(quota).toEqual({
      nbrOfFreeAliases: 1,
      totalAliases: 30,
      usedAliases: 12,
      enabledAliases: 9,
    });
    expect(serviceRequest).toHaveBeenCalledWith(
      "GET",
      "sys",
      "MailAddressAliasService",
      "MailAddressAliasGetIn",
      { _format: 0, targetGroup: "userGroup" },
      "MailAddressAliasServiceReturn",
    );
  });

  it("offers Tuta domains on free plans without custom domains", () => {
    const domains = availableDomains(
      makeSession({ mailAddress: "me@tutamail.com", accountType: 1, isGlobalAdmin: false }),
      [],
    );
    expect(domains[0]).toBe("tutamail.com");
    expect(domains).toContain("tuta.com");
  });

  it("hides Tuta domains for non-admin paid accounts with custom domains", () => {
    const domains = availableDomains(
      makeSession({
        mailAddress: "me@custom.dev",
        accountType: 3,
        isGlobalAdmin: false,
      }),
      ["custom.dev"],
    );

    expect(domains).toEqual(["custom.dev"]);
  });

  it("hides Tuta domains on Starter accounts", () => {
    const domains = availableDomains(
      makeSession({ mailAddress: "me@outlook.com", accountType: 2, isGlobalAdmin: true }),
      [],
    );
    expect(domains).toEqual(["outlook.com"]);
  });

  it("creates aliases on the user group with a lowercased address", async () => {
    const serviceRequest = vi.fn(async () => null);
    const client = { serviceRequest } as unknown as TutaClient;

    await addAlias(client, makeSession(), "  New@Example.COM ");

    expect(serviceRequest).toHaveBeenCalledWith(
      "POST",
      "sys",
      "MailAddressAliasService",
      "MailAddressAliasServiceData",
      { _format: 0, mailAddress: "new@example.com", group: "userGroup" },
      null,
    );
  });

  it("disables and restores aliases through the delete service", async () => {
    const serviceRequest = vi.fn(async () => null);
    const client = { serviceRequest } as unknown as TutaClient;
    const session = makeSession();

    await setAliasEnabled(client, session, "a@example.com", false);
    expect(serviceRequest).toHaveBeenLastCalledWith(
      "DELETE",
      "sys",
      "MailAddressAliasService",
      "MailAddressAliasServiceDataDelete",
      { _format: 0, mailAddress: "a@example.com", restore: false, group: "userGroup" },
      null,
    );

    await setAliasEnabled(client, session, "a@example.com", true);
    expect(serviceRequest).toHaveBeenLastCalledWith(
      "DELETE",
      "sys",
      "MailAddressAliasService",
      "MailAddressAliasServiceDataDelete",
      { _format: 0, mailAddress: "a@example.com", restore: true, group: "userGroup" },
      null,
    );
  });
});
