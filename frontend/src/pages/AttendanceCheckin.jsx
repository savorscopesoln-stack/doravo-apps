/* Staff ▸ Check-in — QR + face registers, RFID card scanning and class reports with face photos.
   Routes: /attendance-checkin (admin, and sub-admins with the "AttendanceReport" page)
           /teacher/attendance-checkin (teachers — same page, office-only tabs hidden)
   Backend: /api/attendance-checkin/*. Each tab is a file under pages/attendanceCheckin/.
   The open tab is kept in ?tab= (and an open register in ?session=) so Back works. */
import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ScanFace, CalendarCheck, CreditCard, IdCard, FileText, Settings2, AlertTriangle } from "lucide-react";
import { Screen, PageHeader, Tabs, Toast, ConfirmProvider, Button, Skeleton } from "../components/dashboard/DashboardKit";
import { ATT_BASE, errMsg, attGet } from "../utils/attendanceCheckin";
import AttSessions from "./attendanceCheckin/AttSessions";
import AttSessionDetail from "./attendanceCheckin/AttSessionDetail";
import AttCardScanner from "./attendanceCheckin/AttCardScanner";
import AttCards from "./attendanceCheckin/AttCards";
import AttReport from "./attendanceCheckin/AttReport";
import AttSettings from "./attendanceCheckin/AttSettings";

const TABS = [
  { key: "registers", label: "Registers", Icon: CalendarCheck },
  { key: "scanner", label: "Card scanner", Icon: CreditCard, admin: true },
  { key: "cards", label: "ID cards", Icon: IdCard, admin: true },
  { key: "report", label: "Class report", Icon: FileText },
  { key: "settings", label: "Settings", Icon: Settings2, admin: true },
];

export default function AttendanceCheckin() {
  const [params, setParams] = useSearchParams();
  const [me, setMe] = useState(null);
  const [meError, setMeError] = useState("");
  const [toast, setToast] = useState(null);

  const notify = useCallback((msg, type = "success") => setToast({ msg, type, id: Date.now() }), []);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 3800); return () => clearTimeout(t); }, [toast]);

  const loadMe = useCallback(async () => {
    setMeError("");
    try {
      const r = await attGet(`${ATT_BASE}/staff/me`);
      setMe(r.data);
    } catch (e) {
      setMeError(errMsg(e, "Check-in could not be loaded."));
    }
  }, []);
  useEffect(() => { loadMe(); }, [loadMe]);

  const go = useCallback((key, extra = {}) => {
    const next = new URLSearchParams();
    next.set("tab", key);
    Object.entries(extra).forEach(([k, v]) => v != null && v !== "" && next.set(k, String(v)));
    setParams(next);
  }, [setParams]);

  const visible = TABS.filter((t) => !t.admin || (me && me.isAdmin));
  const tab = visible.some((t) => t.key === params.get("tab")) ? params.get("tab") : "registers";
  const sessionId = Number(params.get("session")) || null;
  const props = { notify, go, params, me };

  let body;
  if (!me) {
    body = meError
      ? <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span style={{ flex: 1 }}>{meError}</span><Button size="sm" onClick={loadMe}>Retry</Button></div>
      : <div style={{ display: "grid", gap: 14 }}><Skeleton h={44} /><Skeleton h={220} /></div>;
  } else if (tab === "registers") {
    body = sessionId ? <AttSessionDetail {...props} sessionId={sessionId} /> : <AttSessions {...props} />;
  } else if (tab === "scanner") body = <AttCardScanner {...props} />;
  else if (tab === "cards") body = <AttCards {...props} />;
  else if (tab === "report") body = <AttReport {...props} />;
  else body = <AttSettings {...props} />;

  return (
    <ConfirmProvider>
      <Screen>
        <Toast toast={toast} />
        <PageHeader
          title="Check-in"
          Icon={ScanFace}
          desc={me && !me.isAdmin
            ? "Open a register, show the code in class, and see who checked in with their face photo."
            : "Registers with a rotating QR code and face photo, ID card scanning, and class reports."}
        />
        <Tabs tabs={visible.map(({ key, label, Icon }) => ({ key, label, Icon }))} value={tab} onChange={(k) => go(k)} />
        <div style={{ marginTop: 20 }}>{body}</div>
      </Screen>
    </ConfirmProvider>
  );
}
