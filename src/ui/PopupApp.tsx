import { AliasApp } from "./AliasApp";
import { SignInPrompt } from "./SignInPrompt";
import { Spinner } from "./components";
import { useSession } from "./useSession";

export function PopupApp() {
  const { loading, session } = useSession();

  if (loading) {
    return (
      <div className="app">
        <div className="center-block">
          <Spinner label="Loading…" />
        </div>
      </div>
    );
  }

  if (!session) return <SignInPrompt context="popup" />;
  return <AliasApp session={session} variant="popup" />;
}
