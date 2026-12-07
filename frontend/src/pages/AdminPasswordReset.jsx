import React, { useEffect, useMemo, useState } from "react";
import API from "../api";
import { useTheme } from "../context/ThemeContext";
import { KeyRound, Search, CheckCircle2, AlertTriangle, Copy, X, RotateCcw, Users, GraduationCap, Presentation } from "lucide-react";
import {
  Screen, PageHeader, Panel, Button, Badge, EmptyState, Skeleton, Tabs, ThemeToggle,
} from "../components/dashboard/DashboardKit";

/* =========================================================
   ADMIN: PASSWORD RESET
   Lets an admin find any account (Users / Students / Teachers)
   and reset its password back to the system default. The account
   is flagged so it's forced to set its own password on next login.
========================================================= */

const TYPES = [
  { key: "users", source: "Users", label: "Staff and admins", Icon: Users },
  { key: "students", source: "Students", label: "Students", Icon: GraduationCap },
  { key: "teachers", source: "Teachers", label: "Teachers", Icon: Presentation },
];

export default function AdminPasswordReset() {
  const { theme, toggleTheme } = useTheme();

  const [type, setType] = useState("users");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [resettingId, setResettingId] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const [result, setResult] = useState(null); // { username, defaultPassword }
  const [copied, setCopied] = useState(false);

  const activeType = TYPES.find((t) => t.key === type);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setError("");
        const res = await API.get(`/records?type=${type}`);
        if (!cancelled) setRecords(Array.isArray(res.data?.records) ? res.data.records : []);
      } catch (err) {
        console.log(err);
        if (!cancelled) setError("Couldn't load accounts.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [type]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return records.filter((r) =>
      (r.username || "").toLowerCase().includes(q) || (r.name || "").toLowerCase().includes(q)
    );
  }, [records, search]);

  const pendingCount = records.filter((r) => r.mustChangePassword).length;

  const resetPassword = async (record) => {
    setConfirmId(null);
    try {
      setResettingId(record.id);
      setError("");
      const res = await API.put("/auth/admin/reset-password", { id: record.id, source: activeType.source });
      setResult({ username: res.data.username, defaultPassword: res.data.defaultPassword });
      setCopied(false);
      // reflect the flag locally without a full refetch
      setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, mustChangePassword: true } : r)));
    } catch (err) {
      console.log(err);
      setError(err.response?.data?.message || "Reset failed.");
    } finally {
      setResettingId(null);
    }
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(result.defaultPassword);
      setCopied(true);
    } catch { /* clipboard unavailable */ }
  };

  return (
    <Screen>
      <PageHeader
        title="Password reset"
        Icon={KeyRound}
        desc="Reset a forgotten password to the default. The person must choose a new password the next time they sign in."
        actions={<ThemeToggle theme={theme} onToggle={toggleTheme} />}
      />

      {result && (
        <div className="dc-inline" role="status" style={{ marginBottom: 20, background: "var(--success-tint)", borderColor: "color-mix(in srgb, var(--success) 35%, transparent)", flexWrap: "wrap" }}>
          <CheckCircle2 size={16} color="var(--success)" />
          <span style={{ flex: 1, minWidth: 240 }}>
            Password for <strong style={{ fontWeight: 600 }}>{result.username}</strong> reset to{" "}
            <code style={{ padding: "2px 8px", borderRadius: 6, background: "var(--card)", border: "1px solid var(--border)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{result.defaultPassword}</code>.
            {" "}Share it with them directly.
          </span>
          <Button size="sm" Icon={copied ? CheckCircle2 : Copy} onClick={copyPassword}>{copied ? "Copied" : "Copy"}</Button>
          <Button size="sm" variant="ghost" Icon={X} onClick={() => setResult(null)}>Dismiss</Button>
        </div>
      )}

      {error && (
        <div className="dc-alert" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      <Panel delay={0} bodyStyle={{ paddingTop: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", justifyContent: "space-between", paddingTop: 8 }}>
          <Tabs
            value={type}
            onChange={(k) => { setType(k); setSearch(""); setConfirmId(null); }}
            tabs={TYPES.map((t) => ({ key: t.key, label: t.label, Icon: t.Icon }))}
          />
          <div className="dc-input-wrap" style={{ width: 300 }}>
            <Search size={15} />
            <input className="dc-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or username" aria-label="Search accounts" />
          </div>
        </div>

        <div style={{ display: "flex", gap: 16, fontSize: 13, color: "var(--text-muted)", margin: "14px 0" }} className="dc-num">
          <span>{loading ? "—" : filtered.length} accounts</span>
          <span>{loading ? "—" : pendingCount} waiting for a password change</span>
        </div>

        {loading ? (
          <div style={{ display: "grid", gap: 12 }}>
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} h={24} />)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState Icon={Search} title="No accounts found" hint={search ? "Try a different name or username." : undefined} />
        ) : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label={`${activeType.label} accounts`}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{r.name || r.username}</div>
                      {r.name && <div className="dc-muted" style={{ fontSize: 12.5, marginTop: 2 }}>{r.username}</div>}
                    </td>
                    <td className="dc-muted">{r.role || "—"}</td>
                    <td>
                      {r.mustChangePassword
                        ? <Badge tone="warning">Must change password</Badge>
                        : <Badge>Normal</Badge>}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {confirmId === r.id ? (
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: 12.5 }}>Reset to default?</span>
                          <Button size="sm" onClick={() => setConfirmId(null)}>Cancel</Button>
                          <Button size="sm" variant="danger" onClick={() => resetPassword(r)}>Reset</Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          Icon={RotateCcw}
                          loading={resettingId === r.id}
                          disabled={resettingId === r.id}
                          onClick={() => setConfirmId(r.id)}
                        >
                          {resettingId === r.id ? "Resetting…" : "Reset password"}
                        </Button>
                      )}
                    </td>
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
