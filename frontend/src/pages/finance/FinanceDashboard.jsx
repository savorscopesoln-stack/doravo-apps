import React, { useEffect, useMemo, useState } from "react";
import {
  Landmark, Building2, Search, BarChart3, Coins, Lock, ShoppingCart, Radio, CheckCircle2, AlertTriangle, RefreshCw,
  LayoutGrid, FileText, BadgeCheck, Receipt, Undo2, History, ScrollText, Hourglass, GraduationCap, KeyRound, School,
  Wallet, LineChart, ChevronRight, Download, FileDown, Plus, Trash2, Ban, FileType2, Settings2,
} from "lucide-react";
import API from "../../api";
import AiFinanceWalletPanel from "../../components/aiMarking/AiFinanceWalletPanel";
import AiFinanceAnalyticsPanel from "../../components/aiMarking/AiFinanceAnalyticsPanel";
import TrialPanel from "../../components/finance/TrialPanel";
import MarketDesk from "../../components/market/MarketDesk";
import LiveDesk from "../../components/live/LiveDesk";
import PageAccessPanel from "../../components/finance/PageAccessPanel";
import ModulesPanel from "../../components/finance/ModulesPanel";
import InstitutionTypePanel from "../../components/finance/InstitutionTypePanel";
import IssuerProfileSettings from "../../components/finance/IssuerProfileSettings";
import {
  Screen, PageHeader, Panel, Button, Badge, EmptyState, Skeleton, Tabs, MetricStrip, Toast,
  ConfirmProvider, useConfirm, useDashboardStyles, PageOverlay,
} from "../../components/dashboard/DashboardKit";

/* =========================================================================
   DORAVO FINANCE DASHBOARD
   ─────────────────────────────────────────────────────────────────────
   Protected page for role === "finance" only (see App.jsx's route for
   the ProtectedRoute allowedRoles gate — this page assumes it, it
   doesn't re-check role itself, same as every other admin page here).

   Talks to backend/routes/finance.js exclusively — every request goes
   through a :tenantKey in the URL, because Finance (unlike every
   other role in this app) isn't scoped to one institution; it picks
   one from the list on the left and acts on that institution's
   wallet specifically. See finance.controller.js's header comment.

   Uses the shared DashboardKit (Screen / PageHeader / Panel / Tabs /
   MetricStrip) so it matches the rest of the product. Invoice and
   receipt PDFs are rendered by backend/utils/financeDocuments.js
   (letterhead layout) and downloaded automatically.
========================================================================= */

/* Page-specific layout on top of the kit. Tokens only (light + dark). */
const FIN_CSS = `
.fin-layout { display: grid; grid-template-columns: minmax(250px, 300px) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 1080px) { .fin-layout { grid-template-columns: minmax(0, 1fr); } }
.fin-side { position: sticky; top: calc(var(--navbar-h, 0px) + 16px); }
@media (max-width: 1080px) { .fin-side { position: static; } }
.fin-inst-list { display: grid; gap: 4px; max-height: calc(100vh - var(--navbar-h, 0px) - 260px); overflow: auto; margin: 0 -4px; padding: 0 4px; }
@media (max-width: 1080px) { .fin-inst-list { max-height: 320px; } }
.fin-inst { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 9px 11px; border-radius: var(--radius-sm, 10px);
  border: 1px solid transparent; background: transparent; color: var(--text); cursor: pointer; font: inherit; transition: background .15s, border-color .15s; }
.fin-inst:hover { background: var(--hover, var(--card-elevated)); }
.fin-inst.is-active { background: var(--primary-tint); border-color: color-mix(in srgb, var(--primary) 35%, transparent); }
.fin-inst-icon { width: 28px; height: 28px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; border: 1px solid var(--border); color: var(--text-muted); background: var(--card); }
.fin-inst-name { display: block; font-size: 13.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fin-inst-sub { display: block; font-size: 12px; color: var(--text-muted); margin-top: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fin-h { margin: 0; font-size: 15px; font-weight: 600; color: var(--text); }
.fin-p { margin: 4px 0 0; font-size: 13px; line-height: 1.5; }
.fin-steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: 12px; }
.fin-tabbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 16px 0 4px; flex-wrap: wrap; }
.fin-step { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 16px; text-align: left; font: inherit; color: var(--text);
  background: var(--card); border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); cursor: pointer; transition: border-color .15s, background .15s; }
.fin-step:hover { border-color: color-mix(in srgb, var(--primary) 40%, var(--border)); background: var(--hover, var(--card-elevated)); }
.fin-step-title { font-weight: 600; font-size: 14px; }
.fin-step-go { margin-top: auto; display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; font-weight: 500; color: var(--primary); }
.fin-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(240px, 300px); gap: 24px; align-items: start; }
@media (max-width: 860px) { .fin-split { grid-template-columns: minmax(0, 1fr); } }
.fin-summary { display: grid; gap: 14px; padding: 18px; border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); background: var(--card-elevated, var(--bg)); position: sticky; top: calc(var(--navbar-h, 0px) + 16px); }
.fin-summary-head { display: grid; gap: 2px; }
.fin-summary-head strong { font-size: 14px; font-weight: 600; }
.fin-dl { margin: 0; display: grid; gap: 8px; padding: 12px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.fin-dl > div { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; }
.fin-dl dt { color: var(--text-muted); }
.fin-dl dd { margin: 0; font-weight: 500; text-align: right; }
.fin-total { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.fin-total span { font-size: 13px; font-weight: 600; }
.fin-total strong { font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
.fin-seg { display: inline-flex; padding: 3px; gap: 2px; border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); background: var(--card-elevated, var(--bg)); width: fit-content; }
.fin-seg button { border: 0; background: transparent; color: var(--text-secondary); font: inherit; font-size: 13px; font-weight: 500; padding: 6px 14px; border-radius: 8px; cursor: pointer; }
.fin-seg button.is-active { background: var(--card); color: var(--text); box-shadow: 0 0 0 1px var(--border); }
.fin-items { display: grid; gap: 8px; }
.fin-item { display: grid; grid-template-columns: minmax(0, 3fr) minmax(70px, 0.8fr) minmax(100px, 1.2fr) 36px; gap: 8px; align-items: center; }
.fin-item-head span { font-size: 12px; color: var(--text-muted); font-weight: 500; }
@media (max-width: 640px) { .fin-item { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 36px; } .fin-item > :first-child { grid-column: 1 / -1; } .fin-item-head { display: none; } }
.fin-form-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
@media (max-width: 860px) { .fin-form-3 { grid-template-columns: minmax(0, 1fr); } }
.fin-callout { display: grid; gap: 16px; padding: 18px; border-radius: var(--radius-sm, 10px); border: 1px solid color-mix(in srgb, var(--warning) 40%, var(--border)); background: var(--warning-tint); }
.fin-callout[data-tone="danger"] { border-color: color-mix(in srgb, var(--destructive) 40%, var(--border)); background: var(--destructive-tint); }
.fin-doc { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); flex-wrap: wrap; }
.fin-actions { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
`;

const TABS = ["Overview", "Invoices", "Verify Payment", "Receipts", "Issue Credits", "Reverse Credits", "Ledger", "Audit Log", "Trial Period", "Institution Type", "LMS Licence", "Page Access", "AI Marking Wallet", "AI Marking Analytics"];

const EMPTY_ITEM = { description: "", quantity: "1", unitPrice: "" };
const EMPTY_INVOICE_FORM = {
  invoiceType: "credits", // "credits" = exam credits, "custom" = anything else Finance charges for
  items: [{ ...EMPTY_ITEM }],
  creditQuantity: "", unitPrice: "", currency: "KES", taxRate: "", dueDate: "", notes: "",
};
const EMPTY_PAY_FORM = { amount: "", currency: "KES", method: "", paymentReference: "", notes: "", invoiceId: "" };
// what an invoice was raised for: "120 credits", or the typed-in lines of an "other charges" invoice
const invoiceFor = (inv) => {
  if (inv.invoice_type !== "custom") return `${inv.credit_quantity} credits`;
  let items = [];
  try { items = JSON.parse(inv.items_json || "[]"); } catch { items = []; }
  const first = items[0]?.description || "Other charges";
  return items.length > 1 ? `${first} + ${items.length - 1} more` : first;
};
const money = (currency, n) => `${currency || ""} ${Number(n || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim();

/* Word letterhead. Normally generated by the backend from the saved invoice &
   receipt details (GET /finance/issuer-profile/letterhead). The static copy in
   frontend/public/templates/ is the fallback if that route is unavailable —
   change LETTERHEAD_FILE if you rename it. */
const LETTERHEAD_FILE = "Doravo-Letterhead.docx";
const LETTERHEAD_URL = `${import.meta.env.BASE_URL || "/"}templates/${LETTERHEAD_FILE}`;
const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function saveBlob(data, filename, type) {
  const url = window.URL.createObjectURL(data instanceof Blob && !type ? data : new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 4000);
}

const TAB_GROUPS = [
  { key: "billing", label: "Credits & billing", tabs: ["Overview", "Invoices", "Verify Payment", "Receipts", "Issue Credits", "Reverse Credits", "Ledger", "Audit Log"] },
  { key: "access", label: "Access & licensing", tabs: ["Trial Period", "Institution Type", "LMS Licence", "Page Access"] },
  { key: "ai", label: "AI marking", tabs: ["AI Marking Wallet", "AI Marking Analytics"] },
];
const TAB_LABELS = {
  "Verify Payment": "Verify payment", "Issue Credits": "Issue credits", "Reverse Credits": "Reverse credits", "Audit Log": "Audit log",
  "Trial Period": "Trial period", "Institution Type": "Institution type", "LMS Licence": "Modules & plan", "Page Access": "Page access",
  "AI Marking Wallet": "AI marking wallet", "AI Marking Analytics": "AI marking analytics",
};
const TAB_ICONS = {
  Overview: LayoutGrid, Invoices: FileText, "Verify Payment": BadgeCheck, Receipts: Receipt, "Issue Credits": Coins,
  "Reverse Credits": Undo2, Ledger: History, "Audit Log": ScrollText, "Trial Period": Hourglass, "Institution Type": School, "LMS Licence": GraduationCap,
  "Page Access": KeyRound, "AI Marking Wallet": Wallet, "AI Marking Analytics": LineChart,
};
const statusTone = (st) => (st === "paid" ? "success" : st === "void" ? "danger" : "warning");
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const EmptyRow = ({ cols, text }) => (
  <tr><td colSpan={cols} style={{ textAlign: "center", padding: "28px 12px", color: "var(--text-muted)" }}>{text}</td></tr>
);

function useFinanceStyles() {
  useDashboardStyles();
  useEffect(() => {
    if (document.getElementById("fin-page-css")) return;
    const el = document.createElement("style");
    el.id = "fin-page-css";
    el.textContent = FIN_CSS;
    document.head.appendChild(el);
  }, []);
}

function FinanceDashboardPage() {
  useFinanceStyles();
  const askConfirm = useConfirm();

  const [institutions, setInstitutions] = useState([]);
  const [loadingInstitutions, setLoadingInstitutions] = useState(true);
  const [selected, setSelected] = useState(null); // tenantKey
  const [platformView, setPlatformView] = useState(false); // platform-wide AI marking analytics
  const [wallet, setWallet] = useState(null);
  const [institutionProfile, setInstitutionProfile] = useState(null);
  const [tab, setTab] = useState("Overview");
  const [ledger, setLedger] = useState([]);
  const [payments, setPayments] = useState([]);
  const [issuances, setIssuances] = useState([]);
  const [auditLog, setAuditLog] = useState([]);
  const [message, setMessage] = useState(null); // { tone, text }
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [instSearch, setInstSearch] = useState("");
  const [voidTarget, setVoidTarget] = useState(null); // invoice being voided (inline reason form, no browser prompt)
  const [voidReason, setVoidReason] = useState("");

  // ---- form state ----
  const [payForm, setPayForm] = useState(EMPTY_PAY_FORM);
  const [invoices, setInvoices] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [invoiceForm, setInvoiceForm] = useState(EMPTY_INVOICE_FORM);
  const [confirmTarget, setConfirmTarget] = useState(null); // invoice being marked paid from the Invoices tab
  const [confirmForm, setConfirmForm] = useState({ method: "", paymentReference: "", notes: "" });
  const [issueForm, setIssueForm] = useState({ paymentId: "", creditQuantity: "", unitPrice: "", currency: "KES", notes: "" });
  const [issueConfirming, setIssueConfirming] = useState(false);
  const [reverseForm, setReverseForm] = useState({ issuanceId: "", quantity: "", reason: "" });

  useEffect(() => {
    (async () => {
      try {
        setLoadingInstitutions(true);
        const res = await API.get("/finance/institutions");
        setInstitutions(res.data?.institutions || []);
      } catch (err) {
        setMessage({ tone: "error", text: err.response?.data?.message || "Failed to load institutions" });
      } finally {
        setLoadingInstitutions(false);
      }
    })();
  }, []);

  const refreshInstitutions = async () => {
    try {
      const res = await API.get("/finance/institutions");
      setInstitutions(res.data?.institutions || []);
    } catch { /* the list just stays as it was */ }
  };

  const loadWallet = async (tenantKey) => {
    try {
      const res = await API.get(`/finance/institutions/${tenantKey}/wallet`);
      setWallet(res.data?.wallet || null);
      setInstitutionProfile(res.data?.institution || null);
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to load wallet" });
    }
  };

  const loadTabData = async (tenantKey, activeTab) => {
    try {
      if (activeTab === "Ledger") {
        const res = await API.get(`/finance/institutions/${tenantKey}/ledger`);
        setLedger(res.data?.ledger || []);
      } else if (activeTab === "Invoices") {
        const res = await API.get(`/finance/institutions/${tenantKey}/invoices`);
        setInvoices(res.data?.invoices || []);
      } else if (activeTab === "Receipts") {
        const res = await API.get(`/finance/institutions/${tenantKey}/receipts`);
        setReceipts(res.data?.receipts || []);
      } else if (activeTab === "Verify Payment" || activeTab === "Issue Credits") {
        const res = await API.get(`/finance/institutions/${tenantKey}/payments`);
        setPayments(res.data?.payments || []);
        if (activeTab === "Verify Payment") {
          const inv = await API.get(`/finance/institutions/${tenantKey}/invoices`);
          setInvoices(inv.data?.invoices || []);
        }
      } else if (activeTab === "Reverse Credits") {
        const res = await API.get(`/finance/institutions/${tenantKey}/issuances`);
        setIssuances(res.data?.issuances || []);
      } else if (activeTab === "Audit Log") {
        const res = await API.get(`/finance/institutions/${tenantKey}/audit-log`);
        setAuditLog(res.data?.auditLog || []);
      }
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to load data" });
    }
  };

  const selectInstitution = async (tenantKey) => {
    setPlatformView(false);
    setSelected(tenantKey);
    setMessage(null);
    setTab("Overview");
    setWallet(null);
    setConfirmTarget(null);
    setVoidTarget(null);
    await loadWallet(tenantKey);
  };

  useEffect(() => {
    if (selected) loadTabData(selected, tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selected]);

  const refreshWallet = () => selected && loadWallet(selected);

  /* ---- PDF downloads ----
     Documents are rendered by the backend and arrive as a PDF blob; we read
     the filename from Content-Disposition (exposed via CORS) and trigger the
     browser download ourselves so it happens automatically. */
  const downloadPdf = async (path, fallbackName) => {
    const res = await API.get(path, { responseType: "blob" });
    const disposition = res.headers?.["content-disposition"] || "";
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const filename = match ? match[1] : fallbackName;
    const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };

  // Used by the automatic downloads: the document already exists server-side,
  // so a failed download must not look like a failed creation.
  const autoDownload = async (path, fallbackName, label) => {
    try {
      await downloadPdf(path, fallbackName);
      return true;
    } catch (err) {
      setMessage({ tone: "error", text: `${label} was created, but the automatic download failed — use its Download button.` });
      return false;
    }
  };

  const manualDownload = async (path, fallbackName) => {
    try {
      await downloadPdf(path, fallbackName);
    } catch (err) {
      setMessage({ tone: "error", text: "Could not download the document" });
    }
  };

  const invoicePath = (inv) => `/finance/institutions/${selected}/invoices/${inv.id}/pdf`;
  const receiptPath = (r) => `/finance/institutions/${selected}/receipts/${r.id}/pdf`;

  /* ---- invoices ---- */
  const invoicePreviewTotal = useMemo(() => {
    const t = Number(invoiceForm.taxRate || 0);
    const taxFactor = 1 + (Number.isFinite(t) ? t : 0) / 100;
    if (invoiceForm.invoiceType === "custom") {
      const lines = invoiceForm.items.map((i) => Number(i.quantity) * Number(i.unitPrice));
      if (!lines.length || lines.some((n) => !(n > 0))) return null;
      return lines.reduce((a, b) => a + b, 0) * taxFactor;
    }
    const q = Number(invoiceForm.creditQuantity), p = Number(invoiceForm.unitPrice);
    if (!(q > 0) || !(p > 0)) return null;
    return q * p * taxFactor;
  }, [invoiceForm.invoiceType, invoiceForm.items, invoiceForm.creditQuantity, invoiceForm.unitPrice, invoiceForm.taxRate]);

  const setItem = (idx, patch) =>
    setInvoiceForm((f) => ({ ...f, items: f.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) }));
  const addItem = () => setInvoiceForm((f) => (f.items.length >= 20 ? f : { ...f, items: [...f.items, { ...EMPTY_ITEM }] }));
  const removeItem = (idx) => setInvoiceForm((f) => (f.items.length <= 1 ? f : { ...f, items: f.items.filter((_, i) => i !== idx) }));

  const submitCreateInvoice = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setMessage(null);
    try {
      const isCustom = invoiceForm.invoiceType === "custom";
      const res = await API.post(`/finance/institutions/${selected}/invoices`, {
        invoiceType: invoiceForm.invoiceType,
        ...(isCustom
          ? { items: invoiceForm.items.map((i) => ({ description: i.description.trim(), quantity: Number(i.quantity), unitPrice: Number(i.unitPrice) })) }
          : { creditQuantity: Number(invoiceForm.creditQuantity), unitPrice: Number(invoiceForm.unitPrice) }),
        currency: invoiceForm.currency,
        taxRate: invoiceForm.taxRate === "" ? 0 : Number(invoiceForm.taxRate),
        dueDate: invoiceForm.dueDate || null,
        notes: invoiceForm.notes || null,
      });
      const inv = res.data.invoice;
      setInvoiceForm(EMPTY_INVOICE_FORM);
      loadTabData(selected, "Invoices");
      const ok = await autoDownload(res.data.pdfPath, `${inv.invoice_number}.pdf`, `Invoice ${inv.invoice_number}`);
      if (ok) setMessage({ tone: "success", text: `Invoice ${inv.invoice_number} created and downloaded.` });
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to create invoice" });
    } finally {
      setBusy(false);
    }
  };

  const submitVoidInvoice = async (inv, reason) => {
    if (!reason || !reason.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      await API.post(`/finance/institutions/${selected}/invoices/${inv.id}/void`, { reason: reason.trim() });
      setMessage({ tone: "success", text: `Invoice ${inv.invoice_number} voided.` });
      setVoidTarget(null);
      setVoidReason("");
      loadTabData(selected, "Invoices");
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to void invoice" });
    } finally {
      setBusy(false);
    }
  };

  /* ---- payment confirmation (+ receipt) ----
     One backend call records the payment, issues the receipt and, when an
     invoice is attached, marks it paid. The receipt is then downloaded. */
  const confirmPayment = async (body, refreshTab) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await API.post(`/finance/institutions/${selected}/payments/verify`, body);
      const { payment, receipt, invoice } = res.data;
      loadTabData(selected, refreshTab);
      const ok = await autoDownload(receipt.pdfPath, `${receipt.receipt_number}.pdf`, `Receipt ${receipt.receipt_number}`);
      if (ok) {
        setMessage({
          tone: "success",
          text: invoice
            ? `Payment ${payment.payment_reference} confirmed — invoice ${invoice.invoice_number} marked paid, receipt ${receipt.receipt_number} downloaded.`
            : `Payment ${payment.payment_reference} confirmed — receipt ${receipt.receipt_number} downloaded.`,
        });
      }
      return true;
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to verify payment" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submitVerifyPayment = async (e) => {
    e.preventDefault();
    if (!selected) return;
    const ok = await confirmPayment({
      invoiceId: payForm.invoiceId ? Number(payForm.invoiceId) : null,
      amount: payForm.amount === "" ? undefined : Number(payForm.amount),
      currency: payForm.currency,
      method: payForm.method || null,
      paymentReference: payForm.paymentReference || null,
      notes: payForm.notes || null,
    }, "Verify Payment");
    if (ok) setPayForm(EMPTY_PAY_FORM);
  };

  const submitConfirmInvoicePayment = async (e) => {
    e.preventDefault();
    if (!selected || !confirmTarget) return;
    const ok = await confirmPayment({
      invoiceId: confirmTarget.id,
      method: confirmForm.method || null,
      paymentReference: confirmForm.paymentReference || null,
      notes: confirmForm.notes || null,
    }, "Invoices");
    if (ok) {
      setConfirmTarget(null);
      setConfirmForm({ method: "", paymentReference: "", notes: "" });
    }
  };

  const selectInvoiceForPayment = (invoiceId) => {
    const inv = invoices.find((i) => String(i.id) === String(invoiceId));
    setPayForm(inv
      ? { ...payForm, invoiceId, amount: String(inv.total_amount), currency: inv.currency }
      : { ...payForm, invoiceId: "" });
  };

  const submitIssueCredits = async (e) => {
    e.preventDefault();
    if (!selected) return;
    if (!issueConfirming) {
      setIssueConfirming(true);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await API.post(`/finance/institutions/${selected}/credits/issue`, {
        paymentId: issueForm.paymentId ? Number(issueForm.paymentId) : null,
        creditQuantity: Number(issueForm.creditQuantity),
        unitPrice: issueForm.unitPrice ? Number(issueForm.unitPrice) : null,
        currency: issueForm.currency,
        notes: issueForm.notes || null,
        confirm: true,
      });
      setMessage({ tone: "success", text: `Issued ${res.data.receipt.credit_quantity} credits — reference ${res.data.receipt.issuance_reference}.` });
      setIssueForm({ paymentId: "", creditQuantity: "", unitPrice: "", currency: "KES", notes: "" });
      setIssueConfirming(false);
      refreshWallet();
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to issue credits" });
    } finally {
      setBusy(false);
    }
  };

  const submitReverseCredits = async (e) => {
    e.preventDefault();
    if (!selected) return;
    const iss = issuances.find((i) => String(i.id) === String(reverseForm.issuanceId));
    if (!(await askConfirm(`Reverse ${reverseForm.quantity} credit(s) from ${iss?.issuance_reference || `issuance #${reverseForm.issuanceId}`}? This cannot be undone.`, { confirmLabel: "Reverse credits", danger: true }))) return;
    setBusy(true);
    setMessage(null);
    try {
      await API.post(`/finance/institutions/${selected}/credits/reverse`, {
        issuanceId: Number(reverseForm.issuanceId),
        quantity: Number(reverseForm.quantity),
        reason: reverseForm.reason,
      });
      setMessage({ tone: "success", text: "Credits reversed." });
      setReverseForm({ issuanceId: "", quantity: "", reason: "" });
      refreshWallet();
      loadTabData(selected, "Reverse Credits");
    } catch (err) {
      setMessage({ tone: "error", text: err.response?.data?.message || "Failed to reverse credits" });
    } finally {
      setBusy(false);
    }
  };

  const selectedRow = useMemo(() => institutions.find((i) => i.tenantKey === selected), [institutions, selected]);

  const filteredInstitutions = useMemo(() => {
    const q = instSearch.trim().toLowerCase();
    if (!q) return institutions;
    return institutions.filter((i) => `${i.institutionName} ${i.tenantKey}`.toLowerCase().includes(q));
  }, [institutions, instSearch]);

  // success messages show as a toast; errors stay on the page until the next action
  useEffect(() => {
    if (message?.tone === "success") {
      setToast({ msg: message.text, type: "success", id: Date.now() });
      const t = setTimeout(() => setToast(null), 3200);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [message]);

  // bring the inline confirm / void form into view when it opens from a table row
  const revealCallout = () => setTimeout(() => document.getElementById("fin-callout")?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  const switchTab = (t) => { setTab(t); setIssueConfirming(false); setVoidTarget(null); };

  // Word letterhead — generated by the backend from the saved invoice & receipt
  // details, so the logo / address / KRA PIN / bank match the PDFs. Falls back
  // to the static template in public/templates if the server isn't updated yet.
  const [letterheadBusy, setLetterheadBusy] = useState(false);
  const downloadLetterhead = async () => {
    setLetterheadBusy(true);
    try {
      const res = await API.get("/finance/issuer-profile/letterhead", { responseType: "blob" });
      const m = /filename="?([^";]+)"?/i.exec(res.headers?.["content-disposition"] || "");
      saveBlob(res.data, m ? m[1] : LETTERHEAD_FILE, DOCX_TYPE);
    } catch (err) {
      const a = document.createElement("a");
      a.href = LETTERHEAD_URL;
      a.download = LETTERHEAD_FILE;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (err?.response?.status === 501) {
        setMessage({ tone: "error", text: "Downloaded the standard letterhead. To build it from your saved details, run npm i docx on the server and redeploy." });
      }
    } finally {
      setLetterheadBusy(false);
    }
  };

  // Invoice & receipt details (issuer profile) — full-page editor
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const openSettings = () => { setSettingsDirty(false); setSettingsOpen(true); window.scrollTo(0, 0); };
  const closeSettings = async () => {
    if (settingsDirty && !(await askConfirm("Leave without saving your changes to the invoice and receipt details?", { confirmLabel: "Leave without saving", danger: true }))) return;
    setSettingsOpen(false);
    setSettingsDirty(false);
  };
  const group = TAB_GROUPS.find((g) => g.tabs.includes(tab)) || TAB_GROUPS[0];

  const invoiceSubtotal = invoicePreviewTotal === null ? null : invoicePreviewTotal / (1 + (Number(invoiceForm.taxRate || 0) || 0) / 100);
  const instName = institutionProfile?.schoolName || selectedRow?.institutionName || selected;

  return (
    <Screen>
      <PageHeader
        title="Finance"
        Icon={Landmark}
        desc={platformView === "market"
          ? "Contributors marketplace: verify contributors, review every item, orders, refunds and monthly payouts."
          : platformView === "live"
          ? "Live Classes: public classes, M-Pesa orders, refunds, monthly teacher payouts and the commission."
          : platformView
          ? "AI marking cost, charges and margin across every institution."
          : selected
            ? [instName, institutionProfile?.email, institutionProfile?.phone].filter(Boolean).join(" · ")
            : "Credits, invoices, payments and receipts for every institution."}
        actions={(
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button Icon={Settings2} onClick={openSettings} title="Logo, company, payment and signature details printed on invoices and receipts">
              Invoice &amp; receipt details
            </Button>
            <Button Icon={FileType2} loading={letterheadBusy} onClick={downloadLetterhead}
              title="Word letterhead with your saved logo, address, KRA PIN and bank details">
              Letterhead (Word)
            </Button>
            {selected && !platformView && (
              <Button Icon={RefreshCw} onClick={() => { refreshWallet(); loadTabData(selected, tab); refreshInstitutions(); }}>Refresh</Button>
            )}
          </div>
        )}
      />

      <Toast toast={toast} />

      {settingsOpen && (
        <PageOverlay
          title="Invoice & receipt details"
          desc="Logo, company, payment and signature details printed on every invoice and receipt."
          Icon={Settings2}
          onClose={closeSettings}
          backLabel="Back to finance"
        >
          <IssuerProfileSettings
            onNotice={(text) => setMessage({ tone: "success", text })}
            onDirtyChange={setSettingsDirty}
          />
        </PageOverlay>
      )}

      <div className="fin-layout">
        {/* ── INSTITUTIONS ── */}
        <Panel title="Institutions" Icon={Building2} className="fin-side" bodyStyle={{ paddingTop: 4 }}>
          <button
            type="button"
            className={`fin-inst${platformView === true ? " is-active" : ""}`}
            onClick={() => { setPlatformView(true); setMessage(null); }}
          >
            <span className="fin-inst-icon"><BarChart3 size={15} /></span>
            <span style={{ minWidth: 0 }}>
              <span className="fin-inst-name">AI marking — all institutions</span>
              <span className="fin-inst-sub">Cost, charges and margin</span>
            </span>
          </button>
          {/* Update 33: Doravo Contributors Marketplace desk (moderation, orders, payouts). */}
          <button
            type="button"
            className={`fin-inst${platformView === "market" ? " is-active" : ""}`}
            onClick={() => { setPlatformView("market"); setMessage(null); }}
          >
            <span className="fin-inst-icon"><ShoppingCart size={15} /></span>
            <span style={{ minWidth: 0 }}>
              <span className="fin-inst-name">Contributors marketplace</span>
              <span className="fin-inst-sub">Reviews, orders and payouts</span>
            </span>
          </button>
          {/* Update 35: Live Classes desk (public classes, M-Pesa orders, teacher payouts, commission settings). */}
          <button
            type="button"
            className={`fin-inst${platformView === "live" ? " is-active" : ""}`}
            onClick={() => { setPlatformView("live"); setMessage(null); }}
          >
            <span className="fin-inst-icon"><Radio size={15} /></span>
            <span style={{ minWidth: 0 }}>
              <span className="fin-inst-name">Live classes</span>
              <span className="fin-inst-sub">Classes, orders, payouts, commission</span>
            </span>
          </button>

          <label className="dc-field" style={{ margin: "12px 0 8px" }}>
            <span className="dc-input-wrap" style={{ position: "relative" }}>
              <Search size={15} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                className="dc-input"
                style={{ paddingLeft: 34 }}
                placeholder="Search institutions"
                aria-label="Search institutions"
                value={instSearch}
                onChange={(e) => setInstSearch(e.target.value)}
              />
            </span>
          </label>

          {loadingInstitutions && (
            <div style={{ display: "grid", gap: 8 }}>
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} h={46} r={10} />)}
            </div>
          )}

          <div className="fin-inst-list">
            {filteredInstitutions.map((inst) => (
              <button
                key={inst.tenantKey}
                type="button"
                className={`fin-inst${!platformView && selected === inst.tenantKey ? " is-active" : ""}`}
                onClick={() => selectInstitution(inst.tenantKey)}
              >
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span className="fin-inst-name">{inst.institutionName}</span>
                  {inst.error ? (
                    <span className="fin-inst-sub" style={{ color: "var(--destructive)" }}>{inst.error}</span>
                  ) : (
                    <span className="fin-inst-sub">
                      <span className="dc-num">{inst.availableCredits}</span> available · <span className="dc-num">{inst.reservedCredits}</span> reserved
                    </span>
                  )}
                </span>
                {inst.trial?.hasTrial && (
                  <Badge tone={inst.trial.active ? "info" : "danger"} style={{ flexShrink: 0 }}>
                    {inst.trial.active ? `Trial · ${inst.trial.daysLeft}d` : "Trial ended"}
                  </Badge>
                )}
              </button>
            ))}
            {!loadingInstitutions && !filteredInstitutions.length && (
              <p className="dc-muted" style={{ fontSize: 13, margin: "8px 2px" }}>{institutions.length ? "No institution matches your search." : "No institutions found."}</p>
            )}
          </div>
        </Panel>

        {/* ── MAIN ── */}
        <div style={{ minWidth: 0 }}>
          {message?.tone === "error" && (
            <div className="dc-alert" role="alert">
              <AlertTriangle size={16} />
              <span style={{ flex: 1 }}>{message.text}</span>
              <Button size="sm" variant="ghost" onClick={() => setMessage(null)}>Dismiss</Button>
            </div>
          )}

          {platformView === "market" && <MarketDesk api={API} />}
          {platformView === "live" && <LiveDesk api={API} />}

          {platformView === true && (
            <Panel title="AI marking — all institutions" Icon={BarChart3}>
              <AiFinanceAnalyticsPanel api={API} />
            </Panel>
          )}

          {!platformView && !selected && (
            <Panel>
              <EmptyState Icon={Building2} title="Select an institution" hint="Choose an institution on the left to see its wallet, invoices, payments and receipts." />
            </Panel>
          )}

          {!platformView && selected && (
            <>
              <MetricStrip
                loading={!wallet}
                items={[
                  { label: "Available", value: wallet?.available_credits ?? 0, Icon: Coins, foot: "Ready to allocate" },
                  { label: "Reserved", value: wallet?.reserved_credits ?? 0, Icon: Lock, foot: "Held for examinations" },
                  { label: "Total purchased", value: wallet?.total_purchased ?? 0, Icon: ShoppingCart, foot: "All-time" },
                  { label: "Total allocated", value: wallet?.total_allocated ?? 0, Icon: CheckCircle2, foot: "All-time" },
                ]}
              />

              <Panel bodyStyle={{ paddingTop: 0 }}>
                <div className="fin-tabbar">
                  <div className="fin-seg" role="radiogroup" aria-label="Section">
                    {TAB_GROUPS.map((g) => (
                      <button key={g.key} type="button" role="radio" aria-checked={group.key === g.key}
                        className={group.key === g.key ? "is-active" : ""} onClick={() => switchTab(g.tabs[0])}>{g.label}</button>
                    ))}
                  </div>
                </div>
                <Tabs value={tab} onChange={switchTab} tabs={group.tabs.map((t) => ({ key: t, label: TAB_LABELS[t] || t, Icon: TAB_ICONS[t] }))} />

                <div key={tab} className="dc-route">
                  {tab === "Trial Period" && <TrialPanel key={selected} api={API} tenantKey={selected} onChanged={refreshInstitutions} />}
                  {tab === "Institution Type" && <InstitutionTypePanel key={selected} api={API} tenantKey={selected} />}
                  {tab === "LMS Licence" && <ModulesPanel key={selected} api={API} tenantKey={selected} />}
                  {tab === "Page Access" && <PageAccessPanel key={selected} api={API} tenantKey={selected} />}
                  {tab === "AI Marking Wallet" && <AiFinanceWalletPanel key={selected} api={API} tenantKey={selected} />}
                  {tab === "AI Marking Analytics" && <AiFinanceAnalyticsPanel key={selected} api={API} tenantKey={selected} />}

                  {/* ── OVERVIEW ── */}
                  {tab === "Overview" && (
                    <div style={{ display: "grid", gap: 16 }}>
                    <div className="fin-steps">
                      {[
                        [FileText, "1. Invoice", "Create an invoice under Invoices. The letterhead PDF downloads automatically.", "Invoices"],
                        [BadgeCheck, "2. Confirm payment", "When the money is in the bank or M-Pesa statement, confirm it from the invoice or under Verify payment.", "Verify Payment"],
                        [Receipt, "3. Receipt", "A receipt is generated and downloaded automatically for every confirmed payment.", "Receipts"],
                        [Coins, "4. Issue credits", "Deposit credits into this wallet against the confirmed payment.", "Issue Credits"],
                        [Undo2, "Corrections", "Reverse credits fixes an unused, delivered issuance with a mandatory reason. Reserved credits are never touched.", "Reverse Credits"],
                      ].map(([Icon, t, d, go]) => (
                        <button key={t} type="button" className="fin-step" onClick={() => switchTab(go)}>
                          <span className="dc-head-icon" style={{ width: 32, height: 32 }}><Icon size={16} /></span>
                          <span className="fin-step-title">{t}</span>
                          <span className="dc-muted" style={{ fontSize: 13, lineHeight: 1.5 }}>{d}</span>
                          <span className="fin-step-go">Open <ChevronRight size={14} /></span>
                        </button>
                      ))}
                    </div>
                    <div className="fin-doc">
                      <span className="dc-head-icon" style={{ width: 36, height: 36 }}><Settings2 size={17} /></span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="fin-step-title">Invoice &amp; receipt details</div>
                        <div className="dc-muted" style={{ fontSize: 13 }}>Upload the logo and set the company, KRA PIN, M-Pesa, bank and signature details printed on every PDF.</div>
                      </div>
                      <Button Icon={Settings2} onClick={openSettings}>Edit details</Button>
                    </div>
                    <div className="fin-doc">
                      <span className="dc-head-icon" style={{ width: 36, height: 36 }}><FileType2 size={17} /></span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="fin-step-title">Letterhead template</div>
                        <div className="dc-muted" style={{ fontSize: 13 }}>Word letterhead for letters, quotations and statements, built from your invoice &amp; receipt details so the logo, address, KRA PIN and bank details always match.</div>
                      </div>
                      <Button Icon={Download} loading={letterheadBusy} onClick={downloadLetterhead}>Download .docx</Button>
                    </div>
                    </div>
                  )}

                  {/* ── INVOICES ── */}
                  {tab === "Invoices" && (
                    <div style={{ display: "grid", gap: 24 }}>
                      <form onSubmit={submitCreateInvoice} className="fin-split">
                        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
                          <div>
                            <h3 className="fin-h">New invoice</h3>
                            <p className="dc-muted fin-p">The letterhead PDF downloads as soon as the invoice is created.</p>
                          </div>

                          <div className="dc-field">
                            <span className="dc-field-label">What is this invoice for?</span>
                            <div className="fin-seg" role="radiogroup" aria-label="Invoice type">
                              {[["credits", "Exam credits"], ["custom", "Other charges"]].map(([val, text]) => (
                                <button key={val} type="button" role="radio" aria-checked={invoiceForm.invoiceType === val}
                                  className={invoiceForm.invoiceType === val ? "is-active" : ""}
                                  onClick={() => setInvoiceForm({ ...invoiceForm, invoiceType: val })}>{text}</button>
                              ))}
                            </div>
                          </div>

                          {invoiceForm.invoiceType === "credits" ? (
                            <div className="dc-form-2">
                              <label className="dc-field">
                                <span className="dc-field-label">Credit quantity</span>
                                <input className="dc-input" type="number" min="1" step="1" required placeholder="e.g. 250"
                                  value={invoiceForm.creditQuantity} onChange={(e) => setInvoiceForm({ ...invoiceForm, creditQuantity: e.target.value })} />
                              </label>
                              <label className="dc-field">
                                <span className="dc-field-label">Unit price</span>
                                <input className="dc-input" type="number" min="0.01" step="0.01" required placeholder="e.g. 350"
                                  value={invoiceForm.unitPrice} onChange={(e) => setInvoiceForm({ ...invoiceForm, unitPrice: e.target.value })} />
                              </label>
                            </div>
                          ) : (
                            <div className="dc-field">
                              <span className="dc-field-label">Line items</span>
                              <span className="dc-field-hint" style={{ marginTop: -2 }}>Printed on the invoice. No exam credits are involved.</span>
                              <div className="fin-items">
                                <div className="fin-item fin-item-head" aria-hidden="true">
                                  <span>Description</span><span>Qty</span><span>Unit price</span><span />
                                </div>
                                {invoiceForm.items.map((it, idx) => (
                                  <div key={idx} className="fin-item">
                                    <input className="dc-input" maxLength={200} required placeholder="e.g. Setup and training fee" aria-label={`Item ${idx + 1} description`}
                                      value={it.description} onChange={(e) => setItem(idx, { description: e.target.value })} />
                                    <input className="dc-input" type="number" min="0.01" step="0.01" required placeholder="Qty" aria-label={`Item ${idx + 1} quantity`}
                                      value={it.quantity} onChange={(e) => setItem(idx, { quantity: e.target.value })} />
                                    <input className="dc-input" type="number" min="0.01" step="0.01" required placeholder="0.00" aria-label={`Item ${idx + 1} unit price`}
                                      value={it.unitPrice} onChange={(e) => setItem(idx, { unitPrice: e.target.value })} />
                                    <button type="button" className="dc-icon-btn" disabled={invoiceForm.items.length <= 1}
                                      onClick={() => removeItem(idx)} aria-label={`Remove item ${idx + 1}`} title="Remove item"><Trash2 size={15} /></button>
                                  </div>
                                ))}
                              </div>
                              <div>
                                <Button size="sm" Icon={Plus} disabled={invoiceForm.items.length >= 20} onClick={addItem}>Add item</Button>
                              </div>
                            </div>
                          )}

                          <div className="dc-form-2">
                            <label className="dc-field">
                              <span className="dc-field-label">Currency</span>
                              <input className="dc-input" maxLength={3} value={invoiceForm.currency} onChange={(e) => setInvoiceForm({ ...invoiceForm, currency: e.target.value.toUpperCase() })} />
                            </label>
                            <label className="dc-field">
                              <span className="dc-field-label">Tax rate % <span className="dc-muted">(optional)</span></span>
                              <input className="dc-input" type="number" min="0" max="100" step="0.01" placeholder="e.g. 16"
                                value={invoiceForm.taxRate} onChange={(e) => setInvoiceForm({ ...invoiceForm, taxRate: e.target.value })} />
                            </label>
                            <label className="dc-field">
                              <span className="dc-field-label">Due date <span className="dc-muted">(optional)</span></span>
                              <input className="dc-input" type="date" value={invoiceForm.dueDate} onChange={(e) => setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })} />
                            </label>
                            <label className="dc-field">
                              <span className="dc-field-label">Notes <span className="dc-muted">(printed on the invoice)</span></span>
                              <input className="dc-input" maxLength={500} value={invoiceForm.notes} onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })} />
                            </label>
                          </div>
                        </div>

                        {/* live summary */}
                        <aside className="fin-summary" aria-label="Invoice summary">
                          <div className="fin-summary-head">
                            <span className="dc-eyebrow" style={{ margin: 0 }}>Bill to</span>
                            <strong>{instName}</strong>
                          </div>
                          <dl className="fin-dl">
                            <div><dt>Type</dt><dd>{invoiceForm.invoiceType === "custom" ? `Other charges · ${invoiceForm.items.length} item${invoiceForm.items.length === 1 ? "" : "s"}` : "Exam credits"}</dd></div>
                            <div><dt>Due</dt><dd>{invoiceForm.dueDate ? new Date(invoiceForm.dueDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "On receipt"}</dd></div>
                            <div><dt>Subtotal</dt><dd className="dc-num">{invoiceSubtotal === null ? "—" : money(invoiceForm.currency || "KES", invoiceSubtotal)}</dd></div>
                            <div><dt>Tax{invoiceForm.taxRate ? ` (${invoiceForm.taxRate}%)` : ""}</dt><dd className="dc-num">{invoiceSubtotal === null ? "—" : money(invoiceForm.currency || "KES", invoicePreviewTotal - invoiceSubtotal)}</dd></div>
                          </dl>
                          <div className="fin-total">
                            <span>Total</span>
                            <strong className="dc-num">{invoicePreviewTotal === null ? "—" : money(invoiceForm.currency || "KES", invoicePreviewTotal)}</strong>
                          </div>
                          <Button type="submit" variant="primary" Icon={FileDown} loading={busy} disabled={busy} style={{ width: "100%", justifyContent: "center" }}>
                            {busy ? "Creating…" : "Create invoice & download"}
                          </Button>
                        </aside>
                      </form>

                      {confirmTarget && (
                        <form id="fin-callout" onSubmit={submitConfirmInvoicePayment} className="fin-callout">
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
                            <div>
                              <h3 className="fin-h">Confirm payment for {confirmTarget.invoice_number}</h3>
                              <p className="dc-muted fin-p">
                                {money(confirmTarget.currency, confirmTarget.total_amount)} · Only confirm once the money shows in the bank or M-Pesa statement. This marks the invoice paid and downloads the receipt.
                              </p>
                            </div>
                            <Badge tone="warning">Awaiting confirmation</Badge>
                          </div>
                          <div className="fin-form-3">
                            <label className="dc-field">
                              <span className="dc-field-label">Method</span>
                              <input className="dc-input" placeholder="Bank transfer, M-Pesa…" value={confirmForm.method} onChange={(e) => setConfirmForm({ ...confirmForm, method: e.target.value })} />
                            </label>
                            <label className="dc-field">
                              <span className="dc-field-label">Payment reference</span>
                              <input className="dc-input" placeholder="Leave blank to auto-generate" value={confirmForm.paymentReference} onChange={(e) => setConfirmForm({ ...confirmForm, paymentReference: e.target.value })} />
                            </label>
                            <label className="dc-field">
                              <span className="dc-field-label">Notes</span>
                              <input className="dc-input" value={confirmForm.notes} onChange={(e) => setConfirmForm({ ...confirmForm, notes: e.target.value })} />
                            </label>
                          </div>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <Button type="submit" variant="primary" Icon={BadgeCheck} loading={busy} disabled={busy}>{busy ? "Confirming…" : "Confirm payment & download receipt"}</Button>
                            <Button onClick={() => setConfirmTarget(null)}>Cancel</Button>
                          </div>
                        </form>
                      )}

                      {voidTarget && (
                        <form id="fin-callout" onSubmit={(e) => { e.preventDefault(); submitVoidInvoice(voidTarget, voidReason); }} className="fin-callout" data-tone="danger">
                          <div>
                            <h3 className="fin-h">Void invoice {voidTarget.invoice_number}</h3>
                            <p className="dc-muted fin-p">{money(voidTarget.currency, voidTarget.total_amount)} · A voided invoice is cancelled and can no longer be paid. The reason is recorded in the audit log.</p>
                          </div>
                          <label className="dc-field" style={{ maxWidth: 560 }}>
                            <span className="dc-field-label">Reason (required)</span>
                            <input className="dc-input" required autoFocus value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="e.g. Duplicate of INV-2026-0008" />
                          </label>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <Button type="submit" variant="danger" Icon={Ban} loading={busy} disabled={busy || !voidReason.trim()}>Void invoice</Button>
                            <Button onClick={() => setVoidTarget(null)}>Cancel</Button>
                          </div>
                        </form>
                      )}

                      <div>
                        <h3 className="fin-h" style={{ marginBottom: 10 }}>Invoices</h3>
                        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
                          <table className="dc-table" aria-label="Invoices">
                            <thead>
                              <tr><th>Number</th><th>For</th><th style={{ textAlign: "right" }}>Total</th><th>Status</th><th>Due</th><th style={{ textAlign: "right" }}>Actions</th></tr>
                            </thead>
                            <tbody>
                              {invoices.map((inv) => (
                                <tr key={inv.id}>
                                  <td className="dc-num" style={{ fontWeight: 500 }}>{inv.invoice_number}</td>
                                  <td>{invoiceFor(inv)}</td>
                                  <td className="dc-num" style={{ textAlign: "right" }}>{money(inv.currency, inv.total_amount)}</td>
                                  <td><Badge tone={statusTone(inv.status)} style={{ textTransform: "capitalize" }}>{inv.status}</Badge></td>
                                  <td className="dc-num">{inv.due_date ? new Date(inv.due_date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "On receipt"}</td>
                                  <td>
                                    <div className="fin-actions">
                                      <Button size="sm" Icon={Download} onClick={() => manualDownload(invoicePath(inv), `${inv.invoice_number}.pdf`)}>PDF</Button>
                                      {inv.status === "issued" && (
                                        <>
                                          <Button size="sm" Icon={BadgeCheck} onClick={() => { setVoidTarget(null); setConfirmTarget(inv); setConfirmForm({ method: "", paymentReference: "", notes: "" }); revealCallout(); }}>Confirm payment</Button>
                                          <Button size="sm" variant="ghost" Icon={Ban} disabled={busy} onClick={() => { setConfirmTarget(null); setVoidReason(""); setVoidTarget(inv); revealCallout(); }}>Void</Button>
                                        </>
                                      )}
                                      {inv.status === "paid" && inv.receipt_id && (
                                        <Button size="sm" Icon={Receipt} onClick={() => manualDownload(receiptPath({ id: inv.receipt_id }), "receipt.pdf")}>Receipt</Button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                              {!invoices.length && <EmptyRow cols={6} text="No invoices yet." />}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── RECEIPTS ── */}
                  {tab === "Receipts" && (
                    <div style={{ display: "grid", gap: 12 }}>
                      <p className="dc-muted fin-p">A receipt is generated automatically each time a payment is confirmed. Payments confirmed before receipts existed can still get one from Verify payment.</p>
                      <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
                        <table className="dc-table" aria-label="Receipts">
                          <thead>
                            <tr><th>Receipt</th><th>Payment ref</th><th>Invoice</th><th style={{ textAlign: "right" }}>Amount</th><th>Date</th><th style={{ textAlign: "right" }}>Actions</th></tr>
                          </thead>
                          <tbody>
                            {receipts.map((r) => (
                              <tr key={r.id}>
                                <td className="dc-num" style={{ fontWeight: 500 }}>{r.receipt_number}</td>
                                <td className="dc-num">{r.payment_reference}</td>
                                <td className="dc-num">{r.invoice_number || "—"}</td>
                                <td className="dc-num" style={{ textAlign: "right" }}>{money(r.currency, r.amount)}</td>
                                <td className="dc-num">{fmtDay(r.issued_at)}</td>
                                <td><div className="fin-actions"><Button size="sm" Icon={Download} onClick={() => manualDownload(receiptPath(r), `${r.receipt_number}.pdf`)}>PDF</Button></div></td>
                              </tr>
                            ))}
                            {!receipts.length && <EmptyRow cols={6} text="No receipts yet." />}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* ── VERIFY PAYMENT ── */}
                  {tab === "Verify Payment" && (
                    <div style={{ display: "grid", gap: 24 }}>
                      <form onSubmit={submitVerifyPayment} style={{ display: "grid", gap: 16 }}>
                        <div>
                          <h3 className="fin-h">Record a payment</h3>
                          <p className="dc-muted fin-p">Records a manually confirmed payment, issues its receipt and downloads it. Attach an invoice to mark it paid.</p>
                        </div>
                        <div className="dc-form-2">
                          <label className="dc-field is-full">
                            <span className="dc-field-label">Settles invoice <span className="dc-muted">(optional)</span></span>
                            <select className="dc-select" value={payForm.invoiceId} onChange={(e) => selectInvoiceForPayment(e.target.value)}>
                              <option value="">Payment not tied to an invoice</option>
                              {invoices.filter((i) => i.status === "issued").map((i) => (
                                <option key={i.id} value={i.id}>{i.invoice_number} · {money(i.currency, i.total_amount)}</option>
                              ))}
                            </select>
                          </label>
                          <label className="dc-field">
                            <span className="dc-field-label">Amount{payForm.invoiceId ? " (defaults to the invoice total)" : ""}</span>
                            <input className="dc-input" type="number" min="0.01" step="0.01" required={!payForm.invoiceId}
                              value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
                          </label>
                          <label className="dc-field">
                            <span className="dc-field-label">Currency</span>
                            <input className="dc-input" value={payForm.currency} onChange={(e) => setPayForm({ ...payForm, currency: e.target.value })} />
                          </label>
                          <label className="dc-field">
                            <span className="dc-field-label">Method</span>
                            <input className="dc-input" placeholder="Bank transfer, M-Pesa…" value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} />
                          </label>
                          <label className="dc-field">
                            <span className="dc-field-label">Payment reference</span>
                            <input className="dc-input" placeholder="Leave blank to auto-generate" value={payForm.paymentReference} onChange={(e) => setPayForm({ ...payForm, paymentReference: e.target.value })} />
                          </label>
                          <label className="dc-field is-full">
                            <span className="dc-field-label">Notes</span>
                            <input className="dc-input" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} />
                          </label>
                        </div>
                        <div>
                          <Button type="submit" variant="primary" Icon={BadgeCheck} loading={busy} disabled={busy}>{busy ? "Verifying…" : "Verify payment & download receipt"}</Button>
                        </div>
                      </form>

                      <div>
                        <h3 className="fin-h" style={{ marginBottom: 10 }}>Verified payments</h3>
                        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
                          <table className="dc-table" aria-label="Verified payments">
                            <thead><tr><th>Reference</th><th style={{ textAlign: "right" }}>Amount</th><th>Method</th><th>Verified</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
                            <tbody>
                              {payments.map((p) => (
                                <tr key={p.id}>
                                  <td className="dc-num" style={{ fontWeight: 500 }}>{p.payment_reference}</td>
                                  <td className="dc-num" style={{ textAlign: "right" }}>{money(p.currency, p.amount)}</td>
                                  <td>{p.method || "—"}</td>
                                  <td className="dc-num">{fmtDateTime(p.verified_at)}</td>
                                  <td>
                                    <div className="fin-actions">
                                      <Button size="sm" Icon={Receipt}
                                        onClick={() => manualDownload(`/finance/institutions/${selected}/payments/${p.id}/receipt`, `receipt-${p.payment_reference}.pdf`)}>
                                        Receipt
                                      </Button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                              {!payments.length && <EmptyRow cols={5} text="No verified payments yet." />}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── ISSUE CREDITS ── */}
                  {tab === "Issue Credits" && (
                    <form onSubmit={submitIssueCredits} style={{ display: "grid", gap: 16 }}>
                      <div>
                        <h3 className="fin-h">Issue credits</h3>
                        <p className="dc-muted fin-p">Deposits credits into this institution's wallet, normally against a verified payment.</p>
                      </div>
                      <div className="dc-form-2">
                        <label className="dc-field is-full">
                          <span className="dc-field-label">Linked payment <span className="dc-muted">(optional)</span></span>
                          <select className="dc-select" value={issueForm.paymentId} onChange={(e) => { setIssueForm({ ...issueForm, paymentId: e.target.value }); setIssueConfirming(false); }}>
                            <option value="">None</option>
                            {payments.map((p) => (
                              <option key={p.id} value={p.id}>{p.payment_reference} · {money(p.currency, p.amount)}</option>
                            ))}
                          </select>
                        </label>
                        <label className="dc-field">
                          <span className="dc-field-label">Credit quantity</span>
                          <input className="dc-input" type="number" min="1" step="1" required
                            value={issueForm.creditQuantity} onChange={(e) => { setIssueForm({ ...issueForm, creditQuantity: e.target.value }); setIssueConfirming(false); }} />
                        </label>
                        <label className="dc-field">
                          <span className="dc-field-label">Unit price <span className="dc-muted">(wholesale price snapshot)</span></span>
                          <input className="dc-input" type="number" min="0" step="0.01"
                            value={issueForm.unitPrice} onChange={(e) => setIssueForm({ ...issueForm, unitPrice: e.target.value })} />
                        </label>
                        <label className="dc-field is-full">
                          <span className="dc-field-label">Notes</span>
                          <input className="dc-input" value={issueForm.notes} onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })} />
                        </label>
                      </div>
                      {issueConfirming && (
                        <div className="dc-inline" data-tone="warning" style={{ marginTop: 0 }}>
                          <AlertTriangle size={16} color="var(--warning)" />
                          <span>Issue <strong>{issueForm.creditQuantity || 0}</strong> credit(s) to {instName}? This can only be undone with a reversal.</span>
                        </div>
                      )}
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <Button type="submit" variant="primary" Icon={Coins} loading={busy} disabled={busy}>
                          {busy ? "Issuing…" : issueConfirming ? "Confirm & issue" : "Review & issue"}
                        </Button>
                        {issueConfirming && <Button onClick={() => setIssueConfirming(false)}>Cancel</Button>}
                      </div>
                    </form>
                  )}

                  {/* ── REVERSE CREDITS ── */}
                  {tab === "Reverse Credits" && (
                    <div style={{ display: "grid", gap: 24 }}>
                      <form onSubmit={submitReverseCredits} style={{ display: "grid", gap: 16 }}>
                        <div>
                          <h3 className="fin-h">Reverse credits</h3>
                          <p className="dc-muted fin-p">Corrects an unused, already-delivered issuance. Credits reserved for a funded examination are never touched.</p>
                        </div>
                        <div className="dc-form-2">
                          <label className="dc-field is-full">
                            <span className="dc-field-label">Issuance</span>
                            <select className="dc-select" required value={reverseForm.issuanceId} onChange={(e) => setReverseForm({ ...reverseForm, issuanceId: e.target.value })}>
                              <option value="">Select an issuance</option>
                              {issuances.filter((i) => i.state === "delivered" || i.state === "reconciled").map((i) => (
                                <option key={i.id} value={i.id}>
                                  {i.issuance_reference} · {i.credit_quantity - i.reversed_quantity} reversible of {i.credit_quantity}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="dc-field">
                            <span className="dc-field-label">Quantity to reverse</span>
                            <input className="dc-input" type="number" min="1" step="1" required
                              value={reverseForm.quantity} onChange={(e) => setReverseForm({ ...reverseForm, quantity: e.target.value })} />
                          </label>
                          <label className="dc-field">
                            <span className="dc-field-label">Reason (required)</span>
                            <input className="dc-input" required value={reverseForm.reason} onChange={(e) => setReverseForm({ ...reverseForm, reason: e.target.value })} />
                          </label>
                        </div>
                        <div>
                          <Button type="submit" variant="danger" Icon={Undo2} loading={busy} disabled={busy}>{busy ? "Reversing…" : "Reverse credits"}</Button>
                        </div>
                      </form>

                      <div>
                        <h3 className="fin-h" style={{ marginBottom: 10 }}>Issuances</h3>
                        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
                          <table className="dc-table" aria-label="Issuances">
                            <thead><tr><th>Reference</th><th style={{ textAlign: "right" }}>Qty</th><th style={{ textAlign: "right" }}>Reversed</th><th>State</th></tr></thead>
                            <tbody>
                              {issuances.map((i) => (
                                <tr key={i.id}>
                                  <td className="dc-num" style={{ fontWeight: 500 }}>{i.issuance_reference}</td>
                                  <td className="dc-num" style={{ textAlign: "right" }}>{i.credit_quantity}</td>
                                  <td className="dc-num" style={{ textAlign: "right" }}>{i.reversed_quantity}</td>
                                  <td><Badge tone={i.state === "delivered" || i.state === "reconciled" ? "success" : i.state === "reversed" ? "danger" : undefined} style={{ textTransform: "capitalize" }}>{i.state}</Badge></td>
                                </tr>
                              ))}
                              {!issuances.length && <EmptyRow cols={4} text="No issuances yet." />}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── LEDGER ── */}
                  {tab === "Ledger" && (
                    <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
                      <table className="dc-table" aria-label="Credit ledger">
                        <thead><tr><th>Type</th><th style={{ textAlign: "right" }}>Change</th><th style={{ textAlign: "right" }}>Available after</th><th style={{ textAlign: "right" }}>Reserved after</th><th>When</th></tr></thead>
                        <tbody>
                          {ledger.map((l) => (
                            <tr key={l.id}>
                              <td style={{ textTransform: "capitalize" }}>{String(l.entry_type || "").replace(/_/g, " ")}</td>
                              <td className="dc-num" style={{ textAlign: "right", fontWeight: 600, color: l.credit_delta > 0 ? "var(--success)" : l.credit_delta < 0 ? "var(--destructive)" : undefined }}>
                                {l.credit_delta > 0 ? `+${l.credit_delta}` : l.credit_delta}
                              </td>
                              <td className="dc-num" style={{ textAlign: "right" }}>{l.available_after}</td>
                              <td className="dc-num" style={{ textAlign: "right" }}>{l.reserved_after}</td>
                              <td className="dc-num">{fmtDateTime(l.createdAt)}</td>
                            </tr>
                          ))}
                          {!ledger.length && <EmptyRow cols={5} text="No ledger entries yet." />}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* ── AUDIT LOG ── */}
                  {tab === "Audit Log" && (
                    <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
                      <table className="dc-table" aria-label="Audit log">
                        <thead><tr><th>Action</th><th>Actor</th><th>When</th></tr></thead>
                        <tbody>
                          {auditLog.map((a) => (
                            <tr key={a.id}>
                              <td>{a.action}</td>
                              <td><span style={{ textTransform: "capitalize" }}>{a.actor_role || "—"}</span> <span className="dc-muted dc-num">#{a.actor_id ?? "—"}</span></td>
                              <td className="dc-num">{fmtDateTime(a.createdAt)}</td>
                            </tr>
                          ))}
                          {!auditLog.length && <EmptyRow cols={3} text="No audit entries yet." />}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </Panel>
            </>
          )}
        </div>
      </div>
    </Screen>
  );
}

export default function FinanceDashboard() {
  return (
    <ConfirmProvider>
      <FinanceDashboardPage />
    </ConfirmProvider>
  );
}
