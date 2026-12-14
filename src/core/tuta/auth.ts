/**
 * Login, TOTP approval and account-id resolution.
 *
 * Flow: salt -> Argon2id -> auth verifier -> SessionService -> optional TOTP ->
 * resolve the user's groups and customer info.
 */
import { randomBytes } from "./bytes";
import {
  CLIENT_IDENTIFIER,
  GROUP_TYPE_ADMIN,
  GROUP_TYPE_MAIL,
  SECOND_FACTOR_POLL_INTERVAL_MS,
  SECOND_FACTOR_POLL_TIMEOUT_MS,
  SECOND_FACTOR_TYPE_TOTP,
  SYS_APP,
} from "./consts";
import { authVerifierB64Url, deriveUserPassphraseKey, parseSessionId } from "./crypto";
import { ApiError, isSessionError } from "./errors";
import type { TutaClient } from "./http";
import type { Session } from "./types";

export interface PendingLogin {
  mailAddress: string;
  userId: string;
  accessToken: string;
}

export type LoginStart =
  | { kind: "totp"; pending: PendingLogin }
  | { kind: "complete"; session: Session };

export function normalizeAddress(address: string): string {
  return address.replace(/\s+/g, "").toLowerCase();
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asObject(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asPair(value: unknown): [string, string] {
  if (Array.isArray(value) && value.length === 2) {
    return [String(value[0]), String(value[1])];
  }
  return ["", ""];
}

async function fetchSalt(
  client: TutaClient,
  mailAddress: string,
): Promise<{ salt: Uint8Array; kdfVersion: number }> {
  const result = await client.serviceRequest(
    "GET",
    SYS_APP,
    "SaltService",
    "SaltData",
    { _format: 0, mailAddress },
    "SaltReturn",
  );
  const salt = result?.salt;
  const kdfVersion = result?.kdfVersion;
  if (!(salt instanceof Uint8Array) || salt.length === 0) {
    throw new Error("Tuta returned an invalid salt for this address.");
  }
  if (typeof kdfVersion !== "number") {
    throw new Error("Tuta returned an invalid KDF version.");
  }
  return { salt, kdfVersion };
}

async function createSession(
  client: TutaClient,
  mailAddress: string,
  authVerifier: string,
): Promise<{ accessToken: string; userId: string; challenges: unknown[] }> {
  const result = await client.serviceRequest(
    "POST",
    SYS_APP,
    "SessionService",
    "CreateSessionData",
    {
      _format: 0,
      mailAddress,
      authVerifier,
      clientIdentifier: CLIENT_IDENTIFIER,
      // A persistent session (like "stay logged in") so the token survives
      // beyond a temporary login session.
      accessKey: randomBytes(32),
    },
    "CreateSessionReturn",
  );

  const accessToken = typeof result?.accessToken === "string" ? result.accessToken : "";
  const userId = typeof result?.user === "string" ? result.user : "";
  if (!accessToken || !userId) {
    throw new Error("Tuta did not return a usable session.");
  }
  return { accessToken, userId, challenges: asArray(result?.challenges) };
}

async function waitForSecondFactor(client: TutaClient, accessToken: string): Promise<void> {
  const deadline = Date.now() + SECOND_FACTOR_POLL_TIMEOUT_MS;

  for (;;) {
    const result = await client.serviceRequest(
      "GET",
      SYS_APP,
      "SecondFactorAuthService",
      "SecondFactorAuthGetData",
      { _format: 0, accessToken },
      "SecondFactorAuthGetReturn",
    );

    const pending = result?.secondFactorPending;
    if (pending === false) return;
    if (pending !== true) {
      throw new Error(
        "Tuta did not confirm the second factor. Check the TOTP code and try again.",
      );
    }
    if (Date.now() > deadline) {
      throw new Error("Timed out waiting for Tuta to approve the TOTP code.");
    }
    await new Promise((resolve) => setTimeout(resolve, SECOND_FACTOR_POLL_INTERVAL_MS));
  }
}

async function resolveAccount(client: TutaClient, pending: PendingLogin): Promise<Session> {
  const user = await client.entityLoad(SYS_APP, "User", "User", pending.userId);

  const userGroup = asArray(user.userGroup)
    .map(asObject)
    .filter((entry): entry is Record<string, unknown> => entry !== undefined);
  const primaryMembership = userGroup[0];
  const userGroupId = String(primaryMembership?.group ?? "");
  const groupInfoId = asPair(primaryMembership?.groupInfo);

  const memberships = asArray(user.memberships)
    .map(asObject)
    .filter((entry): entry is Record<string, unknown> => entry !== undefined);

  const mailMembership = memberships.find((entry) => entry.groupType === GROUP_TYPE_MAIL);
  const mailGroupId = String(mailMembership?.group ?? userGroupId);
  const isGlobalAdmin = memberships.some((entry) => entry.groupType === GROUP_TYPE_ADMIN);

  const customerId = typeof user.customer === "string" ? user.customer : "";
  let customerInfoId: [string, string] = ["", ""];
  if (customerId) {
    const customer = await client.entityLoad(SYS_APP, "Customer", "Customer", customerId);
    customerInfoId = asPair(customer.customerInfo);
  }

  if (!userGroupId || groupInfoId[0] === "") {
    throw new Error("Tuta returned an incomplete account: missing group information.");
  }

  return {
    version: 1,
    mailAddress: pending.mailAddress,
    userId: pending.userId,
    accessToken: pending.accessToken,
    userGroupId,
    groupInfoId,
    mailGroupId,
    customerId,
    customerInfoId,
    accountType: typeof user.accountType === "number" ? user.accountType : 0,
    isGlobalAdmin,
    savedAt: new Date().toISOString(),
  };
}

/** First half of the login: returns either a TOTP challenge or a session. */
export async function startLogin(
  client: TutaClient,
  email: string,
  password: string,
): Promise<LoginStart> {
  const mailAddress = normalizeAddress(email);
  if (!mailAddress.includes("@")) throw new Error("Enter your full Tuta email address.");
  if (!password) throw new Error("Enter your password.");

  const { salt, kdfVersion } = await fetchSalt(client, mailAddress);
  const key = await deriveUserPassphraseKey(password, salt, kdfVersion);
  const verifier = await authVerifierB64Url(key);
  const created = await createSession(client, mailAddress, verifier);

  client.accessToken = created.accessToken;
  const pending: PendingLogin = {
    mailAddress,
    userId: created.userId,
    accessToken: created.accessToken,
  };

  if (created.challenges.length > 0) return { kind: "totp", pending };
  return { kind: "complete", session: await resolveAccount(client, pending) };
}

/** Second half: submit the TOTP code and wait for approval. */
export async function completeTotpLogin(
  client: TutaClient,
  pending: PendingLogin,
  code: string,
): Promise<Session> {
  const normalized = code.replace(/\s+/g, "");
  if (!/^\d{6,8}$/.test(normalized)) throw new Error("Enter the 6-digit TOTP code.");

  client.accessToken = pending.accessToken;
  const { listId, elementId } = await parseSessionId(pending.accessToken);

  await client.serviceRequest(
    "POST",
    SYS_APP,
    "SecondFactorAuthService",
    "SecondFactorAuthData",
    {
      _format: 0,
      type: SECOND_FACTOR_TYPE_TOTP,
      otpCode: Number(normalized),
      session: [listId, elementId],
    },
    null,
  );

  await waitForSecondFactor(client, pending.accessToken);
  return resolveAccount(client, pending);
}

/**
 * Close a persistent session server-side. Missing/expired sessions count as
 * closed. Used by logout so the token does not linger in the account.
 */
export async function closeSession(client: TutaClient, accessToken: string): Promise<void> {
  const previous = client.accessToken;
  client.accessToken = accessToken;
  try {
    const { listId, elementId } = await parseSessionId(accessToken);
    await client.entityDelete(SYS_APP, "Session", listId, elementId);
  } catch (error) {
    const alreadyGone = error instanceof ApiError && error.status === 404;
    if (!alreadyGone && !isSessionError(error)) throw error;
  } finally {
    client.accessToken = previous;
  }
}
