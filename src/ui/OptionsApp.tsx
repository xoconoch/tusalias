import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { createClient } from "../core/client";
import { clearCache, clearSession, getSettings, moveSessionArea, saveSettings } from "../core/storage";
import { closeSession } from "../core/tuta/auth";
import { availableDomains, loadCustomDomains } from "../core/tuta/aliases";
import { describeError } from "../core/tuta/errors";
import type { Session } from "../core/tuta/types";
import { LoginForm } from "./LoginForm";
import { BrandMark } from "./BrandMark";
import { Spinner } from "./components";
import { ExternalIcon, LogOutIcon, ShieldIcon, TrashIcon } from "./icons";
import { useSession } from "./useSession";

export function OptionsApp() {
  const { loading, session, refresh } = useSession();

  return (
    <div className="options-page">
      <header className="options-hero">
        <BrandMark size="large" />
        <div>
          <h1>tusalias</h1>
          <p>An unofficial alias manager for Tuta Mail.</p>
        </div>
      </header>

      <div className="status-strip">
        <span>settings</span>
        <span>unofficial client</span>
        <span className="status-arrow">&gt;&gt;</span>
      </div>

      <div className="options-body">
        {loading ? (
          <div className="card center-block">
            <Spinner label="Checking session…" />
          </div>
        ) : session ? (
          <AccountPanel session={session} onSignedOut={() => void refresh()} />
        ) : (
          <LoginForm onSignedIn={() => void refresh()} />
        )}

        <AboutCard />
      </div>
    </div>
  );
}

function AccountPanel({ session, onSignedOut }: { session: Session; onSignedOut: () => void }) {
  const [remember, setRemember] = useState(true);
  const [defaultDomain, setDefaultDomain] = useState("");
  const [domainOptions, setDomainOptions] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [defaultMessage, setDefaultMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getSettings().then((settings) => {
      setRemember(settings.remember);
      setDefaultDomain(settings.defaultDomain);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const client = await createClient(session.accessToken);
        const customDomains = await loadCustomDomains(client, session);
        if (!cancelled) setDomainOptions(availableDomains(session, customDomains));
      } catch {
        // Keep the stored value selectable even if the account is unreachable.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session]);

  const selectableDomains =
    defaultDomain && !domainOptions.includes(defaultDomain)
      ? [defaultDomain, ...domainOptions]
      : domainOptions;

  async function toggleRemember(next: boolean) {
    setBusy("remember");
    setError(null);
    setMessage(null);
    try {
      await saveSettings({ remember: next });
      await moveSessionArea(next);
      setRemember(next);
      setMessage(
        next
          ? "This browser will remember the session."
          : "The session is now memory-only and disappears when the browser closes.",
      );
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function changeDefaultDomain(value: string) {
    setDefaultDomain(value);
    setDefaultMessage(
      value
        ? `New aliases will default to @${value}.`
        : "New aliases use the first available domain.",
    );
    try {
      await saveSettings({ defaultDomain: value });
    } catch (caught) {
      setError(describeError(caught));
    }
  }

  async function signOut() {
    setBusy("signout");
    setError(null);
    const token = session.accessToken;

    // Remove the local copy first; the server-side revocation is best effort
    // and must not make the user wait when the network is slow.
    await clearSession();
    await clearCache();
    onSignedOut();

    try {
      const api = await createClient(token);
      await closeSession(api, token);
    } catch {
      // Ignore: the local token is already gone.
    }
  }

  async function forgetCache() {
    setBusy("cache");
    setMessage(null);
    await clearCache();
    setBusy(null);
    setMessage("Cached alias list cleared.");
  }

  function openManager() {
    void browser.tabs.create({ url: browser.runtime.getURL("/manager.html") });
  }

  return (
    <>
      <section className="card">
        <div className="card-heading">
          <h2>Account</h2>
          <p>
            Signed in as <strong>{session.mailAddress}</strong>
          </p>
        </div>

        <div className="form-actions">
          <button type="button" className="btn primary" onClick={openManager}>
            <ExternalIcon /> Open alias manager
          </button>
          <button
            type="button"
            className="btn danger-ghost"
            onClick={() => void signOut()}
            disabled={busy === "signout"}
          >
            <LogOutIcon /> {busy === "signout" ? "Signing out…" : "Sign out"}
          </button>
        </div>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={remember}
            disabled={busy === "remember"}
            onChange={(event) => void toggleRemember(event.target.checked)}
          />
          <span>
            Remember this browser
            <small>
              Keep the session token across restarts. Off: memory-only until the browser closes.
            </small>
          </span>
        </label>

        {message ? <div className="banner success">{message}</div> : null}
        {error ? <div className="banner error">{error}</div> : null}
      </section>

      <section className="card">
        <div className="card-heading">
          <h2>New alias defaults</h2>
          <p>Prefilled in the New alias form; you can still change it there.</p>
        </div>
        <label className="field">
          <span>Default domain</span>
          <select
            value={defaultDomain}
            onChange={(event) => void changeDefaultDomain(event.target.value)}
          >
            <option value="">First available (automatic)</option>
            {selectableDomains.map((domain) => (
              <option key={domain} value={domain}>
                {domain}
              </option>
            ))}
          </select>
        </label>
        {defaultMessage ? <div className="banner success">{defaultMessage}</div> : null}
      </section>

      <section className="card">
        <div className="card-heading">
          <h2>Local data</h2>
          <p>Notes, + addresses and the alias cache stay in this browser.</p>
        </div>
        <button
          type="button"
          className="btn ghost"
          onClick={() => void forgetCache()}
          disabled={busy === "cache"}
        >
          <TrashIcon /> {busy === "cache" ? "Clearing…" : "Clear cached alias list"}
        </button>
      </section>

      <section className="card">
        <div className="card-heading">
          <h2>
            <ShieldIcon size={18} /> Security
          </h2>
        </div>
        <ul className="bullet-list">
          <li>
            Password and TOTP go only to <code>app.tuta.com</code>; neither is stored.
          </li>
          <li>
            The session token is account-wide. Tuta has no scoped keys, so treat it like a
            logged-in tab.
          </li>
          <li>Sign out revokes it server-side (best effort) and deletes the local copy.</li>
          <li>No analytics, telemetry or remote code.</li>
        </ul>
      </section>
    </>
  );
}

function AboutCard() {
  const version = browser.runtime.getManifest().version;
  return (
    <section className="card about">
      <div className="card-heading">
        <h2>About</h2>
      </div>
      <p>
        tusalias {version} — unofficial, not affiliated with or endorsed by Tutao GmbH. Tuta® is a
        trademark of Tutao GmbH.
      </p>
      <p>
        GPL-3.0-only. Protocol details derived from <code>tutao/tutanota</code> (GPL-3.0) and{" "}
        <code>tdwgm/tuta-alias</code>.
      </p>
      <p className="fine-print">
        Uses Tuta&rsquo;s undocumented internal API; it may change without notice.
      </p>
    </section>
  );
}
