/** Errors produced by the Tuta API client. */

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;

  constructor(status: number, code: string, detail: string) {
    const suffix = detail ? `: ${detail}` : "";
    super(`Tuta API error ${status}${code ? ` (${code})` : ""}${suffix}`);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

/** 401/440/471 mean the access token is no longer usable. */
export function isSessionError(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 401 || error.status === 440 || error.status === 471)
  );
}

export function isClientVersionError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 474;
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError && /fetch|network|load failed/i.test(error.message)) return true;
  if (error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError")) {
    return true;
  }
  return false;
}

function serverDetail(error: ApiError): string {
  const detail = error.detail.trim();
  if (!detail) return "";
  try {
    const parsed = JSON.parse(detail) as { message?: unknown };
    if (typeof parsed.message === "string") return parsed.message;
  } catch {
    // Plain-text details are common; use them as-is.
  }
  return detail;
}

/** Message suitable for a status banner, without leaking stack traces. */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail = serverDetail(error);
    switch (error.status) {
      case 400:
        return detail || "Tuta rejected the request. Check the address and try again.";
      case 401:
        return "Tuta rejected the login. Check your email address, password and TOTP code.";
      case 403:
        return detail || "This account is not allowed to do that.";
      case 409:
        return detail || "That alias already exists.";
      case 429:
        return "Too many requests. Wait a minute and try again.";
      case 440:
      case 471:
        return "Your Tuta session expired. Sign in again.";
      case 474:
        return "Tuta rejected this client version. Try again; if it persists, update the extension.";
      case 500:
      case 502:
      case 503:
      case 504:
        return "Tuta is having trouble right now. Try again later.";
      default:
        return detail || error.message;
    }
  }
  if (isNetworkError(error)) {
    return "Could not reach Tuta. Check your connection and try again.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong.";
}
