import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Search, ShoppingBag, Library, Receipt, Inbox, Smartphone, CheckCircle2, AlertTriangle, FileDown, MonitorCheck, Database,
  Flag, Star, BookOpen, Send, ChevronLeft, ChevronRight, RefreshCw,
} from "lucide-react";
import { Panel, Button, Tabs, EmptyState, Toast, PageOverlay, Badge, StatusCard } from "../dashboard/DashboardKit";
import { MarketStyles, Field, StatusBadge, Stars, StarPicker, Verified } from "./marketShared";
import { money, fmtDate, fmtDateTime, errText, blobError, downloadFrom, imgUrl, durationText, useMarketMeta } from "./marketUtil";

/* =========================================================================
   Marketplace shop (update 33) — schools browse papers made by verified teachers,
   buy with M-Pesa (Doravo's paybill, STK push to the phone entered), then download
   the paper and marking scheme with the school letterhead, or put it straight into
   E-Assessments / the LMS question bank. Teachers browse, use what the school owns,
   and ask the office to buy.
========================================================================= */

export default function MarketShop({ api, canBuy, isTeacher }) {
  const { meta, error: metaError } = useMarketMeta(api);
  const [tab, setTab] = useState("browse");
  const [toast, setToast] = useState(null);
  const [detail, setDetail] = useState(null);   // item id
  const [libOpen, setLibOpen] = useState(null); // licence id
  const notify = (msg, type = "success") => { setToast({ msg, type, id: Date.now() }); setTimeout(() => setToast(null), 4500); };

  if (metaError) return <StatusCard error title="Marketplace unavailable" message={metaError} />;
  if (libOpen) return <><MarketStyles /><LibraryItem api={api} licenceId={libOpen} canBuy={canBuy} isTeacher={isTeacher} meta={meta} notify={notify} onClose={() => setLibOpen(null)} /><Toast toast={toast} /></>;
  if (detail) return <><MarketStyles /><ItemDetail api={api} id={detail} meta={meta} canBuy={canBuy} isTeacher={isTeacher} notify={notify} onClose={() => setDetail(null)} onOpenLibrary={(lid) => { setDetail(null); setLibOpen(lid); }} /><Toast toast={toast} /></>;

  const tabs = [
    { key: "browse", label: "Browse", Icon: ShoppingBag },
    { key: "library", label: "Our library", Icon: Library },
    ...(canBuy ? [{ key: "orders", label: "Orders", Icon: Receipt }, { key: "requests", label: "Teacher requests", Icon: Inbox }] : []),
  ];
  return (
    <>
      <MarketStyles />
      {meta && !meta.mpesaReady && canBuy && <div className="mk-note" data-tone="warn">M-Pesa payments for the marketplace are being set up by Doravo. You can browse and preview; buying opens shortly.</div>}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div style={{ marginTop: 14 }}>
        {tab === "browse" && <Browse api={api} meta={meta} onOpen={setDetail} />}
        {tab === "library" && <LibraryList api={api} onOpen={setLibOpen} onBrowse={() => setTab("browse")} />}
        {tab === "orders" && <Orders api={api} onOpen={setDetail} />}
        {tab === "requests" && <Requests api={api} onOpen={setDetail} notify={notify} />}
      </div>
      <Toast toast={toast} />
    </>
  );
}

function ItemCardView({ it, onOpen }) {
  return (
    <button type="button" className="mk-card" onClick={() => onOpen(it.id)}>
      <span className="mk-row"><Badge tone="primary">{it.typeLabel}</Badge>{it.owned && <Badge tone="success">Owned</Badge>}</span>
      <span className="mk-card-title">{it.title}</span>
      <span className="mk-card-meta">
        <span>{it.level}</span><span>{it.subject}</span>{it.term ? <span>Term {it.term}</span> : null}<span>{it.categoryLabel}</span>
      </span>
      <span className="mk-card-meta"><span>{it.questionCount} questions</span><span>{it.totalMarks} marks</span>{it.durationMin ? <span>{durationText(it.durationMin)}</span> : null}</span>
      <Stars value={it.rating} count={it.ratingCount} size={13} />
      <span className="mk-card-foot">
        <span className="mk-muted" style={{ fontSize: 12.5 }}>{it.contributor?.name}{it.sales ? ` · ${it.sales} school${it.sales > 1 ? "s" : ""}` : ""}</span>
        <span className="mk-price">{money(it.price)}</span>
      </span>
    </button>
  );
}

function Browse({ api, meta, onOpen }) {
  const [f, setF] = useState({ q: "", type: "", curriculum: "", level: "", subject: "", sort: "newest", page: 1 });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [qText, setQText] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v, page: k === "page" ? v : 1 }));
  useEffect(() => { const t = setTimeout(() => setF((p) => (p.q === qText ? p : { ...p, q: qText, page: 1 })), 350); return () => clearTimeout(t); }, [qText]);
  useEffect(() => {
    let live = true;
    const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== "" && v != null));
    api.get("/market/shop/items", { params }).then((r) => { if (live) { setData(r.data); setError(""); } }).catch((e) => { if (live) setError(errText(e)); });
    return () => { live = false; };
  }, [api, f]);
  const levels = f.curriculum ? (meta?.curricula?.[f.curriculum]?.levels || []) : (data?.levels || []);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <Panel title="Browse the marketplace" Icon={ShoppingBag} desc="Every item is written by a verified Kenyan teacher and checked by Doravo before it goes on sale. Read the free sample questions before you buy.">
      <div className="mk-filters">
        <label className="dc-field"><span className="dc-input-wrap" style={{ position: "relative" }}>
          <Search size={15} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
          <input className="dc-input" style={{ paddingLeft: 34 }} placeholder="Search title, subject, teacher" aria-label="Search the marketplace" value={qText} onChange={(e) => setQText(e.target.value)} />
        </span></label>
        <select className="dc-select" aria-label="Type" value={f.type} onChange={(e) => set("type", e.target.value)}>
          <option value="">All types</option>{Object.entries(meta?.types || {}).map(([k, v]) => <option key={k} value={k}>{v.plural}</option>)}
        </select>
        <select className="dc-select" aria-label="Curriculum" value={f.curriculum} onChange={(e) => setF((p) => ({ ...p, curriculum: e.target.value, level: "", page: 1 }))}>
          <option value="">All curricula</option>{Object.entries(meta?.curricula || {}).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select className="dc-select" aria-label="Class / level" value={f.level} onChange={(e) => set("level", e.target.value)}>
          <option value="">All classes</option>{levels.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <select className="dc-select" aria-label="Subject" value={f.subject} onChange={(e) => set("subject", e.target.value)}>
          <option value="">All subjects</option>{(data?.subjects || []).map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select className="dc-select" aria-label="Sort" value={f.sort} onChange={(e) => set("sort", e.target.value)}>
          <option value="newest">Newest</option><option value="popular">Most bought</option><option value="rating">Best rated</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
        </select>
      </div>
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {!data ? <StatusCard loading message="Loading…" /> : !data.items.length ? (
        <EmptyState Icon={ShoppingBag} title="Nothing matches yet" hint="Try fewer filters. New papers are added every week as teachers submit them." />
      ) : (
        <>
          <div className="mk-grid">{data.items.map((it) => <ItemCardView key={it.id} it={it} onOpen={onOpen} />)}</div>
          {pages > 1 && (
            <div className="mk-row" style={{ justifyContent: "center", marginTop: 14 }}>
              <Button size="sm" Icon={ChevronLeft} disabled={f.page <= 1} onClick={() => set("page", f.page - 1)}>Previous</Button>
              <span className="mk-muted" style={{ fontSize: 13 }}>Page {f.page} of {pages} · {data.total} items</span>
              <Button size="sm" Icon={ChevronRight} disabled={f.page >= pages} onClick={() => set("page", f.page + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

function QuestionView({ q, n, withAnswers }) {
  return (
    <div className="mk-q">
      <div className="mk-q-head"><span>{q.section ? `${q.section} · ` : ""}Question {n}</span><span className="mk-muted">({q.marks} mark{q.marks > 1 ? "s" : ""})</span></div>
      <div className="mk-q-text">{q.text}</div>
      {q.type === "mcq" && (
        <ul className="mk-opts">{(q.options || []).map((o) => <li key={o.label} className={withAnswers && q.answer === o.label ? "mk-opt-ok" : ""}>{o.label}. {o.text}{withAnswers && q.answer === o.label ? "  ✓" : ""}</li>)}</ul>
      )}
      {!!(q.images || []).length && <div className="mk-imgs">{q.images.map((im) => <img key={im} src={imgUrl(im)} alt="Diagram" />)}</div>}
      {withAnswers && q.guide && <div className="mk-note" style={{ marginTop: 8, marginBottom: 0 }}><strong>Marking guide:</strong> <span style={{ whiteSpace: "pre-wrap" }}>{q.guide}</span></div>}
    </div>
  );
}

function ItemDetail({ api, id, meta, canBuy, isTeacher, notify, onClose, onOpenLibrary }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api.get(`/market/shop/items/${id}`).then((r) => { setD(r.data); setError(""); }).catch((e) => setError(errText(e))), [api, id]);
  useEffect(() => { load(); }, [load]);
  if (error) return <PageOverlay title="Marketplace item" onClose={onClose}><EmptyState Icon={AlertTriangle} title="Not available" hint={error} /></PageOverlay>;
  if (!d) return <PageOverlay title="Marketplace item" onClose={onClose}><StatusCard loading message="Loading…" /></PageOverlay>;
  const it = d.item, p = d.preview;
  return (
    <PageOverlay title={it.title} Icon={BookOpen} onClose={onClose} backLabel="Back to marketplace"
      desc={[it.typeLabel, it.curriculumLabel, it.level, it.subject, it.term ? `Term ${it.term}` : "", it.year].filter(Boolean).join(" · ")}>
      <div className="mk-two">
        <div>
          <p style={{ whiteSpace: "pre-wrap", marginTop: 0, lineHeight: 1.6 }}>{it.description}</p>
          <dl className="mk-kv">
            <dt>Kind</dt><dd>{it.categoryLabel}</dd>
            <dt>Questions</dt><dd>{p.questionCount} ({Object.entries(p.types || {}).map(([k, v]) => `${v} ${(meta?.questionTypes?.[k] || k).toLowerCase()}`).join(", ")})</dd>
            <dt>Total marks</dt><dd>{p.totalMarks}</dd>
            {it.durationMin ? <><dt>Time</dt><dd>{durationText(it.durationMin)}</dd></> : null}
            {p.sections?.length ? <><dt>Sections</dt><dd>{p.sections.join(", ")}</dd></> : null}
            <dt>Includes</dt><dd>Question paper and full marking scheme (PDF and Word), ready for E-Assessments and the question bank</dd>
          </dl>
          <h3 style={{ margin: "20px 0 8px", fontSize: 15 }}>Free sample ({p.sample.length} of {p.questionCount} questions, no answers)</h3>
          {p.instructions && <div className="mk-note"><strong>Instructions:</strong> {p.instructions}</div>}
          {p.sample.map((q, i) => <QuestionView key={i} q={q} n={i + 1} />)}
          {p.hiddenCount > 0 && <div className="mk-note">+ {p.hiddenCount} more question{p.hiddenCount > 1 ? "s" : ""} and the marking scheme after buying.</div>}
          <h3 style={{ margin: "20px 0 8px", fontSize: 15 }}>Ratings from schools</h3>
          <Stars value={it.rating} count={it.ratingCount} />
          {d.ratings.map((r) => (
            <div className="dc-list-row" key={r.id}><div style={{ flex: 1 }}><Stars value={r.stars} size={12} /> <span className="mk-muted" style={{ fontSize: 12 }}>{r.school} · {fmtDate(r.at)}</span>{r.comment && <div style={{ marginTop: 4 }}>{r.comment}</div>}</div></div>
          ))}
        </div>
        <div>
          <Panel>
            <div className="mk-big">{money(it.price)}</div>
            <div className="mk-muted" style={{ fontSize: 12.5, marginBottom: 12 }}>One payment. Your whole school keeps it, including free corrections.</div>
            {d.owned ? (
              <>
                <div className="mk-note" data-tone="ok"><CheckCircle2 size={14} style={{ verticalAlign: -2 }} /> Your school owns this.</div>
                <Button variant="primary" Icon={Library} onClick={() => onOpenLibrary(d.licenceId)}>Open in our library</Button>
              </>
            ) : canBuy ? <BuyBox api={api} item={it} pendingOrder={d.pendingOrder} mpesaReady={meta?.mpesaReady} notify={notify} onPaid={(lid) => onOpenLibrary(lid)} />
              : isTeacher ? <RequestBox api={api} item={it} notify={notify} /> : null}
          </Panel>
          <Panel title="The teacher" style={{ marginTop: 14 }}>
            <strong>{it.contributor?.name}</strong>
            {it.contributor?.verified && <div><Verified /></div>}
            <div className="mk-muted" style={{ fontSize: 12.5, margin: "4px 0" }}>{it.contributor?.experienceYears ? `${it.contributor.experienceYears} years teaching · ` : ""}{it.contributor?.items} item(s) on sale</div>
            {it.contributor?.bio && <p style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{it.contributor.bio}</p>}
          </Panel>
        </div>
      </div>
    </PageOverlay>
  );
}

function RequestBox({ api, item, notify }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  async function send() {
    setBusy(true);
    try { await api.post(`/market/shop/items/${item.id}/request`, { note }); setSent(true); notify("Sent to the school office."); } catch (e) { notify(errText(e), "error"); } finally { setBusy(false); }
  }
  if (sent) return <div className="mk-note" data-tone="ok">Your request is with the school office. Once they buy it, it appears in “Our library”.</div>;
  return (
    <>
      <div className="mk-note">The school office buys marketplace items. Ask them to buy this one for you.</div>
      <Field label="Note to the office (optional)"><textarea className="dc-input dc-textarea" style={{ minHeight: 70 }} value={note} maxLength={500} placeholder="e.g. For the Grade 9 end-term, 3 streams" onChange={(e) => setNote(e.target.value)} /></Field>
      <Button variant="primary" Icon={Send} loading={busy} onClick={send}>Ask the office to buy</Button>
    </>
  );
}

/* Buy with M-Pesa: STK push to the phone entered, then wait for Safaricom's answer (the server records the sale only
   from the M-Pesa callback). The page checks every few seconds for up to 3 minutes. */
function BuyBox({ api, item, pendingOrder, mpesaReady, notify, onPaid }) {
  const [phone, setPhone] = useState(() => localStorage.getItem("mkt_phone") || "");
  const [order, setOrder] = useState(pendingOrder ? { orderId: pendingOrder.id, status: "pending" } : null);
  const [state, setState] = useState(pendingOrder ? "waiting" : "idle");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const started = useRef(Date.now());
  const cb = useRef({ notify, onPaid });
  useEffect(() => { cb.current = { notify, onPaid }; });
  useEffect(() => {
    if (state !== "waiting" || !order) return undefined;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      try {
        const r = await api.get(`/market/shop/orders/${order.orderId}`);
        if (r.data.status === "paid") { setState("paid"); cb.current.notify("Payment received. The paper is in your library."); setTimeout(() => cb.current.onPaid(r.data.licenceId), 1200); return; }
        if (["failed", "cancelled"].includes(r.data.status)) { setState("failed"); setMsg(r.data.failureReason || (r.data.status === "cancelled" ? "The payment was cancelled on the phone." : "The payment did not go through.")); return; }
      } catch { /* keep waiting */ }
      if (Date.now() - started.current > 180000) { setState("slow"); return; }
      setTimeout(tick, 4000);
    };
    const t = setTimeout(tick, 3000);
    return () => { stop = true; clearTimeout(t); };
  }, [state, order, api]);

  async function buy() {
    setBusy(true); setMsg("");
    try {
      const r = await api.post(`/market/shop/items/${item.id}/buy`, { phone });
      localStorage.setItem("mkt_phone", phone);
      setOrder(r.data); started.current = Date.now(); setState("waiting"); setMsg(r.data.message || "");
    } catch (e) { setMsg(errText(e)); setState("idle"); } finally { setBusy(false); }
  }
  if (state === "paid") return <div className="mk-note" data-tone="ok"><CheckCircle2 size={14} style={{ verticalAlign: -2 }} /> Paid. Opening your library…</div>;
  if (state === "waiting") return (
    <div className="mk-note">
      <strong><Smartphone size={14} style={{ verticalAlign: -2 }} /> Check the phone</strong>
      <p style={{ margin: "6px 0" }}>An M-Pesa request for {money(item.price)} to <strong>Doravo</strong> was sent{phone ? ` to ${phone}` : ""}. Enter the M-Pesa PIN to pay. This page updates by itself.</p>
      <span className="mk-muted" style={{ fontSize: 12 }}>Order DCM{order?.orderId}</span>
    </div>
  );
  return (
    <>
      {state === "failed" && <div className="mk-note" data-tone="bad">{msg} You can try again.</div>}
      {state === "slow" && <div className="mk-note" data-tone="warn">No answer from M-Pesa yet. If money left the phone, the item appears in your library as soon as M-Pesa confirms (keep the M-Pesa message). Otherwise try again.
        <div style={{ marginTop: 6 }}><Button size="sm" Icon={RefreshCw} onClick={() => { started.current = Date.now(); setState("waiting"); }}>Check again</Button></div></div>}
      {state === "idle" && msg && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{msg}</span></div>}
      <Field label="M-Pesa phone number" hint="The phone gets a request to pay Doravo. Enter the PIN to finish.">
        <input className="dc-input" value={phone} inputMode="tel" placeholder="0712 345 678" onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <Button variant="primary" Icon={Smartphone} loading={busy} disabled={!mpesaReady || !phone.trim()} onClick={buy}>Pay {money(item.price)} with M-Pesa</Button>
    </>
  );
}

function LibraryList({ api, onOpen, onBrowse }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api.get("/market/shop/library").then((r) => setRows(r.data.items)).catch((e) => setError(errText(e))); }, [api]);
  if (error) return <Panel><EmptyState Icon={AlertTriangle} title="Could not load" hint={error} /></Panel>;
  if (!rows) return <Panel><StatusCard loading message="Loading…" /></Panel>;
  return (
    <Panel title="Our library" Icon={Library} desc="Everything your school has bought. Every teacher at the school can download it and put it into E-Assessments or the question bank.">
      {!rows.length ? <EmptyState Icon={Library} title="Nothing bought yet" hint="Items your school buys appear here."><Button onClick={onBrowse}>Browse the marketplace</Button></EmptyState> : (
        <div className="mk-grid">
          {rows.map((x) => (
            <button type="button" className="mk-card" key={x.licenceId} onClick={() => onOpen(x.licenceId)}>
              <span className="mk-row"><Badge tone="primary">{x.item.typeLabel}</Badge>{x.updated && <Badge tone="info">Updated version</Badge>}</span>
              <span className="mk-card-title">{x.item.title}</span>
              <span className="mk-card-meta"><span>{x.item.level}</span><span>{x.item.subject}</span><span>{x.item.questionCount} questions</span></span>
              <span className="mk-card-foot"><span className="mk-muted" style={{ fontSize: 12.5 }}>Bought {fmtDate(x.boughtAt)} · used {x.deliveries}×</span><span className="mk-muted" style={{ fontSize: 12 }}>{x.code}</span></span>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}

function LibraryItem({ api, licenceId, meta, notify, onClose }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [classes, setClasses] = useState([]);
  const [deliver, setDeliver] = useState({ classId: "", title: "" });
  const [rate, setRate] = useState({ stars: 0, comment: "" });
  const [rep, setRep] = useState({ reason: "", details: "" });
  const [showAnswers, setShowAnswers] = useState(false);
  const load = useCallback(() => api.get(`/market/shop/library/${licenceId}`).then((r) => { setD(r.data); setError(""); }).catch((e) => setError(errText(e))), [api, licenceId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get("/e-assessments/classes").then((r) => setClasses(Array.isArray(r.data) ? r.data : (r.data?.classes || []))).catch(() => setClasses([])); }, [api]);

  if (error) return <PageOverlay title="Library" onClose={onClose}><EmptyState Icon={AlertTriangle} title="Not available" hint={error} /></PageOverlay>;
  if (!d) return <PageOverlay title="Library" onClose={onClose}><StatusCard loading message="Loading…" /></PageOverlay>;
  const m = d.meta;
  const dl = async (scheme, format) => {
    const k = `${scheme ? "s" : "p"}${format}`; setBusy(k);
    try { await downloadFrom(api, `/market/shop/library/${licenceId}/paper?format=${format}${scheme ? "&scheme=1" : ""}`, `${m.title}.${format}`); } catch (e) { notify(await blobError(e), "error"); } finally { setBusy(""); }
  };
  async function send(target) {
    setBusy(target);
    try {
      const r = await api.post(`/market/shop/library/${licenceId}/deliver`, { target, classId: deliver.classId, title: deliver.title || m.title });
      notify(target === "e-assessment"
        ? `Added to E-Assessments for ${r.data.className} (${r.data.questions} questions, pending). Open E-Assessments to set the date and start it.`
        : `${r.data.created} question(s) added to the school question bank${r.data.failed?.length ? `; ${r.data.failed.length} could not be added` : ""}.`);
      load();
    } catch (e) { notify(errText(e), "error"); } finally { setBusy(""); }
  }
  async function sendRating() {
    setBusy("rate");
    try { await api.post(`/market/shop/items/${d.licence.itemId}/rate`, rate); notify("Thank you. Your rating helps other schools."); } catch (e) { notify(errText(e), "error"); } finally { setBusy(""); }
  }
  async function sendReport() {
    setBusy("report");
    try { await api.post(`/market/shop/items/${d.licence.itemId}/report`, rep); setRep({ reason: "", details: "" }); notify("Reported. Doravo will look into it and may correct or remove the item."); } catch (e) { notify(errText(e), "error"); } finally { setBusy(""); }
  }
  return (
    <PageOverlay title={m.title} Icon={Library} onClose={onClose} backLabel="Back to library"
      desc={`${[m.level, m.subject, `${d.content.questions.length} questions`, `${d.totalMarks} marks`].filter(Boolean).join(" · ")} · Licence ${d.licence.code}`}>
      <div className="mk-two">
        <div>
          <div className="mk-spread" style={{ marginBottom: 10 }}>
            <strong>The paper</strong>
            <label className="mk-row" style={{ fontSize: 13 }}><input type="checkbox" checked={showAnswers} onChange={(e) => setShowAnswers(e.target.checked)} /> Show answers and marking guide</label>
          </div>
          {d.content.instructions && <div className="mk-note"><strong>Instructions:</strong> {d.content.instructions}</div>}
          {d.content.questions.map((q, i) => <QuestionView key={i} q={q} n={i + 1} withAnswers={showAnswers} />)}
        </div>
        <div>
          <Panel title="Download" Icon={FileDown} desc="With your school's letterhead and the licence line.">
            <div className="mk-row" style={{ marginBottom: 8 }}>
              <Button size="sm" Icon={FileDown} loading={busy === "ppdf"} onClick={() => dl(false, "pdf")}>Paper (PDF)</Button>
              <Button size="sm" Icon={FileDown} loading={busy === "pdocx"} onClick={() => dl(false, "docx")}>Paper (Word)</Button>
            </div>
            <div className="mk-row">
              <Button size="sm" Icon={FileDown} loading={busy === "spdf"} onClick={() => dl(true, "pdf")}>Marking scheme (PDF)</Button>
              <Button size="sm" Icon={FileDown} loading={busy === "sdocx"} onClick={() => dl(true, "docx")}>Marking scheme (Word)</Button>
            </div>
          </Panel>
          <Panel title="Use it in Doravo" Icon={MonitorCheck} style={{ marginTop: 14 }}>
            <Field label="Class that sits it (E-Assessments)">
              <select className="dc-select" value={deliver.classId} onChange={(e) => setDeliver({ ...deliver, classId: e.target.value })}>
                <option value="">Choose a class…</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Title in E-Assessments"><input className="dc-input" value={deliver.title} placeholder={m.title} maxLength={200} onChange={(e) => setDeliver({ ...deliver, title: e.target.value })} /></Field>
            <div className="mk-row" style={{ marginTop: 6 }}>
              <Button variant="primary" Icon={MonitorCheck} loading={busy === "e-assessment"} disabled={!deliver.classId} onClick={() => send("e-assessment")}>Put into E-Assessments</Button>
              <Button Icon={Database} loading={busy === "question-bank"} onClick={() => send("question-bank")}>Add to question bank</Button>
            </div>
            <p className="mk-muted" style={{ fontSize: 12.5, marginBottom: 0 }}>E-Assessments: a new paper, pending and inactive, with every question, answer and marking guide — set the date and start it like any other. Question bank (LMS): school-wide questions for quizzes.</p>
            {!!d.deliveries?.length && (
              <div style={{ marginTop: 10 }}>
                <strong style={{ fontSize: 13 }}>Used</strong>
                {d.deliveries.map((x) => <div className="dc-list-row" key={x.id} style={{ fontSize: 12.5 }}><span style={{ flex: 1 }}>{x.target === "e-assessment" ? "E-Assessments" : "Question bank"}{x.by ? ` by ${x.by}` : ""}</span><span className="mk-muted">{fmtDateTime(x.at)}</span></div>)}
              </div>
            )}
          </Panel>
          <Panel title="Rate it" Icon={Star} style={{ marginTop: 14 }}>
            <StarPicker value={rate.stars} onChange={(stars) => setRate({ ...rate, stars })} />
            <Field label="Comment (optional)"><textarea className="dc-input dc-textarea" style={{ minHeight: 64 }} maxLength={1000} value={rate.comment} onChange={(e) => setRate({ ...rate, comment: e.target.value })} /></Field>
            <Button size="sm" loading={busy === "rate"} disabled={!rate.stars} onClick={sendRating}>Save rating</Button>
          </Panel>
          <Panel title="Report a problem" Icon={Flag} style={{ marginTop: 14 }} desc="Wrong answers, copied work or not as described — Doravo checks every report.">
            <Field label="What is wrong?">
              <select className="dc-select" value={rep.reason} onChange={(e) => setRep({ ...rep, reason: e.target.value })}>
                <option value="">Choose…</option>{Object.entries(meta?.reportReasons || {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Details" hint="Which question, and what should it be?"><textarea className="dc-input dc-textarea" style={{ minHeight: 64 }} maxLength={2000} value={rep.details} onChange={(e) => setRep({ ...rep, details: e.target.value })} /></Field>
            <Button size="sm" variant="danger" Icon={Flag} loading={busy === "report"} disabled={!rep.reason} onClick={sendReport}>Send report</Button>
          </Panel>
        </div>
      </div>
    </PageOverlay>
  );
}

function Orders({ api, onOpen }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api.get("/market/shop/orders").then((r) => setRows(r.data.orders)).catch((e) => setError(errText(e))), [api]);
  useEffect(() => { load(); }, [load]);
  return (
    <Panel title="Orders" Icon={Receipt} desc="Every marketplace payment from your school. Paid orders are in “Our library”." actions={<Button size="sm" Icon={RefreshCw} onClick={load}>Refresh</Button>}>
      {error ? <EmptyState Icon={AlertTriangle} title="Could not load" hint={error} /> : !rows ? <StatusCard loading message="Loading…" /> : !rows.length ? <EmptyState Icon={Receipt} title="No orders yet" /> : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label="Marketplace orders">
            <thead><tr><th>Order</th><th>Date</th><th>Item</th><th>Amount</th><th>Status</th><th>M-Pesa receipt</th><th>Phone</th><th>By</th></tr></thead>
            <tbody>{rows.map((o) => (
              <tr key={o.id}><td>DCM{o.id}</td><td>{fmtDateTime(o.at)}</td><td><button type="button" className="dc-link" style={{ background: "none", border: 0, padding: 0, color: "var(--primary)", cursor: "pointer" }} onClick={() => onOpen(o.itemId)}>{o.title}</button></td>
                <td>{money(o.amount)}</td><td><StatusBadge status={o.status} />{o.failureReason && o.status !== "paid" && <div className="mk-muted" style={{ fontSize: 11.5 }}>{o.failureReason}</div>}</td><td>{o.receipt || "—"}</td><td>{o.phone}</td><td>{o.buyer}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Requests({ api, onOpen, notify }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api.get("/market/shop/requests").then((r) => setRows(r.data.requests)).catch((e) => setError(errText(e))), [api]);
  useEffect(() => { load(); }, [load]);
  async function close(id) { try { await api.post(`/market/shop/requests/${id}/close`); load(); } catch (e) { notify(errText(e), "error"); } }
  return (
    <Panel title="Teacher requests" Icon={Inbox} desc="Teachers ask the office to buy items they need.">
      {error ? <EmptyState Icon={AlertTriangle} title="Could not load" hint={error} /> : !rows ? <StatusCard loading message="Loading…" /> : !rows.length ? <EmptyState Icon={Inbox} title="No requests" /> : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label="Teacher purchase requests">
            <thead><tr><th>Date</th><th>Teacher</th><th>Item</th><th>Price</th><th>Note</th><th>Status</th><th /></tr></thead>
            <tbody>{rows.map((q) => (
              <tr key={q.id}><td>{fmtDate(q.at)}</td><td>{q.teacher}</td><td>{q.title}</td><td>{money(q.price)}</td><td>{q.note || "—"}</td><td><StatusBadge status={q.status} /></td>
                <td style={{ whiteSpace: "nowrap" }}>{q.onSale && q.status === "open" && <Button size="sm" onClick={() => onOpen(q.itemId)}>View / buy</Button>}{" "}{q.status === "open" && <Button size="sm" variant="ghost" onClick={() => close(q.id)}>Close</Button>}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

