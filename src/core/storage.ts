/**
 * Extension storage. Session tokens go to storage.local when "remember" is on
 * and storage.session otherwise; everything else lives in local storage.
 */
import { browser } from "wxt/browser";
import type { AccountSnapshot, Session } from "./tuta/types";

export interface Settings {
  remember: boolean;
  lastEmail: string;
  defaultDomain: string;
}

export interface Note {
  address: string;
  note: string;
  updatedAt: number;
}

export type NotesMap = Record<string, Note>;

export interface PlusAddress {
  address: string;
  base: string;
  createdAt: number;
}

export type StorageAreaName = "local" | "session";

const KEYS = {
  session: "tusalias.session",
  settings: "tusalias.settings",
  notes: "tusalias.notes",
  plus: "tusalias.plus",
  cache: "tusalias.cache",
  clientVersion: "tusalias.clientVersion",
} as const;

function area(name: StorageAreaName): StorageAreaLike | null {
  if (name === "session") {
    const session = (browser.storage as { session?: StorageAreaLike }).session;
    return session ?? null;
  }
  return browser.storage.local as unknown as StorageAreaLike;
}

interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

async function read<T>(name: StorageAreaName, key: string): Promise<T | undefined> {
  const store = area(name);
  if (!store) return undefined;
  try {
    const result = (await store.get(key)) as Record<string, unknown>;
    return result[key] as T | undefined;
  } catch {
    return undefined;
  }
}

async function write(name: StorageAreaName, key: string, value: unknown): Promise<void> {
  const store = area(name);
  if (!store) throw new Error("This browser does not support in-memory session storage.");
  await store.set({ [key]: value });
}

async function remove(name: StorageAreaName, key: string): Promise<void> {
  const store = area(name);
  if (!store) return;
  try {
    await store.remove(key);
  } catch {
    // A missing key or unavailable area is fine.
  }
}

function isSession(value: unknown): value is Session {
  if (value === null || typeof value !== "object") return false;
  const session = value as Partial<Session>;
  return (
    typeof session.mailAddress === "string" &&
    typeof session.accessToken === "string" &&
    Array.isArray(session.groupInfoId) &&
    session.groupInfoId.length === 2
  );
}

export async function getSettings(): Promise<Settings> {
  const raw = await read<Partial<Settings>>("local", KEYS.settings);
  return {
    remember: raw?.remember !== false,
    lastEmail: typeof raw?.lastEmail === "string" ? raw.lastEmail : "",
    defaultDomain: typeof raw?.defaultDomain === "string" ? raw.defaultDomain : "",
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await write("local", KEYS.settings, next);
  return next;
}

/** Returns the stored session, preferring the area the settings select. */
export async function loadSession(): Promise<Session | null> {
  const settings = await getSettings();
  const preferred: StorageAreaName = settings.remember ? "local" : "session";
  const fallback: StorageAreaName = settings.remember ? "session" : "local";

  const first = await read<unknown>(preferred, KEYS.session);
  if (isSession(first)) return first;
  const second = await read<unknown>(fallback, KEYS.session);
  return isSession(second) ? second : null;
}

export async function saveSession(session: Session, remember: boolean): Promise<void> {
  // Write the new copy before removing the old one, so a failed write never
  // leaves the user with no session at all.
  await write(remember ? "local" : "session", KEYS.session, session);
  await remove(remember ? "session" : "local", KEYS.session);
}

export async function clearSession(): Promise<void> {
  await Promise.all([remove("local", KEYS.session), remove("session", KEYS.session)]);
}

export async function moveSessionArea(remember: boolean): Promise<void> {
  const session = await loadSession();
  if (session) await saveSession(session, remember);
}

export async function getNotes(): Promise<NotesMap> {
  const raw = await read<NotesMap>("local", KEYS.notes);
  if (raw === null || typeof raw !== "object") return {};
  const out: NotesMap = {};
  for (const [key, value] of Object.entries(raw)) {
    if (
      value &&
      typeof value === "object" &&
      typeof (value as Note).note === "string" &&
      typeof (value as Note).address === "string"
    ) {
      out[key] = value as Note;
    }
  }
  return out;
}

/** Store a note; an empty note deletes the entry. */
export async function setNote(address: string, note: string): Promise<NotesMap> {
  const key = address.toLowerCase();
  const notes = await getNotes();
  if (note.trim() === "") {
    delete notes[key];
  } else {
    notes[key] = { address: key, note: note.trim(), updatedAt: Date.now() };
  }
  await write("local", KEYS.notes, notes);
  return notes;
}

export async function getPlusAddresses(): Promise<PlusAddress[]> {
  const raw = await read<PlusAddress[]>("local", KEYS.plus);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is PlusAddress =>
        entry !== null &&
        typeof entry === "object" &&
        typeof entry.address === "string" &&
        typeof entry.base === "string",
    )
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function addPlusAddress(entry: PlusAddress): Promise<PlusAddress[]> {
  const existing = await getPlusAddresses();
  const key = entry.address.toLowerCase();
  const next = [entry, ...existing.filter((item) => item.address.toLowerCase() !== key)];
  await write("local", KEYS.plus, next);
  return next;
}

export async function removePlusAddress(address: string): Promise<PlusAddress[]> {
  const key = address.toLowerCase();
  const next = (await getPlusAddresses()).filter(
    (entry) => entry.address.toLowerCase() !== key,
  );
  await write("local", KEYS.plus, next);
  return next;
}

export async function getCache(): Promise<AccountSnapshot | null> {
  const raw = await read<AccountSnapshot>("local", KEYS.cache);
  if (raw === null || typeof raw !== "object" || !Array.isArray(raw.aliases)) return null;
  return raw;
}

export async function setCache(snapshot: AccountSnapshot): Promise<void> {
  await write("local", KEYS.cache, snapshot);
}

export async function clearCache(): Promise<void> {
  await remove("local", KEYS.cache);
}

export async function getClientVersion(): Promise<string | undefined> {
  const raw = await read<string>("local", KEYS.clientVersion);
  return typeof raw === "string" ? raw : undefined;
}

export async function saveClientVersion(version: string): Promise<void> {
  await write("local", KEYS.clientVersion, version);
}

export const STORAGE_KEYS = KEYS;
