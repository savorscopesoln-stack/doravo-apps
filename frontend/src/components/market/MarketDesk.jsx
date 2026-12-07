import React, { useCallback, useEffect, useState } from "react";
import {
  LayoutGrid, ClipboardCheck, Users, Store, Flag, Receipt, Wallet, Settings2, History, RefreshCw, FileDown, CheckCircle2, Undo2, Ban,
  AlertTriangle, Eye, Search, Play,
} from "lucide-react";
import { Panel, Button, Tabs, EmptyState, MetricStrip, Toast, PageOverlay, Badge, StatusCard, useConfirm } from "../dashboard/DashboardKit";
import { MarketStyles, Field, StatusBadge, Stars } from "./marketShared";
import { money, fmtDate, fmtDateTime, errText, blobError, downloadFrom, imgUrl } from "./marketUtil";

/* =========================================================================
   Doravo Finance — Contributors marketplace desk (update 33). Finance role only (the API
   checks financeOnly). Verify contributors, review EVERY item before it goes on sale,
   handle reports and ratings, orders (confirm with a receipt, refund), monthly payouts
   (70/30 split, KSh 500 minimum) and the marketplace settings. Every action is audited.
========================================================================= */

export default function MarketDesk({ api }) {
  const [tab, setTab] = useState("overview");
  const [ov, setOv] = useState(null);
  const [toast, setToast] = useState(null);
  const [review, setReview] = useState(null); // revision id
  const notify = useCallback((msg, type = "success") => { setToast({ msg, type, id: Date.now() }); setTimeout(() => setToast(null), 4500); }, []);
  const loadOv = useCallback(() => api.get("/market/desk/overview").then((r) => setOv(r.data)).catch((e) => notify(errText(e), "error")), [api, notify]);
  useEffect(() => { loadOv(); }, [loadOv]);

  if (review) return <><MarketStyles /><ReviewScreen api={api} revId={review} notify={notify} onClose={() => { setReview(null); loadOv(); }} /><Toast toast={toast} /></>;
  return (
    <>
      <MarketStyles />
      <Panel title="Contributors marketplace" Icon={Store} actions={<Button size="sm" Icon={RefreshCw} onClick={loadOv}>Refresh</Button>}
        desc="Teachers sell papers to schools. Doravo verifies every contributor, reviews every item, collects payment on its paybill and pays contributors monthly.">
        <Tabs value={tab} onChange={setTab} tabs={[
          { key: "overview", label: "Overview", Icon: LayoutGrid },
          { key: "queue", label: "Review queue", Icon: ClipboardCheck, count: ov?.queue || null },
          { key: "contributors", label: "Contributors", Icon: Users, count: ov?.pendingContributors || null },
          { key: "items", label: "Items", Icon: Store },
          { key: "reports", label: "Reports", Icon: Flag, count: ov?.openReports || null },
          { key: "orders", label: "Orders", Icon: Receipt },
          { key: "payouts", label: "Payouts", Icon: Wallet },
          { key: "settings", label: "Settings", Icon: Settings2 },
          { key: "audit", label: "Audit log", Icon: History },
        ]} />
      </Panel>
      <div style={{ marginTop: 14 }}>
        {tab === "overview" && <Overview ov={ov} />}
        {tab === "queue" && <Queue api={api} onOpen={setReview} notify={notify} />}
        {tab === "contributors" && <Contributors api={api} notify={notify} onChanged={loadOv} />}
        {tab === "items" && <Items api={api} notify={notify} />}
        {tab === "reports" && <Reports api={api} notify={notify} onChanged={loadOv} />}
        {tab === "orders" && <Orders api={api} notify={notify} />}
        {tab === "payouts" && <Payouts api={api} notify={notify} />}
        {tab === "settings" && <SettingsForm api={api} notify={notify} />}
        {tab === "audit" && <Audit api={api} />}
      </div>
      <Toast toast={toast} />
    </>
  );
}

function Overview({ ov }) {
  if (!ov) return <Panel><StatusCard loading message="Loading…" /></Panel>;
  return (
    <>
      {!ov.mpesaReady && <div className="mk-note" data-tone="warn"><strong>M-Pesa is not set up for the marketplace.</strong> Set MPESA_CONSUMER_KEY_MARKET, MPESA_CONSUMER_SECRET_MARKET, MPESA_SHORTCODE_MARKET, MPESA_PASSKEY_MARKET (and MPESA_ENV_MARKET=production) on the server, plus PUBLIC_API_URL. Schools cannot buy until then.</div>}
      {ov.underpaid > 0 && <div className="mk-note" data-tone="bad">{ov.underpaid} order(s) were paid with less than the price. Check them under Orders (filter: failed).</div>}
      <MetricStrip items={[
        { label: `Sales ${ov.month}`, value: ov.salesMonth, foot: money(ov.grossMonth) },
        { label: `Doravo commission ${ov.month}`, value: money(ov.commissionMonth), foot: `All time ${money(ov.commissionAll)}` },
        { label: "Owed to contributors", value: money(ov.owed), foot: `Pending payouts ${money(ov.payoutsPending)}` },
        { label: "On sale", value: ov.listed, foot: `${ov.verifiedContributors} verified contributors` },
      ]} />
      <div className="dc-grid-2" style={{ display: "grid", gap: 14, marginTop: 14 }}>
        <Panel title="Waiting for Doravo">
          <dl className="mk-kv">
            <dt>Items to review</dt><dd><strong>{ov.queue}</strong></dd>
            <dt>Contributors to verify</dt><dd><strong>{ov.pendingContributors}</strong></dd>
            <dt>Open reports</dt><dd><strong>{ov.openReports}</strong></dd>
            <dt>Gross sales (all time)</dt><dd>{money(ov.grossAll)}</dd>
          </dl>
        </Panel>
        <Panel title="Best sellers">
          {!ov.top.length ? <EmptyState Icon={Store} title="No sales yet" /> : ov.top.map((t) => (
            <div className="dc-list-row" key={t.id}><span style={{ flex: 1 }}><strong>{t.title}</strong><div className="mk-muted" style={{ fontSize: 12 }}>{t.contributor}</div></span><Badge>{t.sales} sold</Badge></div>
          ))}
        </Panel>
      </div>
    </>
  );
}

function Queue({ api, onOpen, notify }) {
  const [rows, setRows] = useState(null);
  const load = useCallback(() => api.get("/market/desk/queue").then((r) => setRows(r.data.queue)).catch((e) => notify(errText(e), "error")), [api, notify]);
  useEffect(() => { load(); }, [load]);
  return (
    <Panel title="Review queue" Icon={ClipboardCheck} desc="Oldest first. Check the answers, originality (duplicates), the price and the contributor's verification." actions={<Button size="sm" Icon={RefreshCw} onClick={load}>Refresh</Button>}>
      {!rows ? <StatusCard loading message="Loading…" /> : !rows.length ? <EmptyState Icon={CheckCircle2} title="Nothing to review" /> : (
        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
          <table className="dc-table" aria-label="Marketplace review queue">
            <thead><tr><th>Submitted</th><th>Item</th><th>Contributor</th><th>Price</th><th>Kind</th><th /></tr></thead>
            <tbody>{rows.map((q) => (
              <tr key={q.revisionId}><td>{fmtDateTime(q.submittedAt)}</td><td><strong>{q.title}</strong><div className="mk-muted" style={{ fontSize: 12 }}>{[q.level, q.subject].filter(Boolean).join(" · ")}</div></td>
                <td>{q.contributor.name} <StatusBadge status={q.contributor.status} /></td><td>{money(q.price)}</td><td>{q.isUpdate ? <Badge tone="info">Update (v{q.revNo})</Badge> : <Badge tone="primary">New</Badge>}</td>
                <td><Button size="sm" variant="primary" Icon={Eye} onClick={() => onOpen(q.revisionId)}>Review</Button></td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function ReviewScreen({ api, revId, notify, onClose }) {
  const askConfirm = useConfirm();
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => { api.get(`/market/desk/revisions/${revId}`).then((r) => setD(r.data)).catch((e) => setError(errText(e))); }, [api, revId]);
  if (error) return <PageOverlay title="Review" onClose={onClose}><EmptyState Icon={AlertTriangle} title="Could not open" hint={error} /></PageOverlay>;
  if (!d) return <PageOverlay title="Review" onClose={onClose}><StatusCard loading message="Loading…" /></PageOverlay>;
  const m = d.revision.meta, content = d.revision.content, c = d.contributor;
  async function decide(decision) {
    const label = { approve: "Approve and put on sale", return: "Return for changes", reject: "Reject" }[decision];
    if (!(await askConfirm(`${label}?`, { confirmLabel: label, danger: decision === "reject" }))) return;
    setBusy(decision);
    try { await api.post(`/market/desk/revisions/${revId}/${decision}`, { notes }); notify(decision === "approve" ? "Approved: it is on sale." : decision === "return" ? "Returned to the contributor with your notes." : "Rejected."); onClose(); }
    catch (e) { notify(errText(e), "error"); } finally { setBusy(""); }
  }
  const pdf = async (scheme) => { setBusy(scheme ? "s" : "p"); try { await downloadFrom(api, `/market/desk/revisions/${revId}/paper${scheme ? "?scheme=1" : ""}`, "review.pdf"); } catch (e) { notify(await blobError(e), "error"); } finally { setBusy(""); } };
  return (
    <PageOverlay title={`Review: ${m.title}`} Icon={ClipboardCheck} onClose={onClose} backLabel="Back to queue"
      desc={`Version ${d.revision.revNo} · ${content.questions.length} questions · ${d.totalMarks} marks · ${money(m.price)}`}
      actions={<><Button Icon={FileDown} loading={busy === "p"} onClick={() => pdf(false)}>Paper PDF</Button><Button Icon={FileDown} loading={busy === "s"} onClick={() => pdf(true)}>Scheme PDF</Button></>}>
      <div className="mk-two">
        <div>
          {d.problems.length > 0 && <div className="mk-note" data-tone="bad"><strong>Automatic checks failed:</strong><ul className="mk-steps">{d.problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}
          {d.duplicates.length > 0 && (
            <div className="mk-note" data-tone="warn"><strong>Possible copies:</strong>
              <ul className="mk-steps">{d.duplicates.map((x) => <li key={x.itemId}>{Math.round(x.share * 100)}% of questions match “{x.title}” by {x.contributor}{x.sameContributor ? " (same contributor)" : ""} — {x.status}</li>)}</ul>
            </div>
          )}
          {d.previous && <div className="mk-note">This replaces version {d.previous.revNo} ({d.previous.questionCount} questions) that is on sale now. Schools that bought it get this version free once approved.</div>}
          <p style={{ whiteSpace: "pre-wrap" }}>{m.description}</p>
          {content.instructions && <div className="mk-note"><strong>Instructions:</strong> {content.instructions}</div>}
          {content.questions.map((q, i) => (
            <div className="mk-q" key={i}>
              <div className="mk-q-head"><span>{q.section ? `${q.section} · ` : ""}Q{i + 1} · {q.type}</span><span className="mk-muted">{q.marks} mark(s)</span></div>
              <div className="mk-q-text">{q.text}</div>
              {q.type === "mcq" && <ul className="mk-opts">{(q.options || []).map((o) => <li key={o.label} className={q.answer === o.label ? "mk-opt-ok" : ""}>{o.label}. {o.text}{q.answer === o.label ? "  ✓" : ""}</li>)}</ul>}
              {!!(q.images || []).length && <div className="mk-imgs">{q.images.map((im) => <img key={im} src={imgUrl(im)} alt="Diagram" />)}</div>}
              {q.guide && <div className="mk-note" style={{ marginTop: 8, marginBottom: 0 }}><strong>Guide:</strong> <span style={{ whiteSpace: "pre-wrap" }}>{q.guide}</span></div>}
            </div>
          ))}
        </div>
        <div>
          <Panel title="Decision">
            <Field label="Notes to the contributor" hint="Required to return or reject. They see this exactly."><textarea className="dc-input dc-textarea" value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} /></Field>
            <div className="mk-row">
              <Button variant="primary" Icon={CheckCircle2} loading={busy === "approve"} disabled={d.problems.length > 0 || c?.status !== "verified"} onClick={() => decide("approve")}>Approve</Button>
              <Button Icon={Undo2} loading={busy === "return"} onClick={() => decide("return")}>Return for changes</Button>
              <Button variant="danger" Icon={Ban} loading={busy === "reject"} onClick={() => decide("reject")}>Reject</Button>
            </div>
            {c?.status !== "verified" && <p className="mk-muted" style={{ fontSize: 12.5 }}>Verify the contributor first (Contributors tab) — an unverified contributor's item cannot go on sale.</p>}
          </Panel>
          <Panel title="Item" style={{ marginTop: 14 }}>
            <dl className="mk-kv">
              <dt>Type</dt><dd>{m.type} · {m.category}</dd><dt>Curriculum</dt><dd>{m.curriculum}</dd><dt>Class</dt><dd>{m.level || "—"}</dd><dt>Subject</dt><dd>{m.subject || "—"}</dd>
              <dt>Term / year</dt><dd>{m.term ? `Term ${m.term}` : "Any"} {m.year || ""}</dd><dt>Time</dt><dd>{m.durationMin ? `${m.durationMin} min` : "—"}</dd><dt>Price</dt><dd>{money(m.price)}</dd>
            </dl>
          </Panel>
          {c && (
            <Panel title="Contributor" style={{ marginTop: 14 }}>
              <dl className="mk-kv">
                <dt>Name</dt><dd>{c.displayName}{c.fullName ? ` (${c.fullName})` : ""}</dd><dt>Status</dt><dd><StatusBadge status={c.status} /></dd><dt>Kind</dt><dd>{c.kind === "teacher" ? `School teacher (${c.tenant})` : "Independent"}</dd>
                <dt>TSC</dt><dd>{c.tscNo || "—"}</dd>{c.idNo ? <><dt>ID</dt><dd>{c.idNo}</dd></> : null}<dt>School</dt><dd>{c.schoolName || "—"}</dd><dt>Subjects</dt><dd>{(c.subjects || []).join(", ")}</dd>
              </dl>
            </Panel>
          )}
        </div>
      </div>
    </PageOverlay>
  );
}

function Contributors({ api, notify, onChanged }) {
  const askConfirm = useConfirm();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState(null);
  const [note, setNote] = useState({});
  const load = useCallback(() => api.get("/market/desk/contributors", { params: { status: status || undefined, q: q || undefined } }).then((r) => setRows(r.data.contributors)).catch((e) => notify(errText(e), "error")), [api, status, q, notify]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  async function act(c, action) {
    const label = { verify: "Verify", reject: "Reject", suspend: "Suspend", reinstate: "Reinstate" }[action];
    if (!(await askConfirm(`${label} ${c.displayName}?${action === "suspend" ? " Their items come off sale." : ""}`, { confirmLabel: label, danger: action === "reject" || action === "suspend" }))) return;
    try { await api.post(`/market/desk/contributors/${c.id}/${action}`, { note: note[c.id] || "" }); notify(`${label}: done.`); load(); onChanged(); } catch (e) { notify(errText(e), "error"); }
  }
  return (
    <Panel title="Contributors" Icon={Users} desc="Check the TSC number on the TSC portal (and the ID for independent teachers) before verifying.">
      <div className="mk-row" style={{ marginBottom: 12 }}>
        <select className="dc-select" style={{ width: 180 }} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option><option value="pending">Pending</option><option value="verified">Verified</option><option value="suspended">Suspended</option><option value="rejected">Rejected</option>
        </select>
        <span className="dc-input-wrap" style={{ position: "relative", flex: 1, minWidth: 200 }}><Search size={15} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
          <input className="dc-input" style={{ paddingLeft: 34 }} placeholder="Name, email, TSC, school" aria-label="Search contributors" value={q} onChange={(e) => setQ(e.target.value)} /></span>
      </div>
      {!rows ? <StatusCard loading message="Loading…" /> : !rows.length ? <EmptyState Icon={Users} title="No contributors" /> : (
        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
          <table className="dc-table" aria-label="Marketplace contributors">
            <thead><tr><th>Name</th><th>Kind</th><th>TSC / ID</th><th>Contact</th><th>Subjects</th><th>On sale</th><th>Earned</th><th>Status</th><th>Note / action</th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.displayName}</strong>{c.fullName && <div className="mk-muted" style={{ fontSize: 12 }}>{c.fullName}</div>}<div className="mk-muted" style={{ fontSize: 11.5 }}>Joined {fmtDate(c.createdAt)}</div></td>
                <td>{c.kind === "teacher" ? `Teacher · ${c.tenant}` : "Independent"}</td>
                <td>{c.tscNo || "—"}{c.idNo && <div className="mk-muted" style={{ fontSize: 12 }}>ID {c.idNo}</div>}</td>
                <td>{c.email || "—"}<div className="mk-muted" style={{ fontSize: 12 }}>{c.payoutPhone}</div></td>
                <td>{(c.subjects || []).join(", ")}</td><td>{c.listed}</td><td>{money(c.lifetime)}</td>
                <td><StatusBadge status={c.status} />{c.statusNote && <div className="mk-muted" style={{ fontSize: 11.5 }}>{c.statusNote}</div>}</td>
                <td style={{ minWidth: 220 }}>
                  <input className="dc-input" style={{ height: 30, marginBottom: 6 }} placeholder="Reason (for reject / suspend)" aria-label="Reason" value={note[c.id] || ""} onChange={(e) => setNote({ ...note, [c.id]: e.target.value })} />
                  <span className="mk-row">
                    {c.status !== "verified" && c.status !== "suspended" && <Button size="sm" variant="primary" onClick={() => act(c, "verify")}>Verify</Button>}
                    {c.status === "pending" && <Button size="sm" onClick={() => act(c, "reject")}>Reject</Button>}
                    {c.status === "verified" && <Button size="sm" variant="danger" onClick={() => act(c, "suspend")}>Suspend</Button>}
                    {c.status === "suspended" && <Button size="sm" onClick={() => act(c, "reinstate")}>Reinstate</Button>}
                  </span>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Items({ api, notify }) {
  const askConfirm = useConfirm();
  const [status, setStatus] = useState("listed");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState(null);
  const [ratings, setRatings] = useState(null); // { item, rows }
  const [reason, setReason] = useState({});
  const load = useCallback(() => api.get("/market/desk/items", { params: { status: status || undefined, q: q || undefined } }).then((r) => setRows(r.data.items)).catch((e) => notify(errText(e), "error")), [api, status, q, notify]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  async function remove(it) {
    if (!(await askConfirm(`Remove "${it.title}" from sale? Schools that bought it keep it.`, { confirmLabel: "Remove", danger: true }))) return;
    try { await api.post(`/market/desk/items/${it.id}/remove`, { reason: reason[it.id] || "Removed by Doravo" }); notify("Removed from sale."); load(); } catch (e) { notify(errText(e), "error"); }
  }
  async function restore(it) { try { await api.post(`/market/desk/items/${it.id}/restore`); notify("Restored."); load(); } catch (e) { notify(errText(e), "error"); } }
  async function openRatings(it) { try { setRatings({ item: it, rows: (await api.get(`/market/desk/items/${it.id}/ratings`)).data.ratings }); } catch (e) { notify(errText(e), "error"); } }
  async function hide(r, hidden) { try { await api.post(`/market/desk/ratings/${r.id}/hide`, { hidden }); openRatings(ratings.item); } catch (e) { notify(errText(e), "error"); } }
  if (ratings) return (
    <PageOverlay title={`Ratings: ${ratings.item.title}`} Icon={Store} onClose={() => { setRatings(null); load(); }}>
      {!ratings.rows.length ? <EmptyState Icon={Store} title="No ratings" /> : (
        <table className="dc-table" aria-label="Item ratings"><thead><tr><th>Date</th><th>School</th><th>By</th><th>Stars</th><th>Comment</th><th /></tr></thead>
          <tbody>{ratings.rows.map((r) => <tr key={r.id}><td>{fmtDate(r.at)}</td><td>{r.school}</td><td>{r.by}</td><td><Stars value={r.stars} size={12} /></td><td>{r.comment}</td><td><Button size="sm" onClick={() => hide(r, !r.hidden)}>{r.hidden ? "Show" : "Hide"}</Button></td></tr>)}</tbody></table>
      )}
    </PageOverlay>
  );
  return (
    <Panel title="Items" Icon={Store}>
      <div className="mk-row" style={{ marginBottom: 12 }}>
        <select className="dc-select" style={{ width: 200 }} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option><option value="listed">On sale</option><option value="in_review">Waiting for review</option><option value="paused">Paused</option><option value="removed">Removed</option><option value="draft">Draft</option><option value="rejected">Rejected</option>
        </select>
        <span className="dc-input-wrap" style={{ position: "relative", flex: 1, minWidth: 200 }}><Search size={15} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
          <input className="dc-input" style={{ paddingLeft: 34 }} placeholder="Title, subject, contributor" aria-label="Search items" value={q} onChange={(e) => setQ(e.target.value)} /></span>
      </div>
      {!rows ? <StatusCard loading message="Loading…" /> : !rows.length ? <EmptyState Icon={Store} title="No items" /> : (
        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
          <table className="dc-table" aria-label="Marketplace items">
            <thead><tr><th>Item</th><th>Contributor</th><th>Price</th><th>Sales</th><th>Rating</th><th>Reports</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{rows.map((it) => (
              <tr key={it.id}>
                <td><strong>{it.title}</strong><div className="mk-muted" style={{ fontSize: 12 }}>{[it.typeLabel, it.level, it.subject].filter(Boolean).join(" · ")}</div></td>
                <td>{it.contributor?.name}</td><td>{money(it.price)}</td><td>{it.sales}</td>
                <td><button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => openRatings(it)}><Stars value={it.rating} count={it.ratingCount} size={12} /></button></td>
                <td>{it.openReports ? <Badge tone="danger">{it.openReports} open</Badge> : "—"}</td>
                <td><StatusBadge status={it.status}>{it.statusLabel}</StatusBadge>{it.statusNote && <div className="mk-muted" style={{ fontSize: 11.5 }}>{it.statusNote}</div>}</td>
                <td style={{ minWidth: 200 }}>
                  {it.status !== "removed" ? (
                    <><input className="dc-input" style={{ height: 30, marginBottom: 6 }} placeholder="Reason to remove" aria-label="Reason to remove" value={reason[it.id] || ""} onChange={(e) => setReason({ ...reason, [it.id]: e.target.value })} />
                      <Button size="sm" variant="danger" Icon={Ban} onClick={() => remove(it)}>Remove</Button></>
                  ) : <Button size="sm" Icon={Undo2} onClick={() => restore(it)}>Restore</Button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Reports({ api, notify, onChanged }) {
  const [status, setStatus] = useState("open");
  const [rows, setRows] = useState(null);
  const [note, setNote] = useState({});
  const load = useCallback(() => api.get("/market/desk/reports", { params: { status: status || undefined } }).then((r) => setRows(r.data.reports)).catch((e) => notify(errText(e), "error")), [api, status, notify]);
  useEffect(() => { load(); }, [load]);
  async function resolve(r, action) {
    try { await api.post(`/market/desk/reports/${r.id}/resolve`, { action, note: note[r.id] || "" }); notify("Report closed."); load(); onChanged(); } catch (e) { notify(errText(e), "error"); }
  }
  return (
    <Panel title="Reports from schools" Icon={Flag} desc="Dismiss, warn the contributor (they get your note and should send a correction), or remove the item from sale.">
      <select className="dc-select" style={{ width: 180, marginBottom: 12 }} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="open">Open</option><option value="">All</option><option value="actioned">Actioned</option><option value="dismissed">Dismissed</option>
      </select>
      {!rows ? <StatusCard loading message="Loading…" /> : !rows.length ? <EmptyState Icon={Flag} title="No reports" /> : (
        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
          <table className="dc-table" aria-label="Marketplace reports">
            <thead><tr><th>Date</th><th>Item</th><th>School</th><th>Reason</th><th>Details</th><th>Status</th><th>Decision</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td>{fmtDate(r.at)}</td><td><strong>{r.title}</strong><div className="mk-muted" style={{ fontSize: 12 }}>{r.contributor} · {r.itemStatus}</div></td><td>{r.school}<div className="mk-muted" style={{ fontSize: 12 }}>{r.reporter}</div></td>
                <td>{r.reasonLabel}</td><td style={{ maxWidth: 280 }}>{r.details}</td>
                <td><StatusBadge status={r.status} />{r.resolution && <div className="mk-muted" style={{ fontSize: 11.5 }}>{r.resolution}</div>}</td>
                <td style={{ minWidth: 230 }}>{r.status === "open" ? (
                  <><input className="dc-input" style={{ height: 30, marginBottom: 6 }} placeholder="Note (required)" aria-label="Decision note" value={note[r.id] || ""} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} />
                    <span className="mk-row"><Button size="sm" onClick={() => resolve(r, "dismiss")}>Dismiss</Button><Button size="sm" onClick={() => resolve(r, "warn")}>Warn</Button><Button size="sm" variant="danger" onClick={() => resolve(r, "remove")}>Remove item</Button></span></>
                ) : r.resolvedBy}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Orders({ api, notify }) {
  const askConfirm = useConfirm();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState(null);
  const [input, setInput] = useState({});
  const load = useCallback(() => api.get("/market/desk/orders", { params: { status: status || undefined, q: q || undefined } }).then((r) => setRows(r.data.orders)).catch((e) => notify(errText(e), "error")), [api, status, q, notify]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  async function confirm(o) {
    if (!(await askConfirm(`Record order DCM${o.id} as paid with M-Pesa receipt ${String(input[o.id] || "").toUpperCase()}? Check the receipt on the paybill statement first.`, { confirmLabel: "Record payment" }))) return;
    try { await api.post(`/market/desk/orders/${o.id}/confirm`, { receipt: input[o.id] || "" }); notify("Recorded: the school has the item and the contributor's share is on hold."); load(); } catch (e) { notify(errText(e), "error"); }
  }
  async function refund(o) {
    if (!(await askConfirm(`Refund DCM${o.id}? The school loses the item and the contributor's share is reversed. Send the money back on M-Pesa yourself.`, { confirmLabel: "Refund", danger: true }))) return;
    try { await api.post(`/market/desk/orders/${o.id}/refund`, { reason: input[o.id] || "" }); notify("Refunded."); load(); } catch (e) { notify(errText(e), "error"); }
  }
  return (
    <Panel title="Orders" Icon={Receipt} desc="Sales are recorded automatically from the M-Pesa callback. Record one by hand only after finding the receipt on the paybill statement.">
      <div className="mk-row" style={{ marginBottom: 12 }}>
        <select className="dc-select" style={{ width: 180 }} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="cancelled">Cancelled</option><option value="refunded">Refunded</option>
        </select>
        <span className="dc-input-wrap" style={{ position: "relative", flex: 1, minWidth: 200 }}><Search size={15} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
          <input className="dc-input" style={{ paddingLeft: 34 }} placeholder="Receipt, school, phone, item, order no." aria-label="Search orders" value={q} onChange={(e) => setQ(e.target.value)} /></span>
      </div>
      {!rows ? <StatusCard loading message="Loading…" /> : !rows.length ? <EmptyState Icon={Receipt} title="No orders" /> : (
        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
          <table className="dc-table" aria-label="Marketplace orders (all schools)">
            <thead><tr><th>Order</th><th>Date</th><th>School</th><th>Item</th><th>Amount</th><th>Status</th><th>Receipt</th><th>Phone</th><th>Action</th></tr></thead>
            <tbody>{rows.map((o) => (
              <tr key={o.id}>
                <td>{o.ref}</td><td>{fmtDateTime(o.at)}</td><td>{o.school}<div className="mk-muted" style={{ fontSize: 12 }}>{o.buyer}</div></td><td>{o.title}<div className="mk-muted" style={{ fontSize: 12 }}>{o.contributor}</div></td>
                <td>{money(o.amount)}{o.paidAmount != null && o.paidAmount !== o.amount && <div className="mk-muted" style={{ fontSize: 12 }}>paid {money(o.paidAmount)}</div>}</td>
                <td><StatusBadge status={o.status} />{o.failureReason && o.status !== "paid" && <div className="mk-muted" style={{ fontSize: 11.5 }}>{o.failureReason}</div>}{o.refundReason && <div className="mk-muted" style={{ fontSize: 11.5 }}>{o.refundReason}</div>}{o.confirmedBy && <div className="mk-muted" style={{ fontSize: 11.5 }}>by {o.confirmedBy}</div>}</td>
                <td>{o.receipt || "—"}</td><td>{o.phone}</td>
                <td style={{ minWidth: 210 }}>
                  {(o.status === "failed" || o.status === "cancelled" || o.status === "pending") && (
                    <><input className="dc-input" style={{ height: 30, marginBottom: 6 }} placeholder="M-Pesa receipt, e.g. SKL4ABCD12" aria-label="M-Pesa receipt" value={input[o.id] || ""} onChange={(e) => setInput({ ...input, [o.id]: e.target.value })} />
                      <Button size="sm" onClick={() => confirm(o)} disabled={!input[o.id]}>Record payment</Button></>
                  )}
                  {o.status === "paid" && o.earning !== "paid" && !o.inPayout && (
                    <><input className="dc-input" style={{ height: 30, marginBottom: 6 }} placeholder="Refund reason" aria-label="Refund reason" value={input[o.id] || ""} onChange={(e) => setInput({ ...input, [o.id]: e.target.value })} />
                      <Button size="sm" variant="danger" onClick={() => refund(o)} disabled={!input[o.id]}>Refund</Button></>
                  )}
                  {o.status === "paid" && (o.earning === "paid" || o.inPayout) && <span className="mk-muted" style={{ fontSize: 12 }}>Contributor paid — no refund</span>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
function Payouts({ api, notify }) {
  const askConfirm = useConfirm();
  const [month, setMonth] = useState(lastMonth());
  const [prev, setPrev] = useState(null);
  const [rows, setRows] = useState(null);
  const [rc, setRc] = useState({});
  const [busy, setBusy] = useState("");
  const load = useCallback(() => {
    api.get("/market/desk/payouts/preview", { params: { month } }).then((r) => setPrev(r.data)).catch((e) => notify(errText(e), "error"));
    api.get("/market/desk/payouts", { params: { month } }).then((r) => setRows(r.data.payouts)).catch((e) => notify(errText(e), "error"));
  }, [api, month, notify]);
  useEffect(() => { load(); }, [load]);
  async function run() {
    if (!(await askConfirm(`Create ${prev.pay.length} payout(s) for ${month}, total ${money(prev.total)}? Then send each one on M-Pesa (B2C / bulk) and record the receipt.`, { confirmLabel: "Create payouts" }))) return;
    setBusy("run");
    try { const r = await api.post("/market/desk/payouts/run", { month }); notify(`${r.data.created.length} payout(s) created.`); load(); } catch (e) { notify(errText(e), "error"); } finally { setBusy(""); }
  }
  async function paid(p) { try { await api.post(`/market/desk/payouts/${p.id}/paid`, { receipt: rc[p.id] || "" }); notify("Marked paid. The contributor got a notice."); load(); } catch (e) { notify(errText(e), "error"); } }
  async function cancel(p) {
    if (!(await askConfirm(`Cancel the payout to ${p.name}? Their earnings go back to available and roll into next month.`, { confirmLabel: "Cancel payout", danger: true }))) return;
    try { await api.post(`/market/desk/payouts/${p.id}/cancel`, { note: rc[p.id] || "Cancelled by Finance" }); notify("Cancelled."); load(); } catch (e) { notify(errText(e), "error"); }
  }
  const exp = async (format) => { setBusy(format); try { await downloadFrom(api, `/market/desk/payouts/export?month=${month}&format=${format}`, `payouts-${month}.${format}`); } catch (e) { notify(await blobError(e), "error"); } finally { setBusy(""); } };
  return (
    <>
      <Panel title="Monthly payouts" Icon={Wallet} desc="A payout for a month includes every sale that finished its hold before the 1st of the next month. Balances under the minimum roll over."
        actions={<><input className="dc-input" type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ width: 170 }} />
          <Button size="sm" Icon={FileDown} loading={busy === "pdf"} onClick={() => exp("pdf")}>PDF</Button><Button size="sm" Icon={FileDown} loading={busy === "xlsx"} onClick={() => exp("xlsx")}>Excel</Button></>}>
        {!prev ? <StatusCard loading message="Loading…" /> : (
          <>
            <div className="mk-spread" style={{ marginBottom: 10 }}>
              <span>Ready to pay for <strong>{prev.month}</strong>: <strong>{prev.pay.length}</strong> contributor(s), <strong>{money(prev.total)}</strong> (minimum {money(prev.minPayout)})</span>
              <Button variant="primary" Icon={Play} loading={busy === "run"} disabled={!prev.pay.length} onClick={run}>Create payouts</Button>
            </div>
            {!!prev.pay.length && (
              <div className="dc-table-wrap"><table className="dc-table" aria-label="Payouts ready"><thead><tr><th>Contributor</th><th>Kind</th><th>TSC</th><th>M-Pesa</th><th>Sales</th><th>Amount</th></tr></thead>
                <tbody>{prev.pay.map((p) => <tr key={p.contributorId}><td>{p.name}{p.fullName ? ` (${p.fullName})` : ""}</td><td>{p.kind}</td><td>{p.tscNo}</td><td>{p.phone}</td><td>{p.sales}</td><td><strong>{money(p.amount)}</strong></td></tr>)}</tbody></table></div>
            )}
            {!!prev.carry.length && (
              <details style={{ marginTop: 10 }}><summary className="mk-muted" style={{ cursor: "pointer" }}>{prev.carry.length} balance(s) carried to next month</summary>
                <table className="dc-table" aria-label="Carried balances"><thead><tr><th>Contributor</th><th>Amount</th><th>Why</th></tr></thead>
                  <tbody>{prev.carry.map((p) => <tr key={p.contributorId}><td>{p.name}</td><td>{money(p.amount)}</td><td>{p.reason}</td></tr>)}</tbody></table></details>
            )}
          </>
        )}
      </Panel>
      <Panel title={`Payouts for ${month}`} style={{ marginTop: 14 }}>
        {!rows ? <StatusCard loading message="Loading…" /> : !rows.length ? <EmptyState Icon={Wallet} title="No payouts for this month yet" /> : (
          <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
            <table className="dc-table" aria-label="Contributor payouts"><thead><tr><th>Contributor</th><th>M-Pesa</th><th>Sales</th><th>Amount</th><th>Status</th><th>Receipt</th><th>Action</th></tr></thead>
              <tbody>{rows.map((p) => (
                <tr key={p.id}><td>{p.name}<div className="mk-muted" style={{ fontSize: 12 }}>{p.fullName}</div></td><td>{p.phone}</td><td>{p.sales}</td><td><strong>{money(p.amount)}</strong></td>
                  <td><StatusBadge status={p.status} />{p.note && <div className="mk-muted" style={{ fontSize: 11.5 }}>{p.note}</div>}</td><td>{p.receipt || "—"}{p.paidAt && <div className="mk-muted" style={{ fontSize: 11.5 }}>{fmtDate(p.paidAt)} · {p.paidBy}</div>}</td>
                  <td style={{ minWidth: 220 }}>{p.status === "pending" && (
                    <><input className="dc-input" style={{ height: 30, marginBottom: 6 }} placeholder="M-Pesa receipt" aria-label="Payout receipt" value={rc[p.id] || ""} onChange={(e) => setRc({ ...rc, [p.id]: e.target.value })} />
                      <span className="mk-row"><Button size="sm" variant="primary" disabled={!rc[p.id]} onClick={() => paid(p)}>Mark paid</Button><Button size="sm" variant="ghost" onClick={() => cancel(p)}>Cancel</Button></span></>
                  )}</td></tr>
              ))}</tbody></table>
          </div>
        )}
      </Panel>
    </>
  );
}

function SettingsForm({ api, notify }) {
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get("/market/desk/settings").then((r) => setS(r.data.settings)).catch((e) => notify(errText(e), "error")); }, [api, notify]);
  if (!s) return <Panel><StatusCard loading message="Loading…" /></Panel>;
  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));
  async function save(e) {
    e.preventDefault(); setBusy(true);
    try { setS((await api.put("/market/desk/settings", s)).data.settings); notify("Settings saved. They apply to new sales."); } catch (err) { notify(errText(err), "error"); } finally { setBusy(false); }
  }
  return (
    <Panel title="Marketplace settings" Icon={Settings2} desc="Changes apply to new sales only; past sales keep the split they were made with.">
      <form onSubmit={save} className="dc-form-2">
        <Field label="Doravo commission (%)" hint={`Contributors get ${100 - (Number(s.commissionPct) || 0)}%.`}><input className="dc-input" type="number" min="0" max="90" value={s.commissionPct} onChange={(e) => set("commissionPct", e.target.value)} /></Field>
        <Field label="Hold before a sale is payable (days)" hint="The refund window."><input className="dc-input" type="number" min="0" max="60" value={s.holdDays} onChange={(e) => set("holdDays", e.target.value)} /></Field>
        <Field label="Minimum payout (KSh)"><input className="dc-input" type="number" min="0" value={s.minPayout} onChange={(e) => set("minPayout", e.target.value)} /></Field>
        <Field label="Free sample questions shown before buying"><input className="dc-input" type="number" min="0" max="10" value={s.sampleQuestions} onChange={(e) => set("sampleQuestions", e.target.value)} /></Field>
        <Field label="Lowest price (KSh)"><input className="dc-input" type="number" min="10" value={s.minPrice} onChange={(e) => set("minPrice", e.target.value)} /></Field>
        <Field label="Highest price (KSh)"><input className="dc-input" type="number" min="10" value={s.maxPrice} onChange={(e) => set("maxPrice", e.target.value)} /></Field>
        <div className="is-full"><Button variant="primary" type="submit" loading={busy}>Save settings</Button></div>
      </form>
    </Panel>
  );
}

function Audit({ api }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { api.get("/market/desk/audit").then((r) => setRows(r.data.audit)).catch(() => setRows([])); }, [api]);
  return (
    <Panel title="Audit log" Icon={History} desc="The last 300 marketplace actions.">
      {!rows ? <StatusCard loading message="Loading…" /> : !rows.length ? <EmptyState Icon={History} title="Nothing yet" /> : (
        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
          <table className="dc-table" aria-label="Marketplace audit log"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>On</th><th>Detail</th></tr></thead>
            <tbody>{rows.map((a) => <tr key={a.id}><td>{fmtDateTime(a.at)}</td><td>{a.actor}</td><td>{a.action}</td><td>{a.entity} {a.entityId || ""}</td><td style={{ maxWidth: 360, wordBreak: "break-word" }}>{typeof a.detail === "string" ? a.detail : JSON.stringify(a.detail)}</td></tr>)}</tbody></table>
        </div>
      )}
    </Panel>
  );
}
