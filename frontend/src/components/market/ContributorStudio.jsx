import React, { useCallback, useEffect, useState } from "react";
import { Plus, FileText, Wallet, Bell, UserRound, Pause, Play, Trash2, PenSquare, RefreshCw, Store, CheckCircle2 } from "lucide-react";
import { Panel, Button, Tabs, EmptyState, MetricStrip, Toast, useConfirm, StatusCard } from "../dashboard/DashboardKit";
import ItemEditor from "./ItemEditor";
import { Field, StatusBadge, MarketStyles, Stars } from "./marketShared";
import { errText, money, fmtDate, fmtDateTime, useMarketMeta } from "./marketUtil";

/* =========================================================================
   Contributor studio (update 33) — sell your own exam papers, assignments and question sets.
   kind "teacher": a school teacher (school login) — may apply from here.
   kind "independent": signed in through /contribute with a marketplace login.
========================================================================= */

export default function ContributorStudio({ api, kind = "teacher" }) {
  const askConfirm = useConfirm();
  const { meta } = useMarketMeta(api);
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("items");
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(null); // null | "new" | getMyItem result
  const [earn, setEarn] = useState(null);
  const [notices, setNotices] = useState([]);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState("");
  const notify = (msg, type = "success") => { setToast({ msg, type, id: Date.now() }); setTimeout(() => setToast(null), 4200); };

  const loadMe = useCallback(async () => {
    try { const r = await api.get("/market/studio/me"); setMe(r.data); setError(""); } catch (e) { setError(errText(e)); }
  }, [api]);
  const loadItems = useCallback(async () => { try { setItems((await api.get("/market/studio/items")).data.items); } catch (e) { notify(errText(e), "error"); } }, [api]);
  const loadEarn = useCallback(async () => { try { setEarn((await api.get("/market/studio/earnings")).data); } catch (e) { notify(errText(e), "error"); } }, [api]);
  const loadNotices = useCallback(async () => {
    try { setNotices((await api.get("/market/studio/notices")).data.notices); await api.post("/market/studio/notices/read"); } catch { /* ignore */ }
  }, [api]);

  useEffect(() => { loadMe(); }, [loadMe]);
  useEffect(() => {
    if (!me?.contributor) return;
    if (tab === "items") loadItems();
    if (tab === "earnings") loadEarn();
    if (tab === "notices") loadNotices();
  }, [me?.contributor, tab, loadItems, loadEarn, loadNotices]);

  if (error && !me) return <StatusCard error title="Marketplace unavailable" message={error}><Button Icon={RefreshCw} onClick={loadMe}>Try again</Button></StatusCard>;
  if (!me) return <StatusCard loading message="Loading your contributor studio…" />;
  if (!me.contributor) return <><MarketStyles /><ApplyForm api={api} meta={meta} me={me} onDone={loadMe} /></>;

  const c = me.contributor;
  async function open(id) {
    setBusy(`open${id}`);
    try { setEditing((await api.get(`/market/studio/items/${id}`)).data); } catch (e) { notify(errText(e), "error"); } finally { setBusy(""); }
  }
  async function pause(it, paused) {
    try { await api.post(`/market/studio/items/${it.id}/pause`, { paused }); notify(paused ? "Paused: schools cannot buy it until you resume." : "Back on sale."); loadItems(); } catch (e) { notify(errText(e), "error"); }
  }
  async function del(it) {
    if (!(await askConfirm(`Delete "${it.title}"? This cannot be undone.`, { confirmLabel: "Delete", danger: true }))) return;
    try { await api.delete(`/market/studio/items/${it.id}`); notify("Deleted."); loadItems(); } catch (e) { notify(errText(e), "error"); }
  }

  if (editing) {
    return (
      <>
        <MarketStyles />
        <ItemEditor api={api} meta={meta} initial={editing === "new" ? null : editing} notify={notify}
          onSaved={(d) => setEditing(d)} onClose={() => { setEditing(null); loadItems(); }} />
        <Toast toast={toast} />
      </>
    );
  }

  return (
    <>
      <MarketStyles />
      {c.status === "pending" && <div className="mk-note" data-tone="warn"><strong>Doravo is checking your details</strong> ({kind === "teacher" ? "TSC number" : "TSC number and ID"}). You can write items now; you can submit them for review once you are verified — usually within 2 working days.</div>}
      {c.status === "rejected" && <div className="mk-note" data-tone="bad"><strong>Your application was not accepted.</strong> {c.statusNote} Update your details under Profile and contact Doravo support.</div>}
      {c.status === "suspended" && <div className="mk-note" data-tone="bad"><strong>Your contributor account is suspended.</strong> {c.statusNote} Your items are not on sale. Earnings already made are still paid.</div>}
      {c.status === "verified" && <div className="mk-note" data-tone="ok"><CheckCircle2 size={14} style={{ verticalAlign: -2 }} /> Verified contributor <strong>{c.displayName}</strong>. You get {me.settings.contributorPct}% of every sale, paid to {c.payoutPhone ? `M-Pesa ${c.payoutPhone}` : "your M-Pesa number"} every month once you have at least {money(me.settings.minPayout)}.</div>}

      <Tabs value={tab} onChange={setTab} tabs={[
        { key: "items", label: "My items", Icon: FileText },
        { key: "earnings", label: "Earnings", Icon: Wallet },
        { key: "notices", label: "Notices", Icon: Bell, count: me.unread || null },
        { key: "profile", label: "Profile", Icon: UserRound },
      ]} />

      {tab === "items" && (
        <Panel title="My items" Icon={Store} style={{ marginTop: 14 }} desc="Write a paper or import it from Word, add the marking scheme, then submit it. Doravo reviews every item before schools can buy it."
          actions={<Button variant="primary" Icon={Plus} onClick={() => setEditing("new")} disabled={c.status === "suspended" || c.status === "rejected"}>New item</Button>}>
          {!items.length ? <EmptyState Icon={FileText} title="No items yet" hint="Start with an exam paper you have already set and marked — schools look for end-term exams, CATs and revision questions with marking schemes." /> : (
            <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
              <table className="dc-table" aria-label="My marketplace items">
                <thead><tr><th>Title</th><th>Status</th><th>Price</th><th>Sales</th><th>Rating</th><th>Updated</th><th /></tr></thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td><strong>{it.title}</strong><div className="mk-muted" style={{ fontSize: 12 }}>{[it.typeLabel, it.level, it.subject].filter(Boolean).join(" · ")}</div>
                        {it.working && it.status === "listed" && <div style={{ fontSize: 12, marginTop: 2 }}><StatusBadge status={it.working.status}>Changes: {it.working.status === "submitted" ? "waiting for review" : it.working.status === "returned" ? "returned" : "draft"}</StatusBadge></div>}
                        {it.working?.status === "returned" && it.working.notes && <div className="mk-muted" style={{ fontSize: 12 }}>Doravo: {it.working.notes}</div>}
                        {(it.status === "removed" || it.status === "rejected") && it.statusNote && <div className="mk-muted" style={{ fontSize: 12 }}>Doravo: {it.statusNote}</div>}
                      </td>
                      <td><StatusBadge status={it.status}>{it.statusLabel}</StatusBadge></td>
                      <td>{money(it.price)}</td>
                      <td>{it.sales}</td>
                      <td><Stars value={it.rating} count={it.ratingCount} size={12} /></td>
                      <td>{fmtDate(it.updatedAt)}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <Button size="sm" Icon={PenSquare} loading={busy === `open${it.id}`} onClick={() => open(it.id)} disabled={it.status === "removed"}>Open</Button>{" "}
                        {it.status === "listed" && <Button size="sm" Icon={Pause} onClick={() => pause(it, true)}>Pause</Button>}
                        {it.status === "paused" && <Button size="sm" Icon={Play} onClick={() => pause(it, false)}>Resume</Button>}
                        {(it.status === "draft" || it.status === "rejected") && !it.sales && <Button size="sm" variant="ghost" Icon={Trash2} aria-label="Delete" onClick={() => del(it)} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === "earnings" && <Earnings earn={earn} settings={me.settings} onRefresh={loadEarn} />}

      {tab === "notices" && (
        <Panel title="Notices from Doravo" Icon={Bell} style={{ marginTop: 14 }}>
          {!notices.length ? <EmptyState Icon={Bell} title="No notices" hint="Reviews, sales and payouts appear here." /> : notices.map((n) => (
            <div className="dc-list-row" key={n.id}><div style={{ flex: 1 }}>{!n.read && <strong>• </strong>}{n.text}</div><span className="mk-muted" style={{ fontSize: 12 }}>{fmtDateTime(n.at)}</span></div>
          ))}
        </Panel>
      )}

      {tab === "profile" && <ProfileForm api={api} c={c} kind={kind} notify={notify} onSaved={loadMe} />}
      <Toast toast={toast} />
    </>
  );
}

function Earnings({ earn, settings, onRefresh }) {
  if (!earn) return <Panel style={{ marginTop: 14 }}><StatusCard loading message="Loading earnings…" /></Panel>;
  const b = earn.balances;
  return (
    <>
      <div style={{ marginTop: 14 }}>
        <MetricStrip items={[
          { label: "Available", value: money(b.available), foot: `Paid next month-end if ≥ ${money(settings.minPayout)}` },
          { label: "On hold", value: money(b.held), foot: `Each sale is held ${settings.holdDays} days (refund window)` },
          { label: "Paid to you", value: money(b.paid), foot: "All time" },
          { label: "Sales", value: b.sales, foot: `Lifetime earnings ${money(b.lifetime)}` },
        ]} />
      </div>
      <Panel title="Sales" style={{ marginTop: 14 }} actions={<Button size="sm" Icon={RefreshCw} onClick={onRefresh}>Refresh</Button>}
        desc={`You get ${settings.contributorPct}% of the price. Doravo keeps ${settings.commissionPct}% for M-Pesa charges, hosting and review.`}>
        {!earn.sales.length ? <EmptyState Icon={Wallet} title="No sales yet" hint="When a school buys one of your items it appears here." /> : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="My sales">
              <thead><tr><th>Date</th><th>Item</th><th>Price</th><th>Doravo</th><th>You</th><th>Status</th><th>Payable from</th></tr></thead>
              <tbody>{earn.sales.map((s) => (
                <tr key={s.id}><td>{fmtDate(s.at)}</td><td>{s.title}</td><td>{money(s.gross)}</td><td>{money(s.commission)}</td><td><strong>{money(s.net)}</strong></td><td><StatusBadge status={s.status} /></td><td>{fmtDate(s.availableAt)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel title="Payouts" style={{ marginTop: 14 }} desc="Doravo Finance sends payouts by M-Pesa in the first week of each month.">
        {!earn.payouts.length ? <EmptyState Icon={Wallet} title="No payouts yet" /> : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="My payouts">
              <thead><tr><th>Month</th><th>Amount</th><th>Sales</th><th>M-Pesa number</th><th>Status</th><th>Receipt</th><th>Paid on</th></tr></thead>
              <tbody>{earn.payouts.map((p) => (
                <tr key={p.id}><td>{p.month}</td><td><strong>{money(p.amount)}</strong></td><td>{p.sales}</td><td>{p.phone}</td><td><StatusBadge status={p.status} /></td><td>{p.receipt || "—"}</td><td>{fmtDate(p.paidAt)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

const TERMS = "I confirm that every item I submit is my own original work (or I have the right to sell it), that the answers and marking schemes are correct to the best of my knowledge, and that I will not upload KNEC/KICD or publisher material. I accept that Doravo keeps a commission on every sale, holds each sale for a refund period, pays me monthly by M-Pesa once my balance reaches the minimum, and may remove items or suspend my account if schools report copied or wrong content.";

function ApplyForm({ api, meta, me, onDone }) {
  const [f, setF] = useState({ displayName: me.suggested?.displayName || "", subjects: "", experienceYears: "", tscNo: "", payoutPhone: "", bio: "", schoolName: me.suggested?.schoolName || "", acceptTerms: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const s = meta?.settings || me.settings;
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError("");
    try { await api.post("/market/studio/apply", f); onDone(); } catch (err) { setError(errText(err)); } finally { setBusy(false); }
  }
  return (
    <Panel title="Become a Doravo contributor" Icon={Store} desc="Sell the exam papers, assignments and question sets you set to schools across Kenya. Doravo reviews every item, collects payment by M-Pesa and pays you monthly.">
      <div className="mk-two">
        <form onSubmit={submit}>
          {error && <div className="dc-alert" role="alert"><span>{error}</span></div>}
          <div className="dc-form-2">
            <Field label="Name schools will see" hint="e.g. Mr. J. Otieno"><input className="dc-input" value={f.displayName} maxLength={80} required onChange={(e) => set("displayName", e.target.value)} /></Field>
            <Field label="TSC number" hint="Doravo checks it before you can sell."><input className="dc-input" value={f.tscNo} maxLength={20} inputMode="numeric" required onChange={(e) => set("tscNo", e.target.value)} /></Field>
            <Field label="Subjects you teach" hint="Separate with commas"><input className="dc-input" value={f.subjects} required placeholder="Mathematics, Physics" onChange={(e) => set("subjects", e.target.value)} /></Field>
            <Field label="Years of teaching"><input className="dc-input" type="number" min="0" max="60" value={f.experienceYears} onChange={(e) => set("experienceYears", e.target.value)} /></Field>
            <Field label="M-Pesa number for your earnings"><input className="dc-input" value={f.payoutPhone} required placeholder="0712 345 678" inputMode="tel" onChange={(e) => set("payoutPhone", e.target.value)} /></Field>
            <Field label="School"><input className="dc-input" value={f.schoolName} maxLength={160} onChange={(e) => set("schoolName", e.target.value)} /></Field>
            <Field label="About you (optional)" full hint="Shown on your items: experience, examiner roles, specialities."><textarea className="dc-input dc-textarea" value={f.bio} maxLength={1500} onChange={(e) => set("bio", e.target.value)} /></Field>
          </div>
          <label className="mk-row" style={{ alignItems: "flex-start", flexWrap: "nowrap", margin: "8px 0 14px", fontSize: 13 }}>
            <input type="checkbox" checked={f.acceptTerms} onChange={(e) => set("acceptTerms", e.target.checked)} style={{ marginTop: 3 }} />
            <span>{TERMS}</span>
          </label>
          <Button variant="primary" type="submit" loading={busy} Icon={CheckCircle2}>Apply</Button>
        </form>
        <div className="mk-note">
          <strong>How it works</strong>
          <ol className="mk-steps">
            <li>Apply here. Doravo checks your TSC number.</li>
            <li>Write or import a paper with its marking scheme and set a price (KSh {s?.minPrice}–{s?.maxPrice}).</li>
            <li>Doravo reviews it; once approved schools can buy it with M-Pesa.</li>
            <li>You get {s ? 100 - s.commissionPct : 70}% of every sale. Payouts go to your M-Pesa every month once you have at least KSh {s?.minPayout}.</li>
          </ol>
          This is separate from your school: selling never shows your school's data to anyone, and your school does not see your earnings.
        </div>
      </div>
    </Panel>
  );
}

function ProfileForm({ api, c, kind, notify, onSaved }) {
  const [f, setF] = useState({ displayName: c.displayName, fullName: c.fullName, subjects: (c.subjects || []).join(", "), experienceYears: c.experienceYears, tscNo: c.tscNo, payoutPhone: c.payoutPhone, bio: c.bio, schoolName: c.schoolName });
  const [pw, setPw] = useState({ current: "", next: "" });
  const [busy, setBusy] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  async function save(e) {
    e.preventDefault(); setBusy("p");
    try { await api.put("/market/studio/me", f); notify("Profile saved."); onSaved(); } catch (err) { notify(errText(err), "error"); } finally { setBusy(""); }
  }
  async function changePw(e) {
    e.preventDefault(); setBusy("w");
    try { await api.post("/market/studio/password", pw); setPw({ current: "", next: "" }); notify("Password changed."); } catch (err) { notify(errText(err), "error"); } finally { setBusy(""); }
  }
  return (
    <>
      <Panel title="Profile" Icon={UserRound} style={{ marginTop: 14 }} desc="Your TSC number, ID and full name were checked by Doravo; to change them, contact Doravo support.">
        <form onSubmit={save}>
          <div className="dc-form-2">
            <Field label="Name schools see"><input className="dc-input" value={f.displayName} maxLength={80} onChange={(e) => set("displayName", e.target.value)} /></Field>
            {kind === "independent" && <Field label="Full name (as on ID)"><input className="dc-input" value={f.fullName} readOnly /></Field>}
            <Field label="Subjects"><input className="dc-input" value={f.subjects} onChange={(e) => set("subjects", e.target.value)} /></Field>
            <Field label="Years of teaching"><input className="dc-input" type="number" min="0" max="60" value={f.experienceYears} onChange={(e) => set("experienceYears", e.target.value)} /></Field>
            <Field label="TSC number"><input className="dc-input" value={f.tscNo} readOnly /></Field>
            <Field label="M-Pesa number for payouts"><input className="dc-input" value={f.payoutPhone} onChange={(e) => set("payoutPhone", e.target.value)} /></Field>
            <Field label="School"><input className="dc-input" value={f.schoolName} maxLength={160} onChange={(e) => set("schoolName", e.target.value)} /></Field>
            <Field label="About you" full><textarea className="dc-input dc-textarea" value={f.bio} maxLength={1500} onChange={(e) => set("bio", e.target.value)} /></Field>
          </div>
          <Button variant="primary" type="submit" loading={busy === "p"}>Save profile</Button>
        </form>
      </Panel>
      {kind === "independent" && (
        <Panel title="Password" style={{ marginTop: 14 }}>
          <form onSubmit={changePw} className="dc-form-2">
            <Field label="Current password"><input className="dc-input" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label="New password" hint="At least 8 characters with letters and numbers"><input className="dc-input" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
            <div><Button type="submit" loading={busy === "w"}>Change password</Button></div>
          </form>
        </Panel>
      )}
    </>
  );
}
