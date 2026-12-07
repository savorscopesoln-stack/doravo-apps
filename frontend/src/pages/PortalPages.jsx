import React, { useEffect, useMemo, useState } from "react";
import API from "../api";
import { NAV_GROUPS as STUDENT_NAV_GROUPS } from "./Student/StudentLayout";
import { NAV_GROUPS as TEACHER_NAV_GROUPS } from "./teacher/TeacherLayout";
import { LayoutList, GraduationCap, Presentation, Lock, AlertTriangle } from "lucide-react";
import {
  Screen, PageHeader, Panel, Badge, Skeleton, Switch, Toast, ConfirmProvider, useConfirm,
} from "../components/dashboard/DashboardKit";

/* Pages that are the portal's landing page — disabling either would
   leave that role with nowhere to go after login, so the toggle is
   locked off here (and rejected on the backend too, just in case). */
const LOCKED_PATHS = new Set(["/student", "/teacher/dashboard"]);

// Flatten the *actual* live nav registries from each layout — the
// exact same arrays that render the sidebars — into a flat list of
// { key, label, path }. This is what makes future pages automatic:
// add an item to NAV_GROUPS in StudentLayout.jsx (or NAV_ITEMS in
// TeacherLayout.jsx) and it shows up here with zero extra wiring.
const STUDENT_PAGES = STUDENT_NAV_GROUPS.flatMap((g) =>
  g.items.map((i) => ({ label: i.name, path: i.path, group: g.label }))
);
const TEACHER_PAGES = TEACHER_NAV_GROUPS.flatMap((g) =>
  g.items.map((i) => ({ label: i.name, path: i.path, group: g.label }))
);

export default function PortalPages() {
  return (
    <ConfirmProvider>
      <PortalPagesInner />
    </ConfirmProvider>
  );
}

function PortalPagesInner() {
  const askConfirm = useConfirm();
  const [settings, setSettings] = useState([]); // rows from PortalPageSettings
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyKey, setBusyKey] = useState(null);
  const [toast, setToast] = useState(null);
  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    try {
      setLoading(true);
      setLoadError("");
      const res = await API.get("/portal-pages");
      setSettings(res.data || []);
    } catch (err) {
      console.log(err);
      setLoadError(err?.response?.data?.message || "Could not load page settings.");
    } finally {
      setLoading(false);
    }
  };

  const enabledMap = useMemo(() => {
    const m = {};
    settings.forEach((s) => { m[`${s.portal}:${s.page_key}`] = s.enabled; });
    return m;
  }, [settings]);

  const isEnabled = (portal, path) => enabledMap[`${portal}:${path}`] !== false;
  // Pages Doravo Finance switched off for this institution: the school cannot switch them back on.
  const financeLocked = useMemo(() => new Set(settings.filter((s) => s.finance_locked).map((s) => `${s.portal}:${s.page_key}`)), [settings]);
  const notInPlan = useMemo(() => new Set(settings.filter((s) => s.not_in_plan).map((s) => `${s.portal}:${s.page_key}`)), [settings]);

  const toggle = async (portal, path, current, label) => {
    const nextEnabled = !current;
    const key = `${portal}:${path}`;
    if (!nextEnabled && LOCKED_PATHS.has(path)) return;

    if (!nextEnabled) {
      const ok = await askConfirm(
        `Hide "${label}" from every ${portal === "student" ? "student" : "teacher"} account? They will no longer see or be able to open it.`,
        { confirmLabel: "Hide page", danger: true }
      );
      if (!ok) return;
    }

    try {
      setBusyKey(key);
      await API.put("/portal-pages", { portal, page_key: path, enabled: nextEnabled });
      setSettings((prev) => {
        const others = prev.filter((s) => !(s.portal === portal && s.page_key === path));
        return [...others, { portal, page_key: path, enabled: nextEnabled }];
      });
      notify(`${label} ${nextEnabled ? "shown" : "hidden"} for ${portal}s`);
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to update page", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const renderPortal = (portal, pages, title, Icon, delay) => {
    const groups = {};
    pages.forEach((p) => {
      if (!groups[p.group]) groups[p.group] = [];
      groups[p.group].push(p);
    });
    const onCount = pages.filter((p) => isEnabled(portal, p.path)).length;

    return (
      <Panel title={title} Icon={Icon} delay={delay} actions={<Badge className="dc-num">{onCount} of {pages.length} on</Badge>}>
        {loading ? (
          <div style={{ display: "grid", gap: 10 }}>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={40} />)}</div>
        ) : (
          Object.entries(groups).map(([groupLabel, items], gi) => (
            <div key={groupLabel} style={{ marginTop: gi ? 18 : 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 500, color: "var(--text-muted)", marginBottom: 4 }}>{groupLabel}</div>
              <div className="dc-list">
                {items.map((p) => {
                  const enabled = isEnabled(portal, p.path);
                  const byFinance = financeLocked.has(`${portal}:${p.path}`);
                  const locked = LOCKED_PATHS.has(p.path) || byFinance;
                  const key = `${portal}:${p.path}`;
                  return (
                    <div key={p.path} className="dc-list-row">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="dc-list-title" style={{ color: enabled ? undefined : "var(--text-muted)" }}>{p.label}</div>
                        <div className="dc-list-sub" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span className="dc-num">{p.path}</span>
                          {notInPlan.has(key) ? <Badge>Not in your plan</Badge> : byFinance ? <Badge tone="warning">Off by Doravo</Badge> : locked ? <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><Lock size={11} /> Always on</span> : null}
                        </div>
                      </div>
                      <Switch
                        checked={enabled}
                        disabled={locked || busyKey === key}
                        onChange={() => !locked && toggle(portal, p.path, enabled, p.label)}
                        label={enabled ? `Disable ${p.label}` : `Enable ${p.label}`}
                        title={notInPlan.has(key) ? "This module is not included in your plan" : byFinance ? "Switched off for your institution by Doravo" : locked ? "This is the portal's landing page and can't be disabled" : undefined}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </Panel>
    );
  };

  return (
    <Screen>
      <Toast toast={toast} />
      <PageHeader
        title="Portal pages"
        Icon={LayoutList}
        desc="Switch pages on or off for the student and teacher portals. A page that is off leaves the sidebar and can't be opened by URL."
      />

      {loadError && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{loadError}</span></div>}

      <div className="dc-grid dc-grid-2">
        {renderPortal("student", STUDENT_PAGES, "Student portal", GraduationCap, 0)}
        {renderPortal("teacher", TEACHER_PAGES, "Teacher portal", Presentation, 1)}
      </div>
    </Screen>
  );
}
