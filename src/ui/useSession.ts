import { useCallback, useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { loadSession } from "../core/storage";
import type { Session } from "../core/tuta/types";

/** Session state shared by popup, manager and options pages. */
export function useSession() {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);

  const refresh = useCallback(async () => {
    const next = await loadSession();
    setSession((previous) => {
      // Storage events fire for notes/settings too; keep the same object so
      // account data is not refetched unless the session actually changed.
      if (previous === next) return previous;
      if (previous && next && previous.accessToken === next.accessToken) return previous;
      if (!previous && !next) return previous;
      return next;
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    const listener = () => {
      void refresh();
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, [refresh]);

  return { loading, session, refresh };
}
