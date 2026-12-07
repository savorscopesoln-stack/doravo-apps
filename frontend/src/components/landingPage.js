import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { waLink } from "../config/site";
import { LANDING_CSS } from "../config/landingStyles";
import { useLandingFx } from "./LandingFx";
import { SITE_URL, OG_IMAGE } from "../config/landingContent";

/* Non-component helpers for the public pages (kept apart from LandingChrome.jsx for fast refresh). */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export const WA_URL = waLink();

/* ---------------- styles + SEO ---------------- */
const injectStyles = () => {
  if (document.getElementById("landing-tokens")) return; // already inlined by the prerender
  const el = document.createElement("style");
  el.id = "landing-tokens";
  el.textContent = LANDING_CSS;
  document.head.appendChild(el);
};

const setMeta = (attr, key, content) => {
  let t = document.querySelector(`meta[${attr}="${key}"]`);
  if (!t) { t = document.createElement("meta"); t.setAttribute(attr, key); document.head.appendChild(t); }
  t.setAttribute("content", content);
};

/* meta = { title, desc, path, jsonld } */
export const applySeo = ({ title, desc, path, jsonld }) => {
  const url = `${SITE_URL}${path === "/" ? "/" : path}`;
  document.title = title;
  document.documentElement.lang = "en";
  setMeta("name", "description", desc);
  setMeta("name", "robots", "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1");
  setMeta("property", "og:title", title);
  setMeta("property", "og:description", desc);
  setMeta("property", "og:type", "website");
  setMeta("property", "og:site_name", "Doravo Core");
  setMeta("property", "og:locale", "en_KE");
  setMeta("property", "og:url", url);
  setMeta("property", "og:image", OG_IMAGE);
  setMeta("property", "og:image:width", "1200");
  setMeta("property", "og:image:height", "630");
  setMeta("property", "og:image:alt", "Doravo Core: school management system with online exams");
  setMeta("name", "twitter:card", "summary_large_image");
  setMeta("name", "twitter:title", title);
  setMeta("name", "twitter:description", desc);
  setMeta("name", "twitter:image", OG_IMAGE);
  let c = document.querySelector('link[rel="canonical"]');
  if (!c) { c = document.createElement("link"); c.rel = "canonical"; document.head.appendChild(c); }
  c.href = url;
  // One JSON-LD block, replaced in place so it can never be duplicated.
  let s = document.getElementById("landing-jsonld");
  if (!s) { s = document.createElement("script"); s.id = "landing-jsonld"; s.type = "application/ld+json"; document.head.appendChild(s); }
  s.textContent = JSON.stringify(jsonld);
};

export function usePublicPage(rootRef, meta) {
  const { hash, pathname } = useLocation();
  useIsoLayoutEffect(() => { injectStyles(); }, []);
  useEffect(() => { applySeo(meta); }, [meta.path]); // eslint-disable-line react-hooks/exhaustive-deps
  useLandingFx(rootRef, pathname);
  // #hash links (also from other pages: /#faq) scroll to their section; a new page starts at the top.
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el) { requestAnimationFrame(() => el.scrollIntoView({ block: "start" })); return; }
    }
    window.scrollTo(0, 0);
  }, [hash, pathname]);
}

