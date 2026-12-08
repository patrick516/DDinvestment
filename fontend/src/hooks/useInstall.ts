import { useSyncExternalStore } from "react";

// Chrome's install prompt event. It is not in the standard TypeScript types
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const ua = navigator.userAgent;

// What kind of device and browser this is, so we can show the right steps
const env = {
  ios:
    /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
  android: /android/i.test(ua),
  // Browsers inside other apps (Facebook, Instagram, WebView) never offer install
  inApp: /FBAN|FBAV|Instagram|Line\/|TikTok|Snapchat|; wv\)/i.test(ua),
  firefox: /firefox|fxios/i.test(ua),
};

// The event is caught here, when the app starts, so no page can miss it
let deferred: InstallEvent | null = null;
let installed = isStandalone();
let snapshot = { canPrompt: false, installed };
const listeners = new Set<() => void>();

const publish = () => {
  snapshot = { canPrompt: deferred !== null, installed };
  listeners.forEach((l) => l());
};

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as InstallEvent;
  publish();
});
window.addEventListener("appinstalled", () => {
  deferred = null;
  installed = true;
  publish();
});

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
const getSnapshot = () => snapshot;

export function useInstall() {
  const state = useSyncExternalStore(subscribe, getSnapshot);

  const install = async () => {
    if (!deferred) return;
    const evt = deferred;
    await evt.prompt();
    await evt.userChoice;
    // An install event can only be used once
    deferred = null;
    publish();
  };

  return { ...state, env, install };
}
