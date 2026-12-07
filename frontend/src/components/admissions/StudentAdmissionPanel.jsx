/* Registration ▸ Student ▸ Manual entry: the full admission form (same as Admissions ▸ New admission). */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardList } from "lucide-react";
import { Panel, Button, StatusCard } from "../dashboard/DashboardKit";
import AdmissionForm from "./AdmissionForm";
import { AdmittedNotice } from "../../pages/admissions/AdmissionsNew";
import { fetchMeta, errMsg } from "./admissionsApi";

export default function StudentAdmissionPanel() {
  const navigate = useNavigate();
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    fetchMeta().then((m) => { if (alive) { setMeta(m); setError(""); } }).catch((e) => { if (alive) setError(errMsg(e, "Could not load the admission form.")); });
    return () => { alive = false; };
  }, [tick]);

  if (error) return <StatusCard error title="Admission form unavailable" message={error} />;
  if (!meta) return <StatusCard loading title="Loading admission form" />;
  return (
    <>
      {result && <AdmittedNotice result={result} onOpen={() => navigate(`/admissions?tab=register&id=${result.student.id}`)} onAnother={() => setResult(null)} />}
      <Panel title="New student" desc="Full admission. Fields marked * are required; the rest can be completed later from Admissions."
        actions={<Button size="sm" Icon={ClipboardList} onClick={() => navigate("/admissions")}>Admissions register</Button>} delay={0}>
        <AdmissionForm meta={meta} onSaved={(r) => { setResult(r); setTick((n) => n + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
      </Panel>
    </>
  );
}
