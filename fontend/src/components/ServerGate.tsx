import { useEffect, useState, type ReactNode } from "react";
import { WifiOff } from "lucide-react";
import { API_URL } from "@/lib/api";
import BigButton from "@/components/BigButton";
import Logo from "@/components/Logo";

// How long a sleeping free server usually needs to wake up, in seconds. Only used to move the bar
const USUAL_WAKE = 60;
// After this many seconds without an answer we stop and offer "Try again"
const GIVE_UP = 120;
// The waiting screen shows only after this many milliseconds, so nothing flashes when the server is already awake
const SHOW_AFTER = 700;
// While the app is open, ping the server this often, so it never falls asleep
const KEEP_AWAKE_EVERY = 4 * 60 * 1000;

// Asks the server if it is up. true = awake and connected to the database
const ping = async (): Promise<boolean> => {
  const controller = new AbortController();
  // A sleeping server can hold the request for a long time. Give each try 12 seconds, then try again
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${API_URL}/health`, {
      cache: "no-store",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    // No answer, a blocked connection or a starting server all mean "not ready yet"
    return false;
  } finally {
    clearTimeout(timer);
  }
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function ServerGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  // Seconds waited so far
  const [seconds, setSeconds] = useState(0);
  const [showSplash, setShowSplash] = useState(false);
  // Changes each time she taps "Try again", which restarts the check
  const [round, setRound] = useState(0);

  // 1. Wait for the server before showing the app
  useEffect(() => {
    let stop = false;
    const startedAt = Date.now();
    setFailed(false);
    setSeconds(0);
    setShowSplash(false);
    const showTimer = setTimeout(() => setShowSplash(true), SHOW_AFTER);
    const ticker = setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );
    const finish = () => {
      clearTimeout(showTimer);
      clearInterval(ticker);
    };
    (async () => {
      while (!stop) {
        if (await ping()) {
          if (!stop) {
            finish();
            setReady(true);
          }
          return;
        }
        if (Date.now() - startedAt > GIVE_UP * 1000) {
          if (!stop) {
            finish();
            setFailed(true);
          }
          return;
        }
        // Not ready: try again in 2 seconds
        await sleep(2000);
      }
    })();
    return () => {
      stop = true;
      finish();
    };
  }, [round]);

  // 2. While the app is open: keep the server awake, and wake it when she comes back to the app
  useEffect(() => {
    if (!ready) return;
    const wake = () => {
      // no-cors: we do not need the answer, we only need the server to be awake
      if (document.visibilityState === "visible")
        fetch(`${API_URL}/health`, {
          mode: "no-cors",
          cache: "no-store",
        }).catch(() => {});
    };
    const timer = setInterval(wake, KEEP_AWAKE_EVERY);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [ready]);

  // The server answered: show the app
  if (ready) return <>{children}</>;
  // Still inside the first 0.7 seconds: show nothing, so there is no flash
  if (!showSplash && !failed) return null;

  const offline = !navigator.onLine;
  // The bar fills during the first minute and then waits at 95%
  const pct = failed
    ? 100
    : Math.min(95, Math.round((seconds / USUAL_WAKE) * 100));
  let title = "Opening DD Investment";
  let hint = "Just a moment.";
  if (offline) {
    title = "No internet connection";
    hint = "Waiting for the network. The app opens by itself when it is back.";
  } else if (failed) {
    title = "Could not reach the server";
    hint =
      "Check your internet and try again. If it keeps happening, tell the owner.";
  } else if (seconds >= 6) {
    title = "Waking up the server";
    hint =
      seconds >= 20
        ? "The first open of the day takes up to a minute. Thank you for waiting."
        : "This takes a moment.";
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      <div className={failed || offline ? "" : "animate-pulse"}>
        <Logo size={96} />
      </div>
      <div className="space-y-1">
        <h1 className="flex items-center justify-center gap-2 text-xl font-bold">
          {offline && <WifiOff size={22} />}
          {title}
        </h1>
        <p className="mx-auto max-w-xs text-sm text-muted-foreground">{hint}</p>
      </div>
      {failed ? (
        <div className="w-full max-w-xs">
          <BigButton onClick={() => setRound((r) => r + 1)}>
            Try again
          </BigButton>
        </div>
      ) : (
        <div className="w-full max-w-xs space-y-2">
          <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary transition-all duration-1000"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">{seconds}s</p>
        </div>
      )}
    </main>
  );
}
