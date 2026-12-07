import React, { useEffect, useRef, useState } from "react";
import API from "../../api";
import { downloadServerGet } from "../../utils/serverPdf";
import { CreditCard, UtensilsCrossed, CalendarDays, ShieldAlert, Printer, KeyRound, CheckCircle2, Circle } from "lucide-react";
import { Screen, PageHeader, Panel, Badge, Button, EmptyState } from "../../components/dashboard/DashboardKit";

const STATUS_META = {
  active: { label: "Active", tone: "success" },
  suspended: { label: "Suspended", tone: "warning" },
};

const MEAL_CSS = `
.mc-holder { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
.mc-holder-icon { width: 40px; height: 40px; border-radius: 10px; background: var(--primary-tint); color: var(--primary); display: grid; place-items: center; flex: none; }
.mc-holder-name { font-size: 15px; font-weight: 600; color: var(--text); }
.mc-holder-sub { font-size: 12.5px; color: var(--text-secondary); margin-top: 2px; }
.mc-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: var(--radius-sm); }
.mc-fact { padding: 12px 14px; min-width: 0; border-right: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.mc-fact:nth-child(3n) { border-right: 0; }
.mc-fact:nth-last-child(-n+3) { border-bottom: 0; }
.mc-fact-label { font-size: 12px; color: var(--text-muted); }
.mc-fact-value { margin-top: 3px; font-size: 14px; font-weight: 500; color: var(--text); font-variant-numeric: tabular-nums; }
.mc-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: .02em; }
.mc-codes { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
.mc-code { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 12px; text-align: center; }
.mc-code[data-used="true"] { background: var(--hover); }
.mc-code[data-used="true"] .mc-code-value { color: var(--text-muted); text-decoration: line-through; }
.mc-code-slot { font-size: 12px; color: var(--text-muted); }
.mc-code-value { margin: 6px 0; font-size: 20px; font-weight: 600; letter-spacing: .08em; color: var(--text); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.mc-code-status { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; }
.mc-sched { display: grid; }
.mc-sched-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border); font-size: 13.5px; }
.mc-sched-row:last-child { border-bottom: 0; }
@media (max-width: 640px) {
  .mc-facts { grid-template-columns: 1fr 1fr; }
  .mc-fact:nth-child(3n) { border-right: 1px solid var(--border); }
  .mc-fact:nth-child(2n) { border-right: 0; }
}
@media print {
  body * { visibility: hidden; }
  #meal-card, #meal-card * { visibility: visible; }
  #meal-card { position: absolute; top: 0; left: 0; width: 100%; background: #fff !important; color: #000 !important; border: 1px solid #999 !important; box-shadow: none !important; }
  .hide-on-print { display: none !important; }
}
`;

const MEAL_NAMES = ["Breakfast", "Tea break", "Lunch", "Supper"];

export default function StudentMealCard() {
  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dailyCodes, setDailyCodes] = useState([]);
  const [codesLoading, setCodesLoading] = useState(true);

  // Track the first load of each resource so the 5s background refresh
  // updates silently instead of flashing back to a loading state.
  const hasLoadedCard = useRef(false);
  const hasLoadedCodes = useRef(false);

  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const userId = user.id;

  useEffect(() => {
    if (!userId) return;
    load();
    loadDailyCodes();
    const interval = setInterval(() => { load(); loadDailyCodes(); }, 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const load = async () => {
    try {
      if (!hasLoadedCard.current) setLoading(true);
      const res = await API.get(`/meals/my/${userId}`);
      setCard(res.data || null);
    } catch (err) {
      console.log(err.response?.data || err.message);
      if (!hasLoadedCard.current) setCard(null);
    } finally {
      setLoading(false);
      hasLoadedCard.current = true;
    }
  };

  const loadDailyCodes = async () => {
    try {
      if (!hasLoadedCodes.current) setCodesLoading(true);
      const res = await API.get(`/meals/my/${userId}/daily-codes`);
      setDailyCodes(res.data?.codes || []);
    } catch (err) {
      // No active card yet, or none issued: show nothing; the missing-card
      // state below already explains it.
      if (!hasLoadedCodes.current) setDailyCodes([]);
    } finally {
      setCodesLoading(false);
      hasLoadedCodes.current = true;
    }
  };

  // Update 19: a house-style PDF drawn by the server and registered (ID-), instead of printing the page.
  const [printing, setPrinting] = useState(false);
  const handlePrint = async () => {
    setPrinting(true);
    try { await downloadServerGet(`/meals/my/${userId}/card.pdf`, "Meal-card.pdf"); }
    catch (e) { alert(e.message || "The meal card could not be created."); }
    finally { setPrinting(false); }
  };

  const header = (actions) => (
    <PageHeader title="Meal card" desc="Your dining card, balance and today's meal codes." Icon={UtensilsCrossed} actions={actions} />
  );

  if (loading) {
    return (
      <Screen>
        <style>{MEAL_CSS}</style>
        {header()}
        <Panel><p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading your meal card…</p></Panel>
      </Screen>
    );
  }

  if (!card) {
    return (
      <Screen>
        <style>{MEAL_CSS}</style>
        {header()}
        <Panel>
          <EmptyState Icon={UtensilsCrossed} title="No meal card yet" hint="A meal card has not been assigned to your account. Ask the accounts office." />
        </Panel>
      </Screen>
    );
  }

  const isActive = card.status === "active";
  const statusMeta = STATUS_META[card.status] || { label: "Restricted", tone: "danger" };

  /* ================= EXPIRY CALCULATION ================= */
  const mealsPerDay = 4;
  const createdDate = card.created_at ? new Date(card.created_at) : new Date();
  const totalDays = Math.max(1, Math.ceil(card.meals_remaining / mealsPerDay));
  const expiryDate = new Date(createdDate);
  expiryDate.setDate(expiryDate.getDate() + totalDays - 1);

  const lastMealIndex = (card.meals_remaining % mealsPerDay) || mealsPerDay;
  const lastMeal = MEAL_NAMES[lastMealIndex - 1];
  const lastMealDate = new Date(createdDate);
  lastMealDate.setDate(lastMealDate.getDate() + totalDays - 1);

  const fmt = (d) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

  return (
    <Screen>
      <style>{MEAL_CSS}</style>
      {header(
        <span className="hide-on-print">
          <Button Icon={Printer} onClick={handlePrint} loading={printing} disabled={!isActive} title={isActive ? undefined : "Only an active card can be printed"}>
            Download card (PDF)
          </Button>
        </span>
      )}

      {!isActive && (
        <div className="dc-inline" data-tone="danger" style={{ marginTop: 0, display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 20 }}>
          <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span><b style={{ fontWeight: 600 }}>Access restricted.</b> This card has been flagged or deactivated, so the dining hall will refuse it.</span>
        </div>
      )}

      <div className="dc-grid dc-grid-main">
        <div style={{ display: "grid", gap: 20, alignContent: "start", minWidth: 0 }}>
          <Panel title="Card details" Icon={CreditCard} id="meal-card">
            <div className="mc-holder">
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div className="mc-holder-icon"><CreditCard size={18} /></div>
                <div style={{ minWidth: 0 }}>
                  <div className="mc-holder-name">{card.name || "—"}</div>
                  <div className="mc-holder-sub">{card.admissionNo || "—"} · {card.studentClass || "—"}</div>
                </div>
              </div>
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            </div>

            <div className="mc-facts">
              <div className="mc-fact">
                <div className="mc-fact-label">Card number</div>
                <div className="mc-fact-value mc-mono">{card.card_number || "—"}</div>
              </div>
              <div className="mc-fact">
                <div className="mc-fact-label">Meals per day</div>
                <div className="mc-fact-value">{card.meals_per_day ?? "—"}</div>
              </div>
              <div className="mc-fact">
                <div className="mc-fact-label">Meals remaining</div>
                <div className="mc-fact-value" style={{ color: "var(--success)", fontWeight: 600 }}>{card.meals_remaining ?? "—"}</div>
              </div>
              <div className="mc-fact">
                <div className="mc-fact-label">Issued</div>
                <div className="mc-fact-value">{fmt(createdDate)}</div>
              </div>
              <div className="mc-fact">
                <div className="mc-fact-label">Expected expiry</div>
                <div className="mc-fact-value">{fmt(expiryDate)}</div>
              </div>
              <div className="mc-fact">
                <div className="mc-fact-label">Final meal</div>
                <div className="mc-fact-value">{lastMeal} <span className="dc-muted" style={{ fontSize: 12 }}>· {fmt(lastMealDate)}</span></div>
              </div>
            </div>
          </Panel>

          <div className="hide-on-print">
            <Panel title="Today's meal codes" Icon={KeyRound} desc="Give the kitchen the code for each meal when you collect it. Each code works once.">
              {codesLoading ? (
                <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading codes…</p>
              ) : dailyCodes.length === 0 ? (
                <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>No codes have been issued yet. They appear once your card is active.</p>
              ) : (
                <div className="mc-codes">
                  {dailyCodes.map((c) => (
                    <div key={c.slot} className="mc-code" data-used={c.used ? "true" : undefined}>
                      <div className="mc-code-slot">{c.slot.charAt(0).toUpperCase() + c.slot.slice(1)}</div>
                      <div className="mc-code-value">{c.code || "—"}</div>
                      <div className="mc-code-status" style={{ color: c.used ? "var(--text-muted)" : "var(--success)" }}>
                        {c.used ? <Circle size={11} /> : <CheckCircle2 size={12} />}
                        {c.used ? "Used" : "Available"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </div>

        <Panel title="Dining schedule" Icon={CalendarDays} desc="Served every day, Monday to Sunday.">
          <div className="mc-sched">
            {MEAL_NAMES.map((m, i) => {
              const key = m.toLowerCase().split(" ")[0];
              const code = dailyCodes.find((c) => String(c.slot || "").toLowerCase().split(/[\s_-]/)[0] === key);
              return (
                <div className="mc-sched-row" key={m}>
                  <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className="dc-muted dc-num" style={{ width: 14 }}>{i + 1}</span>
                    {m}
                  </span>
                  {code ? <Badge tone={code.used ? undefined : "success"}>{code.used ? "Collected today" : "Not yet collected"}</Badge> : <span className="dc-muted" style={{ fontSize: 12.5 }}>Daily</span>}
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </Screen>
  );
}
