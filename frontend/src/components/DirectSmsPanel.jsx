import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import API from "../api";
import {
  Send, Phone, UserPlus, Pencil, Trash2, Search, X, RefreshCw, Plus,
  CheckCircle2, XCircle, Save, MessageSquare, BookUser, History,
} from "lucide-react";
import { Panel, Badge, Button, EmptyState, Skeleton, ConfirmProvider, useConfirm, useDashboardStyles } from "./dashboard/DashboardKit";
import ExportButtons from "./ExportButtons";

/* ═══════════════════════════════════════════════════════════
   DIRECT SMS
   Send an SMS straight from the system to typed phone numbers and/or
   saved contacts, and manage the contacts address book.
     left    compose: recipients, message (with a correct SMS-part count), send
     right   recent direct SMS (PDF / CSV export of the whole log)
     below   contacts table (tick to add as recipients; automatic PDF / CSV)
   Props: showToast(type, message)  — same as before.
═══════════════════════════════════════════════════════════ */

/* Mirror of the server-side normalisation, so typos are caught while typing.
   The server re-validates everything — this is only for instant feedback. */
export const normalizePhone = (raw) => {
  let p = String(raw || "").trim().replace(/[\s\-().]/g, "");
  if (!p) return null;
  if (p.startsWith("0") && p.length === 10) p = "+254" + p.slice(1);
  if (!p.startsWith("+")) p = "+" + p;
  return /^\+\d{8,15}$/.test(p) ? p : null;
};

/* SMS parts, the way networks count them:
   - GSM-7 text: 160 characters in one SMS, 153 per part when longer; ^ { } \ [ ] ~ | € count as 2.
   - Anything else (emoji, ĩ ũ, curly quotes from Word…) switches the WHOLE message to
     Unicode: 70 characters in one SMS, 67 per part. The old count assumed 160 always. */
const GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXT = "^{}\\[~]|€";
export function smsParts(text) {
  const s = String(text || "");
  let units = 0;
  const odd = [];
  for (const ch of s) {
    if (GSM.includes(ch)) units += 1;
    else if (GSM_EXT.includes(ch)) units += 2;
    else if (!odd.includes(ch)) odd.push(ch);
  }
  if (odd.length) {
    const n = s.length; // UTF-16 units, as phones count them
    return { unicode: true, chars: n, parts: n === 0 ? 0 : n <= 70 ? 1 : Math.ceil(n / 67), odd };
  }
  return { unicode: false, chars: units, parts: units === 0 ? 0 : units <= 160 ? 1 : Math.ceil(units / 153), odd };
}

const fmtWhen = (t) => { try { return new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); } catch { return ""; } };

const CSS = `
.sms-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.sms-chip { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 4px 0 11px; border-radius: 999px; font-size: 12.5px; font-weight: 500; background: var(--primary-tint); color: var(--primary); max-width: 100%; }
.sms-chip[data-kind='typed'] { background: var(--card); color: var(--text-secondary); box-shadow: inset 0 0 0 1px var(--border); }
.sms-chip > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sms-chip button { all: unset; cursor: pointer; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; color: inherit; opacity: .75; }
.sms-chip button:hover { opacity: 1; background: color-mix(in srgb, currentColor 12%, transparent); }
.sms-chip button:focus-visible { outline: 2px solid var(--primary); }
.sms-count { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 6px; font-size: 12.5px; color: var(--text-muted); }
.sms-results { margin-top: 16px; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
.sms-results > div { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; padding: 9px 14px; border-top: 1px solid var(--border); font-size: 13px; }
.sms-results > div:first-child { border-top: 0; }
.sms-ok, .sms-bad { display: inline-flex; align-items: center; gap: 5px; font-weight: 500; text-align: right; }
.sms-ok { color: var(--success); } .sms-bad { color: var(--destructive); }
.sms-log { display: flex; flex-direction: column; max-height: 520px; overflow-y: auto; margin: -2px 0 0; }
.sms-log-row { padding: 12px 0; border-top: 1px solid var(--border); }
.sms-log-row:first-child { border-top: 0; padding-top: 2px; }
.sms-log-top { display: flex; justify-content: space-between; gap: 10px; align-items: center; }
.sms-log-to { font-size: 13px; font-weight: 500; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sms-log-msg { margin: 4px 0 0; font-size: 12.5px; color: var(--text-secondary); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.sms-log-meta { margin: 5px 0 0; font-size: 11.5px; color: var(--text-muted); }
.sms-form { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 16px; margin-bottom: 16px; background: var(--bg); }
.sms-form-title { margin: 0 0 12px; font-size: 13.5px; font-weight: 600; }
.sms-tools { display: flex; gap: 10px; align-items: center; margin-bottom: 12px; flex-wrap: wrap; }
.sms-row-btns { display: flex; gap: 2px; justify-content: flex-end; }
`;

function DirectSmsPanelInner({ showToast }) {
  useDashboardStyles();
  const ask = useConfirm();
  const toast = useCallback((type, msg) => { if (typeof showToast === "function") showToast(type, msg); }, [showToast]);

  /* ── this month's SMS allowance (M9; quota null = no limit) ── */
  const [smsUse, setSmsUse] = useState(null);
  const loadSmsUse = useCallback(() => { API.get("/tenant/sms-usage").then((r) => setSmsUse(r.data?.sms || null)).catch(() => {}); }, []);
  useEffect(() => { loadSmsUse(); }, [loadSmsUse]);

  /* ── compose ── */
  const [numberInput, setNumberInput] = useState("");
  const [typed, setTyped] = useState([]);              // normalized typed numbers
  const [selectedIds, setSelectedIds] = useState([]);  // saved-contact ids
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState(null);
  const [inputError, setInputError] = useState("");

  /* ── contacts ── */
  const [contacts, setContacts] = useState([]);
  const [contactsLoading, setContactsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ id: null, name: "", phone: "", note: "" });
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
  const nameRef = useRef(null);

  /* ── log ── */
  const [log, setLog] = useState([]);
  const [logLoading, setLogLoading] = useState(true);

  const loadContacts = useCallback(async () => {
    setContactsLoading(true);
    try {
      const res = await API.get("/broadcast-notifications/contacts");
      setContacts(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      toast("error", err?.response?.data?.message || "Failed to load contacts");
    } finally {
      setContactsLoading(false);
    }
  }, [toast]);

  const loadLog = useCallback(async () => {
    setLogLoading(true);
    try {
      const res = await API.get("/broadcast-notifications/sms");
      setLog(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to load SMS log", err);
    } finally {
      setLogLoading(false);
    }
  }, []);

  useEffect(() => { loadContacts(); loadLog(); }, [loadContacts, loadLog]);

  const contactById = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const contactByPhone = useMemo(() => new Map(contacts.map((c) => [c.phone, c])), [contacts]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) =>
      String(c.name || "").toLowerCase().includes(q) || String(c.phone || "").includes(q) || (c.note || "").toLowerCase().includes(q));
  }, [contacts, search]);

  /* ── typed numbers ── */
  // Accepts one number, or several separated by commas, semicolons or new lines (e.g. pasted from a spreadsheet).
  const splitNumbers = (text) => text.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  const addTyped = () => {
    const parts = splitNumbers(numberInput);
    if (!parts.length) return;
    const bad = [];
    const good = [];
    for (const part of parts) {
      const p = normalizePhone(part);
      if (p) good.push(p); else bad.push(part);
    }
    if (good.length) setTyped((prev) => [...new Set([...prev, ...good])]);
    if (bad.length) {
      setInputError(`Not a valid number: ${bad.join(", ")}`);
      setNumberInput(bad.join(", "));
    } else {
      setInputError("");
      setNumberInput("");
    }
  };

  const toggleContact = (id) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const allShownPicked = filteredContacts.length > 0 && filteredContacts.every((c) => selectedIds.includes(c.id));
  const toggleAllShown = () => {
    const ids = filteredContacts.map((c) => c.id);
    setSelectedIds((prev) => (allShownPicked ? prev.filter((id) => !ids.includes(id)) : [...new Set([...prev, ...ids])]));
  };

  const recipientCount = useMemo(() => {
    const phones = new Set(typed);
    selectedIds.forEach((id) => { const c = contactById.get(id); if (c) phones.add(c.phone); });
    return phones.size;
  }, [typed, selectedIds, contactById]);

  const handleSend = async () => {
    // Include a number that was typed but not yet added with Enter / "Add".
    let pending = [];
    if (numberInput.trim()) {
      const parts = splitNumbers(numberInput);
      const bad = parts.filter((p) => !normalizePhone(p));
      if (bad.length) return setInputError(`Not a valid number: ${bad.join(", ")}`);
      pending = parts.map(normalizePhone);
    }
    const numbers = [...new Set([...typed, ...pending])];

    if (!numbers.length && !selectedIds.length) return toast("error", "Add a phone number or pick a contact");
    if (!message.trim()) return toast("error", "Message is required");

    setSending(true);
    setResults(null);
    try {
      const res = await API.post("/broadcast-notifications/sms", { message: message.trim(), numbers, contactIds: selectedIds });
      setResults(res.data?.results || []);
      toast(res.data?.failed ? "error" : "success", res.data?.message || "SMS sent");
      if (!res.data?.failed) {
        setMessage(""); setTyped([]); setSelectedIds([]); setNumberInput(""); setInputError("");
      }
      loadLog();
      loadSmsUse();
    } catch (err) {
      toast("error", err?.response?.data?.message || "Failed to send SMS");
    } finally {
      setSending(false);
    }
  };

  /* ── contacts CRUD ── */
  const openForm = (next) => {
    setForm(next);
    setFormOpen(true);
    setTimeout(() => { formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); nameRef.current?.focus(); }, 50);
  };
  const openNewContact = (prefill = {}) => openForm({ id: null, name: prefill.name || "", phone: prefill.phone || "", note: "" });
  const openEditContact = (c) => openForm({ id: c.id, name: c.name, phone: c.phone, note: c.note || "" });

  const saveContact = async (e) => {
    e?.preventDefault();
    if (!form.name.trim()) return toast("error", "Contact name is required");
    if (!normalizePhone(form.phone)) return toast("error", "Enter a valid phone number, e.g. 0712345678");
    setSaving(true);
    try {
      const body = { name: form.name.trim(), phone: form.phone, note: form.note.trim() };
      if (form.id) await API.put(`/broadcast-notifications/contacts/${form.id}`, body);
      else await API.post("/broadcast-notifications/contacts", body);
      toast("success", form.id ? "Contact updated" : "Contact saved");
      setFormOpen(false);
      setForm({ id: null, name: "", phone: "", note: "" });
      loadContacts();
    } catch (err) {
      toast("error", err?.response?.data?.message || "Failed to save contact");
    } finally {
      setSaving(false);
    }
  };

  const deleteContact = async (c) => {
    if (!(await ask(`Delete the contact “${c.name}” (${c.phone})?`, { confirmLabel: "Delete contact", danger: true }))) return;
    try {
      await API.delete(`/broadcast-notifications/contacts/${c.id}`);
      setSelectedIds((prev) => prev.filter((id) => id !== c.id));
      toast("success", "Contact deleted");
      loadContacts();
    } catch (err) {
      toast("error", err?.response?.data?.message || "Failed to delete contact");
    }
  };

  const count = smsParts(message);
  const totalSms = count.parts * recipientCount;

  return (
    <div>
      <style>{CSS}</style>

      <div className="dc-grid dc-grid-main">
        {/* ══════════ COMPOSE ══════════ */}
        <Panel title="Send an SMS" Icon={MessageSquare} desc="Type numbers, pick saved contacts below, or both.">
          {smsUse && (
            <p role="status" style={{ margin: "0 0 12px", fontSize: 12.5, color: "var(--text-muted)" }}>
              {smsUse.quota == null
                ? `SMS sent this month: ${smsUse.used}.`
                : `SMS this month: ${smsUse.used} of ${smsUse.quota} used (${smsUse.remaining} left).`}
              {smsUse.quota != null && smsUse.remaining === 0 && <Badge tone="danger" style={{ marginLeft: 8 }}>Allowance used up</Badge>}
            </p>
          )}
          <label className="dc-field">
            <span className="dc-field-label">Phone numbers</span>
            <div style={{ display: "flex", gap: 8 }}>
              <span className="dc-input-wrap">
                <Phone size={15} />
                <input
                  className="dc-input"
                  type="tel"
                  inputMode="tel"
                  placeholder="e.g. 0712 345 678 or +254712345678"
                  value={numberInput}
                  aria-invalid={!!inputError}
                  onChange={(e) => { setNumberInput(e.target.value); setInputError(""); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTyped(); } }}
                  onPaste={(e) => {
                    // A one-line box drops line breaks, which glued a pasted spreadsheet column into one
                    // long "number". Turn line breaks and tabs into commas instead.
                    const t = e.clipboardData?.getData("text") || "";
                    if (/[\r\n\t]/.test(t)) {
                      e.preventDefault();
                      const list = t.split(/[\r\n\t]+/).map((x) => x.trim()).filter(Boolean).join(", ");
                      setNumberInput((v) => (v.trim() ? `${v.trim().replace(/,$/, "")}, ` : "") + list);
                      setInputError("");
                    }
                  }}
                />
              </span>
              <Button Icon={Plus} onClick={addTyped} disabled={!numberInput.trim()}>Add</Button>
            </div>
            {inputError
              ? <span className="dc-field-hint" data-tone="danger" role="alert">{inputError}</span>
              : <span className="dc-field-hint">Press Enter to add. Paste several separated by commas or new lines. Numbers starting with 0 are treated as Kenyan (+254).</span>}
          </label>

          {(typed.length > 0 || selectedIds.length > 0) && (
            <div className="sms-chips" aria-label="Recipients">
              {selectedIds.map((id) => {
                const c = contactById.get(id);
                if (!c) return null;
                return (
                  <span key={`c${id}`} className="sms-chip">
                    <span>{c.name} · {c.phone}</span>
                    <button type="button" onClick={() => toggleContact(id)} aria-label={`Remove ${c.name}`}><X size={12} /></button>
                  </span>
                );
              })}
              {typed.map((p) => {
                const known = contactByPhone.get(p);
                return (
                  <span key={`t${p}`} className="sms-chip" data-kind="typed">
                    <span>{known ? `${known.name} · ${p}` : p}</span>
                    {!known && (
                      <button type="button" onClick={() => openNewContact({ phone: p })} aria-label={`Save ${p} as a contact`} title="Save as contact"><UserPlus size={12} /></button>
                    )}
                    <button type="button" onClick={() => setTyped((prev) => prev.filter((x) => x !== p))} aria-label={`Remove ${p}`}><X size={12} /></button>
                  </span>
                );
              })}
            </div>
          )}

          <label className="dc-field" style={{ marginTop: 18 }}>
            <span className="dc-field-label">Message</span>
            <textarea className="dc-input dc-textarea" placeholder="Write your SMS…" value={message} maxLength={1000} rows={5}
              onChange={(e) => setMessage(e.target.value)} />
          </label>
          <div className="sms-count" aria-live="polite">
            <span>
              {count.unicode
                ? <>Contains {count.odd.slice(0, 3).map((c) => (c === " " ? "space" : `“${c}”`)).join(" ")}{count.odd.length > 3 ? "…" : ""}, so it is sent as Unicode (70 characters per SMS).</>
                : "Standard SMS characters (160 per SMS)."}
            </span>
            <span className="dc-num">
              {count.chars} character{count.chars === 1 ? "" : "s"} · {count.parts} SMS part{count.parts === 1 ? "" : "s"}{recipientCount > 1 && count.parts ? ` · ${totalSms} SMS in total` : ""}
            </span>
          </div>

          <Button variant="primary" Icon={Send} onClick={handleSend} loading={sending} disabled={sending} style={{ width: "100%", marginTop: 18, height: 40 }}>
            {sending ? "Sending…" : recipientCount > 1 ? `Send SMS to ${recipientCount} recipients` : "Send SMS"}
          </Button>

          {results && results.length > 0 && (
            <div className="sms-results" role="status">
              {results.map((r) => (
                <div key={r.phone}>
                  <span>{r.name ? `${r.name} · ` : ""}{r.phone}</span>
                  {r.status === "sent"
                    ? <span className="sms-ok"><CheckCircle2 size={13} /> Sent</span>
                    : <span className="sms-bad"><XCircle size={13} /> {r.reason || "Failed"}</span>}
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* ══════════ RECENT ══════════ */}
        <Panel
          title="Recent direct SMS"
          Icon={History}
          actions={
            <>
              <ExportButtons
                title="Direct SMS log"
                data={log}
                columns={[
                  { label: "Date", value: (r) => fmtWhen(r.createdAt) },
                  { label: "Recipient", value: (r) => r.recipientName || "" },
                  { label: "Phone", value: (r) => r.phone },
                  { label: "Status", value: (r) => (r.status === "sent" ? "Sent" : "Failed") },
                  { label: "Reason", value: (r) => r.reason || "" },
                  { label: "Message", value: (r) => r.message },
                  { label: "Sent by", value: (r) => r.createdByName || "" },
                ]}
                orientation="landscape"
                disabled={!log.length}
              />
              <button type="button" className="dc-icon-btn" onClick={loadLog} aria-label="Refresh the SMS log" title="Refresh"><RefreshCw size={15} /></button>
            </>
          }
        >
          {logLoading && !log.length ? (
            <div style={{ display: "grid", gap: 12 }}><Skeleton h={54} /><Skeleton h={54} /><Skeleton h={54} /></div>
          ) : log.length === 0 ? (
            <EmptyState Icon={History} title="No direct SMS sent yet" hint="Messages you send appear here with their delivery status." />
          ) : (
            <div className="sms-log">
              {log.map((row) => (
                <div key={row.id} className="sms-log-row">
                  <div className="sms-log-top">
                    <span className="sms-log-to">{row.recipientName ? `${row.recipientName} · ` : ""}{row.phone}</span>
                    <Badge tone={row.status === "sent" ? "success" : "danger"}>{row.status === "sent" ? "Sent" : "Failed"}</Badge>
                  </div>
                  <p className="sms-log-msg">{row.message}</p>
                  {row.reason && <p className="sms-log-meta" style={{ color: "var(--warning)" }}>{row.reason}</p>}
                  <p className="sms-log-meta">{fmtWhen(row.createdAt)}{row.createdByName ? ` · ${row.createdByName}` : ""}</p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* ══════════ CONTACTS ══════════ */}
      <Panel
        title={`Contacts · ${contacts.length}`}
        Icon={BookUser}
        desc="Tick contacts to add them as recipients."
        actions={<Button size="sm" Icon={UserPlus} onClick={() => openNewContact()}>Add contact</Button>}
      >
        {formOpen && (
          <form ref={formRef} className="sms-form" onSubmit={saveContact}>
            <p className="sms-form-title">{form.id ? "Edit contact" : "New contact"}</p>
            <div className="dc-form-2">
              <label className="dc-field">
                <span className="dc-field-label">Name</span>
                <input ref={nameRef} className="dc-input" value={form.name} maxLength={150} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </label>
              <label className="dc-field">
                <span className="dc-field-label">Phone</span>
                <input className="dc-input" type="tel" placeholder="e.g. 0712345678" value={form.phone}
                  aria-invalid={!!form.phone && !normalizePhone(form.phone)} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
              </label>
              <label className="dc-field is-full">
                <span className="dc-field-label">Note (optional)</span>
                <input className="dc-input" value={form.note} maxLength={300} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
              </label>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <Button type="submit" variant="primary" size="sm" Icon={Save} loading={saving} disabled={saving}>{saving ? "Saving…" : "Save contact"}</Button>
              <Button size="sm" onClick={() => setFormOpen(false)}>Cancel</Button>
            </div>
          </form>
        )}

        <div className="sms-tools">
          <span className="dc-input-wrap" style={{ maxWidth: 360 }}>
            <Search size={15} />
            <input className="dc-input" type="search" placeholder="Search name, phone or note" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search contacts" />
          </span>
          {selectedIds.length > 0 && <Badge tone="primary">{selectedIds.length} selected</Badge>}
        </div>

        {contactsLoading && !contacts.length ? (
          <Skeleton h={180} r={10} />
        ) : filteredContacts.length === 0 ? (
          <EmptyState Icon={BookUser} title={contacts.length ? "No matching contacts" : "No contacts yet"} hint={contacts.length ? "Try another name or number." : "Add one to message it quickly later."} />
        ) : (
          <div className="dc-table-wrap" style={{ maxHeight: 520 }}>
            <table className="dc-table" aria-label="SMS contacts">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>
                    <input type="checkbox" checked={allShownPicked} onChange={toggleAllShown} aria-label="Select all contacts shown" />
                  </th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Note</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredContacts.map((c) => {
                  const picked = selectedIds.includes(c.id);
                  return (
                    <tr key={c.id} className={`is-clickable${picked ? " is-checked" : ""}`} onClick={() => toggleContact(c.id)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={picked} onChange={() => toggleContact(c.id)} aria-label={`Add ${c.name} as a recipient`} />
                      </td>
                      <td style={{ fontWeight: 500 }}>{c.name}</td>
                      <td className="dc-num">{c.phone}</td>
                      <td className="dc-muted" style={{ whiteSpace: "normal", minWidth: 160 }}>{c.note || ""}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="sms-row-btns">
                          <button type="button" className="dc-icon-btn" onClick={() => openEditContact(c)} aria-label={`Edit ${c.name}`} title="Edit"><Pencil size={15} /></button>
                          <button type="button" className="dc-icon-btn is-danger" onClick={() => deleteContact(c)} aria-label={`Delete ${c.name}`} title="Delete"><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

/* Has its own confirm provider, so the delete question works on any page that hosts it. */
export default function DirectSmsPanel(props) {
  return (
    <ConfirmProvider>
      <DirectSmsPanelInner {...props} />
    </ConfirmProvider>
  );
}
