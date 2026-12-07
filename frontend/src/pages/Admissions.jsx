/* Admin ▸ Students ▸ Admissions (round 7) — admit students fully, keep the admissions register, assign admission numbers
   that were left for later, manage hostels / rooms / beds (Boarding & Welfare module) and the auto-number pattern.
   Route: /admissions (admin, and sub-admins given the "Registration" page). Backend: /api/admissions/*.
   The open tab is kept in ?tab= and an open record in ?id= so Back works. */
import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ClipboardList, UserPlus, BedDouble, Settings2, BookUser } from "lucide-react";
import { Screen, PageHeader, Tabs, Toast, ConfirmProvider, StatusCard } from "../components/dashboard/DashboardKit";
import { fetchMeta, errMsg } from "../components/admissions/admissionsApi";
import AdmissionsRegister from "./admissions/AdmissionsRegister";
import AdmissionRecord from "./admissions/AdmissionRecord";
import AdmissionsNew from "./admissions/AdmissionsNew";
import AdmissionsHostels from "./admissions/AdmissionsHostels";
import AdmissionsSettings from "./admissions/AdmissionsSettings";

const ALL_TABS = [
  { key: "register", label: "Register", Icon: ClipboardList, C: AdmissionsRegister },
  { key: "new", label: "New admission", Icon: UserPlus, C: AdmissionsNew },
  { key: "hostels", label: "Hostels", Icon: BedDouble, C: AdmissionsHostels, boarding: true },
  { key: "settings", label: "Admission numbers", Icon: Settings2, C: AdmissionsSettings },
];

export default function Admissions() {
  const [params, setParams] = useSearchParams();
  const [meta, setMeta] = useState(null);
  const [metaError, setMetaError] = useState("");
  const [toast, setToast] = useState(null);
  const [reload, setReload] = useState(0);

  const notify = useCallback((msg, type = "success") => setToast({ msg, type, id: Date.now() }), []);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 3800); return () => clearTimeout(t); }, [toast]);

  useEffect(() => {
    let alive = true;
    fetchMeta().then((m) => { if (alive) { setMeta(m); setMetaError(""); } }).catch((e) => { if (alive) setMetaError(errMsg(e, "Could not load admission settings.")); });
    return () => { alive = false; };
  }, [reload]);
  const refreshMeta = useCallback(() => setReload((n) => n + 1), []);

  const tabsAvail = ALL_TABS.filter((t) => !t.boarding || meta?.boarding);
  const tab = tabsAvail.some((t) => t.key === params.get("tab")) ? params.get("tab") : "register";
  const openId = parseInt(params.get("id"), 10) || null;

  const go = useCallback((key, extra = {}) => {
    const next = new URLSearchParams();
    next.set("tab", key);
    Object.entries(extra).forEach(([k, v]) => v != null && v !== "" && next.set(k, String(v)));
    setParams(next);
  }, [setParams]);

  const Current = (tabsAvail.find((t) => t.key === tab) || tabsAvail[0]).C;

  return (
    <ConfirmProvider>
      <Screen>
        <Toast toast={toast} />
        <PageHeader title="Admissions" Icon={BookUser}
          desc="Admit students with their class, hostel bed, identification and guardian details, and keep the admissions register." />
        <Tabs tabs={tabsAvail.map(({ key, label, Icon }) => ({ key, label, Icon }))} value={tab} onChange={(k) => go(k)} />
        <div style={{ marginTop: 20 }}>
          {metaError ? <StatusCard error title="Admissions unavailable" message={metaError} />
            : !meta ? <StatusCard loading title="Loading admissions" />
              : tab === "register" && openId
                ? <AdmissionRecord key={openId} id={openId} meta={meta} notify={notify} go={go} refreshMeta={refreshMeta} />
                : <Current meta={meta} notify={notify} go={go} params={params} refreshMeta={refreshMeta} />}
        </div>
      </Screen>
    </ConfirmProvider>
  );
}
