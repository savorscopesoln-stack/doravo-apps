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

ReactDOM.createRoot(document.getElementById("root")).render(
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