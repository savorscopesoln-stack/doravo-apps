import useModules from "../hooks/useModules";
import { usePortalPageAccess } from "../hooks/usePortalPageAccess";
import { GUIDES_ROUTE } from "./guideState";

/* =========================================================================
   ARE GUIDES ON FOR THIS SCHOOL? (update 12)
   Doravo Finance switches the interactive guides per school in Finance -> Modules & plan ("Interactive
   guides", backend utils/moduleRegistry.js, on by default and in every plan). Finance -> Page access can
   also switch off only the student or teacher Guides page; so can the school in Portal pages.
     on      guides may be shown (NavBar button, menu entry, Guides page, the player)
     loaded  the answer is known; until then nothing guide-related is shown, so a school that has
             guides switched off never sees the button flash in
   Small and in the main bundle (NavBar and GuideHost use it on every page).
========================================================================= */
export default function useGuidesEnabled(portal) {
  const { loaded: modsLoaded, has } = useModules();
  const pageAccess = usePortalPageAccess(portal === "student" || portal === "teacher" ? portal : null);
  const route = GUIDES_ROUTE[portal];
  const loaded = modsLoaded && pageAccess.loaded;
  const on = loaded && !!route && has("guides") && (portal === "admin" || pageAccess.isEnabled(route));
  return { loaded, on };
}
