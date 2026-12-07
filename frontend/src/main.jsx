import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { ThemeProvider } from "./context/ThemeContext";
import "./mobile-fixes.css";
import "./ruled-paper.css";
import { registerOfflineShell } from "./utils/lmsOfflineShell";
import "./utils/pwaInstall"; // catch the browser's install offer as early as possible (update 8)
import { startAppSession } from "./utils/appSession";
import { installSessionHistory } from "./utils/sessionHistory";
import { getDefaultRoute } from "./permissions";
import { nativeSignedIn, registerAppNotifications, tellApiBase, inApp } from "./utils/nativeApp";
import { isLoggedIn } from "./utils/auth";
import { settled } from "./utils/navProgress";

// Update 31: the apps' loading screen stays until the first page has opened WITH its data (utils/navProgress.js).
if (typeof window !== "undefined") window.__doravoSettled = () => settled();

/* Update 31: every sign-in starts at page one; Back never opens the pages of the person signed in before
   (signed out → the landing page, signed in → this person's home). Installed BEFORE the router. */
const session = installSessionHistory({
  homeFor: (u) => getDefaultRoute(u),
  onSignedIn: () => { nativeSignedIn(); registerAppNotifications(); },
});

if (!session?.leaving) ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  </React.StrictMode>
);

// Installed app (students / teachers): keep the 30-day sign-in sliding and the saved copy fresh.
startAppSession();

// App files (code, fonts, public images) are cached by public/lms-sw.js so every later page opens
// from this computer. It never stores school data. Production builds on https only; after first paint.
if (typeof window !== "undefined") {
  window.addEventListener("load", () => {
    const go = () => registerOfflineShell();
    if ("requestIdleCallback" in window) window.requestIdleCallback(go, { timeout: 5000 }); else setTimeout(go, 2000);
  }, { once: true });
}

// The apps: tell them where the school server is (they wake it while they open) and, once signed in, set up
// notifications on this phone / computer (utils/nativeApp.js). Nothing happens in a normal browser.
if (typeof window !== "undefined" && inApp()) {
  tellApiBase();
  if (isLoggedIn()) setTimeout(() => registerAppNotifications(), 4000);
}
