import { browser } from "wxt/browser";
import { BrandMark } from "./BrandMark";
import { ShieldIcon } from "./icons";

export function SignInPrompt({ context }: { context: "popup" | "page" }) {
  return (
    <div className="signin">
      <div className="window signin-window">
        <div className="window-bar">
          <span className="window-title">tusalias.exe</span>
          <span className="window-dots" aria-hidden="true">
            _ □ ×
          </span>
        </div>
        <div className="signin-body">
          <BrandMark size="xl" />
          <h1>tusalias</h1>
          <p className="signin-tagline">
            Manage Tuta aliases without the settings maze: create, search, copy, disable and
            annotate addresses in one place.
          </p>
          <ul className="signin-features">
            <li>list, create &amp; search aliases</li>
            <li>local notes &amp; + addresses</li>
            <li>password never stored</li>
          </ul>
          <button
            type="button"
            className="btn primary block"
            onClick={() => void browser.runtime.openOptionsPage()}
          >
            Sign in to Tuta
          </button>
          <p className="fine-print">
            <ShieldIcon size={14} /> Unofficial. Your password goes only to app.tuta.com.
          </p>
          {context === "page" ? (
            <p className="fine-print">Sign in opens in the extension settings tab.</p>
          ) : null}
        </div>
        <div className="status-strip">
          <span>secure login</span>
          <span>app.tuta.com</span>
          <span className="status-arrow">&gt;&gt;</span>
        </div>
      </div>
    </div>
  );
}
