import React, { useEffect, useMemo, useState } from "react";
import API from "../api";
import { useTheme } from "../context/ThemeContext";
import {
  Wallet, Mail, MessageCircle, Copy, Download, LayoutGrid, Send, FileText, Receipt, CalendarRange, History,
  ArrowLeft, CheckCircle2, AlertTriangle, Coins, Lock, ShoppingCart, Users, Search, UserMinus,
} from "lucide-react";
import {
  Screen, PageHeader, Panel, Button, Badge, EmptyState, Skeleton, Tabs, ThemeToggle, MetricStrip,
} from "../components/dashboard/DashboardKit";

/* =========================================================================
   INSTITUTION EXAMINATION WALLET

   Institution-admin-facing (protect + requirePage("Wallet") on the
   backend — see routes/wallet.js). Everything here operates on the
   logged-in admin's OWN tenant only; there's no institution picker
   like FinanceDashboard.jsx has, because an institution admin only
   ever has one institution.

   "Request Credits via Email/WhatsApp" never calls a backend action
   that sends anything — GET /api/wallet/credit-request just returns a
   prefilled mailto:/wa.me URL (built in
   utils/creditRequestMessage.service.js) that this page opens in the
   browser via window.location.href — no request is ever recorded
   anywhere, per spec (institutions request credits exclusively by
   email/WhatsApp, no internal request queue).
========================================================================= */

const TABS = ["Overview", "Request Credits", "Invoices", "Receipts", "Examinations", "Ledger"];

const fmtMoney = (currency, n) =>
  `${currency || ""} ${Number(n || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim();
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const statusTone = (st) => (st === "paid" ? "success" : st === "void" ? "danger" : "warning");
const TAB_ICONS = { Overview: LayoutGrid, "Request Credits": Send, Invoices: FileText, Receipts: Receipt, Examinations: CalendarRange, Ledger: History };
export default function InstitutionWallet() {
  const { theme, toggleTheme } = useTheme();

  const [tab, setTab] = useState("Overview");
  const [overview, setOverview] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [exams, setExams] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [downloadingKey, setDownloadingKey] = useState(null);
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(true);

  // request-credits form
  const [requestedQuantity, setRequestedQuantity] = useState("");
  const [requestInfo, setRequestInfo] = useState(null);
  const [requestLoading, setRequestLoading] = useState(false);

  // allocation panel
  const [allocatingExam, setAllocatingExam] = useState(null); // { id, name, cohort_year }
  const [eligibleStudents, setEligibleStudents] = useState([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState(new Set());
  const [studentSearch, setStudentSearch] = useState("");
  const [allocConfirming, setAllocConfirming] = useState(false);
  const [allocBusy, setAllocBusy] = useState(false);
  const [availableCredits, setAvailableCredits] = useState(0);

  // Gap fix: manage (remove) already-allocated students on the same
  // exam, right next to the "allocate more" list — previously
  // removeStudentAllocation existed on the backend with nothing in the
  // UI able to call it.
  const [allocatedStudents, setAllocatedStudents] = useState([]);
  const [removeConfirmId, setRemoveConfirmId] = useState(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  const loadOverview = async () => {
    try {
      const res = await API.get("/wallet");
      setOverview(res.data);
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to load wallet" });
    }
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      await loadOverview();
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        if (tab === "Ledger") {
          const res = await API.get("/wallet/ledger");
          setLedger(res.data?.ledger || []);
        } else if (tab === "Invoices") {
          const res = await API.get("/wallet/invoices");
          setInvoices(res.data?.invoices || []);
        } else if (tab === "Receipts") {
          const res = await API.get("/wallet/receipts");
          setReceipts(res.data?.receipts || []);
        } else if (tab === "Examinations") {
          const res = await API.get("/wallet/exams");
          setExams(res.data?.examinations || []);
        }
      } catch (err) {
        setMessage({ tone: "error", text: err.response?.data?.message || "Failed to load data" });
      }
    })();
  }, [tab]);

  // The backend renders the PDF; we read its filename from Content-Disposition
  // (exposed via CORS) and trigger the browser download ourselves.
  const downloadPdf = async (key, path, fallbackName) => {
    setDownloadingKey(key);
    setMessage(null);
    try {
      const res = await API.get(path, { responseType: "blob" });
      const match = /filename="?([^";]+)"?/i.exec(res.headers?.["content-disposition"] || "");
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = match ? match[1] : fallbackName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch {
      setMessage({ tone: "error", text: "Could not download the document. Please try again." });
    } finally {
      setDownloadingKey(null);
    }
  };

  const loadRequestInfo = async () => {
    setRequestLoading(true);
    setMessage(null);
    try {
      const qty = requestedQuantity ? `?requestedQuantity=${encodeURIComponent(requestedQuantity)}` : "";
      const res = await API.get(`/wallet/credit-request${qty}`);
      setRequestInfo(res.data);
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to prepare credit request" });
    } finally {
      setRequestLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "Request Credits") loadRequestInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const openAllocation = async (exam) => {
    setAllocatingExam(exam);
    setSelectedStudentIds(new Set());
    setAllocConfirming(false);
    setStudentSearch("");
    setMessage(null);
    setRemoveConfirmId(null);
    try {
      const [eligibleRes, allocatedRes] = await Promise.all([
        API.get(`/wallet/exams/${exam.id}/eligible-students`),
        API.get(`/wallet/exams/${exam.id}/allocated-students`),
      ]);
      setEligibleStudents(eligibleRes.data?.students || []);
      setAvailableCredits(eligibleRes.data?.availableCredits || 0);
      setAllocatedStudents(allocatedRes.data?.students || []);
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to load student lists" });
    }
  };

  const refreshAllocationLists = async () => {
    if (!allocatingExam) return;
    try {
      const [eligibleRes, allocatedRes] = await Promise.all([
        API.get(`/wallet/exams/${allocatingExam.id}/eligible-students${studentSearch ? `?search=${encodeURIComponent(studentSearch)}` : ""}`),
        API.get(`/wallet/exams/${allocatingExam.id}/allocated-students`),
      ]);
      setEligibleStudents(eligibleRes.data?.students || []);
      setAvailableCredits(eligibleRes.data?.availableCredits || 0);
      setAllocatedStudents(allocatedRes.data?.students || []);
    } catch {
      /* keep previous lists on a transient refresh error */
    }
  };

  const searchEligible = async (q) => {
    setStudentSearch(q);
    if (!allocatingExam) return;
    try {
      const res = await API.get(`/wallet/exams/${allocatingExam.id}/eligible-students?search=${encodeURIComponent(q)}`);
      setEligibleStudents(res.data?.students || []);
    } catch {
      /* keep previous list on a transient search error */
    }
  };

  const toggleStudent = (id) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => setSelectedStudentIds(new Set(eligibleStudents.map((s2) => s2.id)));
  const clearSelection = () => setSelectedStudentIds(new Set());

  const submitAllocation = async () => {
    if (!allocConfirming) {
      setAllocConfirming(true);
      return;
    }
    setAllocBusy(true);
    setMessage(null);
    try {
      const res = await API.post(`/wallet/exams/${allocatingExam.id}/allocate`, {
        studentIds: Array.from(selectedStudentIds),
      });
      setMessage({ tone: "success", text: `Allocated credits to ${res.data.reserved} student(s).` });
      setSelectedStudentIds(new Set());
      setAllocConfirming(false);
      await refreshAllocationLists();
      loadOverview();
      if (tab === "Examinations") {
        const res2 = await API.get("/wallet/exams");
        setExams(res2.data?.examinations || []);
      }
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to allocate credits" });
      setAllocConfirming(false);
    } finally {
      setAllocBusy(false);
    }
  };

  // Gap fix: release exactly one already-allocated student's reserved
  // credit — a two-step confirm (click "Remove" → click "Confirm
  // remove"/"Cancel") matching the same confirm-before-commit pattern
  // the allocate button above uses, since this also moves real money
  // (a reserved credit back to available) and shouldn't fire on a
  // single misclick.
  const removeAllocation = async (student) => {
    if (removeConfirmId !== student.id) {
      setRemoveConfirmId(student.id);
      return;
    }
    setRemoveBusy(true);
    setMessage(null);
    try {
      await API.delete(`/wallet/exams/${allocatingExam.id}/students/${student.id}`);
      setMessage({ tone: "success", text: `Released ${student.name}'s reserved credit back to available.` });
      setRemoveConfirmId(null);
      await refreshAllocationLists();
      loadOverview();
      if (tab === "Examinations") {
        const res2 = await API.get("/wallet/exams");
        setExams(res2.data?.examinations || []);
      }
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to remove this student's allocation" });
    } finally {
      setRemoveBusy(false);
    }
  };

  const shortfall = Math.max(0, selectedStudentIds.size - availableCredits);

  const Empty = ({ cols, text }) => (
    <tr><td colSpan={cols} className="dc-muted" style={{ textAlign: "center", padding: "28px 12px" }}>{text}</td></tr>
  );
  const dlBtn = (key, path, name, label) => (
    <Button size="sm" Icon={Download} loading={downloadingKey === key} disabled={downloadingKey === key} onClick={() => downloadPdf(key, path, name)}>
      {downloadingKey === key ? "Preparing…" : label}
    </Button>
  );

  return (
    <Screen>
      <PageHeader
        title="Examination wallet"
        Icon={Wallet}
        desc={overview?.institution?.schoolName || "Credits that fund students for main examinations."}
        actions={<ThemeToggle theme={theme} onToggle={toggleTheme} />}
      />

      {message && (
        <div
          className={message.tone === "error" ? "dc-alert" : "dc-inline"}
          data-tone={message.tone === "warning" ? "warning" : undefined}
          role="status"
          style={{ marginBottom: 20, ...(message.tone === "success" ? { background: "var(--success-tint)", borderColor: "color-mix(in srgb, var(--success) 35%, transparent)" } : null) }}
        >
          {message.tone === "success" ? <CheckCircle2 size={16} color="var(--success)" /> : <AlertTriangle size={16} />}
          <span>{message.text}</span>
        </div>
      )}

      <MetricStrip
        delay={0}
        loading={loading}
        items={[
          { label: "Available", value: overview?.wallet?.available_credits ?? 0, Icon: Coins, foot: "Ready to allocate" },
          { label: "Reserved", value: overview?.wallet?.reserved_credits ?? 0, Icon: Lock, foot: "Held for examinations" },
          { label: "Purchased", value: overview?.wallet?.total_purchased ?? 0, Icon: ShoppingCart, foot: "All-time" },
          { label: "Allocated", value: overview?.wallet?.total_allocated ?? 0, Icon: CheckCircle2, foot: "All-time" },
          { label: "Eligible students", value: overview?.registeredEligibleStudents ?? 0, Icon: Users, foot: "Registered and active" },
        ]}
      />

      {!loading && (
        <Panel delay={1} bodyStyle={{ paddingTop: 0 }}>
          <div style={{ paddingTop: 8 }}>
            <Tabs value={tab} onChange={setTab} tabs={TABS.map((t) => ({ key: t, label: t === "Request Credits" ? "Request credits" : t, Icon: TAB_ICONS[t] }))} />
          </div>

          <div key={tab + (allocatingExam ? "-alloc" : "")} className="dc-route">
          {tab === "Overview" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              {[
                [Coins, "One credit, one student", "Each credit funds one student for one complete main examination: every subject, submissions, marking, results and the report card."],
                [Send, "Request credits", "Out of credits? Contact Doravo Finance by email or WhatsApp from the Request credits tab."],
                [FileText, "Invoices and receipts", "Pay against an invoice. A receipt appears once Finance confirms the payment and deposits the credits."],
                [CalendarRange, "Allocate", "Assign deposited credits to eligible students from the Examinations tab."],
              ].map(([Icon, t, d]) => (
                <div key={t} className="dc-inline" style={{ alignItems: "flex-start", flexDirection: "column", gap: 8, padding: 16 }}>
                  <span className="dc-head-icon" style={{ width: 32, height: 32 }}><Icon size={16} /></span>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{t}</div>
                  <div className="dc-muted" style={{ fontSize: 13, lineHeight: 1.5 }}>{d}</div>
                </div>
              ))}
            </div>
          )}

          {tab === "Request Credits" && (
            <div style={{ display: "grid", gap: 16 }}>
              <label className="dc-field" style={{ width: "min(320px, 100%)" }}>
                <span className="dc-field-label">Credits to request (optional)</span>
                <input className="dc-input" type="number" min="1" step="1" value={requestedQuantity}
                  onChange={(e) => setRequestedQuantity(e.target.value)} onBlur={loadRequestInfo} placeholder="e.g. 50" />
              </label>

              {requestLoading && <Skeleton w={360} h={38} />}

              {requestInfo && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {requestInfo.email?.configured ? (
                    <a href={requestInfo.email.mailtoUrl} className="dc-btn dc-btn-primary" style={{ textDecoration: "none" }}><Mail size={15} /> Request by email</a>
                  ) : (
                    <Button Icon={Mail} disabled title={requestInfo.email?.message}>Request by email</Button>
                  )}
                  {requestInfo.whatsapp?.configured ? (
                    <a href={requestInfo.whatsapp.waUrl} target="_blank" rel="noreferrer" className="dc-btn dc-btn-primary" style={{ textDecoration: "none" }}><MessageCircle size={15} /> Request on WhatsApp</a>
                  ) : (
                    <Button Icon={MessageCircle} disabled title={requestInfo.whatsapp?.message}>Request on WhatsApp</Button>
                  )}
                  <Button
                    Icon={Copy}
                    onClick={() => navigator.clipboard?.writeText(
                      `${overview?.institution?.schoolName || ""} (tenant: ${overview?.tenant || ""}) — Ref: ${requestInfo.reference}`
                    )}
                  >
                    Copy institution and wallet details
                  </Button>
                </div>
              )}
              {(requestInfo?.email?.message || requestInfo?.whatsapp?.message) && (
                <p className="dc-muted" style={{ margin: 0, fontSize: 13 }}>{requestInfo?.email?.message} {requestInfo?.whatsapp?.message}</p>
              )}
            </div>
          )}

          {tab === "Invoices" && (
            <>
              <p className="dc-muted" style={{ margin: "0 0 14px", fontSize: 13 }}>
                Quote the invoice number as your payment reference. A receipt appears under Receipts once Finance confirms the payment.
              </p>
              <div className="dc-table-wrap">
                <table className="dc-table" aria-label="Invoices">
                  <thead>
                    <tr><th>Invoice</th><th>Issued</th><th>Due</th><th style={{ textAlign: "right" }}>Credits</th><th style={{ textAlign: "right" }}>Total</th><th>Status</th><th /></tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="dc-num" style={{ fontWeight: 500 }}>{inv.invoice_number}</td>
                        <td className="dc-num">{fmtDay(inv.issue_date)}</td>
                        <td className="dc-num">{inv.due_date ? fmtDay(inv.due_date) : "On receipt"}</td>
                        <td className="dc-num" style={{ textAlign: "right" }}>{inv.credit_quantity}</td>
                        <td className="dc-num" style={{ textAlign: "right" }}>{fmtMoney(inv.currency, inv.total_amount)}</td>
                        <td><Badge tone={statusTone(inv.status)} style={{ textTransform: "capitalize" }}>{inv.status}</Badge></td>
                        <td>
                          <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                            {dlBtn(`inv-${inv.id}`, `/wallet/invoices/${inv.id}/pdf`, `${inv.invoice_number}.pdf`, "Invoice")}
                            {inv.receipt_id && dlBtn(`rct-${inv.receipt_id}`, `/wallet/receipts/${inv.receipt_id}/pdf`, "receipt.pdf", "Receipt")}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!invoices.length && <Empty cols={7} text="No invoices yet." />}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === "Receipts" && (
            <>
              <p className="dc-muted" style={{ margin: "0 0 14px", fontSize: 13 }}>
                A receipt is issued for every payment Finance confirms. Credits are added to your wallet separately.
              </p>
              <div className="dc-table-wrap">
                <table className="dc-table" aria-label="Receipts">
                  <thead>
                    <tr><th>Receipt</th><th>Date</th><th>Invoice</th><th>Method</th><th>Reference</th><th style={{ textAlign: "right" }}>Amount</th><th /></tr>
                  </thead>
                  <tbody>
                    {receipts.map((r) => (
                      <tr key={r.id}>
                        <td className="dc-num" style={{ fontWeight: 500 }}>{r.receipt_number}</td>
                        <td className="dc-num">{fmtDay(r.issued_at)}</td>
                        <td className="dc-num">{r.invoice_number || "—"}</td>
                        <td>{r.payment_method || "—"}</td>
                        <td className="dc-num dc-muted">{r.payment_reference}</td>
                        <td className="dc-num" style={{ textAlign: "right" }}>{fmtMoney(r.currency, r.amount)}</td>
                        <td style={{ textAlign: "right" }}>{dlBtn(`rct-${r.id}`, `/wallet/receipts/${r.id}/pdf`, `${r.receipt_number}.pdf`, "Download")}</td>
                      </tr>
                    ))}
                    {!receipts.length && <Empty cols={7} text="No receipts yet." />}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === "Examinations" && !allocatingExam && (
            <div className="dc-table-wrap">
              <table className="dc-table" aria-label="Examinations">
                <thead>
                  <tr><th>Examination</th><th>Status</th><th style={{ textAlign: "right" }}>Reserved</th><th style={{ textAlign: "right" }}>Consumed</th><th /></tr>
                </thead>
                <tbody>
                  {exams.map((ex) => (
                    <tr key={ex.id}>
                      <td style={{ fontWeight: 500 }}>{ex.name}</td>
                      <td><Badge style={{ textTransform: "capitalize" }}>{ex.status}</Badge></td>
                      <td className="dc-num" style={{ textAlign: "right" }}>{ex.reserved_count}</td>
                      <td className="dc-num" style={{ textAlign: "right" }}>{ex.consumed_count}</td>
                      <td style={{ textAlign: "right" }}>
                        {ex.status !== "cancelled" && <Button size="sm" Icon={Coins} onClick={() => openAllocation(ex)}>Allocate credits</Button>}
                      </td>
                    </tr>
                  ))}
                  {!exams.length && <Empty cols={5} text="No examinations yet." />}
                </tbody>
              </table>
            </div>
          )}

          {tab === "Examinations" && allocatingExam && (
            <div style={{ display: "grid", gap: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Allocate credits: {allocatingExam.name}</h3>
                  <p className="dc-num" style={{ margin: "4px 0 0", fontSize: 13, color: shortfall > 0 ? "var(--destructive)" : "var(--text-muted)" }}>
                    {availableCredits} available · {selectedStudentIds.size} selected{shortfall > 0 ? ` · short by ${shortfall}` : ""}
                  </p>
                </div>
                <Button Icon={ArrowLeft} onClick={() => setAllocatingExam(null)}>All examinations</Button>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <div className="dc-input-wrap" style={{ flex: "1 1 280px" }}>
                  <Search size={15} />
                  <input className="dc-input" placeholder="Name or admission number" value={studentSearch} onChange={(e) => searchEligible(e.target.value)} aria-label="Search eligible students" />
                </div>
                <Button onClick={selectAllVisible}>Select all shown</Button>
                <Button variant="ghost" onClick={clearSelection}>Clear</Button>
              </div>

              <div className="dc-table-wrap" style={{ maxHeight: 340 }}>
                <table className="dc-table" aria-label="Eligible students">
                  <thead><tr><th style={{ width: 40 }} /><th>Name</th><th>Admission no.</th><th>Class</th></tr></thead>
                  <tbody>
                    {eligibleStudents.map((st) => (
                      <tr key={st.id} className={`is-clickable${selectedStudentIds.has(st.id) ? " is-checked" : ""}`} onClick={() => toggleStudent(st.id)}>
                        <td><input type="checkbox" readOnly checked={selectedStudentIds.has(st.id)} aria-label={`Select ${st.name}`} /></td>
                        <td style={{ fontWeight: 500 }}>{st.name}</td>
                        <td className="dc-num dc-muted">{st.admissionNo}</td>
                        <td>{st.studentClass}</td>
                      </tr>
                    ))}
                    {!eligibleStudents.length && <Empty cols={4} text="No eligible students found." />}
                  </tbody>
                </table>
              </div>

              {allocConfirming && (
                <div className={shortfall > 0 ? "dc-alert" : "dc-inline"} data-tone={shortfall > 0 ? undefined : "warning"} role="status" style={{ margin: 0 }}>
                  <AlertTriangle size={16} color={shortfall > 0 ? undefined : "var(--warning)"} />
                  <span>
                    {shortfall > 0
                      ? `Can't allocate: ${selectedStudentIds.size} credits needed, ${availableCredits} available.`
                      : `Allocate 1 credit each to ${selectedStudentIds.size} student(s) for "${allocatingExam.name}"? This reserves ${selectedStudentIds.size} credit(s) and only Doravo Finance can undo it.`}
                  </span>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <Button
                  variant="primary"
                  Icon={CheckCircle2}
                  loading={allocBusy}
                  disabled={selectedStudentIds.size === 0 || allocBusy || (allocConfirming && shortfall > 0)}
                  onClick={submitAllocation}
                >
                  {allocBusy ? "Allocating…" : allocConfirming ? "Confirm allocation" : "Review allocation"}
                </Button>
              </div>

              {/* ── MANAGE ALLOCATIONS ──
                  Everyone currently holding a reserved (not yet consumed) credit on this exam, with a way to
                  release one back to available. Consumed credits don't appear; only Doravo Finance can reverse those. */}
              <div>
                <h4 style={{ margin: "4px 0 4px", fontSize: 15, fontWeight: 600 }}>Currently allocated <span className="dc-muted dc-num" style={{ fontWeight: 400 }}>({allocatedStudents.length})</span></h4>
                <p className="dc-muted" style={{ margin: "0 0 12px", fontSize: 13 }}>
                  Each of these students holds one reserved credit. Removing one returns the credit to your available balance.
                </p>
                <div className="dc-table-wrap" style={{ maxHeight: 340 }}>
                  <table className="dc-table" aria-label="Currently allocated students">
                    <thead><tr><th>Name</th><th>Admission no.</th><th>Class</th><th>Allocated</th><th /></tr></thead>
                    <tbody>
                      {allocatedStudents.map((st) => (
                        <tr key={st.id}>
                          <td style={{ fontWeight: 500 }}>{st.name}</td>
                          <td className="dc-num dc-muted">{st.admissionNo}</td>
                          <td>{st.studentClass}</td>
                          <td className="dc-num">{st.allocated_at ? new Date(st.allocated_at).toLocaleDateString() : "—"}</td>
                          <td style={{ textAlign: "right" }}>
                            {removeConfirmId === st.id ? (
                              <div style={{ display: "inline-flex", gap: 6 }}>
                                <Button size="sm" disabled={removeBusy} onClick={() => setRemoveConfirmId(null)}>Cancel</Button>
                                <Button size="sm" variant="danger" loading={removeBusy} disabled={removeBusy} onClick={() => removeAllocation(st)}>
                                  {removeBusy ? "Removing…" : "Remove"}
                                </Button>
                              </div>
                            ) : (
                              <Button size="sm" variant="ghost" Icon={UserMinus} onClick={() => removeAllocation(st)}>Remove</Button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {!allocatedStudents.length && <Empty cols={5} text="No students currently allocated." />}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === "Ledger" && (
            <div className="dc-table-wrap">
              <table className="dc-table" aria-label="Wallet ledger">
                <thead><tr><th>Type</th><th style={{ textAlign: "right" }}>Change</th><th style={{ textAlign: "right" }}>Available after</th><th style={{ textAlign: "right" }}>Reserved after</th><th>When</th></tr></thead>
                <tbody>
                  {ledger.map((l) => (
                    <tr key={l.id}>
                      <td style={{ textTransform: "capitalize" }}>{String(l.entry_type || "").replace(/_/g, " ")}</td>
                      <td className="dc-num" style={{ textAlign: "right", color: l.credit_delta > 0 ? "var(--success)" : l.credit_delta < 0 ? "var(--destructive)" : undefined }}>
                        {l.credit_delta > 0 ? `+${l.credit_delta}` : l.credit_delta}
                      </td>
                      <td className="dc-num" style={{ textAlign: "right" }}>{l.available_after}</td>
                      <td className="dc-num" style={{ textAlign: "right" }}>{l.reserved_after}</td>
                      <td className="dc-num dc-muted">{new Date(l.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {!ledger.length && <Empty cols={5} text="No transactions yet." />}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </Panel>
      )}
    </Screen>
  );
}
