import { describe, expect, it } from "vitest";
import { pack } from "../../src/core/tuta/codec";
import { completeTotpLogin, startLogin } from "../../src/core/tuta/auth";
import { TutaClient } from "../../src/core/tuta/http";
import { emptyResponse, jsonResponse, makeAccessToken, wireCustomer, wireUser } from "./helpers";

interface FakeOptions {
  challenges?: unknown[];
  onSecondFactor?: (init: RequestInit | undefined) => void;
}

function fakeFetch(options: FakeOptions = {}) {
  const token = makeAccessToken(7);
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const challenges = options.challenges ?? [];

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });

    if (url.includes("/saltservice")) {
      return jsonResponse(
        pack("SaltReturn", {
          _format: 0,
          salt: Uint8Array.from({ length: 16 }, (_, index) => index + 1),
          kdfVersion: 1,
        }),
      );
    }
    if (url.includes("/sessionservice")) {
      return jsonResponse(
        pack("CreateSessionReturn", {
          _format: 0,
          accessToken: token,
          challenges,
          user: "userId",
        }),
      );
    }
    if (url.includes("/secondfactorauthservice")) {
      if (init?.method === "POST") {
        options.onSecondFactor?.(init);
        return emptyResponse(204);
      }
      return jsonResponse(
        pack("SecondFactorAuthGetReturn", { _format: 0, secondFactorPending: false }),
      );
    }
    if (url.includes("/user/")) return jsonResponse(wireUser());
    if (url.includes("/customer/")) return jsonResponse(wireCustomer());

    return new Response("not found", { status: 404 });
  }) as typeof fetch;

  return { fetchImpl, calls, token };
}

describe("Tuta login", () => {
  it("logs in without 2FA and resolves account ids", async () => {
    const { fetchImpl, calls, token } = fakeFetch();
    const client = new TutaClient({ fetchImpl });

    const result = await startLogin(client, "  Me@Example.com ", "hunter2");

    expect(result.kind).toBe("complete");
    if (result.kind !== "complete") throw new Error("expected a complete login");
    expect(result.session.mailAddress).toBe("me@example.com");
    expect(result.session.accessToken).toBe(token);
    expect(result.session.userId).toBe("userId");
    expect(result.session.userGroupId).toBe("userGroup");
    expect(result.session.groupInfoId).toEqual(["groupInfoList", "groupInfoElement"]);
    expect(result.session.mailGroupId).toBe("mailGroup");
    expect(result.session.customerId).toBe("customerId");
    expect(result.session.customerInfoId).toEqual([
      "customerInfoList",
      "customerInfoElement",
    ]);
    expect(result.session.accountType).toBe(3);
    expect(result.session.isGlobalAdmin).toBe(true);
    expect(client.accessToken).toBe(token);

    const saltCall = calls.find((call) => call.url.includes("/saltservice"));
    const body = JSON.parse(
      new URL(saltCall!.url).searchParams.get("_body") ?? "{}",
    ) as Record<string, string>;
    expect(body["419"]).toBe("me@example.com");
  });

  it("requires TOTP when the server returns a challenge", async () => {
    let secondFactorBody: Record<string, unknown> | null = null;
    const { fetchImpl } = fakeFetch({
      challenges: [{ type: "1" }],
      onSecondFactor: (init) => {
        secondFactorBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      },
    });

    const client = new TutaClient({ fetchImpl });
    const first = await startLogin(client, "me@example.com", "hunter2");

    expect(first.kind).toBe("totp");
    if (first.kind !== "totp") throw new Error("expected a TOTP challenge");
    expect(first.pending.mailAddress).toBe("me@example.com");

    const session = await completeTotpLogin(client, first.pending, "123456");

    expect(session.mailAddress).toBe("me@example.com");
    expect(secondFactorBody).not.toBeNull();
    expect(secondFactorBody!["542"]).toBe("0");
    expect(secondFactorBody!["1230"]).toBe("1");
    expect(secondFactorBody!["1243"]).toBe("123456");
    expect(Array.isArray(secondFactorBody!["1232"])).toBe(true);
  });

  it("rejects malformed TOTP codes before calling the server", async () => {
    const { fetchImpl } = fakeFetch({ challenges: [{}] });
    const client = new TutaClient({ fetchImpl });
    const first = await startLogin(client, "me@example.com", "x");
    if (first.kind !== "totp") throw new Error("expected a TOTP challenge");

    await expect(completeTotpLogin(client, first.pending, "abc")).rejects.toThrow(/TOTP/);
  });
});
