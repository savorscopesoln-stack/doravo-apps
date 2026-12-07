/* Student ▸ Fees: the published fee structure(s) for the student's class and boarding status, with a PDF
   download that already has the student's admission number in the payment details (the page's
   "Other ways to pay" panel already shows the channels, so they are not repeated here).
   GET /student-fees/me/structures and /me/structures/:id/pdf. Hidden when there is none. */
import React, { useEffect, useState } from "react";
import { FileSpreadsheet, Download } from "lucide-react";
import API from "../../api";
import { Panel, Button, Tabs } from "../dashboard/DashboardKit";
import FeeStructureSheet from "./FeeStructureSheet";
import { FEES_BASE, errMsg } from "../../utils/studentFees";

export default function StudentFeeStructures({ onError }) {
  const [list, setList] = useState([]);
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    API.get(`${FEES_BASE}/me/structures`).then((r) => {
      if (!alive) return;
      const rows = Array.isArray(r.data) ? r.data : [];
      setList(rows);
      setPick(rows[0] ? rows[0].id : null);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!list.length) return null;
  const s = list.find((x) => x.id === pick) || list[0];

  async function download() {
    setBusy(true);
    try {
      const res = await API.get(`${FEES_BASE}/me/structures/${s.id}/pdf`, { responseType: "blob" });
      const disposition = res.headers?.["content-disposition"] || "";
      const name = /filename="?([^"]+)"?/i.exec(disposition)?.[1] || "Fee-structure.pdf";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    } catch (err) {
      onError?.(errMsg(err, "Couldn't download the fee structure."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title={`Fee structure ${s.academic_year}`}
      Icon={FileSpreadsheet}
      desc={s.name}
      actions={(
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {list.length > 1 && <Tabs tabs={list.map((x) => ({ key: x.id, label: `${x.name} ${x.academic_year}` }))} value={s.id} onChange={setPick} />}
          <Button size="sm" Icon={Download} loading={busy} onClick={download}>Download PDF</Button>
        </div>
      )}
    >
      {/* How to pay is already shown in "Other ways to pay" above; the PDF carries it with the admission no. filled in. */}
      <FeeStructureSheet structure={s} />
    </Panel>
  );
}
