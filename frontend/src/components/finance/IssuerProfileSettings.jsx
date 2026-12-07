import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ImagePlus, Trash2, Save, FileText, Receipt, RotateCcw, Building2, Landmark, Smartphone, PenLine,
  ScrollText, Palette, ShieldCheck, Upload, ServerCrash, RefreshCw, FileType2,
} from "lucide-react";
import API from "../../api";
import { Button, Badge, Skeleton, Switch, useConfirm, useDashboardStyles } from "../dashboard/DashboardKit";

/* =========================================================================
   INVOICE & RECEIPT DETAILS  (Finance → "Invoice & receipt details")
   ─────────────────────────────────────────────────────────────────────
   Edits the issuer profile printed on every invoice and receipt PDF:
   logo, brand colour, company + legal details, M-Pesa / bank payment
   details, signatory + signature image, and the standard wording.

   Backend: routes/financeIssuer.routes.js
     GET/PUT  /finance/issuer-profile
     GET/POST/DELETE /finance/issuer-profile/:kind   (logo | signature)
     POST     /finance/issuer-profile/preview/:type  (invoice | receipt)

   Images are stored as soon as they are uploaded; text fields are stored
   with "Save details". "Preview" builds a sample PDF from the form as it
   is now (saved or not), so changes can be checked before saving.
========================================================================= */

const EMPTY = {
  name: "", tagline: "", addressLines: [], phone: "", email: "", website: "",
  taxPin: "", regNo: "", vatNo: "",
  bank: { name: "", branch: "", accountName: "", accountNumber: "", swift: "", code: "" },
  mpesa: { paybill: "", till: "" },
  signatory: { name: "", title: "" },
  primary: "#8B1E2D",
  terms: "", receiptNote: "", invoiceFooter: "", receiptFooter: "",
  showQr: true, showSignatureLine: true, logoIncludesName: false,
};

const MAX_BYTES = 2 * 1024 * 1024;
const ACCEPT = ["image/png", "image/jpeg"];

const SET_CSS = `
.ips { display: grid; grid-template-columns: minmax(0, 1fr) minmax(300px, 400px); gap: 28px; align-items: start; }
@media (max-width: 1100px) { .ips { grid-template-columns: minmax(0, 1fr); } }
.ips-form { display: grid; gap: 0; min-width: 0; }
.ips-sec { display: grid; grid-template-columns: minmax(180px, 240px) minmax(0, 1fr); gap: 24px; padding: 22px 0; border-top: 1px solid var(--border); }
.ips-sec:first-child { border-top: 0; padding-top: 4px; }
@media (max-width: 760px) { .ips-sec { grid-template-columns: minmax(0, 1fr); gap: 12px; } }
.ips-sec-head { display: flex; gap: 10px; align-items: flex-start; }
.ips-sec-title { font-weight: 600; font-size: 14px; color: var(--text); }
.ips-sec-desc { font-size: 13px; color: var(--text-muted); line-height: 1.5; margin-top: 2px; }
.ips-fields { display: grid; gap: 14px; min-width: 0; }
.ips-form-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
@media (max-width: 900px) { .ips-form-3 { grid-template-columns: minmax(0, 1fr); } }
.ips-img { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
.ips-img-box { width: 168px; height: 84px; border: 1px dashed var(--border-strong, var(--border)); border-radius: var(--radius-sm, 10px); display: grid; place-items: center; background: #fff; overflow: hidden; flex-shrink: 0; }
.ips-img-box img { max-width: 92%; max-height: 80%; object-fit: contain; }
.ips-img-box.is-empty { background: var(--hover); color: var(--text-muted); font-size: 12px; text-align: center; padding: 8px; }
.ips-img-actions { display: grid; gap: 8px; justify-items: start; }
.ips-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); }
.ips-row-text { font-size: 13.5px; color: var(--text); }
.ips-row-sub { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
.ips-color { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.ips-color input[type=color] { flex-shrink: 0; }
.ips-color input[type=color] { width: 44px; height: 38px; padding: 2px; border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); background: var(--card); cursor: pointer; }
.ips-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; justify-content: space-between; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); background: var(--card); margin-bottom: 8px; position: sticky; top: 0; z-index: 2; box-shadow: 0 -12px 0 0 var(--card), var(--shadow-sm); }
.ips-bar-btns { display: flex; gap: 8px; flex-wrap: wrap; }
@media (max-width: 760px) { .ips-bar { position: static; box-shadow: none; } }
.ips-side { position: sticky; top: 12px; display: grid; gap: 10px; }
@media (max-width: 1100px) { .ips-side { position: static; } }
/* paper preview — always white, like the printed page */
.ips-paper { background: #fff; color: #0f172a; border: 1px solid var(--border); border-radius: 8px; padding: 22px 22px 14px; font-family: Helvetica, Arial, sans-serif; box-shadow: 0 1px 2px rgba(15,23,42,.06); }
.ips-lh { display: flex; justify-content: space-between; gap: 14px; padding-bottom: 12px; border-bottom: 1px solid #0f172a; }
.ips-lh-left { display: flex; gap: 9px; align-items: flex-start; min-width: 0; }
.ips-lh-left.is-stack { flex-direction: column; gap: 4px; }
.ips-mono { width: 34px; height: 34px; border-radius: 8px; display: grid; place-items: center; color: #fff; font-weight: 700; font-size: 17px; flex-shrink: 0; }
.ips-lh-logo { max-height: 34px; max-width: 150px; object-fit: contain; }
.ips-lh-name { font-weight: 700; font-size: 13px; line-height: 1.2; overflow-wrap: anywhere; }
.ips-lh-tag { font-size: 8.5px; margin-top: 2px; letter-spacing: .02em; }
.ips-lh-contact { font-size: 7.5px; line-height: 1.5; color: #334155; text-align: right; flex-shrink: 0; max-width: 46%; overflow-wrap: anywhere; }
.ips-doc-title { display: flex; justify-content: space-between; align-items: center; margin: 14px 0 10px; }
.ips-doc-title b { font-size: 17px; letter-spacing: .06em; }
.ips-chip { font-size: 7px; font-weight: 700; letter-spacing: .1em; padding: 3px 8px; border-radius: 999px; border: 1px solid; }
.ips-boxes { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.ips-box { border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 9px; font-size: 7.6px; line-height: 1.55; color: #334155; min-height: 74px; }
.ips-box.is-tint { background: #f8fafc; }
.ips-box-label { font-size: 6.3px; font-weight: 700; letter-spacing: .1em; color: #64748b; text-transform: uppercase; margin-bottom: 3px; }
.ips-lines { margin-top: 10px; border-top: 1px solid; font-size: 7.4px; }
.ips-lines div { display: flex; justify-content: space-between; padding: 5px 2px; border-bottom: 1px solid #e2e8f0; }
.ips-sigrow { display: flex; justify-content: flex-end; margin-top: 18px; }
.ips-sig { width: 46%; text-align: center; font-size: 7.4px; color: #64748b; }
.ips-sig img { max-height: 26px; max-width: 80%; object-fit: contain; display: block; margin: 0 auto 2px; }
.ips-sig-line { border-top: 1px solid #334155; padding-top: 4px; }
.ips-sig b { color: #0f172a; display: block; font-size: 8px; }
.ips-foot { margin-top: 16px; padding-top: 7px; border-top: 1px solid #e2e8f0; font-size: 6.6px; color: #64748b; text-align: center; line-height: 1.6; }
.ips-foot i { color: #94a3b8; }
`;

function useSetCss() {
  useEffect(() => {
    if (document.getElementById("fin-ips-css")) return;
    const el = document.createElement("style");
    el.id = "fin-ips-css";
    el.textContent = SET_CSS;
    document.head.appendChild(el);
  }, []);
}

const errText = async (err, fallback) => {
  const data = err?.response?.data;
  if (data instanceof Blob) {
    try { return JSON.parse(await data.text()).message || fallback; } catch { return fallback; }
  }
  return data?.message || fallback;
};

const setPath = (obj, key, value) => {
  const [a, b] = key.split(".");
  return b ? { ...obj, [a]: { ...obj[a], [b]: value } } : { ...obj, [a]: value };
};
const getPath = (obj, key) => key.split(".").reduce((o, k) => (o == null ? "" : o[k]), obj) ?? "";

/* ── small field helpers (module level so inputs keep focus) ── */
function Field({ label, hint, k, form, onChange, type = "text", placeholder, required, maxLength = 120, autoComplete = "off" }) {
  return (
    <label className="dc-field">
      <span className="dc-field-label">{label}{required && <span style={{ color: "var(--destructive)" }}> *</span>}</span>
      <input
        className="dc-input" type={type} value={getPath(form, k)} placeholder={placeholder}
        maxLength={maxLength} autoComplete={autoComplete} required={required}
        onChange={(e) => onChange(k, e.target.value)}
      />
      {hint && <span className="dc-field-hint">{hint}</span>}
    </label>
  );
}

function Area({ label, hint, k, form, onChange, rows = 3, placeholder, maxLength = 900 }) {
  const v = getPath(form, k);
  return (
    <label className="dc-field">
      <span className="dc-field-label">{label}</span>
      <textarea
        className="dc-input dc-textarea" rows={rows} value={v} placeholder={placeholder} maxLength={maxLength}
        onChange={(e) => onChange(k, e.target.value)}
      />
      <span className="dc-field-hint">{hint ? `${hint} · ` : ""}{v.length}/{maxLength}</span>
    </label>
  );
}

function Section({ Icon, title, desc, children }) {
  return (
    <section className="ips-sec" aria-label={title}>
      <div className="ips-sec-head">
        <span className="dc-head-icon" style={{ width: 30, height: 30, flexShrink: 0 }}><Icon size={15} /></span>
        <div>
          <div className="ips-sec-title">{title}</div>
          {desc && <div className="ips-sec-desc">{desc}</div>}
        </div>
      </div>
      <div className="ips-fields">{children}</div>
    </section>
  );
}

function ToggleRow({ title, sub, checked, onChange }) {
  return (
    <div className="ips-row">
      <div>
        <div className="ips-row-text">{title}</div>
        {sub && <div className="ips-row-sub">{sub}</div>}
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

function ImageField({ kind, label, hint, url, busy, onPick, onRemove }) {
  const ref = useRef(null);
  return (
    <div className="dc-field">
      <span className="dc-field-label">{label}</span>
      <div className="ips-img">
        <div className={`ips-img-box${url ? "" : " is-empty"}`}>
          {url ? <img src={url} alt={`${label} preview`} /> : <span>No {kind} uploaded</span>}
        </div>
        <div className="ips-img-actions">
          <input
            ref={ref} type="file" accept="image/png,image/jpeg" hidden
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPick(f); }}
          />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button size="sm" Icon={url ? Upload : ImagePlus} loading={busy} onClick={() => ref.current?.click()}>
              {url ? "Replace" : "Upload"}
            </Button>
            {url && <Button size="sm" variant="ghost" Icon={Trash2} disabled={busy} onClick={onRemove}>Remove</Button>}
          </div>
          <span className="dc-field-hint" style={{ margin: 0 }}>{hint}</span>
        </div>
      </div>
    </div>
  );
}

/* ── live paper preview (approximate; the PDF preview is exact) ── */
function PaperPreview({ form, logoUrl, signatureUrl, logoWide }) {
  const primary = /^#[0-9a-f]{6}$/i.test(form.primary) ? form.primary : "#8B1E2D";
  const contact = [
    ...(form.addressLines || []),
    [form.phone, form.email].filter(Boolean).join(" · "),
    form.website,
  ].filter(Boolean);
  const showName = !(logoUrl && form.logoIncludesName);
  const stack = logoUrl && logoWide;
  const legal = [
    form.name,
    form.regNo && `Reg. No. ${form.regNo}`,
    form.taxPin && `KRA PIN ${form.taxPin}`,
    form.vatNo && `VAT No. ${form.vatNo}`,
    form.website,
  ].filter(Boolean).join("  ·  ");
  const pay = [
    form.mpesa.paybill && <b key="pb">M-Pesa Paybill {form.mpesa.paybill} · Account: INV-0001</b>,
    form.mpesa.till && <span key="till" style={{ fontWeight: form.mpesa.paybill ? 400 : 700 }}>M-Pesa Buy Goods Till {form.mpesa.till}</span>,
    form.bank.name && <span key="bn">{form.bank.name}{form.bank.branch ? `, ${form.bank.branch}` : ""}</span>,
    form.bank.accountNumber && <span key="ac">A/C {form.bank.accountNumber} · {form.bank.accountName || form.name}</span>,
    (form.bank.swift || form.bank.code) && (
      <span key="sw" style={{ color: "#64748b" }}>
        {[form.bank.swift && `SWIFT ${form.bank.swift}`, form.bank.code && `Bank code ${form.bank.code}`].filter(Boolean).join(" · ")}
      </span>
    ),
  ].filter(Boolean);

  return (
    <div className="ips-paper" aria-label="Invoice letterhead preview" data-no-export>
      <div className="ips-lh">
        <div className={`ips-lh-left${stack ? " is-stack" : ""}`}>
          {logoUrl
            ? <img className="ips-lh-logo" src={logoUrl} alt="" style={stack ? { maxWidth: 170, maxHeight: form.logoIncludesName ? 34 : 26 } : { maxWidth: 34 }} />
            : <span className="ips-mono" style={{ background: primary }}>{(form.name || "D").trim().charAt(0).toUpperCase()}</span>}
          <div style={{ minWidth: 0 }}>
            {showName && <div className="ips-lh-name">{form.name || "Company name"}</div>}
            {form.tagline && <div className="ips-lh-tag" style={{ color: primary }}>{form.tagline}</div>}
          </div>
        </div>
        <div className="ips-lh-contact">{contact.map((l, i) => <div key={i}>{l}</div>)}</div>
      </div>

      <div className="ips-doc-title">
        <b>INVOICE</b>
        <span className="ips-chip" style={{ color: "#b45309", borderColor: "#b45309" }}>PAYMENT DUE</span>
      </div>

      <div className="ips-boxes">
        <div className="ips-box">
          <div className="ips-box-label">Billed to</div>
          <b style={{ color: "#0f172a", fontSize: 8.6 }}>Sample Institution</b>
          <div>accounts@sample.ac.ke</div>
        </div>
        <div className="ips-box is-tint">
          <div className="ips-box-label">How to pay</div>
          {pay.length ? pay.map((p, i) => <div key={i}>{p}</div>) : <span style={{ color: "#94a3b8" }}>Add M-Pesa or bank details</span>}
        </div>
      </div>

      <div className="ips-lines" style={{ borderTopColor: primary }}>
        <div><span>Examination credits</span><span>KES 87,500.00</span></div>
        <div><b>Total</b><b style={{ color: primary }}>KES 101,500.00</b></div>
      </div>

      {form.showSignatureLine && (
        <div className="ips-sigrow">
          <div className="ips-sig">
            {signatureUrl && <img src={signatureUrl} alt="" />}
            <div className="ips-sig-line">
              <b>{form.signatory.name || "Authorised signatory"}</b>
              {form.signatory.title || "Finance Office"}, {form.name}
            </div>
          </div>
        </div>
      )}

      <div className="ips-foot">
        <div>{legal}</div>
        {form.invoiceFooter && <i>{form.invoiceFooter}</i>}
      </div>
    </div>
  );
}

/* ── main ── */
export default function IssuerProfileSettings({ onNotice, onDirtyChange }) {
  useDashboardStyles();
  useSetCss();
  const askConfirm = useConfirm();

  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY);
  const [savedForm, setSavedForm] = useState(EMPTY);
  const [addressText, setAddressText] = useState("");
  const [meta, setMeta] = useState({ saved: false, updatedAt: null, updatedBy: null });
  const [images, setImages] = useState({ logo: null, signature: null });
  const [logoWide, setLogoWide] = useState(false);
  const [busy, setBusy] = useState(""); // "save" | "logo" | "signature" | "preview-invoice" | ...
  const [error, setError] = useState("");
  const [missingApi, setMissingApi] = useState(false); // backend routes not mounted / not deployed
  const [diag, setDiag] = useState(null); // what the server actually answered, shown on the setup screen
  const [reloadKey, setReloadKey] = useState(0);

  const urlsRef = useRef({});
  useEffect(() => () => Object.values(urlsRef.current).forEach((u) => u && URL.revokeObjectURL(u)), []);

  const loadImage = useCallback(async (kind, exists) => {
    if (urlsRef.current[kind]) URL.revokeObjectURL(urlsRef.current[kind]);
    urlsRef.current[kind] = null;
    if (!exists) { setImages((s) => ({ ...s, [kind]: null })); if (kind === "logo") setLogoWide(false); return; }
    try {
      const res = await API.get(`/finance/issuer-profile/${kind}`, { responseType: "blob", params: { t: Date.now() } });
      const url = URL.createObjectURL(res.data);
      urlsRef.current[kind] = url;
      setImages((s) => ({ ...s, [kind]: url }));
      if (kind === "logo") {
        const img = new Image();
        img.onload = () => setLogoWide(img.naturalWidth / Math.max(1, img.naturalHeight) >= 1.6);
        img.src = url;
      }
    } catch {
      setImages((s) => ({ ...s, [kind]: null }));
    }
  }, []);

  const applySnapshot = useCallback((data, { keepForm = false } = {}) => {
    const p = { ...EMPTY, ...data.profile, bank: { ...EMPTY.bank, ...data.profile?.bank }, mpesa: { ...EMPTY.mpesa, ...data.profile?.mpesa }, signatory: { ...EMPTY.signatory, ...data.profile?.signatory } };
    setSavedForm(p);
    if (!keepForm) { setForm(p); setAddressText((p.addressLines || []).join("\n")); }
    setMeta({ saved: data.saved, updatedAt: data.updatedAt, updatedBy: data.updatedBy });
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError("");
      setMissingApi(false);
      try {
        const res = await API.get("/finance/issuer-profile");
        if (!alive) return;
        if (!res.data || typeof res.data !== "object" || !res.data.profile) {
          setDiag({ status: res.status || 200, url: `${res.config?.baseURL || ""}${res.config?.url || ""}`, body: typeof res.data === "string" ? res.data.slice(0, 300) : JSON.stringify(res.data).slice(0, 300) });
          setMissingApi(true);
          return;
        }
        applySnapshot(res.data);
        await Promise.all([loadImage("logo", res.data.images?.logo), loadImage("signature", res.data.images?.signature)]);
      } catch (err) {
        if (!alive) return;
        const r = err?.response;
        let body = r?.data;
        if (body instanceof Blob) { try { body = await body.text(); } catch { body = ""; } }
        if (body && typeof body === "object") body = JSON.stringify(body);
        const info = {
          status: r?.status || "no response",
          url: `${err?.config?.baseURL || ""}${err?.config?.url || "/finance/issuer-profile"}`,
          body: String(body || err?.message || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300),
        };
        setDiag(info);
        if (r?.status === 404) setMissingApi(true);
        else setError(`${await errText(err, "Could not load the invoice details.")} (HTTP ${info.status})`);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [applySnapshot, loadImage, reloadKey]);

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(savedForm), [form, savedForm]);
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);

  const change = (k, v) => setForm((f) => setPath(f, k, v));
  const changeAddress = (text) => {
    const lines = text.split(/\r?\n/).slice(0, 4);
    setAddressText(lines.join("\n"));
    setForm((f) => ({ ...f, addressLines: lines.map((l) => l.trim()).filter(Boolean) }));
  };

  const payload = () => ({ ...form, addressLines: form.addressLines });

  const save = async (e) => {
    e?.preventDefault();
    setError("");
    if (!form.name.trim()) { setError("Company name is required."); return; }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) { setError("Enter a valid email address."); return; }
    setBusy("save");
    try {
      const res = await API.put("/finance/issuer-profile", { profile: payload() });
      applySnapshot(res.data);
      onNotice?.(res.data.message || "Invoice and receipt details saved.");
    } catch (err) {
      setError(await errText(err, "Could not save the details."));
    } finally {
      setBusy("");
    }
  };

  const discard = async () => {
    if (!(await askConfirm("Discard the changes you have not saved?", { confirmLabel: "Discard changes", danger: true }))) return;
    setForm(savedForm);
    setAddressText((savedForm.addressLines || []).join("\n"));
    setError("");
  };

  const upload = async (kind, file) => {
    setError("");
    if (!ACCEPT.includes(file.type)) { setError("Use a PNG or JPG image. SVG, WebP and GIF cannot be printed on PDFs."); return; }
    if (file.size > MAX_BYTES) { setError("That image is larger than 2 MB. Export a smaller PNG or JPG."); return; }
    setBusy(kind);
    try {
      const res = await API.post(`/finance/issuer-profile/${kind}`, file, { headers: { "Content-Type": file.type } });
      applySnapshot(res.data, { keepForm: true });
      await loadImage(kind, true);
      onNotice?.(res.data.message || (kind === "logo" ? "Logo uploaded." : "Signature uploaded."));
    } catch (err) {
      setError(await errText(err, "Upload failed."));
    } finally {
      setBusy("");
    }
  };

  const removeImage = async (kind) => {
    const what = kind === "logo" ? "logo" : "signature image";
    if (!(await askConfirm(`Remove the ${what}? New PDFs will be printed without it.`, { confirmLabel: "Remove", danger: true }))) return;
    setError("");
    setBusy(kind);
    try {
      const res = await API.delete(`/finance/issuer-profile/${kind}`);
      applySnapshot(res.data, { keepForm: true });
      await loadImage(kind, false);
      onNotice?.(res.data.message || "Image removed.");
    } catch (err) {
      setError(await errText(err, "Could not remove the image."));
    } finally {
      setBusy("");
    }
  };

  const preview = async (type) => {
    setError("");
    setBusy(`preview-${type}`);
    try {
      const res = await API.post(`/finance/issuer-profile/preview/${type}`, { profile: payload() }, { responseType: "blob" });
      const isDocx = type === "letterhead";
      const m = /filename="?([^";]+)"?/i.exec(res.headers?.["content-disposition"] || "");
      const url = URL.createObjectURL(new Blob([res.data], {
        type: isDocx ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf",
      }));
      const a = document.createElement("a");
      a.href = url;
      a.download = m ? m[1] : isDocx ? "Letterhead.docx" : `sample-${type}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setError(await errText(err, type === "letterhead" ? "Could not build the letterhead." : "Could not build the sample PDF."));
    } finally {
      setBusy("");
    }
  };

  if (loading) {
    return (
      <div style={{ display: "grid", gap: 14 }}>
        <Skeleton h={48} />
        <Skeleton h={180} />
        <Skeleton h={180} />
      </div>
    );
  }

  if (missingApi) {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="ips-row" style={{ alignItems: "flex-start", justifyContent: "flex-start", padding: 16 }}>
          <span className="dc-head-icon" style={{ width: 34, height: 34, flexShrink: 0 }}><ServerCrash size={16} /></span>
          <div style={{ display: "grid", gap: 4 }}>
            <div className="ips-sec-title">The server does not have the invoice details routes yet</div>
            <div className="ips-sec-desc">
              The API answered <b>404</b> for <code>/finance/issuer-profile</code>. Invoices and receipts still work and keep using the
              built-in details. To turn this page on, finish the backend setup and redeploy.
            </div>
          </div>
        </div>
        <ol className="ips-sec-desc" style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 8, color: "var(--text)" }}>
          <li>Copy <code>services/issuerProfile.service.js</code>, <code>controllers/financeIssuer.controller.js</code> and <code>routes/financeIssuer.routes.js</code> into the backend.</li>
          <li>In <code>routes/finance.js</code>, after the line that creates <code>router</code>, add:<br />
            <code>require("./financeIssuer.routes")(router, protect, financeOnly);</code></li>
          <li>Commit, push and redeploy the backend. Check the deploy log for errors.</li>
        </ol>
        {diag && (
          <div className="ips-row" style={{ display: "grid", gap: 6, justifyContent: "stretch" }}>
            <div className="ips-row-sub" style={{ marginTop: 0 }}>What the server answered (send this to your developer)</div>
            <code style={{ fontSize: 12.5, overflowWrap: "anywhere", whiteSpace: "pre-wrap", color: "var(--text)" }}>
              {`GET ${diag.url}\nHTTP ${diag.status}\n${diag.body || "(empty body)"}`}
            </code>
          </div>
        )}
        <div><Button Icon={RefreshCw} onClick={() => setReloadKey((k) => k + 1)}>Check again</Button></div>
      </div>
    );
  }

  const updated = meta.updatedAt
    ? `Last saved ${new Date(meta.updatedAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}${meta.updatedBy ? ` by ${meta.updatedBy}` : ""}`
    : "Not saved yet. PDFs use the built-in defaults until you save.";

  return (
    <form className="ips" onSubmit={save} noValidate>
      <div className="ips-form">
        <div className="ips-bar">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {dirty ? <Badge tone="warning">Unsaved changes</Badge> : <Badge tone={meta.saved ? "success" : "neutral"}>{meta.saved ? "Saved" : "Defaults"}</Badge>}
            <span className="dc-muted" style={{ fontSize: 12.5 }}>{updated}</span>
          </div>
          <div className="ips-bar-btns">
            {dirty && <Button variant="ghost" Icon={RotateCcw} onClick={discard} disabled={!!busy}>Discard</Button>}
            <Button variant="primary" type="submit" Icon={Save} loading={busy === "save"} disabled={!dirty || (!!busy && busy !== "save")}>
              Save details
            </Button>
          </div>
        </div>

        {error && <div className="dc-alert" role="alert" style={{ margin: "8px 0" }}>{error}</div>}

        <Section Icon={Palette} title="Logo and brand" desc="Printed at the top of every invoice and receipt. Images save as soon as you upload them.">
          <ImageField
            kind="logo" label="Logo" url={images.logo} busy={busy === "logo"}
            hint="PNG or JPG, up to 2 MB. A transparent PNG at least 400 px wide prints best. Square marks sit beside the name; wide wordmarks get their own line."
            onPick={(f) => upload("logo", f)} onRemove={() => removeImage("logo")}
          />
          {images.logo && (
            <ToggleRow
              title="Logo already shows the company name"
              sub="Hide the printed name next to the logo so it isn't repeated."
              checked={form.logoIncludesName} onChange={(v) => change("logoIncludesName", v)}
            />
          )}
          <div className="dc-field">
            <span className="dc-field-label">Brand colour</span>
            <div className="ips-color">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(form.primary) ? form.primary : "#8B1E2D"} onChange={(e) => change("primary", e.target.value.toUpperCase())} aria-label="Pick brand colour" />
              <input className="dc-input" style={{ width: 130 }} value={form.primary} maxLength={7} onChange={(e) => change("primary", e.target.value)} aria-label="Brand colour hex" />
              <span className="dc-field-hint" style={{ margin: 0 }}>Tagline, table header rule, totals and the monogram when there is no logo.</span>
            </div>
          </div>
        </Section>

        <Section Icon={Building2} title="Company details" desc="Name, tagline and the contact block on the right of the letterhead.">
          <div className="dc-form-2">
            <Field label="Company name" k="name" form={form} onChange={change} required placeholder="Doravo Technologies Ltd" />
            <Field label="Tagline" k="tagline" form={form} onChange={change} placeholder="Moving Education Forward" />
          </div>
          <label className="dc-field">
            <span className="dc-field-label">Postal / physical address</span>
            <textarea className="dc-input dc-textarea" rows={3} value={addressText} onChange={(e) => changeAddress(e.target.value)}
              placeholder={"Mega Plaza, 3rd Floor, Oginga Odinga St\nP.O. Box 1234-40100, Kisumu, Kenya"} />
            <span className="dc-field-hint">One line per row, up to 4 lines.</span>
          </label>
          <div className="ips-form-3">
            <Field label="Phone" k="phone" form={form} onChange={change} type="tel" placeholder="+254 712 345 678" maxLength={60} />
            <Field label="Email" k="email" form={form} onChange={change} type="email" placeholder="finance@doravo.co.ke" />
            <Field label="Website" k="website" form={form} onChange={change} placeholder="www.doravo.co.ke" />
          </div>
        </Section>

        <Section Icon={ShieldCheck} title="Legal and tax" desc="Printed in the footer of every page. Leave blank to hide.">
          <div className="ips-form-3">
            <Field label="KRA PIN" k="taxPin" form={form} onChange={change} placeholder="P051234567X" maxLength={40} />
            <Field label="Company reg. no." k="regNo" form={form} onChange={change} placeholder="PVT-AB12CD34" maxLength={60} />
            <Field label="VAT no." k="vatNo" form={form} onChange={change} placeholder="Optional" maxLength={40} />
          </div>
        </Section>

        <Section Icon={Smartphone} title="M-Pesa" desc="Shown in “How to pay” on unpaid invoices. The invoice number is printed as the account.">
          <div className="dc-form-2">
            <Field label="Paybill number" k="mpesa.paybill" form={form} onChange={change} placeholder="522522" maxLength={20} />
            <Field label="Buy Goods till number" k="mpesa.till" form={form} onChange={change} placeholder="Optional" maxLength={20} />
          </div>
        </Section>

        <Section Icon={Landmark} title="Bank details" desc="For EFT / RTGS payments. Shown under the M-Pesa details.">
          <div className="dc-form-2">
            <Field label="Bank name" k="bank.name" form={form} onChange={change} placeholder="KCB Bank" maxLength={80} />
            <Field label="Branch" k="bank.branch" form={form} onChange={change} placeholder="Kisumu" maxLength={80} />
            <Field label="Account name" k="bank.accountName" form={form} onChange={change} placeholder="Doravo Technologies Ltd" />
            <Field label="Account number" k="bank.accountNumber" form={form} onChange={change} placeholder="1234567890" maxLength={40} />
            <Field label="SWIFT / BIC" k="bank.swift" form={form} onChange={change} placeholder="KCBLKENX" maxLength={20} />
            <Field label="Bank / branch code" k="bank.code" form={form} onChange={change} placeholder="Optional" maxLength={20} />
          </div>
        </Section>

        <Section Icon={PenLine} title="Signature and verification" desc="The signature block and QR code at the bottom of each document.">
          <ToggleRow title="Show signature block" sub="Signatory name, title and signature line." checked={form.showSignatureLine} onChange={(v) => change("showSignatureLine", v)} />
          {form.showSignatureLine && (
            <>
              <div className="dc-form-2">
                <Field label="Signatory name" k="signatory.name" form={form} onChange={change} placeholder="Authorised signatory" maxLength={80} />
                <Field label="Signatory title" k="signatory.title" form={form} onChange={change} placeholder="Finance Office" maxLength={80} />
              </div>
              <ImageField
                kind="signature" label="Signature image" url={images.signature} busy={busy === "signature"}
                hint="Optional. Sign on white paper, scan, and upload as PNG (transparent) or JPG, up to 2 MB."
                onPick={(f) => upload("signature", f)} onRemove={() => removeImage("signature")}
              />
            </>
          )}
          <ToggleRow title="Show verification QR code" sub="Encodes the document number, amount and issuer." checked={form.showQr} onChange={(v) => change("showQr", v)} />
        </Section>

        <Section Icon={ScrollText} title="Standard wording" desc="Text printed on every document. Leave a field blank to leave it out.">
          <Area label="Invoice payment terms" k="terms" form={form} onChange={change} rows={3} hint="Shown on unpaid invoices" />
          <Area label="Receipt thank-you note" k="receiptNote" form={form} onChange={change} rows={2} maxLength={600} />
          <div className="dc-form-2">
            <Field label="Invoice footer line" k="invoiceFooter" form={form} onChange={change} maxLength={200} placeholder="This is a computer-generated invoice…" />
            <Field label="Receipt footer line" k="receiptFooter" form={form} onChange={change} maxLength={200} placeholder="This is a computer-generated receipt…" />
          </div>
        </Section>
      </div>

      <aside className="ips-side" aria-label="Preview">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <span className="ips-sec-title">Preview</span>
          <span className="dc-muted" style={{ fontSize: 12 }}>Updates as you type</span>
        </div>
        <PaperPreview form={form} logoUrl={images.logo} signatureUrl={images.signature} logoWide={logoWide} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <Button Icon={FileText} loading={busy === "preview-invoice"} disabled={!!busy && busy !== "preview-invoice"} onClick={() => preview("invoice")}>Sample invoice</Button>
          <Button Icon={Receipt} loading={busy === "preview-receipt"} disabled={!!busy && busy !== "preview-receipt"} onClick={() => preview("receipt")}>Sample receipt</Button>
          <Button Icon={FileType2} loading={busy === "preview-letterhead"} disabled={!!busy && busy !== "preview-letterhead"} onClick={() => preview("letterhead")} style={{ gridColumn: "1 / -1" }}>
            Letterhead (Word)
          </Button>
        </div>
        <span className="dc-muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
          Samples and the letterhead use the form as it is now, including unsaved changes. Invoices, receipts and the
          dashboard&apos;s Letterhead (Word) button use the saved details.
        </span>
      </aside>
    </form>
  );
}
