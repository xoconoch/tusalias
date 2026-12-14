import { describe, expect, it, vi } from "vitest";
import { SYS_APP } from "../../src/core/tuta/consts";
import { pack } from "../../src/core/tuta/codec";
import { ApiError } from "../../src/core/tuta/errors";
import { TutaClient } from "../../src/core/tuta/http";
import { jsonResponse } from "./helpers";

describe("Tuta HTTP client", () => {
  it("sends GET requests with a packed _body and protocol headers", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return jsonResponse(
        pack("SaltReturn", {
          _format: 0,
          salt: Uint8Array.from([1, 2, 3]),
          kdfVersion: 1,
        }),
      );
    }) as typeof fetch;

    const client = new TutaClient({
      fetchImpl,
      accessToken: "token-1",
      clientVersion: "100.0.0",
    });

    const decoded = await client.serviceRequest(
      "GET",
      SYS_APP,
      "SaltService",
      "SaltData",
      { _format: 0, mailAddress: "a@b.com" },
      "SaltReturn",
    );

    expect(decoded?.kdfVersion).toBe(1);
    expect(calls).toHaveLength(1);

    const url = new URL(calls[0]!.url);
    expect(url.pathname).toBe("/rest/sys/saltservice");
    expect(JSON.parse(url.searchParams.get("_body") ?? "{}")).toEqual({
      "418": "0",
      "419": "a@b.com",
    });

    const headers = calls[0]!.init?.headers as Record<string, string>;
    expect(headers.cv).toBe("100.0.0");
    expect(headers.v).toBe("150");
    expect(headers.accessToken).toBe("token-1");
    expect(headers.Accept).toBe("application/json");
  });

  it("sends POST bodies as JSON", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return new Response(null, { status: 204 });
    }) as typeof fetch;

    const client = new TutaClient({ fetchImpl, accessToken: "token-2" });
    const result = await client.serviceRequest(
      "POST",
      SYS_APP,
      "MailAddressAliasService",
      "MailAddressAliasServiceData",
      { _format: 0, mailAddress: "new@example.com", group: "group-1" },
      null,
    );

    expect(result).toBeNull();
    expect(calls[0]!.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({
      "689": "0",
      "690": "new@example.com",
      "691": ["group-1"],
    });
    const headers = calls[0]!.init?.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
  });

  it("refreshes the client version after HTTP 474 and retries once", async () => {
    const calls: string[] = [];
    let restCalls = 0;
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/index.js")) {
        return new Response('window.__x = {"versionNumber":"999.1.1"}', { status: 200 });
      }
      restCalls += 1;
      if (restCalls === 1) return new Response("", { status: 474 });
      return jsonResponse(
        pack("SaltReturn", {
          _format: 0,
          salt: Uint8Array.from([1]),
          kdfVersion: 1,
        }),
      );
    }) as typeof fetch;

    const onClientVersion = vi.fn();
    const client = new TutaClient({
      fetchImpl,
      clientVersion: "1.0.0",
      onClientVersion,
    });

    const decoded = await client.serviceRequest(
      "GET",
      SYS_APP,
      "SaltService",
      "SaltData",
      { _format: 0, mailAddress: "a@b.com" },
      "SaltReturn",
    );

    expect(decoded?.kdfVersion).toBe(1);
    expect(client.getClientVersion()).toBe("999.1.1");
    expect(onClientVersion).toHaveBeenCalledWith("999.1.1");
    expect(calls).toHaveLength(3);
    expect(calls[1]).toMatch(/\/index\.js$/);
  });

  it("turns error responses into ApiError", async () => {
    const fetchImpl = (async () =>
      new Response("invalid address", {
        status: 400,
        headers: { error: "invalidData" },
      })) as typeof fetch;

    const client = new TutaClient({ fetchImpl });
    const error = await client
      .serviceRequest("POST", SYS_APP, "MailAddressAliasService", null, null, null)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(400);
    expect((error as ApiError).code).toBe("invalidData");
    expect((error as ApiError).detail).toBe("invalid address");
  });

  it("URL-encodes entity ids", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return jsonResponse({});
    }) as typeof fetch;

    const client = new TutaClient({ fetchImpl });
    await client.entityLoad(SYS_APP, "User", "User", "id/with slash");

    expect(calls[0]).toContain("/rest/sys/user/id%2Fwith%20slash");
  });
});
