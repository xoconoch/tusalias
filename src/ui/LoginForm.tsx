import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "../core/client";
import { getSettings, saveSession, saveSettings } from "../core/storage";
import { completeTotpLogin, startLogin, type PendingLogin } from "../core/tuta/auth";
import { describeError } from "../core/tuta/errors";
import type { TutaClient } from "../core/tuta/http";
import type { Session } from "../core/tuta/types";
import { EyeIcon, EyeOffIcon, RefreshIcon, ShieldIcon } from "./icons";

interface Props {
  onSignedIn: () => void;
}

export function LoginForm({ onSignedIn }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(true);
  const [pending, setPending] = useState<PendingLogin | null>(null);
  const [client, setClient] = useState<TutaClient | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    void getSettings().then((settings) => {
      setEmail(settings.lastEmail);
      setRemember(settings.remember);
    });
  }, []);

  async function finish(session: Session) {
    await saveSettings({ remember, lastEmail: session.mailAddress });
    await saveSession(session, remember);
    onSignedIn();
  }

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const api = await createClient();
      const result = await startLogin(api, email, password);
      if (result.kind === "totp") {
        setClient(api);
        setPending(result.pending);
        setCode("");
      } else {
        await finish(result.session);
      }
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function handleTotp(event: FormEvent) {
    event.preventDefault();
    if (!client || !pending) return;
    setBusy(true);
    setError(null);
    try {
      const session = await completeTotpLogin(client, pending, code);
      await finish(session);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setPending(null);
    setClient(null);
    setPassword("");
    setCode("");
    setError(null);
    setBusy(false);
  }

  return (
    <section className="card login-card">
      <div className="card-heading">
        <h2>{pending ? "Two-factor authentication" : "Sign in to Tuta"}</h2>
        <p>
          {pending
            ? `Enter the code from your authenticator app for ${pending.mailAddress}.`
            : "Talks to app.tuta.com directly; no server in between."}
        </p>
      </div>

      {pending ? (
        <form onSubmit={handleTotp} className="stack">
          <label className="field">
            <span>TOTP code</span>
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="123456"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={8}
            />
          </label>
          {error ? <div className="banner error">{error}</div> : null}
          <div className="form-actions">
            <button type="submit" className="btn primary" disabled={busy || code.trim() === ""}>
              {busy ? "Verifying…" : "Verify & sign in"}
            </button>
            <button type="button" className="btn ghost" onClick={restart} disabled={busy}>
              Use another account
            </button>
          </div>
          <p className="fine-print">
            TOTP secret never stored. Hardware-key (WebAuthn) 2FA is not supported yet.
          </p>
        </form>
      ) : (
        <form onSubmit={handleLogin} className="stack">
          <label className="field">
            <span>Email address</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@tuta.com"
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              autoFocus={email === ""}
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <div className="input-row">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="btn ghost icon-only"
                title={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
          </label>

          <label className="checkbox">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
            />
            <span>
              Remember this browser
              <small>
                Keep the session token across restarts. Off: memory-only. Password is never
                stored.
              </small>
            </span>
          </label>

          {error ? <div className="banner error">{error}</div> : null}

          <div className="form-actions">
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? (
                <>
                  <RefreshIcon className="spin" /> Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </div>
        </form>
      )}

      <div className="security-note">
        <ShieldIcon size={16} />
        <p>
          Password and TOTP go only to <code>app.tuta.com</code> and are never stored. The saved
          token can access your whole account — sign out to revoke it.
        </p>
      </div>
    </section>
  );
}
