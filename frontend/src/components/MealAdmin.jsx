import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search, RefreshCw, Utensils, CreditCard, PauseCircle, Ban, PlayCircle, Pencil, Trash2, UserPlus, Users, Zap, Check, X, AlertTriangle } from "lucide-react";
import API from "../api";
import { useTheme } from "../context/ThemeContext";
import {
  Screen, PageHeader, Panel, MetricStrip, Badge, Button, EmptyState, Skeleton, Toast, ThemeToggle,
  ConfirmProvider, useConfirm, initials,
} from "./dashboard/DashboardKit";

/* =========================================================================
   MEAL CARDS
   Assign meal cards to active students, and suspend, disable, re-activate or
   correct existing cards. Both tables get the automatic PDF / CSV export
   toolbar (UI_RULES §4). Destructive actions ask first.
========================================================================= */

const STATUS = {
  active: { label: "Active", tone: "success" },
  suspended: { label: "Suspended", tone: "warning" },
  inactive: { label: "Disabled", tone: "danger" },
  disabled: { label: "Disabled", tone: "danger" },
};
const LIMITS = { meals: [1, 10], days: [1, 366] };
const clampInt = (v, [lo, hi]) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const errMsg = (err, fallback) => err?.response?.data?.message || fallback;

const CSS = `
.ma-settings { display: flex; flex-wrap: wrap; gap: 12px 16px; align-items: flex-end; }
.ma-settings .dc-field { flex: 0 1 160px; }
.ma-total { font-size: 13px; color: var(--text-secondary); padding-bottom: 9px; white-space: nowrap; }
.ma-total b { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
.ma-spacer { flex: 1 1 auto; }
.ma-who { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ma-av { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0; background: var(--primary-tint); color: var(--primary); font-size: 11.5px; font-weight: 600; }
.ma-name { font-weight: 500; overflow: hidden; text-overflow: ellipsis; }
.ma-actions { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: nowrap; }
.ma-num { width: 76px; min-width: 0; text-align: right; }
.ma-search { flex: 0 1 290px; width: 290px; max-width: 100%; }
.ma-danger-text { color: var(--destructive); }
.ma-danger-text svg { color: currentColor; }
.ma-danger-text:hover:not(:disabled) { background: var(--destructive-tint); border-color: color-mix(in srgb, var(--destructive) 30%, transparent); }
tr.is-off td { color: var(--text-muted); }
`;

function MealAdminInner() {
  const { theme, toggleTheme } = useTheme();
  const ask = useConfirm();

  const [students, setStudents] = useState([]);
  const [cards, setCards] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [loadingCards, setLoadingCards] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [q, setQ] = useState(""); // debounced search
  const [meals, setMeals] = useState("3");
  const [days, setDays] = useState("1");

  const [busy, setBusy] = useState("");     // "all" | "delete" | `s<id>` | `c<id>`
  const [editing, setEditing] = useState(null); // { id, perDay, remaining }
  const [toast, setToast] = useState(null);
  const notify = (msg, type = "success") => { setToast({ msg, type, id: Date.now() }); setTimeout(() => setToast(null), 3600); };

  /* ================= LOAD ================= */
  const loadStudents = useCallback(async (query) => {
    setLoadingStudents(true);
    try {
      const url = query ? `/meals/students/search?q=${encodeURIComponent(query)}` : "/meals/students/active";
      const res = await API.get(url);
      let data = Array.isArray(res.data) ? res.data : [];
      if (query) {
        const t = query.toLowerCase();
        data = data.filter((s) => s.name?.toLowerCase().includes(t) || String(s.admissionNo || "").toLowerCase().includes(t) || s.studentClass?.toLowerCase().includes(t));
      }
      setStudents(data);
      setLoadError("");
    } catch (err) {
      console.error("Student load error:", err?.response?.data || err?.message);
      setLoadError(errMsg(err, "Students could not be loaded."));
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  const loadCards = useCallback(async () => {
    setLoadingCards(true);
    try {
      const res = await API.get("/meals/all");
      setCards(Array.isArray(res.data) ? res.data : []);
      setLoadError("");
    } catch (err) {
      console.error("Card load error:", err?.response?.data || err?.message);
      setLoadError(errMsg(err, "Meal cards could not be loaded."));
    } finally {
      setLoadingCards(false);
    }
  }, []);

  // Search waits until typing pauses (one request, not one per key).
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { loadStudents(q); }, [q, loadStudents]);
  useEffect(() => { loadCards(); }, [loadCards]);
  const refresh = () => { loadStudents(q); loadCards(); };

  /* ================= DERIVED ================= */
  const shownCards = useMemo(() => {
    if (!q) return cards;
    const t = q.toLowerCase();
    return cards.filter((c) => c.name?.toLowerCase().includes(t) || String(c.card_number || "").toLowerCase().includes(t) || c.status?.toLowerCase().includes(t));
  }, [cards, q]);

  const totals = useMemo(() => ({
    meals: cards.reduce((sum, c) => sum + (Number(c.meals_remaining) || 0), 0),
    active: cards.filter((c) => c.status === "active").length,
    suspended: cards.filter((c) => c.status === "suspended").length,
    inactive: cards.filter((c) => c.status === "inactive").length,
  }), [cards]);

  const perDay = clampInt(meals, LIMITS.meals);
  const nDays = clampInt(days, LIMITS.days);
  const perCard = perDay * nDays;
  const settingsValid = String(meals) !== "" && String(days) !== "" && Number(meals) === perDay && Number(days) === nDays;

  /* ================= ASSIGN ================= */
  const payload = (student_id) => ({ student_id, meals_per_day: perDay, number_of_days: nDays, meals_remaining: perCard });

  const assign = async (s) => {
    if (!settingsValid) return notify(`Meals per day must be ${LIMITS.meals.join("–")} and days ${LIMITS.days.join("–")}.`, "error");
    setBusy(`s${s.id}`);
    try {
      await API.post("/meals/assign", payload(s.id));
      notify(`Meal card assigned to ${s.name}`);
      await Promise.all([loadStudents(q), loadCards()]);
    } catch (err) {
      notify(errMsg(err, "Assignment failed"), "error");
    } finally { setBusy(""); }
  };

  const assignAll = async () => {
    if (!students.length) return;
    if (!settingsValid) return notify(`Meals per day must be ${LIMITS.meals.join("–")} and days ${LIMITS.days.join("–")}.`, "error");
    const who = q ? `the ${students.length} student${students.length === 1 ? "" : "s"} matching “${q}”` : `all ${students.length} student${students.length === 1 ? "" : "s"} listed`;
    if (!(await ask(`Assign a meal card to ${who}?\n${perDay} meal${perDay === 1 ? "" : "s"} a day for ${nDays} day${nDays === 1 ? "" : "s"} = ${perCard} meals each.`, { confirmLabel: "Assign cards" }))) return;
    setBusy("all");
    try {
      const results = await Promise.allSettled(students.map((s) => API.post("/meals/assign", payload(s.id))));
      const failed = results.filter((r) => r.status === "rejected");
      const ok = results.length - failed.length;
      if (failed.length) {
        console.warn("Bulk assign failures:", failed.map((f) => f.reason?.response?.data || f.reason?.message));
        notify(`${ok} card${ok === 1 ? "" : "s"} assigned, ${failed.length} failed. ${errMsg(failed[0].reason, "")}`.trim(), "error");
      } else {
        notify(`${ok} meal card${ok === 1 ? "" : "s"} assigned`);
      }
      await Promise.all([loadStudents(q), loadCards()]);
    } finally { setBusy(""); }
  };

  /* ================= CARD ACTIONS ================= */
  const act = async (card, path, done) => {
    setBusy(`c${card.id}`);
    try {
      await API.put(`/meals/${path}/${card.id}`);
      notify(done);
      await loadCards();
    } catch (err) {
      notify(errMsg(err, "That did not work. Please try again."), "error");
    } finally { setBusy(""); }
  };
  const suspend = (c) => act(c, "suspend", `${c.name}'s card suspended`);
  const activate = (c) => act(c, "activate", `${c.name}'s card activated`);
  const disable = async (c) => {
    if (!(await ask(`Disable ${c.name}'s meal card (${c.card_number})? It stops working until it is activated again.`, { confirmLabel: "Disable card", danger: true }))) return;
    act(c, "disable", `${c.name}'s card disabled`);
  };

  const startEdit = (c) => setEditing({ id: c.id, perDay: String(c.meals_per_day ?? ""), remaining: String(c.meals_remaining ?? "") });
  const saveEdit = async (card) => {
    const pd = Number(editing.perDay);
    const rem = Number(editing.remaining);
    if (!Number.isInteger(pd) || pd < LIMITS.meals[0] || pd > LIMITS.meals[1]) return notify(`Meals per day must be a whole number from ${LIMITS.meals.join(" to ")}.`, "error");
    if (!Number.isInteger(rem) || rem < 0) return notify("Meals remaining must be a whole number, 0 or more.", "error");
    setBusy(`c${card.id}`);
    try {
      await API.put(`/meals/update/${card.id}`, { meals_per_day: pd, meals_remaining: rem, status: card.status });
      notify(`${card.name}'s card updated`);
      setEditing(null);
      await loadCards();
    } catch (err) {
      notify(errMsg(err, "The card could not be updated."), "error");
    } finally { setBusy(""); }
  };

  const deleteAllCards = async () => {
    if (!cards.length) return;
    if (!(await ask(`Delete ALL ${cards.length} meal cards? Every student loses their card and remaining meals. This cannot be undone.`, { confirmLabel: "Delete all cards", danger: true }))) return;
    setBusy("delete");
    try {
      await API.delete("/meals/delete-all");
      setCards([]);
      notify("All meal cards deleted");
      await Promise.all([loadStudents(q), loadCards()]);
    } catch (err) {
      console.error(err);
      notify(errMsg(err, "Failed to delete meal cards"), "error");
    } finally { setBusy(""); }
  };

  const locked = !!busy;

  /* ================= UI ================= */
  return (
    <Screen>
      <style>{CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Meal cards"
        desc="Assign, monitor and manage student meal cards."
        actions={
          <>
            <span className="dc-input-wrap ma-search">
              <Search size={15} />
              <input className="dc-input" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, adm or card no." aria-label="Search students and cards" />
            </span>
            <Button size="sm" Icon={RefreshCw} onClick={refresh} disabled={loadingCards || loadingStudents}>Refresh</Button>
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </>
        }
      />

      {loadError && (
        <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span style={{ flex: 1 }}>{loadError}</span><Button size="sm" onClick={refresh}>Try again</Button></div>
      )}

      <div style={{ marginBottom: 20 }}>
        <MetricStrip
          loading={loadingCards && !cards.length}
          items={[
            { label: "Meals remaining", Icon: Utensils, value: totals.meals, foot: `Across ${cards.length} card${cards.length === 1 ? "" : "s"}` },
            { label: "Active cards", Icon: CreditCard, value: totals.active, foot: "Working now" },
            { label: "Suspended", Icon: PauseCircle, value: totals.suspended, foot: "Paused, can be activated" },
            { label: "Disabled", Icon: Ban, value: totals.inactive, foot: "Not working" },
          ]}
        />
      </div>

      <Panel title="Assign meal cards" Icon={Zap} desc="These settings apply to every card you assign below." style={{ marginBottom: 20 }}>
        <div className="ma-settings">
          <label className="dc-field">
            <span className="dc-field-label">Meals per day</span>
            <input className="dc-input" type="number" min={LIMITS.meals[0]} max={LIMITS.meals[1]} value={meals} onChange={(e) => setMeals(e.target.value)} aria-invalid={String(meals) !== "" && Number(meals) !== perDay} />
          </label>
          <label className="dc-field">
            <span className="dc-field-label">Number of days</span>
            <input className="dc-input" type="number" min={LIMITS.days[0]} max={LIMITS.days[1]} value={days} onChange={(e) => setDays(e.target.value)} aria-invalid={String(days) !== "" && Number(days) !== nDays} />
          </label>
          <div className="ma-total">= <b>{settingsValid ? perCard : "—"}</b> meals per card</div>
          <div className="ma-spacer" />
          <Button variant="primary" Icon={Users} onClick={assignAll} disabled={locked || !students.length || !settingsValid} loading={busy === "all"}>
            {busy === "all" ? "Assigning…" : `Assign to ${q ? "matching" : "all listed"} (${students.length})`}
          </Button>
          <Button variant="secondary" className="ma-danger-text" Icon={Trash2} onClick={deleteAllCards} disabled={locked || !cards.length} loading={busy === "delete"}>
            Delete all cards
          </Button>
        </div>
        {!settingsValid && (String(meals) !== "" && String(days) !== "") && (
          <p className="dc-field-hint" data-tone="danger" style={{ margin: "10px 0 0" }}>
            Meals per day must be a whole number from {LIMITS.meals.join(" to ")}, and days from {LIMITS.days.join(" to ")}.
          </p>
        )}
      </Panel>

      <div className="dc-grid">
        <Panel
          title={q ? `Meal cards · ${shownCards.length} of ${cards.length}` : `Meal cards · ${cards.length}`}
          Icon={CreditCard}
          desc="Edit corrects meals per day and meals remaining."
        >
          {loadingCards && !cards.length ? (
            <Skeleton h={220} r={10} />
          ) : !shownCards.length ? (
            <EmptyState Icon={CreditCard} title={cards.length ? "No cards match your search" : "No meal cards yet"} hint={cards.length ? "Try another name or card number." : "Assign cards to students using the list on the right."} />
          ) : (
            <div className="dc-table-wrap" style={{ maxHeight: 560 }}>
              <table className="dc-table" aria-label="Meal cards">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Card no.</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Meals / day</th>
                    <th style={{ textAlign: "right" }}>Remaining</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shownCards.map((c) => {
                    const st = STATUS[c.status] || { label: c.status || "Unknown" };
                    const isEdit = editing?.id === c.id;
                    const rowBusy = busy === `c${c.id}`;
                    return (
                      <tr key={c.id} className={c.status === "inactive" ? "is-off" : undefined}>
                        <td>
                          <div className="ma-who">
                            <span className="ma-av" aria-hidden="true">{initials(c.name)}</span>
                            <span className="ma-name">{c.name}</span>
                          </div>
                        </td>
                        <td className="dc-num">{c.card_number || "—"}</td>
                        <td><Badge tone={st.tone}>{st.label}</Badge></td>
                        <td className="dc-num" style={{ textAlign: "right" }}>
                          {isEdit ? (
                            <input className="dc-cell-input ma-num" type="number" min={LIMITS.meals[0]} max={LIMITS.meals[1]} value={editing.perDay}
                              aria-label={`Meals per day for ${c.name}`} onChange={(e) => setEditing((x) => ({ ...x, perDay: e.target.value }))} />
                          ) : c.meals_per_day}
                        </td>
                        <td className="dc-num" style={{ textAlign: "right", fontWeight: 600 }}>
                          {isEdit ? (
                            <input className="dc-cell-input ma-num" type="number" min="0" value={editing.remaining}
                              aria-label={`Meals remaining for ${c.name}`} onChange={(e) => setEditing((x) => ({ ...x, remaining: e.target.value }))}
                              onKeyDown={(e) => { if (e.key === "Enter") saveEdit(c); if (e.key === "Escape") setEditing(null); }} />
                          ) : c.meals_remaining}
                        </td>
                        <td>
                          <div className="ma-actions">
                            {isEdit ? (
                              <>
                                <Button size="sm" variant="primary" Icon={Check} onClick={() => saveEdit(c)} disabled={locked} loading={rowBusy}>Save</Button>
                                <Button size="sm" Icon={X} onClick={() => setEditing(null)} disabled={rowBusy}>Cancel</Button>
                              </>
                            ) : (
                              <>
                                <Button size="sm" variant="ghost" Icon={Pencil} onClick={() => startEdit(c)} disabled={locked}>Edit</Button>
                                {c.status !== "active" && <Button size="sm" Icon={PlayCircle} onClick={() => activate(c)} disabled={locked} loading={rowBusy}>Activate</Button>}
                                {c.status === "active" && <Button size="sm" Icon={PauseCircle} onClick={() => suspend(c)} disabled={locked} loading={rowBusy}>Suspend</Button>}
                                {c.status !== "inactive" && (
                                  <button type="button" className="dc-icon-btn is-danger" onClick={() => disable(c)} disabled={locked} aria-label={`Disable ${c.name}'s card`} title="Disable card">
                                    <Ban size={15} />
                                  </button>
                                )}
                              </>
                            )}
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

        <Panel title={`Active students · ${students.length}`} Icon={Users} desc={q ? `Matching “${q}”` : "Students who can be given a card."}>
          {loadingStudents && !students.length ? (
            <Skeleton h={220} r={10} />
          ) : !students.length ? (
            <EmptyState Icon={Users} title={q ? "No students match" : "No active students found"} hint={q ? "Try another name, admission number or class." : undefined} />
          ) : (
            <div className="dc-table-wrap" style={{ maxHeight: 560 }}>
              <table className="dc-table" aria-label="Active students">
                <thead>
                  <tr><th>Student</th><th>Adm No</th><th>Class</th><th style={{ textAlign: "right" }}>Action</th></tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="ma-who">
                          <span className="ma-av" aria-hidden="true">{initials(s.name)}</span>
                          <span className="ma-name">{s.name}</span>
                        </div>
                      </td>
                      <td className="dc-muted">{s.admissionNo || "—"}</td>
                      <td>{s.studentClass || <span className="dc-muted">No class</span>}</td>
                      <td style={{ textAlign: "right" }}>
                        <Button size="sm" Icon={UserPlus} onClick={() => assign(s)} disabled={locked || !settingsValid} loading={busy === `s${s.id}`}>Assign</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </Screen>
  );
}

export default function MealAdmin() {
  return (
    <ConfirmProvider>
      <MealAdminInner />
    </ConfirmProvider>
  );
}
