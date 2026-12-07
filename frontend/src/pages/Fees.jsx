/* Admin ▸ Fees — student fees, payments from M-Pesa and every Kenyan bank, fee locks.
   Route: /fees (admin, and sub-admins given the "Fees" page). Backend: /api/student-fees/admin/*.
   Each tab is its own file under pages/fees/. The open tab is kept in ?tab= so Back works. */
import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Wallet, LayoutDashboard, Users, FilePlus2, Receipt, Upload, Lock, Landmark, History, FileSpreadsheet,
} from "lucide-react";
import { Screen, PageHeader, Tabs, Toast, ConfirmProvider } from "../components/dashboard/DashboardKit";
import FeesOverview from "./fees/FeesOverview";
import FeesStudents from "./fees/FeesStudents";
import FeesBilling from "./fees/FeesBilling";
import FeesStructure from "./fees/FeesStructure";
import FeesPayments from "./fees/FeesPayments";
import FeesImport from "./fees/FeesImport";
import FeesLocks from "./fees/FeesLocks";
import FeesChannels from "./fees/FeesChannels";
import FeesAudit from "./fees/FeesAudit";

const TABS = [
  { key: "overview", label: "Overview", Icon: LayoutDashboard, C: FeesOverview },
  { key: "students", label: "Balances", Icon: Users, C: FeesStudents },
  { key: "structure", label: "Fee structure", Icon: FileSpreadsheet, C: FeesStructure },
  { key: "billing", label: "Billing", Icon: FilePlus2, C: FeesBilling },
  { key: "payments", label: "Payments", Icon: Receipt, C: FeesPayments },
  { key: "import", label: "Bank statements", Icon: Upload, C: FeesImport },
  { key: "locks", label: "Locks & notices", Icon: Lock, C: FeesLocks },
  { key: "channels", label: "Banks & M-Pesa", Icon: Landmark, C: FeesChannels },
  { key: "audit", label: "Activity", Icon: History, C: FeesAudit },
];

export default function Fees() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === params.get("tab")) ? params.get("tab") : "overview";
  const [toast, setToast] = useState(null);
  const [unmatched, setUnmatched] = useState(null);

  const notify = useCallback((msg, type = "success") => setToast({ msg, type, id: Date.now() }), []);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 3800); return () => clearTimeout(t); }, [toast]);

  const go = useCallback((key, extra = {}) => {
    const next = new URLSearchParams();
    next.set("tab", key);
    Object.entries(extra).forEach(([k, v]) => v != null && v !== "" && next.set(k, String(v)));
    setParams(next);
  }, [setParams]);

  const Current = (TABS.find((t) => t.key === tab) || TABS[0]).C;
  const tabs = TABS.map(({ key, label, Icon }) => ({ key, label, Icon, count: key === "payments" && unmatched ? unmatched : undefined }));

  return (
    <ConfirmProvider>
      <Screen>
        <Toast toast={toast} />
        <PageHeader title="Fees" Icon={Wallet} desc="Publish fee structures, bill students, receive payments from M-Pesa and any Kenyan bank, and pause features for overdue accounts." />
        <Tabs tabs={tabs} value={tab} onChange={(k) => go(k)} />
        <div style={{ marginTop: 20 }}>
          <Current notify={notify} go={go} params={params} onUnmatched={setUnmatched} />
        </div>
      </Screen>
    </ConfirmProvider>
  );
}
