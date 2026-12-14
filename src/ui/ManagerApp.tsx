import { useState } from "react";
import { sanitizeHint } from "../core/validation";
import { AliasApp } from "./AliasApp";
import { SignInPrompt } from "./SignInPrompt";
import { Spinner } from "./components";
import { useSession } from "./useSession";

function readHash(): { wantsNew: boolean; initialNew: string } {
  const params = new URLSearchParams(location.hash.replace(/^#/, ""));
  return {
    wantsNew: params.has("new"),
    initialNew: sanitizeHint(params.get("new") ?? ""),
  };
}

export function ManagerApp() {
  const { loading, session } = useSession();
  const [hash] = useState(readHash);

  return (
    <div className="page-shell">
      {loading ? (
        <div className="app">
          <div className="center-block">
            <Spinner label="Loading…" />
          </div>
        </div>
      ) : session ? (
        <AliasApp
          session={session}
          variant="page"
          initialNew={hash.initialNew}
          openCreate={hash.wantsNew}
        />
      ) : (
        <SignInPrompt context="page" />
      )}
    </div>
  );
}
