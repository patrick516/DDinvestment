import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

// Opening the app always checks for a new version first — even when it
// is launched from a phone's home-screen icon with no browser chrome.
// autoUpdate takes it from there: the new service worker activates and
// the page reloads itself onto the latest build.
navigator.serviceWorker?.ready
  .then((registration) => registration.update())
  .catch(() => {});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
