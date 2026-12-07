import React, { useCallback, useEffect, useState } from "react";
import { Radio, Users, Wallet, Receipt, Settings2, ShieldAlert, PlayCircle, CheckCircle2, XCircle, RotateCcw, History, AlertTriangle, Ban, Undo2 } from "lucide-react";
import { Panel, Button, Tabs, EmptyState, MetricStrip, Toast, PageOverlay, Badge, StatusCard, useConfirm } from "../dashboard/DashboardKit";
import { Field } from "../market/marketShared";
import { LiveUiStyles, RoomBadge } from "./LiveParts";
import { errText, money, fmtDay, fmtWhen } from "./liveUtil";

/* =========================================================================
   Doravo Finance → "Live classes" desk (update 35)
   Overview, public classes (suspend / restore), M-Pesa orders (confirm a missed callback, refund),
   monthly teacher payouts (preview → create → mark paid with the M-Pesa receipt) and settings
   (commission, refund window, minimum payout, price range…). Every table exports automatically.
========================================================================= */
export default function LiveDesk({ api }) {
  const [tab, setTab] = useState("overview");
  const [toast, setToast] = useState(null);
  const notify = useCallback((msg, type = "success") => setToast({ msg, type, id: Date.now() }), []);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);
  return (
    <div>
      <LiveUiStyles />
      <div style={{ marginBottom: 14 }}>
        <Tabs value={tab} onChange={setTab} tabs={[
          { key: "overview", label: "Overview", Icon: Radio },
          { key: "rooms", label: "Classes", Icon: ShieldAlert },
          { key: "orders", label: "Orders", Icon: Receipt },
          { key: "payouts", label: "Payouts", Icon: Wallet },
          { key: "settings", label: "Settings", Icon: Settings2 },
          { key: "audit", label: "Audit", Icon: History },
        ]} />
      </div>
      {tab === "overview" && <Overview api={api} />}
      {tab === "rooms" && <Rooms api={api} notify={notify} />}
      {tab === "orders" && <Orders api={api} notify={notify} />}
      {tab === "payouts" && <Payouts api={api} notify={notify} />}
      {tab === "settings" && <SettingsForm api={api} notify={notify} />}
      {tab === "audit" && <Audit api={api} />}
      <Toast toast={toast} />
    </div>
  );
}

function useLoad(api, url) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api.get(url).then((r) => { setD(r.data); setError(""); }).catch((e) => setError(errText(e))), [api, url]);
  useEffect(() => { load(); }, [load]);
  return [d, error, load];
}

function Overview({ api }) {
  const [d, error] = useLoad(api, "/live/desk/overview");
  if (error) return <StatusCard error title="Could not load" message={error} />;
  if (!d) return <StatusCard loading title="Loading…" />;
  return (
    <>
      {!d.videoReady && <div className="lc-note" data-tone="bad"><AlertTriangle size={14} /> Live video is not configured. Set <b>LIVEKIT_URL</b>, <b>LIVEKIT_API_KEY</b> and <b>LIVEKIT_API_SECRET</b> on the backend (LiveKit Cloud or your own LiveKit server). Until then teachers can plan but not start lessons.</div>}
      <MetricStrip items={[
        { label: "Live now", value: d.liveNow, Icon: PlayCircle },
        { label: "Public classes open", value: d.publicOpen, Icon: Radio },
        { label: "Schools using it", value: d.schools, Icon: Users, foot: `${d.schoolRooms} school classrooms` },
        { label: "Public learners", value: d.learners, Icon: Users },
      ]} />
      <div style={{ height: 12 }} />
      <MetricStrip items={[
        { label: "Paid this month", value: money(d.monthGross), Icon: Receipt },
        { label: "Doravo commission this month", value: money(d.monthCommission), Icon: Wallet, foot: `${d.settings.commissionPct}% of each sale` },
        { label: "Owed to teachers (held)", value: money(d.owed), Icon: Wallet },
        { label: "Orders waiting for M-Pesa", value: d.pendingOrders, Icon: Receipt },
      ]} />
    </>
  );
}

function Rooms({ api, notify }) {
  const [q, setQ] = useState({ scope: "public", status: "", q: "" });
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  const [d, error, load] = useLoad(api, `/live/desk/rooms?${qs}`);
  const [sus, setSus] = useState(null);
  const [note, setNote] = useState("");
  const act = async (room, suspended) => {
    try { await api.post(`/live/desk/rooms/${room.id}/suspend`, { suspended, note }); notify(suspended ? "Class suspended." : "Class restored (closed — the teacher can reopen it)."); setSus(null); setNote(""); load(); } catch (e) { notify(errText(e), "error"); }
  };
  if (sus) {
    return (
      <PageOverlay title={`Suspend "${sus.title}"`} Icon={Ban} onClose={() => setSus(null)} desc="Students cannot enrol or join while it is suspended. The teacher sees your note.">
        <Field label="Reason (shown to the teacher)"><textarea className="dc-input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
        <div className="lc-row" style={{ marginTop: 12 }}><Button variant="danger" Icon={Ban} disabled={!note.trim()} onClick={() => act(sus, true)}>Suspend</Button><Button onClick={() => setSus(null)}>Cancel</Button></div>
      </PageOverlay>
    );
  }
  return (
    <Panel title="Classes">
      <div className="lc-row" style={{ marginBottom: 12 }}>
        <select className="dc-input" style={{ width: 160 }} value={q.scope} onChange={(e) => setQ({ ...q, scope: e.target.value })} aria-label="Scope"><option value="public">Public classes</option><option value="school">School classrooms</option><option value="">All</option></select>
        <select className="dc-input" style={{ width: 160 }} value={q.status} onChange={(e) => setQ({ ...q, status: e.target.value })} aria-label="Status"><option value="">Any status</option><option value="open">Open</option><option value="draft">Draft</option><option value="closed">Closed</option><option value="suspended">Suspended</option></select>
        <input className="dc-input" style={{ maxWidth: 280 }} value={q.q} onChange={(e) => setQ({ ...q, q: e.target.value })} placeholder="Title, teacher or school" aria-label="Search" />
      </div>
      {error ? <StatusCard error title="Could not load" message={error} /> : !d ? <StatusCard loading title="Loading…" /> : !d.rooms.length ? <EmptyState Icon={Radio} title="No classes" /> : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label="Live classes">
            <thead><tr><th>Class</th><th>Type</th><th>Teacher</th><th>School / tenant</th><th>Price</th><th>Rating</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
            <tbody>{d.rooms.map((r) => (
              <tr key={r.id}><td>{r.title}</td><td>{r.scope === "public" ? "Public" : "School"}</td><td>{r.ownerName}</td><td>{r.schoolName || r.tenant || "—"}</td><td>{r.priceText}</td>
                <td>{r.rating != null ? `${r.rating} (${r.ratingCount})` : "—"}</td><td><RoomBadge status={r.status} />{r.statusNote ? <div className="lc-muted lc-small">{r.statusNote}</div> : null}</td><td>{fmtDay(r.createdAt)}</td>
                <td>{r.status === "suspended" ? <Button size="sm" Icon={Undo2} onClick={() => act(r, false)}>Restore</Button> : <Button size="sm" variant="ghost" Icon={Ban} onClick={() => setSus(r)}>Suspend</Button>}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Orders({ api, notify }) {
  const [q, setQ] = useState({ status: "", q: "" });
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  const [d, error, load] = useLoad(api, `/live/desk/orders?${qs}`);
  const [act, setAct] = useState(null); // { type: "confirm"|"refund", order }
  const [text, setText] = useState("");
  const TONE = { paid: "success", pending: "warning", failed: "danger", cancelled: "neutral", refunded: "info" };
  const run = async () => {
    try {
      if (act.type === "confirm") await api.post(`/live/desk/orders/${act.order.id}/confirm`, { receipt: text });
      else await api.post(`/live/desk/orders/${act.order.id}/refund`, { reason: text });
      notify(act.type === "confirm" ? "Payment confirmed. The learner is enrolled." : "Refund recorded. Access removed and the teacher's share reversed.");
      setAct(null); setText(""); load();
    } catch (e) { notify(errText(e), "error"); }
  };
  if (act) {
    const o = act.order;
    return (
      <PageOverlay title={act.type === "confirm" ? "Confirm an M-Pesa payment" : "Refund an order"} Icon={act.type === "confirm" ? CheckCircle2 : RotateCcw} onClose={() => setAct(null)}
        desc={`${o.member} · ${o.title} · ${money(o.amount)} · ${o.phone}`}>
        <div className="lc-note" data-tone={act.type === "confirm" ? "ok" : "warn"}>{act.type === "confirm" ? "Use this when the learner paid but M-Pesa's message never reached Doravo. Check the receipt in the paybill statement first." : "Send the money back to the learner by M-Pesa first, then record it here. The learner loses access and the teacher's share is reversed (or deducted next month if already paid)."}</div>
        <Field label={act.type === "confirm" ? "M-Pesa receipt code" : "Reason and refund receipt"}><input className="dc-input" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={act.type === "confirm" ? "e.g. SKL4ABCD12" : "e.g. Teacher cancelled — refunded via B2C SKM1…"} /></Field>
        <div className="lc-row" style={{ marginTop: 12 }}><Button variant={act.type === "confirm" ? "primary" : "danger"} disabled={!text.trim()} onClick={run}>{act.type === "confirm" ? "Confirm payment" : "Record refund"}</Button><Button onClick={() => setAct(null)}>Cancel</Button></div>
      </PageOverlay>
    );
  }
  return (
    <Panel title="Orders">
      <div className="lc-row" style={{ marginBottom: 12 }}>
        <select className="dc-input" style={{ width: 160 }} value={q.status} onChange={(e) => setQ({ ...q, status: e.target.value })} aria-label="Status"><option value="">Any status</option>{Object.keys(TONE).map((s) => <option key={s}>{s}</option>)}</select>
        <input className="dc-input" style={{ maxWidth: 280 }} value={q.q} onChange={(e) => setQ({ ...q, q: e.target.value })} placeholder="Learner, phone, receipt or class" aria-label="Search" />
      </div>
      {error ? <StatusCard error title="Could not load" message={error} /> : !d ? <StatusCard loading title="Loading…" /> : !d.orders.length ? <EmptyState Icon={Receipt} title="No orders" /> : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label="Live class orders">
            <thead><tr><th>#</th><th>Date</th><th>Learner</th><th>Phone</th><th>Class</th><th>Teacher</th><th>Amount</th><th>Status</th><th>Receipt</th><th>Actions</th></tr></thead>
            <tbody>{d.orders.map((o) => (
              <tr key={o.id}><td>{o.id}</td><td>{fmtWhen(o.paidAt || o.at)}</td><td>{o.member}</td><td>{o.phone}</td><td>{o.title}</td><td>{o.teacher}</td><td>{money(o.amount)}</td>
                <td><Badge tone={TONE[o.status]}>{o.status}</Badge>{o.failureReason && o.status !== "paid" ? <div className="lc-muted lc-small">{o.failureReason}</div> : null}{o.refundReason ? <div className="lc-muted lc-small">{o.refundReason}</div> : null}</td>
                <td>{o.receipt || "—"}</td>
                <td>
                  {(o.status === "pending" || o.status === "failed" || o.status === "cancelled") && <Button size="sm" Icon={CheckCircle2} onClick={() => setAct({ type: "confirm", order: o })}>Confirm</Button>}
                  {o.status === "paid" && <Button size="sm" variant="ghost" Icon={RotateCcw} onClick={() => setAct({ type: "refund", order: o })}>Refund</Button>}
                </td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Payouts({ api, notify }) {
  const confirm = useConfirm();
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const [month, setMonth] = useState(`${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}`);
  const [pv, pvErr, reloadPv] = useLoad(api, `/live/desk/payouts/preview?month=${month}`);
  const [list, listErr, reloadList] = useLoad(api, `/live/desk/payouts?month=${month}`);
  const [paying, setPaying] = useState(null);
  const [receipt, setReceipt] = useState("");
  const create = async () => {
    if (!(await confirm(`Create ${pv.pay.length} payout(s) for ${month}? Each teacher's earnings are locked into the payout.`, { confirmLabel: "Create payouts" }))) return;
    try { const r = await api.post("/live/desk/payouts/run", { month }); notify(`${r.data.created} payout(s) created; ${r.data.carried} carried to next month.`); reloadPv(); reloadList(); } catch (e) { notify(errText(e), "error"); }
  };
  const markPaid = async () => { try { await api.post(`/live/desk/payouts/${paying.id}/paid`, { receipt }); notify("Marked paid. The teacher is told."); setPaying(null); setReceipt(""); reloadList(); } catch (e) { notify(errText(e), "error"); } };
  const cancel = async (p) => { if (!(await confirm(`Cancel the payout of ${money(p.amount)} to ${p.name}? The earnings go back to the balance.`, { confirmLabel: "Cancel payout", danger: true }))) return; try { await api.post(`/live/desk/payouts/${p.id}/cancel`, { note: "Cancelled by Finance" }); reloadList(); reloadPv(); } catch (e) { notify(errText(e), "error"); } };
  if (paying) {
    return (
      <PageOverlay title="Mark payout as paid" Icon={CheckCircle2} onClose={() => setPaying(null)} desc={`${paying.name} · ${money(paying.amount)} · M-Pesa ${paying.phone}`}>
        <Field label="M-Pesa receipt of the payment you sent"><input className="dc-input" value={receipt} onChange={(e) => setReceipt(e.target.value)} placeholder="e.g. SKM1ABCD23" /></Field>
        <div className="lc-row" style={{ marginTop: 12 }}><Button variant="primary" disabled={!receipt.trim()} onClick={markPaid}>Mark paid</Button><Button onClick={() => setPaying(null)}>Cancel</Button></div>
      </PageOverlay>
    );
  }
  return (
    <>
      <div className="lc-row" style={{ marginBottom: 12 }}>
        <Field label="Month"><input className="dc-input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
      </div>
      <Panel title={`To pay for ${month}`} desc="Sales older than the refund window, not yet in a payout, for verified teachers with an M-Pesa number." actions={pv && pv.pay.length > 0 ? <Button variant="primary" Icon={Wallet} onClick={create}>Create payouts</Button> : null}>
        {pvErr ? <StatusCard error title="Could not load" message={pvErr} /> : !pv ? <StatusCard loading title="Loading…" /> : (
          <>
            {!pv.pay.length ? <EmptyState Icon={Wallet} title="Nothing to pay for this month" /> : (
              <div className="dc-table-wrap">
                <table className="dc-table" aria-label={`Live class payouts due ${month}`}>
                  <thead><tr><th>Teacher</th><th>Full name</th><th>M-Pesa</th><th>Sales</th><th>Amount</th></tr></thead>
                  <tbody>{pv.pay.map((p) => <tr key={p.contributorId}><td>{p.name}</td><td>{p.fullName}</td><td>{p.phone}</td><td>{p.sales}</td><td><b>{money(p.amount)}</b></td></tr>)}</tbody>
                </table>
              </div>
            )}
            {pv.carry.length > 0 && (
              <>
                <h4 style={{ margin: "14px 0 6px" }}>Carried to next month</h4>
                <div className="dc-table-wrap">
                  <table className="dc-table" aria-label={`Live class payouts carried ${month}`}>
                    <thead><tr><th>Teacher</th><th>Amount</th><th>Why</th></tr></thead>
                    <tbody>{pv.carry.map((p) => <tr key={p.contributorId}><td>{p.name || p.fullName}</td><td>{money(p.amount)}</td><td>{p.reason}</td></tr>)}</tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </Panel>
      <Panel title="Payouts" style={{ marginTop: 14 }}>
        {listErr ? <StatusCard error title="Could not load" message={listErr} /> : !list ? <StatusCard loading title="Loading…" /> : !list.payouts.length ? <EmptyState Icon={Wallet} title="No payouts for this month yet" /> : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label={`Live class payouts ${month}`}>
              <thead><tr><th>#</th><th>Teacher</th><th>M-Pesa</th><th>Sales</th><th>Amount</th><th>Status</th><th>Receipt</th><th>Paid</th><th>Actions</th></tr></thead>
              <tbody>{list.payouts.map((p) => (
                <tr key={p.id}><td>{p.id}</td><td>{p.name || p.fullName}</td><td>{p.phone}</td><td>{p.sales}</td><td>{money(p.amount)}</td>
                  <td><Badge tone={p.status === "paid" ? "success" : p.status === "cancelled" ? "danger" : "warning"}>{p.status}</Badge></td><td>{p.receipt || "—"}</td><td>{p.paidAt ? fmtDay(p.paidAt) : "—"}</td>
                  <td>{p.status === "pending" && <><Button size="sm" Icon={CheckCircle2} onClick={() => setPaying(p)}>Mark paid</Button><Button size="sm" variant="ghost" Icon={XCircle} onClick={() => cancel(p)}>Cancel</Button></>}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

function SettingsForm({ api, notify }) {
  const [d, error, load] = useLoad(api, "/live/desk/settings");
  const [edit, setF] = useState(null);
  const f = edit || d?.settings || null;
  if (error) return <StatusCard error title="Could not load" message={error} />;
  if (!f) return <StatusCard loading title="Loading…" />;
  const num = (k) => (e) => setF({ ...f, [k]: e.target.value === "" ? "" : Number(e.target.value) });
  const save = async (e) => { e.preventDefault(); try { await api.put("/live/desk/settings", f); notify("Settings saved."); setF(null); load(); } catch (err) { notify(errText(err), "error"); } };
  return (
    <Panel title="Live Classes settings" desc="Apply to new sales. Changing the commission does not change past sales." style={{ maxWidth: 760 }}>
      <form onSubmit={save} className="lc-form">
        <Field label="Doravo commission (%)" hint={`Teacher gets ${100 - (Number(f.commissionPct) || 0)}%`}><input className="dc-input" type="number" min={0} max={60} value={f.commissionPct} onChange={num("commissionPct")} /></Field>
        <Field label="Refund window (days before a sale can be paid out)"><input className="dc-input" type="number" min={0} max={30} value={f.holdDays} onChange={num("holdDays")} /></Field>
        <Field label="Minimum monthly payout (KSh)"><input className="dc-input" type="number" min={0} value={f.minPayout} onChange={num("minPayout")} /></Field>
        <Field label="Lowest price (KSh)"><input className="dc-input" type="number" min={1} value={f.minPrice} onChange={num("minPrice")} /></Field>
        <Field label="Highest price (KSh)"><input className="dc-input" type="number" min={1} value={f.maxPrice} onChange={num("maxPrice")} /></Field>
        <Field label="Most seats per class"><input className="dc-input" type="number" min={2} value={f.maxSeats} onChange={num("maxSeats")} /></Field>
        <Field label="Students may wait in the lobby (minutes before start)"><input className="dc-input" type="number" min={0} max={120} value={f.earlyJoinMin} onChange={num("earlyJoinMin")} /></Field>
        <label className="lc-toggle"><input type="checkbox" checked={!!f.trialDefault} onChange={(e) => setF({ ...f, trialDefault: e.target.checked })} /> <span>New paid classes offer a free trial lesson by default</span></label>
        <div style={{ gridColumn: "1 / -1" }}><Button type="submit" variant="primary">Save settings</Button></div>
      </form>
    </Panel>
  );
}

function Audit({ api }) {
  const [d, error] = useLoad(api, "/live/desk/audit");
  if (error) return <StatusCard error title="Could not load" message={error} />;
  if (!d) return <StatusCard loading title="Loading…" />;
  return (
    <Panel title="Audit log">
      {!d.audit.length ? <EmptyState Icon={History} title="Nothing yet" /> : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label="Live classes audit log">
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Item</th><th>Detail</th></tr></thead>
            <tbody>{d.audit.map((a) => <tr key={a.id}><td>{fmtWhen(a.at)}</td><td>{a.actor}</td><td>{a.action}</td><td>{a.entity} {a.entityId || ""}</td><td style={{ maxWidth: 360, overflowWrap: "anywhere" }}>{typeof a.detail === "string" ? a.detail : JSON.stringify(a.detail)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
