/**
 * Thin HTTP client for the Tuta Mail REST API, including the `cv` (client
 * version) header and the 474 retry.
 */
import { pack, unpack, type DecodedObject, type WireObject } from "./codec";
import {
  BASE_URL,
  CLIENT_VERSION_FALLBACK,
  SYS_APP,
  SYS_MODEL_VERSION,
} from "./consts";
import { ApiError } from "./errors";

export type HttpMethod = "GET" | "POST" | "DELETE";

export interface TutaClientOptions {
  baseUrl?: string;
  accessToken?: string;
  clientVersion?: string;
  fetchImpl?: typeof fetch;
  /** Called when a 474 forced a newer client version. Persist it. */
  onClientVersion?: (version: string) => void;
}

const VERSION_RE = /"versionNumber"\s*:\s*"(\d+\.\d+\.\d+)"/;
const REQUEST_TIMEOUT_MS = 30_000;

export function compareVersions(a: string, b: string): number {
  const as = a.split(".");
  const bs = b.split(".");
  const length = Math.max(as.length, bs.length);
  for (let i = 0; i < length; i++) {
    const x = Number.parseInt(as[i] ?? "0", 10) || 0;
    const y = Number.parseInt(bs[i] ?? "0", 10) || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

export class TutaClient {
  readonly baseUrl: string;
  accessToken: string;

  private clientVersion: string;
  private readonly fetchImpl: typeof fetch;
  private readonly onClientVersion?: (version: string) => void;
  private refreshing: Promise<string | null> | null = null;

  constructor(options: TutaClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? BASE_URL).replace(/\/+$/, "");
    this.accessToken = options.accessToken ?? "";
    this.clientVersion = options.clientVersion ?? CLIENT_VERSION_FALLBACK;
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    if (!fetchImpl) throw new Error("No fetch implementation available.");
    this.fetchImpl = fetchImpl.bind(globalThis);
    this.onClientVersion = options.onClientVersion;
  }

  getClientVersion(): string {
    return this.clientVersion;
  }

  private modelVersion(app: string): number {
    if (app === SYS_APP) return SYS_MODEL_VERSION;
    throw new Error(`Unknown app "${app}".`);
  }

  /** One entry point for GET/POST/DELETE service calls. */
  async serviceRequest(
    method: HttpMethod,
    app: string,
    serviceName: string,
    reqEntity: string | null,
    reqData: Record<string, unknown> | null,
    respEntity: string | null,
  ): Promise<DecodedObject | null> {
    let url = `${this.baseUrl}/rest/${app}/${serviceName.toLowerCase()}`;
    let body: string | undefined;
    let payload: WireObject | null = null;

    if (reqEntity && reqData) payload = pack(reqEntity, reqData);

    if (method === "GET") {
      if (payload) {
        url += `?${new URLSearchParams({ _body: JSON.stringify(payload) }).toString()}`;
      }
    } else if (payload) {
      body = JSON.stringify(payload);
    }

    const bodyPresent = method !== "GET" && payload !== null;
    return this.send(method, url, body, bodyPresent, respEntity);
  }

  /** Load one entity (Element or ListElement). */
  async entityLoad(
    app: string,
    typeName: string,
    entityName: string,
    ...ids: string[]
  ): Promise<DecodedObject> {
    const path = ids.map((id) => encodeURIComponent(id)).join("/");
    const url = `${this.baseUrl}/rest/${app}/${typeName.toLowerCase()}/${path}`;
    const result = await this.send("GET", url, undefined, false, null);
    if (!result) throw new Error("Tuta returned an empty entity.");
    return unpack(entityName, result as WireObject);
  }

  /** Delete a list element (used to close a persistent session). */
  async entityDelete(
    app: string,
    typeName: string,
    listId: string,
    elementId: string,
  ): Promise<void> {
    const url = `${this.baseUrl}/rest/${app}/${typeName.toLowerCase()}/${encodeURIComponent(
      listId,
    )}/${encodeURIComponent(elementId)}`;
    await this.send("DELETE", url, undefined, false, null);
  }

  private async send(
    method: HttpMethod,
    url: string,
    body: string | undefined,
    bodyPresent: boolean,
    respEntity: string | null,
  ): Promise<DecodedObject | null> {
    const sent = this.clientVersion;
    let response = await this.request(method, url, body, bodyPresent);

    if (response.status === 474) {
      await response.body?.cancel().catch(() => undefined);
      const fresh = await this.refreshClientVersion(sent);
      if (fresh && compareVersions(fresh, sent) > 0) {
        response = await this.request(method, url, body, bodyPresent);
      }
    }

    return this.handle(response, respEntity);
  }

  private request(
    method: HttpMethod,
    url: string,
    body: string | undefined,
    bodyPresent: boolean,
  ): Promise<Response> {
    const headers: Record<string, string> = {
      cv: this.clientVersion,
      v: String(this.modelVersion(SYS_APP)),
      Accept: "application/json",
    };
    if (this.accessToken) headers.accessToken = this.accessToken;
    if (bodyPresent) headers["Content-Type"] = "application/json";

    return this.fetchImpl(url, {
      method,
      headers,
      body: bodyPresent ? body : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  private async handle(
    response: Response,
    respEntity: string | null,
  ): Promise<DecodedObject | null> {
    const text = await response.text();

    if (response.ok) {
      if (!text) return null;
      const raw = JSON.parse(text) as WireObject;
      return respEntity ? unpack(respEntity, raw) : raw;
    }

    const code = response.headers.get("error") ?? response.headers.get("Error") ?? "";
    let detail = text.slice(0, 200).trim();
    if (!detail) {
      const errorId = response.headers.get("error-id");
      if (errorId) detail = `error-id ${errorId}`;
    }
    throw new ApiError(response.status, code, detail);
  }

  /**
   * Ask the live web client which version it ships and use it if newer than
   * the version that was rejected. Concurrent callers share one request.
   */
  private refreshClientVersion(sent: string): Promise<string | null> {
    if (!this.refreshing) {
      this.refreshing = this.fetchClientVersion().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing.then((version) => {
      if (version && compareVersions(version, sent) > 0) return version;
      return version;
    });
  }

  private async fetchClientVersion(): Promise<string | null> {
    try {
      const response = await this.fetchImpl(`${this.baseUrl}/index.js`, {
        method: "GET",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) return null;
      const text = await response.text();
      const match = VERSION_RE.exec(text);
      if (!match) return null;
      const version = match[1]!;
      if (compareVersions(version, this.clientVersion) > 0) {
        this.clientVersion = version;
        this.onClientVersion?.(version);
      }
      return version;
    } catch {
      return null;
    }
  }
}
