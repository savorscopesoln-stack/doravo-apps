import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { warmBackend } from "../api";
import { prefetchRoute, prefetchAfterLogin } from "../utils/routePrefetch";

/* Mounted once in App. Renders nothing; it only starts work early:
     • wakes a sleeping backend while the visitor is still on the landing/login page
     • hover / focus / touch on any in-app link  → that page's code + data start loading
       (sidebar buttons that aren't <a> links call prefetchRoute themselves via AppShell's onIntent)
     • after sign-in (route changes once a token exists) → home screen + likely next pages */
export default function PrefetchManager() {
  const { pathname } = useLocation();

  useEffect(() => { warmBackend(); }, []);

  useEffect(() => {
    let timer = null;
    const hrefOf = (e) => {
      const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
      const href = a.getAttribute("href") || "";
      return href.startsWith("/") && !href.startsWith("//") ? href : null;
    };
    const onHover = (e) => {
      const href = hrefOf(e);
      if (!href) return;
      clearTimeout(timer);
      // brief delay so a mouse sweeping past a menu doesn't fire a request for every item
      timer = setTimeout(() => prefetchRoute(href), e.pointerType === "touch" ? 0 : 65);
    };
    const onIntent = (e) => { const href = hrefOf(e); if (href) prefetchRoute(href); };
    document.addEventListener("pointerover", onHover, { passive: true });
    document.addEventListener("touchstart", onIntent, { passive: true });
    document.addEventListener("focusin", onIntent);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerover", onHover);
      document.removeEventListener("touchstart", onIntent);
      document.removeEventListener("focusin", onIntent);
    };
  }, []);

  useEffect(() => { prefetchAfterLogin(); }, [pathname]);

  return null;
}
