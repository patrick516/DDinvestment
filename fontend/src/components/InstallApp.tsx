import { useState } from "react";
import { Download, Share, X } from "lucide-react";
import { useInstall } from "@/hooks/useInstall";

const HIDE_KEY = "dk_install_hidden";
const WEEK = 7 * 24 * 60 * 60 * 1000;

// A card that helps install the app on this device, with the right steps for each browser
export default function InstallApp({
  dismissible = false,
  className = "glass p-4",
}: {
  dismissible?: boolean;
  className?: string;
}) {
  const { canPrompt, installed, env, install } = useInstall();
  // When she hides the card, it stays hidden for a week
  const [hidden, setHidden] = useState(() => {
    try {
      return Date.now() - Number(localStorage.getItem(HIDE_KEY) || 0) < WEEK;
    } catch {
      return false;
    }
  });

  // Already installed, or hidden: show nothing
  if (installed || (dismissible && hidden)) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(HIDE_KEY, String(Date.now()));
    } catch {
      // ignore: the card just comes back next time
    }
    setHidden(true);
  };

  // The steps to show when the browser gives no install prompt
  let help =
    "In Chrome or Edge, click the install icon at the right end of the address bar, or open the menu and choose Cast, save and share, then Install page as app.";
  if (env.inApp)
    help =
      "This page is open inside another app. Open it in Chrome (menu, then Open in browser) to install it.";
  else if (env.ios)
    help =
      "Tap the Share button at the bottom of Safari, then choose Add to Home Screen.";
  else if (env.android)
    help =
      "Open the Chrome menu (three dots) and tap Install app, or Add to Home screen. If you opened this link from WhatsApp, choose Open in Chrome first.";
  else if (env.firefox)
    help =
      "Firefox on a computer cannot install apps. Open this page in Chrome or Edge.";

  return (
    <section className={`flex items-start gap-3 ${className}`}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        {env.ios && !canPrompt ? <Share size={22} /> : <Download size={22} />}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-bold leading-tight">Install DD Investment</p>
        {canPrompt ? (
          <>
            <p className="text-sm text-muted-foreground">
              Opens from your home screen like a normal app, with no browser
              bar.
            </p>
            <button
              onClick={install}
              className="h-11 rounded-xl bg-primary px-5 font-semibold text-primary-foreground transition active:scale-95"
            >
              Install app
            </button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{help}</p>
        )}
      </div>
      {dismissible && (
        <button
          onClick={dismiss}
          aria-label="Hide"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl hover:bg-accent"
        >
          <X size={18} />
        </button>
      )}
    </section>
  );
}
