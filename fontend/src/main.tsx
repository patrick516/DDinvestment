import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

// Check for a new version whenever the app comes to the front — on
// first open, and again every time it is switched back to. A phone
// resumes an open app from memory without reloading, so this is the
// only chance to notice a new build while the app is already running.
const checkForUpdate = () =>
  navigator.serviceWorker?.ready
    .then((registration) => registration.update())
    .catch(() => {});

checkForUpdate();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") checkForUpdate();
});

// When the new service worker takes over, reload once onto the fresh
// build. The guard skips the very first claim (a first visit has no
// controller yet) and makes sure the reload can only happen once.
if (navigator.serviceWorker) {
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    window.location.reload();
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
