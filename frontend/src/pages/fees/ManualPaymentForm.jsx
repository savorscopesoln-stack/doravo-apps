/* Record a payment received at the office (cash, cheque, deposit slip, transfer).
   POST /student-fees/admin/payments. Used on the Payments tab and on a student's statement. */
import React, { useEffect, useState } from "react";
import { Receipt, Download } from "lucide-react";
import API from "../../api";
import { Button } from "../../components/dashboard/DashboardKit";
import StudentPicker from "../../components/fees/StudentPicker";
import { FEES_BASE, MANUAL_METHODS, kes, todayISO, errMsg, downloadReceipt } from "../../utils/studentFees";

export default function ManualPaymentForm({ student: fixedStudent, onDone, notify }) {
  const [student, setStudent] = useState(fixedStudent || null);
  const [method, setMethod] = useState("cash");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [bankKey, setBankKey] = useState("");
  const [paidAt, setPaidAt] = useState(todayISO());
  const [note, setNote] = useState("");
  const [banks, setBanks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  useEffect(() => { setStudent(fixedStudent || null); }, [fixedStudent?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    API.get(`${FEES_BASE}/admin/channels`).then((r) => setBanks((r.data?.banks || []).filter((b) => b.enabled))).catch(() => {});
  }, []);

  const needsRef = method !== "cash";
  const isBank = method === "bank_slip" || method === "bank_transfer";

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!student) return setError("Pick the student this payment is for.");
    const amt = Number(amount);
    if (!amt || amt <= 0) return setError("Enter the amount received.");
    if (needsRef && !reference.trim()) return setError("Enter the cheque, slip or transfer reference.");
    if (paidAt > todayISO()) return setError("The payment date can't be in the future.");
    setBusy(true);
    try {
      const r = await API.post(`${FEES_BASE}/admin/payments`, {
        student_id: student.id, amount: amt, method, reference: reference.trim() || undefined,
        bank_key: isBank && bankKey ? bankKey : undefined, paid_at: paidAt, note: note.trim() || undefined,
      });
      setDone(r.data);
      notify?.(`${kes(r.data.amount)} recorded for ${student.name} · ${r.data.receiptNo}`);
      setAmount(""); setReference(""); setNote("");
      onDone?.(r.data);
    } catch (err) {
      setError(errMsg(err, "Couldn't record the payment."));
    } finally {
      setBusy(false);
    }
    return undefined;
  }

  return (
    <form onSubmit={submit} noValidate style={{ display: "grid", gap: 14 }}>
      <div className="dc-form-2">
        {!fixedStudent && (
          <div className="dc-field is-full">
            <span className="dc-field-label">Student</span>
            <StudentPicker value={student} onChange={setStudent} />
          </div>
        )}
        <label className="dc-field">
          <span className="dc-field-label">Method</span>
          <select className="dc-select" value={method} onChange={(e) => setMethod(e.target.value)}>
            {MANUAL_METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </label>
        <label className="dc-field">
          <span className="dc-field-label">Amount (KES)</span>
          <input className="dc-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0.00" />
        </label>
        <label className="dc-field">
          <span className="dc-field-label">{method === "cheque" ? "Cheque number" : isBank ? "Slip / transaction reference" : "Reference (optional)"}</span>
          <input className="dc-input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={needsRef ? "Required" : "Receipt book no., if any"} />
        </label>
        <label className="dc-field">
          <span className="dc-field-label">Date received</span>
          <input className="dc-input" type="date" max={todayISO()} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
        </label>
        {isBank && (
          <label className="dc-field">
            <span className="dc-field-label">Bank</span>
            <select className="dc-select" value={bankKey} onChange={(e) => setBankKey(e.target.value)}>
              <option value="">Not specified</option>
              {banks.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
            </select>
          </label>
        )}
        <label className={`dc-field${isBank ? "" : " is-full"}`}>
          <span className="dc-field-label">Note (optional)</span>
          <input className="dc-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. paid by guardian" maxLength={200} />
        </label>
      </div>
      {error && <div className="dc-field-hint" data-tone="danger" role="alert">{error}</div>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <Button type="submit" variant="primary" Icon={Receipt} loading={busy} disabled={busy}>Record payment</Button>
        {done && (
          <Button Icon={Download} onClick={() => downloadReceipt(done.id, { admin: true, receiptNo: done.receiptNo }).catch((e) => notify?.(errMsg(e), "error"))}>
            Receipt {done.receiptNo}
          </Button>
        )}
        <span className="dc-field-hint">The student is notified and any paused features reopen once the balance allows.</span>
      </div>
    </form>
  );
}
