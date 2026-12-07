/* Admissions ▸ New admission — the full admission form, then the login details (shown once). */
import React, { useState } from "react";
import { CheckCircle2, Copy, UserPlus, ArrowRight } from "lucide-react";
import { Panel, Button } from "../../components/dashboard/DashboardKit";
import AdmissionForm from "../../components/admissions/AdmissionForm";

export function AdmittedNotice({ result, onOpen, onAnother }) {
  const [copied, setCopied] = useState(false);
  const s = result.student || {};
  const a = result.allocation;
  const rows = [
    ["Admission no.", s.admissionNo || "Not assigned yet"],
    ["Class", s.studentClass],
    ...(a ? [["Hostel", `${a.hostel}, ${a.room}, bed ${a.bed_no}`]] : []),
    ["Username", result.credentials?.username],
    ["Temporary password", result.credentials?.password],
  ];
  const copy = async () => {
    try { await navigator.clipboard.writeText(rows.map(([k, v]) => `${k}: ${v}`).join("\n")); setCopied(true); } catch { /* blocked */ }
  };
  return (
    <div className="dc-panel dc-rise" role="status" style={{ padding: 16, marginBottom: 20, background: "var(--success-tint)", borderColor: "transparent" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <CheckCircle2 size={18} color="var(--success)" style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{s.name} admitted</div>
          <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "4px 16px", margin: "10px 0 0", fontSize: 13.5 }}>
            {rows.map(([k, v]) => (
              <React.Fragment key={k}>
                <dt className="dc-muted">{k}</dt>
                <dd className="dc-num" style={{ margin: 0, fontWeight: 500, wordBreak: "break-all" }}>{v}</dd>
              </React.Fragment>
            ))}
          </dl>
          <div className="dc-muted" style={{ fontSize: 12.5, marginTop: 8 }}>The password is shown only once. The student changes it at first login.</div>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <Button size="sm" Icon={Copy} onClick={copy}>{copied ? "Copied" : "Copy details"}</Button>
            {onOpen && <Button size="sm" Icon={ArrowRight} onClick={onOpen}>Open record</Button>}
            {onAnother && <Button size="sm" variant="ghost" Icon={UserPlus} onClick={onAnother}>Admit another</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdmissionsNew({ meta, notify, go, refreshMeta }) {
  const [result, setResult] = useState(null);
  return (
    <>
      {result && <AdmittedNotice result={result} onOpen={() => go("register", { id: result.student.id })} onAnother={() => setResult(null)} />}
      <Panel title="New admission" desc="Fields marked * are required. Everything else can be filled in later from the record." delay={0}>
        <AdmissionForm meta={meta} onSaved={(r) => { setResult(r); notify(`${r.student.name} admitted`); refreshMeta(); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
      </Panel>
    </>
  );
}
