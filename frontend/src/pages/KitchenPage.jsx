import React, { useEffect, useMemo, useRef, useState } from "react";
import API from "../api";
import { Utensils, CheckCircle2, XCircle, Clock, RefreshCw, Hourglass } from "lucide-react";
import {
  Screen, PageHeader, MetricStrip, Panel, Button, Badge, EmptyState, Skeleton,
} from "../components/dashboard/DashboardKit";

export default function KitchenPage() {
  const inputRef = useRef(null);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState(null);
  const [log, setLog] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadLog = async () => {
    try {
      setLoading(true);
      const res = await API.get("/kitchen/log");
      setLog(res.data?.rows || []);
    } catch (err) {
      console.log(err);
      setLog([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLog();
    inputRef.current?.focus();
  }, []);

  const verify = async (e) => {
    e.preventDefault();
    if (!code.trim() || verifying) return;
    setVerifying(true);
    setResult(null);
    try {
      const res = await API.post("/kitchen/verify", { code: code.trim() });
      setResult({ ok: true, message: res.data.message });
      loadLog();
    } catch (err) {
      setResult({ ok: false, message: err.response?.data?.message || "Verification failed" });
    } finally {
      setCode("");
      setVerifying(false);
      inputRef.current?.focus();
    }
  };

  const fmtTime = (t) => (t ? new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
  const slotLabel = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "—");

  const verified = useMemo(() => log.filter((r) => r.usedAt).length, [log]);

  return (
    <Screen>
      <PageHeader
        title="Kitchen"
        Icon={Utensils}
        desc="Verify each student's single-use meal code for today."
        actions={<Button Icon={RefreshCw} onClick={loadLog} disabled={loading}>Refresh</Button>}
      />

      <Panel title="Verify a meal code" delay={0} style={{ marginBottom: 20 }}>
        <form onSubmit={verify} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            ref={inputRef}
            className="dc-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Enter code"
            aria-label="Meal code"
            autoFocus
            autoComplete="off"
            style={{ flex: "1 1 260px", height: 48, fontSize: 18, letterSpacing: "0.2em", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}
          />
          <button type="submit" className="dc-btn dc-btn-primary" style={{ height: 48, padding: "0 22px" }} disabled={verifying || !code.trim()}>
            {verifying ? <span className="dc-spin" style={{ display: "inline-flex" }}><RefreshCw size={15} /></span> : <CheckCircle2 size={15} />}
            Verify
          </button>
        </form>

        {result && (
          <div className="dc-inline" data-tone={result.ok ? undefined : "danger"} role="status" style={{ marginTop: 14, ...(result.ok ? { background: "var(--success-tint)", borderColor: "color-mix(in srgb, var(--success) 35%, transparent)" } : null) }}>
            {result.ok ? <CheckCircle2 size={16} color="var(--success)" /> : <XCircle size={16} color="var(--destructive)" />}
            <span style={{ fontWeight: 500 }}>{result.message}</span>
          </div>
        )}
      </Panel>

      <MetricStrip
        delay={1}
        loading={loading}
        items={[
          { label: "Codes issued", value: log.length, Icon: Utensils, foot: "Today" },
          { label: "Verified", value: verified, Icon: CheckCircle2, foot: log.length ? `${Math.round((verified / log.length) * 100)}% served` : "—" },
          { label: "Pending", value: log.length - verified, Icon: Hourglass, foot: "Not yet served" },
        ]}
      />

      <Panel title="Today's activity" Icon={Clock} delay={2} bodyStyle={!loading && log.length ? { padding: 0 } : undefined}>
        {loading ? (
          <div style={{ display: "grid", gap: 12 }}>
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} h={22} />)}
          </div>
        ) : log.length === 0 ? (
          <EmptyState Icon={Utensils} title="No meal codes issued yet today" />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="dc-table" aria-label="Today's meal activity">
              <thead>
                <tr>
                  <th>Student</th><th>Admission no.</th><th>Class</th><th>Meal</th><th>Verified at</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {log.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 500 }}>{r.student_name || "—"}</td>
                    <td className="dc-num dc-muted">{r.admissionNo || "—"}</td>
                    <td>{r.studentClass || "—"}</td>
                    <td>{slotLabel(r.slot)}</td>
                    <td className="dc-num">{fmtTime(r.usedAt)}</td>
                    <td><Badge tone={r.usedAt ? "success" : undefined}>{r.usedAt ? "Verified" : "Pending"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </Screen>
  );
}
