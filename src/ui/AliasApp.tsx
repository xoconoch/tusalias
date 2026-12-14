import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { browser } from "wxt/browser";
import { createAlias, setAliasEnabled } from "../core/account";
import { copyText } from "../core/clipboard";
import {
  clearCache,
  clearSession,
  getNotes,
  getPlusAddresses,
  getSettings,
  setNote,
  STORAGE_KEYS,
  type NotesMap,
  type PlusAddress,
} from "../core/storage";
import { randomSuffix } from "../core/random";
import { groupByDomain, type DomainGroup } from "../core/format";
import { normalizeLocalPart, validateLocalPart } from "../core/validation";
import { describeError, isSessionError } from "../core/tuta/errors";
import type { AddressEntry, Session } from "../core/tuta/types";
import { remainingAliases } from "../core/tuta/types";
import { NoteEditor, Spinner } from "./components";
import { BrandMark } from "./BrandMark";
import {
  CopyIcon,
  DiceIcon,
  EyeIcon,
  EyeOffIcon,
  NoteIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  ExternalIcon,
} from "./icons";
import { PlusPanel } from "./PlusPanel";
import { useAccount } from "./useAccount";
import { Toast, useToast } from "./useToast";

type Tab = "aliases" | "plus";

interface Props {
  session: Session;
  variant: "popup" | "page";
  initialNew?: string;
  openCreate?: boolean;
}

function noteKey(address: string): string {
  return address.toLowerCase();
}

export function AliasApp({ session, variant, initialNew, openCreate }: Props) {
  const { snapshot, loading, error: loadError, refresh } = useAccount(session);
  const { message, show } = useToast();

  const [tab, setTab] = useState<Tab>("aliases");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [localPart, setLocalPart] = useState("");
  const [domain, setDomain] = useState("");
  const [defaultDomain, setDefaultDomain] = useState("");
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notes, setNotes] = useState<NotesMap>({});
  const [plus, setPlus] = useState<PlusAddress[]>([]);
  const [plusBase, setPlusBase] = useState("");
  const [noteEditing, setNoteEditing] = useState<string | null>(null);
  const [confirmDisable, setConfirmDisable] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const initialApplied = useRef(false);

  useEffect(() => {
    void getNotes().then(setNotes);
    void getPlusAddresses().then(setPlus);
    void getSettings().then((settings) => {
      setDefaultDomain(settings.defaultDomain);
      setSettingsLoaded(true);
    });
    const listener = (changes: Record<string, unknown>, area: string) => {
      if (area !== "local") return;
      if (STORAGE_KEYS.notes in changes) void getNotes().then(setNotes);
      if (STORAGE_KEYS.plus in changes) void getPlusAddresses().then(setPlus);
      if (STORAGE_KEYS.settings in changes) {
        void getSettings().then((settings) => setDefaultDomain(settings.defaultDomain));
      }
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, []);

  useEffect(() => {
    if (!snapshot || !settingsLoaded) return;
    setDomain((current) => {
      if (current && snapshot.availableDomains.includes(current)) return current;
      if (defaultDomain && snapshot.availableDomains.includes(defaultDomain)) {
        return defaultDomain;
      }
      return snapshot.availableDomains[0] ?? "";
    });
  }, [snapshot, settingsLoaded, defaultDomain]);

  useEffect(() => {
    if (!openCreate || initialApplied.current) return;
    initialApplied.current = true;
    if (initialNew) setLocalPart(initialNew);
    setDomain(preferredDomain());
    setCreateOpen(true);
    window.setTimeout(() => nameRef.current?.focus(), 50);
  }, [openCreate, initialNew]);

  function preferredDomain(): string {
    const options = snapshot?.availableDomains ?? [];
    if (defaultDomain && options.includes(defaultDomain)) return defaultDomain;
    return options[0] ?? "";
  }

  const entries = useMemo<AddressEntry[]>(() => {
    if (!snapshot) return [];
    const list: AddressEntry[] = [];
    if (snapshot.primary) {
      list.push({ mailAddress: snapshot.primary, enabled: true, primary: true });
    }
    list.push(...snapshot.aliases);
    return list;
  }, [snapshot]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return entries;
    return entries.filter((entry) => {
      const note = notes[noteKey(entry.mailAddress)]?.note.toLowerCase() ?? "";
      return entry.mailAddress.toLowerCase().includes(query) || note.includes(query);
    });
  }, [entries, search, notes]);

  const groups = useMemo(() => groupByDomain(filtered), [filtered]);
  const aliasCount = entries.filter((entry) => !entry.primary).length;
  const quota = snapshot?.quota;
  const remaining = quota ? remainingAliases(quota) : 0;
  const limitReached = Boolean(quota && quota.totalAliases > 0 && remaining === 0);
  const domainOptions = snapshot?.availableDomains ?? [];

  async function handleSessionLoss() {
    await clearSession();
    await clearCache();
    window.location.reload();
  }

  async function perform(key: string, task: () => Promise<void>) {
    setBusy(key);
    setActionError(null);
    try {
      await task();
    } catch (caught) {
      if (isSessionError(caught)) {
        await handleSessionLoss();
        return;
      }
      setActionError(describeError(caught));
    } finally {
      setBusy(null);
    }
  }

  function handleCopy(address: string) {
    void copyText(address).then((ok) => {
      show(ok ? `Copied ${address}` : "Could not copy. Select the address instead.");
    });
  }

  function handleCreate() {
    void perform("create", async () => {
      const local = normalizeLocalPart(localPart);
      const validation = validateLocalPart(local);
      if (validation) throw new Error(validation);
      if (!domain) throw new Error("Pick a domain for the alias.");
      const address = `${local}@${domain}`;
      await createAlias(session, address);
      await refresh();
      setCreateOpen(false);
      setLocalPart("");
      show(`Created ${address}`);
    });
  }

  function handleToggle(address: string, enabled: boolean) {
    void perform(`${enabled ? "restore" : "disable"}:${address}`, async () => {
      await setAliasEnabled(session, address, enabled);
      await refresh();
      setConfirmDisable(null);
      show(enabled ? `Restored ${address}` : `Disabled ${address}`);
    });
  }

  async function handleSaveNote(address: string, text: string) {
    try {
      const next = await setNote(address, text);
      setNotes(next);
    } catch (caught) {
      setActionError(describeError(caught));
    }
  }

  function openManager() {
    void browser.tabs.create({ url: browser.runtime.getURL("/manager.html") });
  }

  function onRootKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    const typing =
      target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
    if (typing) {
      if (event.key === "Escape") {
        (target as HTMLInputElement).blur();
        if (createOpen) setCreateOpen(false);
      }
      return;
    }
    if (event.key === "/") {
      event.preventDefault();
      if (tab === "aliases") {
        searchRef.current?.focus();
      } else {
        setTab("aliases");
        window.setTimeout(() => searchRef.current?.focus(), 0);
      }
    } else if (event.key === "n") {
      event.preventDefault();
      setTab("aliases");
      setCreateOpen(true);
      window.setTimeout(() => nameRef.current?.focus(), 0);
    } else if (event.key === "Escape") {
      setCreateOpen(false);
      setConfirmDisable(null);
    }
  }

  function renderRow(entry: AddressEntry) {
    const address = entry.mailAddress;
    const key = noteKey(address);
    const note = notes[key]?.note ?? "";
    const isBusy = busy === `disable:${address}` || busy === `restore:${address}`;

    return (
      <li
        key={address}
        className={`alias-row${entry.enabled ? "" : " is-disabled"}${entry.primary ? " is-primary" : ""}`}
      >
        <div className="row-main">
          <button
            type="button"
            className="address"
            title="Copy address"
            onClick={() => handleCopy(address)}
          >
            {address}
          </button>
          <div className="row-meta">
            {entry.primary ? <span className="badge accent">primary</span> : null}
            {!entry.enabled ? <span className="badge muted">disabled</span> : null}
            {note ? <span className="note-text">{note}</span> : null}
          </div>
        </div>
        <div className="row-actions">
          <button
            type="button"
            className="icon-btn"
            title="Copy"
            onClick={() => handleCopy(address)}
          >
            <CopyIcon />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="New + address from this alias"
            onClick={() => {
              setPlusBase(address);
              setTab("plus");
            }}
          >
            <PlusIcon />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={note ? "Edit note" : "Add note"}
            onClick={() => setNoteEditing(noteEditing === address ? null : address)}
          >
            <NoteIcon />
          </button>
          {!entry.primary ? (
            entry.enabled ? (
              <button
                type="button"
                className="icon-btn danger"
                title="Disable alias"
                disabled={isBusy}
                onClick={() => setConfirmDisable(address)}
              >
                <EyeOffIcon />
              </button>
            ) : (
              <button
                type="button"
                className="icon-btn"
                title="Restore alias"
                disabled={isBusy}
                onClick={() => handleToggle(address, true)}
              >
                <EyeIcon />
              </button>
            )
          ) : null}
        </div>

        {confirmDisable === address ? (
          <div className="confirm">
            <span>Disable {address}?</span>
            <button
              type="button"
              className="btn danger-ghost small"
              disabled={isBusy}
              onClick={() => handleToggle(address, false)}
            >
              Disable
            </button>
            <button
              type="button"
              className="btn ghost small"
              onClick={() => setConfirmDisable(null)}
            >
              Cancel
            </button>
          </div>
        ) : null}

        {noteEditing === address ? (
          <NoteEditor
            value={note}
            onSave={(text) => handleSaveNote(address, text)}
            onClose={() => setNoteEditing(null)}
          />
        ) : null}
      </li>
    );
  }

  return (
    <div className="app" onKeyDown={onRootKeyDown}>
      <header className="app-header">
        <div className="brand">
          <BrandMark />
          <div className="brand-text">
            <h1>tusalias</h1>
            <p>{variant === "popup" ? "Tuta alias manager" : session.mailAddress}</p>
          </div>
        </div>
        <div className="header-actions">
          {quota ? (
            <span
              className={`quota${limitReached ? " is-limit" : ""}`}
              title={`${quota.usedAliases} used · ${quota.enabledAliases} enabled · ${quota.totalAliases} total`}
            >
              {quota.totalAliases > 0 ? `${remaining} left` : "—"}
            </span>
          ) : null}
          <button
            type="button"
            className="icon-btn"
            title="Refresh"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <RefreshIcon className={loading ? "spin" : ""} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Settings"
            onClick={() => void browser.runtime.openOptionsPage()}
          >
            <SettingsIcon />
          </button>
          {variant === "popup" ? (
            <button
              type="button"
              className="window-close"
              title="Close"
              onClick={() => window.close()}
            >
              ×
            </button>
          ) : null}
        </div>
      </header>

      <nav className="tabs" aria-label="Sections">
        <button
          type="button"
          className={`tab${tab === "aliases" ? " active" : ""}`}
          onClick={() => setTab("aliases")}
        >
          Aliases <span className="count">{aliasCount}</span>
        </button>
        <button
          type="button"
          className={`tab${tab === "plus" ? " active" : ""}`}
          onClick={() => setTab("plus")}
        >
          + addresses <span className="count">{plus.length}</span>
        </button>
      </nav>

      <div className="status-strip">
        {tab === "aliases" ? (
          <>
            <span>{aliasCount} aliases</span>
            <span>
              {quota && quota.totalAliases > 0
                ? `${remaining} of ${quota.totalAliases} available`
                : "quota unknown"}
            </span>
          </>
        ) : (
          <>
            <span>{plus.length} + addresses</span>
            <span>local only</span>
          </>
        )}
        <span className="status-arrow">&gt;&gt;</span>
      </div>

      <div className="app-content">
        {tab === "aliases" ? (
        <>
          <div className="toolbar">
            <div className="search">
              <SearchIcon />
              <input
                ref={searchRef}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search aliases and notes"
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    const first = filtered.find((entry) => entry.enabled);
                    if (first) {
                      event.preventDefault();
                      handleCopy(first.mailAddress);
                    }
                  }
                }}
              />
              {search ? (
                <button
                  type="button"
                  className="search-clear"
                  title="Clear search"
                  onClick={() => setSearch("")}
                >
                  ×
                </button>
              ) : null}
            </div>
            <button
              type="button"
              className="btn primary small"
              onClick={() => {
                const nextOpen = !createOpen;
                if (nextOpen) setDomain(preferredDomain());
                setCreateOpen(nextOpen);
                window.setTimeout(() => nameRef.current?.focus(), 0);
              }}
            >
              <PlusIcon /> New
            </button>
          </div>

          {loadError ? <div className="banner error">{loadError}</div> : null}
          {actionError ? (
            <div className="banner error">
              <span>{actionError}</span>
              <button type="button" className="banner-close" onClick={() => setActionError(null)}>
                ×
              </button>
            </div>
          ) : null}

          {createOpen ? (
            <form
              className="panel create-panel"
              onSubmit={(event) => {
                event.preventDefault();
                handleCreate();
              }}
            >
              <div className="panel-title">
                <span>New alias</span>
                {quota ? (
                  <span className="badge muted">
                    {quota.usedAliases} / {quota.totalAliases} used
                  </span>
                ) : null}
              </div>
              <div className="address-builder">
                <input
                  ref={nameRef}
                  value={localPart}
                  onChange={(event) => setLocalPart(event.target.value)}
                  placeholder="name"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  maxLength={64}
                />
                <span className="at">@</span>
                <select value={domain} onChange={(event) => setDomain(event.target.value)}>
                  {domainOptions.length === 0 ? <option value="">No domains</option> : null}
                  {domainOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn ghost icon-only"
                  title="Random name"
                  onClick={() => setLocalPart(suggestOrBlank(localPart))}
                >
                  <DiceIcon />
                </button>
              </div>
              {limitReached ? (
                <p className="banner warn">
                  Alias limit reached. Upgrade your Tuta plan to add more addresses.
                </p>
              ) : null}
              <div className="form-actions">
                <button
                  type="submit"
                  className="btn primary"
                  disabled={busy === "create" || limitReached}
                >
                  {busy === "create" ? "Creating…" : "Create alias"}
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    setCreateOpen(false);
                    setActionError(null);
                  }}
                >
                  Cancel
                </button>
                <span className="kbd-hint">Enter to create</span>
              </div>
            </form>
          ) : null}

          <div className="list-scroll">
            {!snapshot && loading ? (
              <div className="center-block">
                <Spinner label="Loading aliases…" />
              </div>
            ) : groups.length === 0 ? (
              <p className="empty">
                {entries.length === 0
                  ? "No aliases yet. Create one above."
                  : "No aliases match your search."}
              </p>
            ) : (
              groups.map((group: DomainGroup) => (
                <section key={group.domain} className="domain-group">
                  <div className="domain-head">
                    <span>{group.domain}</span>
                    <span className="count">{group.entries.length}</span>
                  </div>
                  <ul className="alias-list">{group.entries.map(renderRow)}</ul>
                </section>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="list-scroll">
          <PlusPanel
            session={session}
            snapshot={snapshot}
            notes={notes}
            plus={plus}
            base={plusBase}
            onBaseChange={setPlusBase}
            onPlusChange={setPlus}
            onSaveNote={handleSaveNote}
            showToast={show}
          />
        </div>
      )}

      </div>

      <footer className="app-footer">
        <span className="account-email" title={session.mailAddress}>
          {session.mailAddress}
        </span>
        <div className="footer-actions">
          {variant === "popup" ? (
            <button type="button" className="link" onClick={openManager}>
              <ExternalIcon size={14} /> Manager
            </button>
          ) : null}
          <button
            type="button"
            className="link"
            onClick={() => void browser.runtime.openOptionsPage()}
          >
            Settings
          </button>
        </div>
      </footer>

      <Toast message={message} />
    </div>
  );
}

/** Keep a typed hint when generating; otherwise start from a random name. */
function suggestOrBlank(current: string): string {
  const cleaned = normalizeLocalPart(current).replace(/[^a-z0-9-]/g, "");
  return cleaned ? `${cleaned}-${randomSuffix(4)}` : `tuta-${randomSuffix(6)}`;
}
