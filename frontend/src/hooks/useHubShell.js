import { useLocation, useNavigate } from "react-router-dom";
import { hubForPath, onTab, tabTarget, firstTarget } from "../moduleHubs";
import { prefetchRoute } from "../utils/routePrefetch";

/* Sidebar props for AppShell, built from the visible module hubs (moduleHubs.js).
   A hub with two or more pages becomes a sidebar entry that opens the list of its pages (this replaced the
   page tabs that used to sit in the top bar); a hub with one page links straight to it.
   badgeFor(hub, tab?) returns the count shown on the hub (tab undefined) or on one of its pages. */
export default function useHubShell(portal, hubs, { badgeFor } = {}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const activeHub = hubForPath(portal, pathname);
  const activeTab = activeHub?.tabs.find((t) => onTab(t, pathname));

  const groups = hubs.map((g) => ({
    label: g.group,
    items: g.hubs.map((h) => ({
      key: h.id,
      label: h.label,
      Icon: h.Icon,
      target: firstTarget(h),
      badge: badgeFor ? badgeFor(h) || 0 : 0,
      children: h.tabs.length > 1
        ? h.tabs.map((t) => ({
            key: `${h.id}::${tabTarget(t)}`,
            hubId: h.id,
            label: t.label,
            target: tabTarget(t),
            badge: badgeFor ? badgeFor(h, t) || 0 : 0,
          }))
        : null,
    })),
  }));

  const isActive = (node) => (node.hubId
    ? node.hubId === activeHub?.id && !!activeTab && node.target === tabTarget(activeTab)
    : node.key === activeHub?.id);

  const onNavigate = (node) => {
    if (!node?.target) return;
    if (pathname.toLowerCase() !== node.target.toLowerCase()) navigate(node.target);
  };
  const onIntent = (node) => { if (node?.target) prefetchRoute(node.target); };

  return { groups, isActive, onNavigate, onIntent, activeHub, activeTab };
}
