import type { Session } from "../../src/core/tuta/types";

export interface RecordedCall {
  url: string;
  init: RequestInit | undefined;
}

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

export function emptyResponse(status = 204): Response {
  return new Response(null, { status });
}

export function bytes(start: number, length: number): Uint8Array {
  return Uint8Array.from({ length }, (_, index) => (start + index) % 256);
}

export function toBase64Url(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 9 random-ish bytes + 16 more, enough for parseSessionId. */
export function makeAccessToken(seed = 1): string {
  return toBase64Url(bytes(seed, 25));
}

export function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    version: 1,
    mailAddress: "me@example.com",
    userId: "userId",
    accessToken: makeAccessToken(),
    userGroupId: "userGroup",
    groupInfoId: ["groupInfoList", "groupInfoElement"],
    mailGroupId: "mailGroup",
    customerId: "customerId",
    customerInfoId: ["customerInfoList", "customerInfoElement"],
    accountType: 3,
    isGlobalAdmin: true,
    savedAt: new Date(0).toISOString(),
    ...overrides,
  };
}

/** Wire-format User entity (sys model v150). */
export function wireUser(): Record<string, unknown> {
  return {
    "86": "userId",
    "88": "0",
    "90": null,
    "92": "3",
    "93": "1",
    "2132": "1",
    "95": [
      {
        "26": "userGroupMembership",
        "28": "1",
        "1030": "0",
        "29": ["userGroup"],
        "30": [["groupInfoList", "groupInfoElement"]],
      },
    ],
    "96": [
      {
        "26": "adminMembership",
        "28": "1",
        "1030": "1",
        "29": ["adminGroup"],
        "30": [["adminInfoList", "adminInfoElement"]],
      },
      {
        "26": "mailMembership",
        "28": "0",
        "1030": "5",
        "29": ["mailGroup"],
        "30": [["mailInfoList", "mailInfoElement"]],
      },
    ],
    "99": ["customerId"],
  };
}

/** Wire-format Customer entity. */
export function wireCustomer(): Record<string, unknown> {
  return {
    "33": "customerId",
    "35": "0",
    "36": "1",
    "160": [["customerInfoList", "customerInfoElement"]],
  };
}
