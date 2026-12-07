import React, { useEffect, useState } from "react";
import { MODULE_DEPENDENCIES } from "../../config/componentAccess";

/* =========================================================================
   Finance -> "Modules & plan" (was "LMS licence")
   What this institution has licensed (decisions M1–M10, backend utils/moduleRegistry.js):
     Plan            apply Basic / Standard / Premium in one step (writes every module; data is never deleted)
     SMS allowance   messages per month (M9); empty = no limit; this month's usage
     Modules         switch each module on/off; LMS tier; add-ons (AI Marking, Secure Offline Exams, LMS add-ons)
   A module that is off disappears from every portal menu; a direct link shows "Not in your plan".
   Update 13 — Features: inside a module that is on, each feature (e.g. Boarding: Leave-outs, Gate, Meal cards,
   Kitchen) can be switched off on its own while the others keep running. A feature is a set of pages
   (backend moduleRegistry features); switching it writes those pages in tenant_page_access (the same switches
   as the Page access tab), and boarding features also block their API (middleware/featureGate.js).
   "Partly off" = some of its pages were switched off one by one in Page access.
   Talks to /api/finance/institutions/:tenantKey/{modules,modules/:key,plan} (financeOnly).
   No popups (UI rules §2): applying a plan asks for confirmation inline.
========================================================================= */

const btn = (kind) => ({
  padding: "8px 14px", borderRadius: 10, border: kind === "ghost" ? "1px solid var(--border)" : "1px solid transparent", fontWeight: 600, cursor: "pointer", fontSize: 13,
  background: kind === "danger" ? "var(--destructive)" : kind === "ghost" ? "var(--card-elevated)" : "var(--primary)",
  color: kind === "ghost" ? "var(--text-secondary)" : "var(--card)",
});
const box = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 14, padding: 20, marginBottom: 16 };
const field = { padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 14 };
const muted = { color: "var(--text-muted)", fontSize: 13 };
const LMS_TIER_LABEL = { base: "Base: courses, assignments, quizzes, gradebook", standard: "Standard: adds discussions, learning paths, competencies, analytics" };
const PLAN_LABEL = (p, plans) => (p === "custom" ? "Custom (adjusted after a plan)" : plans?.[p]?.label || "No plan applied");

function Msg({ msg }) {
  if (!msg) return null;
  const err = msg.tone === "error";
  return (
    <div role={err ? "alert" : "status"} style={{ padding: "10px 14px", borderRadius: 10, marginBottom: 14, fontSize: 13,
      background: err ? "var(--destructive-tint)" : "var(--success-tint)", color: err ? "var(--destructive)" : "var(--success)" }}>{msg.text}</div>
  );
}

export default function ModulesPanel({ api, tenantKey }) {
  const [data, setData] = useState(null); // { modules, registry, plans, sms }
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [pendingPlan, setPendingPlan] = useState(null);
  const [quota, setQuota] = useState("");

  const absorb = (d) => {
    setData((cur) => ({ ...(cur || {}), ...d, modules: d.modules || cur?.modules, sms: d.sms || cur?.sms }));
    const q = d.modules?.core?.limits?.smsMonthlyQuota;
    if (d.modules) setQuota(q ? String(q) : "");
  };

  useEffect(() => { // the parent remounts this panel per institution (key=tenantKey)
    let alive = true;
    api.get(`/finance/institutions/${tenantKey}/modules`)
      .then((r) => { if (alive) absorb(r.data); })
      .catch((err) => { if (alive) setMsg({ tone: "error", text: err.response?.data?.message || "Could not load the modules" }); });
    return () => { alive = false; };
  }, [api, tenantKey]);

  const run = async (fn, okText) => {
    setBusy(true); setMsg(null);
    try { const r = await fn(); absorb(r.data); setMsg({ tone: "ok", text: okText }); return true; }
    catch (err) { setMsg({ tone: "error", text: err.response?.data?.message || "Could not save" }); return false; }
    finally { setBusy(false); }
  };

  const applyPlan = async (planKey) => {
    const p = data.plans[planKey];
    const ok = await run(() => api.put(`/finance/institutions/${tenantKey}/plan`, { plan: planKey }),
      `${p.label} plan applied. Users see the change after their next page load. Nothing was deleted.`);
    if (ok) setPendingPlan(null);
  };
  const saveQuota = () => run(() => api.put(`/finance/institutions/${tenantKey}/modules/core`, { limits: { smsMonthlyQuota: quota.trim() === "" ? null : Number(quota) } }),
    quota.trim() === "" ? "SMS allowance removed (no limit)." : `SMS allowance set to ${quota} messages a month.`);
  const saveModule = (key, body, okText) => run(() => api.put(`/finance/institutions/${tenantKey}/modules/${key}`, body), okText);
  const saveFeature = (moduleKey, featureKey, enabled, okText) =>
    run(() => api.put(`/finance/institutions/${tenantKey}/modules/${moduleKey}/features/${featureKey}`, { enabled }), okText);

  if (!data) return <div style={box}><h3 style={{ marginTop: 0, fontSize: 14 }}>Modules & plan</h3><Msg msg={msg} />{!msg && <div style={muted}>Loading…</div>}</div>;

  const { modules = {}, registry = {}, plans = {}, sms, features = {} } = data;
  const currentPlan = modules.core?.limits?.plan || null;

  return (
    <div>
      <Msg msg={msg} />

      <section style={box} aria-labelledby="mp-plan">
        <h3 id="mp-plan" style={{ marginTop: 0, fontSize: 14 }}>Plan</h3>
        <p style={{ ...muted, marginTop: 0 }}>Current: <strong style={{ color: "var(--text)" }}>{PLAN_LABEL(currentPlan, plans)}</strong>. Applying a plan switches every module on or off to match it. Data is never deleted; switching a module back on restores it.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))", gap: 12 }}>
          {Object.entries(plans).map(([k, p]) => (
            <div key={k} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 14, background: currentPlan === k ? "var(--primary-tint)" : "var(--card-elevated)" }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: currentPlan === k ? "var(--primary)" : "var(--text)" }}>{p.label}{currentPlan === k ? " (current)" : ""}</div>
              <p style={{ ...muted, margin: "6px 0 8px" }}>{p.desc}</p>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 10 }}>SMS allowance: {p.smsMonthlyQuota ? `${p.smsMonthlyQuota.toLocaleString()} a month` : "no limit"}</div>
              <button type="button" style={btn(currentPlan === k ? "ghost" : undefined)} disabled={busy} onClick={() => setPendingPlan(k)}>
                {currentPlan === k ? "Apply again" : `Apply ${p.label}`}
              </button>
            </div>
          ))}
        </div>
        {pendingPlan && (
          <div role="alert" style={{ marginTop: 14, padding: 14, borderRadius: 12, border: "1px solid var(--border)", background: "var(--warning-tint)" }}>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, color: "var(--text)" }}>Apply the {plans[pendingPlan].label} plan?</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 10 }}>
              Switched off: {Object.keys(registry).filter((k) => !registry[k].always && !plans[pendingPlan].modules.includes(k)).map((k) => registry[k].label).join(", ") || "nothing"}.
              The SMS allowance becomes {plans[pendingPlan].smsMonthlyQuota ? plans[pendingPlan].smsMonthlyQuota.toLocaleString() : "unlimited"}. You can still adjust single modules below afterwards.
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" style={btn()} disabled={busy} onClick={() => applyPlan(pendingPlan)}>Apply {plans[pendingPlan].label}</button>
              <button type="button" style={btn("ghost")} disabled={busy} onClick={() => setPendingPlan(null)}>Cancel</button>
            </div>
          </div>
        )}
      </section>

      <section style={box} aria-labelledby="mp-sms">
        <h3 id="mp-sms" style={{ marginTop: 0, fontSize: 14 }}>SMS allowance</h3>
        <p style={{ ...muted, marginTop: 0 }}>
          {sms ? (sms.quota == null ? `This month: ${sms.used} SMS sent, no limit.` : `This month: ${sms.used} of ${sms.quota} used (${sms.remaining} left).`) : "Usage not available."}
          {" "}When the allowance is used up, further SMS are not sent until next month (in-app notifications and email continue).
        </p>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <label htmlFor="mp-quota" style={{ fontSize: 13, color: "var(--text-secondary)" }}>Messages per month</label>
          <input id="mp-quota" style={{ ...field, width: 160 }} type="number" min="1" step="1" placeholder="No limit" value={quota} onChange={(e) => setQuota(e.target.value)} disabled={busy} />
          <button type="button" style={btn()} disabled={busy} onClick={saveQuota}>Save allowance</button>
        </div>
      </section>

      <section style={box} aria-labelledby="mp-mods">
        <h3 id="mp-mods" style={{ marginTop: 0, fontSize: 14 }}>Modules</h3>
        <p style={{ ...muted, marginTop: 0 }}>Core (students, staff, academics and report cards, notifications, settings) is always included. Open <b>Features</b> on a module to switch single parts of it off while the rest keeps running.</p>
        <div style={{ display: "grid", gap: 10 }}>
          {Object.entries(registry).filter(([, r]) => !r.always).map(([key, r]) => (
            // keyed by the saved state so the row's tier / add-on choices reset after every save
            <ModuleRow key={`${key}:${modules[key]?.enabled ? 1 : 0}:${(modules[key]?.flags || []).join(",")}`} moduleKey={key} reg={r} status={modules[key] || { enabled: false, flags: [] }} busy={busy} onSave={saveModule}
              featureStates={features[key] || {}} onFeature={saveFeature} />
          ))}
        </div>
      </section>
    </div>
  );
}

function ModuleRow({ moduleKey, reg, status, busy, onSave, featureStates, onFeature }) {
  const flags = status.flags || [];
  const [tier, setTier] = useState(flags.includes("lms_discussions") ? "standard" : "base");
  const [addons, setAddons] = useState(flags.filter((f) => reg.addons.includes(f)));
  const on = !!status.enabled;
  const multiTier = reg.tiers.length > 1;
  const body = (enabled) => ({ enabled, ...(multiTier ? { tier } : {}), addons });
  const toggle = (a) => setAddons((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]));
  const [askOff, setAskOff] = useState(false); // inline dependency notice before switching a module off
  const knockOn = MODULE_DEPENDENCIES[moduleKey];
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 14, background: "var(--card-elevated)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>
            {reg.label}{" "}
            <span style={{ fontSize: 11.5, fontWeight: 600, padding: "2px 8px", borderRadius: 999, marginLeft: 4,
              background: on ? "var(--success-tint)" : "var(--hover)", color: on ? "var(--success)" : "var(--text-muted)" }}>{on ? "On" : "Off"}</span>
            {status.isDefault && on && <span style={{ ...muted, fontSize: 12, marginLeft: 8 }}>(on by default)</span>}
          </div>
          <div style={{ ...muted, marginTop: 4 }}>{reg.desc}</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {on
            ? (askOff
              ? <>
                <button type="button" style={btn("danger")} disabled={busy} onClick={() => { setAskOff(false); onSave(moduleKey, body(false), `${reg.label} is OFF. Nothing was deleted.`); }}>Switch off anyway</button>
                <button type="button" style={btn("ghost")} disabled={busy} onClick={() => setAskOff(false)}>Keep on</button>
              </>
              : <button type="button" style={btn("ghost")} disabled={busy} onClick={() => (knockOn ? setAskOff(true) : onSave(moduleKey, body(false), `${reg.label} is OFF. Nothing was deleted.`))}>Switch off</button>)
            : <button type="button" style={btn()} disabled={busy} onClick={() => onSave(moduleKey, body(true), `${reg.label} is ON.`)}>Switch on</button>}
        </div>
      </div>
      {askOff && knockOn && (
        <div role="status" style={{ marginTop: 12, padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--warning-tint)", fontSize: 13, lineHeight: 1.5 }}>
          <b style={{ color: "var(--warning)" }}>If you switch off {reg.label}:</b> {knockOn} Every page of this module is hidden in all portals. Data is kept and comes back when it is switched on again.
        </div>
      )}
      {(multiTier || reg.addons.length > 0) && (
        <div style={{ marginTop: 12, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
          {multiTier && (
            <label style={{ fontSize: 13, color: "var(--text-secondary)", display: "flex", gap: 8, alignItems: "center" }}>
              Tier
              <select style={field} value={tier} onChange={(e) => setTier(e.target.value)} disabled={busy}>
                {reg.tiers.map((t) => <option key={t} value={t}>{LMS_TIER_LABEL[t] || t}</option>)}
              </select>
            </label>
          )}
          {reg.addons.map((a) => (
            <label key={a} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={addons.includes(a)} disabled={busy} onChange={() => toggle(a)} />
              {reg.addonLabels?.[a] || a}
            </label>
          ))}
          {on && <button type="button" style={btn("ghost")} disabled={busy} onClick={() => onSave(moduleKey, body(true), `${reg.label}: changes saved.`)}>Save {multiTier ? "tier and add-ons" : "add-ons"}</button>}
        </div>
      )}
      {(reg.features || []).length > 0 && (
        <FeatureList moduleKey={moduleKey} moduleLabel={reg.label} moduleOn={on} features={reg.features} states={featureStates} busy={busy} onFeature={onFeature} />
      )}
    </div>
  );
}

const STATE_BADGE = {
  on: { text: "On", bg: "var(--success-tint)", fg: "var(--success)" },
  off: { text: "Off", bg: "var(--hover)", fg: "var(--text-muted)" },
  partly: { text: "Partly off", bg: "var(--warning-tint)", fg: "var(--warning)" },
};

/* Update 13: the features inside one module, each with its own switch. Closed by default, but opens by
   itself when something in it is off so Finance sees it at a glance. */
function FeatureList({ moduleKey, moduleLabel, moduleOn, features, states, busy, onFeature }) {
  const offCount = features.filter((f) => (states[f.key] || "on") !== "on").length;
  const [open, setOpen] = useState(offCount > 0);
  const [ask, setAsk] = useState(null); // feature key waiting for "Switch off anyway"
  const listId = `mp-feat-${moduleKey}`;
  return (
    <div style={{ marginTop: 12, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
      <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((o) => !o)}
        style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--primary)" }}>
        {open ? "▾" : "▸"} Features ({features.length}){offCount > 0 ? ` · ${offCount} switched off` : ""}
      </button>
      {open && (
        <div id={listId} style={{ display: "grid", gap: 8, marginTop: 10 }}>
          {!moduleOn && <div style={{ ...muted, fontSize: 12.5 }}>{moduleLabel} is off, so all its features are off. Your choices below apply when it is switched on again.</div>}
          {features.map((f) => {
            const st = states[f.key] || "on";
            const b = STATE_BADGE[st];
            const off = () => onFeature(moduleKey, f.key, false, `${f.label} is OFF. The rest of ${moduleLabel} keeps running. Nothing was deleted.`);
            return (
              <div key={f.key} data-feature={`${moduleKey}.${f.key}`} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "10px 12px", background: "var(--card)", opacity: moduleOn ? 1 : 0.7 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ minWidth: 0, flex: "1 1 240px" }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {f.label}{" "}
                      <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 999, marginLeft: 4, background: b.bg, color: b.fg }}>{b.text}</span>
                    </div>
                    <div style={{ ...muted, fontSize: 12.5, marginTop: 2 }}>{f.desc}</div>
                    {st === "partly" && <div style={{ fontSize: 12, marginTop: 4, color: "var(--warning)" }}>Some of its pages were switched off in Page access.</div>}
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {ask === f.key ? (
                      <>
                        <button type="button" style={btn("danger")} disabled={busy} onClick={() => { setAsk(null); off(); }}>Switch off anyway</button>
                        <button type="button" style={btn("ghost")} disabled={busy} onClick={() => setAsk(null)}>Keep on</button>
                      </>
                    ) : (
                      <>
                        {st !== "on" && <button type="button" style={btn()} disabled={busy} onClick={() => onFeature(moduleKey, f.key, true, `${f.label} is ON.`)}>{st === "partly" ? "Switch all on" : "Switch on"}</button>}
                        {st !== "off" && <button type="button" style={btn("ghost")} disabled={busy} onClick={() => (f.offNote ? setAsk(f.key) : off())}>{st === "partly" ? "Switch all off" : "Switch off"}</button>}
                      </>
                    )}
                  </div>
                </div>
                {ask === f.key && f.offNote && (
                  <div role="status" style={{ marginTop: 10, padding: "8px 10px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--warning-tint)", fontSize: 12.5, lineHeight: 1.5 }}>
                    <b style={{ color: "var(--warning)" }}>If you switch off {f.label}:</b> {f.offNote} The other parts of {moduleLabel} keep running. Data is kept.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
