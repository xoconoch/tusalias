import { useCallback, useEffect, useState } from "react";
import { fetchAccount } from "../core/account";
import { clearCache, clearSession, getCache, setCache } from "../core/storage";
import type { AccountSnapshot, Session } from "../core/tuta/types";
import { describeError, isSessionError } from "../core/tuta/errors";

export function useAccount(session: Session | null) {
  const [snapshot, setSnapshot] = useState<AccountSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!session) {
      setSnapshot(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await fetchAccount(session);
      setSnapshot(next);
      void setCache(next);
    } catch (caught) {
      if (isSessionError(caught)) {
        await clearSession();
        await clearCache();
        // Reload rather than trusting a same-context storage event to flip
        // the shell back to signed-out.
        window.location.reload();
      } else {
        setError(describeError(caught));
      }
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    let cancelled = false;
    if (!session) {
      setSnapshot(null);
      return;
    }

    void (async () => {
      const cached = await getCache();
      if (!cancelled && cached?.account === session.mailAddress) setSnapshot(cached);
      else if (!cancelled) setSnapshot((previous) => (previous?.account === session.mailAddress ? previous : null));
    })();

    void refresh();
    return () => {
      cancelled = true;
    };
  }, [session, refresh]);

  return { snapshot, loading, error, refresh, setSnapshot };
}
