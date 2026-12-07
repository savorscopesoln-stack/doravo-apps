/* Settings ▸ Offline mode (update 10) — route /offline-school
   For schools with slow or no internet. Three tabs:
     This computer  every office account: enter the key the admin gave this computer, make / update the copy,
                    see the changes waiting here and send them
     Computers      admin: "Make school offline-ready", one key per computer, cut one computer off
     Clashes        admin: changes made offline to records someone also changed online; choose the version
   Backend: /api/offline-school (routes/offlineSchool.js). Device side: utils/offlineSchool.js (api.js wires it). */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  WifiOff, MonitorCheck, KeyRound, RefreshCw, Send, Trash2, Plus, Ban, ShieldAlert, Check, Copy, Users, HardDrive, Info, GitCompare,
} from "lucide-react";
import API, { offlineSchool, syncOfflineSchool } from "../api";
import { makeOfflineCopy } from "../utils/offlineCopy";
import {
  Screen, PageHeader, Tabs, Toast, ConfirmProvider, useConfirm, Button, Panel, Badge, MetricStrip, EmptyState, Switch, Skeleton,
} from "../components/dashboard/DashboardKit";

const fmt = (v) => (v ? new Date(v).toLocaleString("en-KE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const readUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };
const isFullAdmin = (u) => ["admin", "module_admin"].includes(String(u?.role || "").toLowerCase());
const errMsg = (e, f) => e?.response?.data?.message || (e && !e.response ? "Could not reach the school server. Check the internet and try again." : f);

const CSS = `
.osc-key { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px 16px; margin-top: 14px; border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); background: var(--warning-tint); }
.osc-key code { font-size: 20px; font-weight: 700; letter-spacing: 2px; color: var(--text); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.osc-form { display: grid; grid-template-columns: minmax(0, 340px) max-content; gap: 10px; align-items: end; }
.osc-note { margin: 10px 0 0; font-size: 12.5px; color: var(--text-muted); line-height: 1.55; }
.osc-body { margin: 6px 0 0; padding: 8px 10px; max-height: 180px; overflow: auto; font-size: 12px; background: var(--hover); border: 1px solid var(--border); border-radius: 8px; white-space: pre-wrap; }
@media (max-width: 640px) { .osc-form { grid-template-columns: 1fr; } }
`;

export default function OfflineSchool() {
  return <ConfirmProvider><OfflineSchoolPage /></ConfirmProvider>;
}

function OfflineSchoolPage() {
  const user = readUser();
  const admin = isFullAdmin(user);
  const [params, setParams] = useSearchParams();
  const tab = admin && ["computers", "clashes"].includes(params.get("tab")) ? params.get("tab") : "computer";
  const [toast, setToast] = useState(null);
  const showToast = useCallback((msg, type = "success") => { setToast({ msg, type, id: Date.now() }); setTimeout(() => setToast(null), 4000); }, []);
  const [pendingClashes, setPendingClashes] = useState(null);

  const tabs = [
    { key: "computer", label: "This computer", Icon: MonitorCheck },
    ...(admin ? [
      { key: "computers", label: "Computers", Icon: HardDrive },
      { key: "clashes", label: "Clashes", Icon: GitCompare, count: pendingClashes || undefined },
    ] : []),
  ];

  return (
    <Screen>
      <style>{CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Offline mode"
        Icon={WifiOff}
        desc="For slow or no internet. Approved computers keep a copy of the school's data, work from it when the internet is down, and send the changes when it is back."
      />
      <Tabs tabs={tabs} value={tab} onChange={(k) => setParams(k === "computer" ? {} : { tab: k }, { replace: true })} />
      <div style={{ marginTop: 16 }}>
        {tab === "computer" && <ThisComputer showToast={showToast} />}
        {tab === "computers" && <Computers showToast={showToast} onClashCount={setPendingClashes} />}
        {tab === "clashes" && <Clashes showToast={showToast} onCount={setPendingClashes} />}
      </div>
    </Screen>
  );
}

/* ───────────────────────── This computer ───────────────────────── */
function ThisComputer({ showToast }) {
  const confirm = useConfirm();
  const user = readUser();
  const [computer, setComputer] = useState(() => offlineSchool.readComputer());
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(null);
  const [ops, setOps] = useState([]);
  const [stats, setStats] = useState(null);
  const [people, setPeople] = useState([]);
  const owner = useMemo(() => (user ? `${user.tenant || "default"}:${String(user.role).toLowerCase()}:${user.id}` : ""), [user]);

  const refresh = useCallback(async () => {
    setComputer(offlineSchool.readComputer());
    setOps(await offlineSchool.listOps());
    setStats(await offlineSchool.copyStats(owner));
    setPeople(await offlineSchool.knownPeople());
  }, [owner]);
  useEffect(() => {
    Promise.resolve().then(refresh);
    const on = () => refresh();
    window.addEventListener("doravo:offline-school", on);
    window.addEventListener("doravo:offline-queued", on);
    return () => { window.removeEventListener("doravo:offline-school", on); window.removeEventListener("doravo:offline-queued", on); };
  }, [refresh]);

  const makeCopy = async () => {
    setBusy("copy");
    const r = await makeOfflineCopy({ onProgress: setProgress });
    setProgress(null); setBusy("");
    await refresh();
    showToast(r.ok ? `Offline copy updated: ${r.saved} screens saved on this computer.` : "The copy could not be made. Check the internet.", r.ok ? "success" : "error");
  };

  const activate = async (e) => {
    e.preventDefault();
    setBusy("key");
    try {
      const r = await API.post("/offline-school/activate", { key });
      offlineSchool.writeComputer({ id: r.data.computerId, secret: r.data.secret, name: r.data.name, tenant: r.data.tenant, enabled: true, at: Date.now(), lastServerAt: Date.now() });
      setKey("");
      setComputer(offlineSchool.readComputer());
      showToast(r.data.message || "This computer is approved.");
      setBusy("");
      await makeCopy();
    } catch (err) {
      showToast(errMsg(err, "The key could not be used."), "error");
      setBusy("");
    }
  };

  const send = async () => {
    setBusy("sync");
    const r = await syncOfflineSchool();
    setBusy("");
    await refresh();
    if (r.reason === "revoked") showToast("The admin cut this computer off. Its copy was deleted.", "error");
    else if (!r.ok) showToast("The school server could not be reached. The changes stay on this computer.", "error");
    else showToast(`Sent ${r.sent}. ${r.clashes ? `${r.clashes} sent to the admin as clashes. ` : ""}${r.waiting ? `${r.waiting} waiting for their author to sign in. ` : ""}${r.refused ? `${r.refused} refused by the server.` : ""}`.trim());
  };

  const discard = async (op) => {
    if (!(await confirm(`Delete this change from this computer? "${describe(op)}" will not be sent.`, { confirmLabel: "Delete change", danger: true }))) return;
    await offlineSchool.discard(op.id);
    await refresh();
  };

  const removeComputer = async () => {
    const waiting = ops.filter((o) => o.status !== "clash").length;
    if (!(await confirm(`Remove the offline copy from this computer?${waiting ? ` ${waiting} change(s) not yet sent will be lost.` : ""} The key stops working here; the admin can give a new one.`, { confirmLabel: "Remove copy", danger: true }))) return;
    await offlineSchool.wipeAll();
    await refresh();
    showToast("The offline copy was removed from this computer.");
  };

  if (!computer) {
    return (
      <Panel title="Make this computer offline-ready" Icon={KeyRound} desc="Type the key the admin made for this computer. Only computers with a key keep a copy of the school's data.">
        <form className="osc-form" onSubmit={activate}>
          <label className="dc-field">
            <span className="dc-field-label">Computer key</span>
            <input className="dc-input" value={key} onChange={(e) => setKey(e.target.value.toUpperCase())} placeholder="XXXX-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} maxLength={24} required aria-label="Computer key" />
          </label>
          <Button type="submit" variant="primary" Icon={Check} loading={busy === "key"}>Use this key</Button>
        </form>
        <p className="osc-note">
          No key? Ask the admin to open Settings, Offline mode, Computers, and add this computer. Each key works on one computer only.
          Other phones and computers keep working online as usual.
        </p>
      </Panel>
    );
  }

  const waiting = ops.filter((o) => o.status === "waiting" || o.status === "needs-sign-in");
  const clashes = ops.filter((o) => o.status === "clash");
  const refused = ops.filter((o) => o.status === "refused");
  return (
    <div style={{ display: "grid", gap: 16 }}>
      {computer.enabled === false && (
        <div className="dc-alert" role="status"><Info size={16} /><span>The admin switched offline mode off for the school. This computer no longer works from its copy; it still sends the changes it holds.</span></div>
      )}
      <MetricStrip items={[
        { label: "This computer", value: computer.name || `Computer ${computer.id}`, Icon: MonitorCheck, foot: `Approved ${fmt(computer.at)}` },
        { label: "Your offline copy", value: stats ? stats.screens : 0, suffix: "screens", Icon: HardDrive, foot: stats?.newest ? `Updated ${fmt(stats.newest)}` : "Not made yet" },
        { label: "Changes waiting", value: waiting.length, Icon: Send, foot: computer.lastSyncAt ? `Last sent ${fmt(computer.lastSyncAt)}` : "Nothing sent yet" },
        { label: "Waiting for the admin", value: clashes.length, Icon: GitCompare, foot: "Clashes" },
      ]} />

      <Panel
        title="Offline copy"
        Icon={HardDrive}
        desc="Each person who works on this computer has their own copy: what they may see online, nothing more. It updates by itself while online (every screen you open, and the main screens twice a day)."
        actions={<>
          <Button Icon={RefreshCw} loading={busy === "copy"} onClick={makeCopy}>{progress ? `Saving ${progress.done} of ${progress.total}…` : "Update the offline copy"}</Button>
          <Button variant="primary" Icon={Send} loading={busy === "sync"} disabled={!waiting.length && !clashes.length} onClick={send}>Send changes now</Button>
        </>}
      >
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.7, color: "var(--text-secondary)" }}>
          <li>With no internet, screens open from the copy and changes are kept here, then sent as soon as the internet is back.</li>
          <li>M-Pesa and card payments need the internet. Cash and bank receipts, registers, marks and messages work offline; SMS and email go out when the internet is back.</li>
          <li>To sign in here with no internet, sign in once while online on this computer. The same password then works offline.</li>
        </ul>
      </Panel>

      <Panel title="Changes on this computer" Icon={Send}>
        {ops.length === 0 ? (
          <EmptyState Icon={Check} title="Nothing waiting" hint="Every change made on this computer has reached the school server." />
        ) : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="Changes waiting on this computer">
              <thead><tr><th>Made</th><th>By</th><th>Change</th><th>Status</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {ops.map((o) => (
                  <tr key={o.id}>
                    <td>{fmt(o.recordedAt)}</td>
                    <td>{o.author?.name || "—"}</td>
                    <td style={{ whiteSpace: "normal" }}>{describe(o)}{o.message ? <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{o.message}</div> : null}</td>
                    <td><Badge tone={STATUS[o.status]?.tone}>{STATUS[o.status]?.label || o.status}</Badge></td>
                    <td style={{ textAlign: "right" }}>{o.status === "refused" && <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => discard(o)}>Delete</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {refused.length > 0 && <p className="osc-note">A refused change was checked by the server and not accepted (for example the record was deleted). Make it again online if it is still needed, then delete it here.</p>}
      </Panel>

      <Panel title="Who can sign in here offline" Icon={Users} actions={<Button variant="ghost" Icon={Trash2} onClick={removeComputer}>Remove this computer's copy</Button>}>
        {people.length === 0 ? <p className="osc-note" style={{ marginTop: 0 }}>Nobody yet. Sign in once while online to be able to sign in here offline.</p> : (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.7 }}>
            {people.map((p, i) => <li key={i}>{p.name} <span style={{ color: "var(--text-muted)" }}>({p.role}, last online sign-in {fmt(p.at)})</span></li>)}
          </ul>
        )}
      </Panel>
    </div>
  );
}

const STATUS = {
  waiting: { label: "Waiting to send", tone: "info" },
  "needs-sign-in": { label: "Needs sign-in", tone: "warning" },
  clash: { label: "Clash: admin decides", tone: "warning" },
  refused: { label: "Refused", tone: "danger" },
};
function describe(op) {
  const p = String(op?.url || "").split("?")[0].replace(/^\/api/, "");
  const b = op?.body || {};
  if (p === "/attendance/save") return `Attendance register ${b.date || ""} ${b.session || ""}`.trim();
  if (p === "/marks/save") return `Marks for ${Array.isArray(b.data) ? b.data.length : 0} students`;
  if (/broadcast-notifications/.test(p)) return "Message to send (SMS / email / notification)";
  if (/payments/.test(p)) return "Fee receipt";
  const verb = { POST: "Saved", PUT: "Edited", PATCH: "Edited", DELETE: "Deleted" }[op?.method] || "Changed";
  return `${verb}: ${p}${op?.multipart ? " (with a file)" : ""}`;
}

/* ───────────────────────── Computers (admin) ───────────────────────── */
function Computers({ showToast, onClashCount }) {
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [newKey, setNewKey] = useState(null);

  const load = useCallback(async () => {
    setErr("");
    try { const r = await API.get("/offline-school/admin", { noCache: true }); setData(r.data); onClashCount?.(r.data.pendingClashes || 0); }
    catch (e) { setErr(errMsg(e, "Could not load offline mode.")); }
  }, [onClashCount]);
  useEffect(() => { load(); }, [load]);

  const toggle = async (on) => {
    const ok = await confirm(on
      ? "Make the school offline-ready? You then add a key for each computer that may keep a copy. Other devices are not affected."
      : "Switch offline mode off? Approved computers stop working from their copy. They still send the changes they hold.",
    { confirmLabel: on ? "Make offline-ready" : "Switch off", danger: !on });
    if (!ok) return;
    setBusy("enable");
    try { const r = await API.post("/offline-school/admin/enable", { on }); showToast(r.data.message); await load(); }
    catch (e) { showToast(errMsg(e, "Could not change offline mode."), "error"); }
    finally { setBusy(""); }
  };

  const add = async (e) => {
    e.preventDefault();
    setBusy("add");
    try { const r = await API.post("/offline-school/admin/computers", { name }); setNewKey({ name: r.data.name, key: r.data.key }); setName(""); await load(); }
    catch (e2) { showToast(errMsg(e2, "Could not add the computer."), "error"); }
    finally { setBusy(""); }
  };

  const reissue = async (c) => {
    if (!(await confirm(`Make a new key for "${c.name}"? Its old key and its copy stop working until the new key is entered on it.`, { confirmLabel: "New key" }))) return;
    try { const r = await API.post(`/offline-school/admin/computers/${c.id}/new-key`); setNewKey({ name: r.data.name, key: r.data.key }); await load(); }
    catch (e) { showToast(errMsg(e, "Could not make a new key."), "error"); }
  };

  const revoke = async (c) => {
    if (!(await confirm(`Cut off "${c.name}"? Use this when a computer is lost or stolen. Its copy is deleted the next time it goes online; changes it has not sent are lost. Other computers keep working.`, { confirmLabel: "Cut off", danger: true }))) return;
    try { const r = await API.post(`/offline-school/admin/computers/${c.id}/revoke`); showToast(r.data.message); await load(); }
    catch (e) { showToast(errMsg(e, "Could not cut the computer off."), "error"); }
  };

  const copyKey = async () => {
    try { await navigator.clipboard.writeText(newKey.key); showToast("Key copied."); } catch { showToast("Select the key and copy it by hand.", "error"); }
  };

  if (err) return <Panel title="Computers" Icon={HardDrive}><EmptyState Icon={Info} title={err}><Button Icon={RefreshCw} onClick={load}>Try again</Button></EmptyState></Panel>;
  if (!data) return <Panel title="Computers" Icon={HardDrive}><Skeleton h={18} w="40%" /><Skeleton h={14} w="70%" style={{ marginTop: 12 }} /></Panel>;

  const active = data.computers.filter((c) => c.status === "active").length;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Panel title="Make school offline-ready" Icon={WifiOff} desc="Nothing changes for anyone until you add a computer and its key is entered on it.">
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <Switch checked={data.enabled} disabled={busy === "enable"} onChange={toggle} label="Make school offline-ready" />
          <span style={{ fontSize: 13.5, fontWeight: 500 }}>{data.enabled ? "The school is offline-ready" : "Offline mode is off"}</span>
          {data.changedBy && <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>Changed by {data.changedBy}, {fmt(data.changedAt)}</span>}
        </div>
      </Panel>

      <Panel title="Offline computers" Icon={HardDrive} desc={`One key per computer. ${active} working offline-ready now.`}>
        <form className="osc-form" onSubmit={add}>
          <label className="dc-field">
            <span className="dc-field-label">New computer</span>
            <input className="dc-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bursar's office PC" maxLength={120} required disabled={!data.enabled} />
          </label>
          <Button type="submit" variant="primary" Icon={Plus} loading={busy === "add"} disabled={!data.enabled}>Add computer and make key</Button>
        </form>
        {!data.enabled && <p className="osc-note">Make the school offline-ready first.</p>}
        {newKey && (
          <div className="osc-key" role="status">
            <KeyRound size={18} aria-hidden="true" />
            <div style={{ flex: "1 1 260px" }}>
              <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>Key for <b>{newKey.name}</b>. Write it down now: it is shown only once.</div>
              <code>{newKey.key}</code>
            </div>
            <Button size="sm" Icon={Copy} onClick={copyKey}>Copy</Button>
            <Button size="sm" variant="ghost" onClick={() => setNewKey(null)}>Done</Button>
          </div>
        )}
        <p className="osc-note">On that computer, sign in with an office account, open Settings, Offline mode, and type the key. The copy is made straight away.</p>

        {data.computers.length === 0 ? (
          <div style={{ marginTop: 12 }}><EmptyState Icon={HardDrive} title="No computers yet" /></div>
        ) : (
          <div className="dc-table-wrap" style={{ marginTop: 14 }}>
            <table className="dc-table" aria-label="Offline computers">
              <thead><tr><th>Computer</th><th>Status</th><th>Key entered</th><th>Last online</th><th>Waiting</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {data.computers.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>
                      <Badge tone={c.status === "active" ? "success" : c.status === "revoked" ? "danger" : "info"}>{c.status === "active" ? "Working" : c.status === "revoked" ? "Cut off" : "Waiting for key"}</Badge>
                      {c.status === "waiting" && c.key_hint && <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 3 }}>Key ends …{c.key_hint}</div>}
                    </td>
                    <td>{c.activated_at ? <>{fmt(c.activated_at)}{c.activated_by_name && <div style={{ fontSize: 12, color: "var(--text-muted)" }}>by {c.activated_by_name}</div>}</> : "—"}</td>
                    <td>{fmt(c.last_seen_at)}</td>
                    <td>{c.status === "active" ? c.pending_count : "—"}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <Button size="sm" variant="ghost" Icon={KeyRound} onClick={() => reissue(c)}>New key</Button>
                      {c.status !== "revoked" && <Button size="sm" variant="ghost" Icon={Ban} onClick={() => revoke(c)}>Cut off</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

/* ───────────────────────── Clashes (admin) ───────────────────────── */
function Clashes({ showToast, onCount }) {
  const confirm = useConfirm();
  const [status, setStatus] = useState("pending");
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(0);

  const load = useCallback(async () => {
    setErr("");
    try {
      const r = await API.get(`/offline-school/admin/clashes?status=${status}`, { noCache: true });
      setList(r.data.clashes || []);
      if (status === "pending") onCount?.((r.data.clashes || []).length);
    } catch (e) { setErr(errMsg(e, "Could not load the clashes.")); }
  }, [status, onCount]);
  useEffect(() => { load(); }, [load]);

  const keepOnline = async (k) => {
    if (!(await confirm(`Keep the online version? The change made offline on "${k.computer_name || "a computer"}" by ${k.author_name || "someone"} is dropped.`, { confirmLabel: "Keep online version" }))) return;
    setBusy(k.id);
    try { const r = await API.post(`/offline-school/admin/clashes/${k.id}/keep-online`); showToast(r.data.message); await load(); }
    catch (e) { showToast(errMsg(e, "Could not save the choice."), "error"); }
    finally { setBusy(0); }
  };

  const keepOffline = async (k) => {
    if (!(await confirm(`Keep the offline version? It replaces what ${k.server_changed_by || "someone"} saved online.`, { confirmLabel: "Keep offline version" }))) return;
    setBusy(k.id);
    try {
      const r = await API.post(`/offline-school/admin/clashes/${k.id}/keep-offline`);
      const op = r.data.op;
      try {
        await API.request({ method: String(op.method).toLowerCase(), url: op.url, data: op.body, headers: { "X-Offline-Op": op.id }, _offlineReplay: true });
        await API.post(`/offline-school/admin/clashes/${k.id}/applied`, { ok: true });
        showToast("Kept the offline version.");
      } catch (e) {
        await API.post(`/offline-school/admin/clashes/${k.id}/applied`, { ok: false, message: errMsg(e, "The server refused it.") }).catch(() => null);
        showToast(`The offline version could not be saved: ${errMsg(e, "the server refused it")}`, "error");
      }
      await load();
    } catch (e) { showToast(errMsg(e, "Could not save the choice."), "error"); }
    finally { setBusy(0); }
  };

  return (
    <Panel
      title="Clashes"
      Icon={ShieldAlert}
      desc="A change made on an offline computer to a record that someone else also changed online. Nothing is overwritten until you choose."
      actions={<>
        <select className="dc-select" aria-label="Show" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Waiting for a choice</option>
          <option value="all">All, including decided</option>
        </select>
        <Button Icon={RefreshCw} onClick={load}>Refresh</Button>
      </>}
    >
      {err ? <EmptyState Icon={Info} title={err} /> : !list ? <Skeleton h={18} w="50%" /> : list.length === 0 ? (
        <EmptyState Icon={Check} title={status === "pending" ? "No clashes waiting" : "No clashes yet"} hint="When an offline computer sends a change that clashes, it appears here." />
      ) : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label="Offline clashes">
            <thead><tr><th>Made offline</th><th>Computer</th><th>Offline change</th><th>Online change</th><th>Status</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {list.map((k) => (
                <tr key={k.id}>
                  <td>{fmt(k.recorded_at)}<div style={{ fontSize: 12, color: "var(--text-muted)" }}>{k.author_name || "—"}</div></td>
                  <td>{k.computer_name || "—"}</td>
                  <td style={{ whiteSpace: "normal", minWidth: 220 }}>
                    {k.summary}
                    {k.body && <details><summary style={{ cursor: "pointer", fontSize: 12, color: "var(--text-muted)" }}>What was sent</summary><pre className="osc-body">{JSON.stringify(k.body, null, 2).slice(0, 4000)}</pre></details>}
                  </td>
                  <td>{k.server_changed_by || "Someone"}<div style={{ fontSize: 12, color: "var(--text-muted)" }}>{fmt(k.server_changed_at)}</div></td>
                  <td>
                    <Badge tone={k.status === "pending" ? "warning" : k.status === "kept_offline" ? "info" : undefined}>{CLASH_STATUS[k.status] || k.status}</Badge>
                    {k.result_message && <div style={{ fontSize: 12, color: "var(--destructive)", marginTop: 2, whiteSpace: "normal" }}>{k.result_message}</div>}
                    {k.resolved_by_name && <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{k.resolved_by_name}</div>}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {(k.status === "pending" || k.status === "applying") && <div style={{ display: "inline-flex", flexDirection: "column", gap: 6, alignItems: "stretch" }}>
                      <Button size="sm" variant="primary" loading={busy === k.id} onClick={() => keepOffline(k)}>Keep offline</Button>
                      <Button size="sm" disabled={busy === k.id} onClick={() => keepOnline(k)}>Keep online</Button>
                    </div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
const CLASH_STATUS = { pending: "Waiting", applying: "Waiting", kept_online: "Online version kept", kept_offline: "Offline version kept" };
