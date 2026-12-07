import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api";
import { useTheme } from "../context/ThemeContext";
import {
  ArrowLeft, Mail, MessageSquare, Smartphone, Save, Send, Database, Cloud, CircleSlash, Settings2,
} from "lucide-react";
import {
  Screen, PageHeader, Panel, Button, Badge, Skeleton, Toast, ThemeToggle, PasswordField,
} from "../components/dashboard/DashboardKit";

/* ═══════════════════════════════════════════════════════════
   NOTIFICATION SETTINGS — admin-only configuration page for
   wiring up the API credentials the broadcast Notifications
   feature sends through (SMTP for email, Africa's Talking for
   SMS, Twilio for WhatsApp and as an SMS fallback). Lets an admin
   plug these in from the browser instead of needing server/.env access.

   Deliberately not reachable by a sub_admin even if they were
   granted the "Notifications" broadcast page — the backend
   route is gated with `adminOnly`, and this page is only linked
   to / routable for the "admin" role (see App.jsx).
═══════════════════════════════════════════════════════════ */

const SourceBadge = ({ source }) => {
  if (source === "database") return <Badge tone="success"><Database size={11} /> Saved here</Badge>;
  if (source === "environment") return <Badge tone="info"><Cloud size={11} /> From server env</Badge>;
  return <Badge><CircleSlash size={11} /> Not configured</Badge>;
};

const Field = ({ label, hint, children, span }) => (
  <label className="dc-field" style={span ? { gridColumn: "1 / -1" } : undefined}>
    <span className="dc-field-label">{label}</span>
    {children}
    {hint && <span className="dc-field-hint">{hint}</span>}
  </label>
);

const TestRow = ({ label, placeholder, value, onChange, onSend, busy }) => (
  <div style={{ marginTop: 18, paddingTop: 18, borderTop: "1px solid var(--border)" }}>
    <span className="dc-field-label" style={{ display: "block", marginBottom: 6 }}>{label}</span>
    <div style={{ display: "flex", gap: 8 }}>
      <input className="dc-input" placeholder={placeholder} value={value} onChange={onChange} aria-label={label} />
      <Button Icon={Send} loading={busy} disabled={busy} onClick={onSend} style={{ flexShrink: 0 }}>Send test</Button>
    </div>
  </div>
);

const check = { display: "flex", alignItems: "flex-start", gap: 10, fontSize: 13.5, color: "var(--text-secondary)", cursor: "pointer", marginTop: 14 };
const savedHint = "Saved. Leave blank to keep it.";

export default function AdminNotificationSettings() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const [toast, setToast] = useState(null);
  const showToast = (type, msg) => {
    setToast({ type, msg, id: Date.now() });
    setTimeout(() => setToast(null), 4500);
  };

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState(null);

  /* form fields — mirrors NotificationSettings columns. Secret fields
     start blank; a blank secret on save means "leave whatever's
     already stored alone" (see backend/utils/notificationSettingsStore.js). */
  const [emailHost, setEmailHost] = useState("");
  const [emailPort, setEmailPort] = useState("");
  const [emailSecure, setEmailSecure] = useState(false);
  const [emailUser, setEmailUser] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailFrom, setEmailFrom] = useState("");

  const [twilioAccountSid, setTwilioAccountSid] = useState("");
  const [twilioAuthToken, setTwilioAuthToken] = useState("");
  const [twilioSmsFrom, setTwilioSmsFrom] = useState("");
  const [twilioWhatsappFrom, setTwilioWhatsappFrom] = useState("");

  const [smsProvider, setSmsProvider] = useState("");
  const [atUsername, setAtUsername] = useState("");
  const [atApiKey, setAtApiKey] = useState("");
  const [atSenderId, setAtSenderId] = useState("");
  const [atSandbox, setAtSandbox] = useState(false);

  const [testTo, setTestTo] = useState({ email: "", sms: "", whatsapp: "" });
  const [testing, setTesting] = useState({ email: false, sms: false, whatsapp: false });

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get("/notification-settings");
      setSettings(res.data);
      setEmailHost(res.data?.email?.host || "");
      setEmailPort(res.data?.email?.port ?? "");
      setEmailSecure(!!res.data?.email?.secure);
      setEmailUser(res.data?.email?.user || "");
      setEmailFrom(res.data?.email?.from || "");
      setTwilioSmsFrom(res.data?.sms?.smsFrom || "");
      setTwilioWhatsappFrom(res.data?.whatsapp?.whatsappFrom || "");
      setSmsProvider(res.data?.africastalking?.provider || "");
      setAtUsername(res.data?.africastalking?.username || "");
      setAtSenderId(res.data?.africastalking?.senderId || "");
      setAtSandbox(!!res.data?.africastalking?.sandbox);
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to load notification settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  const saveEmail = async () => {
    setSaving(true);
    try {
      const payload = {
        emailHost: emailHost.trim(),
        emailPort: emailPort === "" ? "" : Number(emailPort),
        emailSecure,
        emailUser: emailUser.trim(),
        emailFrom: emailFrom.trim(),
      };
      if (emailPassword.trim()) payload.emailPassword = emailPassword.trim();
      await API.put("/notification-settings", payload);
      showToast("success", "Email settings saved");
      setEmailPassword("");
      loadSettings();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to save email settings");
    } finally {
      setSaving(false);
    }
  };

  const saveTwilio = async () => {
    setSaving(true);
    try {
      const payload = {
        twilioAccountSid: twilioAccountSid.trim(),
        twilioSmsFrom: twilioSmsFrom.trim(),
        twilioWhatsappFrom: twilioWhatsappFrom.trim(),
      };
      if (twilioAuthToken.trim()) payload.twilioAuthToken = twilioAuthToken.trim();
      await API.put("/notification-settings", payload);
      showToast("success", "Twilio settings saved");
      setTwilioAuthToken("");
      loadSettings();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to save Twilio settings");
    } finally {
      setSaving(false);
    }
  };

  const saveAfricasTalking = async () => {
    setSaving(true);
    try {
      const payload = {
        smsProvider,
        atUsername: atUsername.trim(),
        atSenderId: atSenderId.trim(),
        atSandbox,
      };
      if (atApiKey.trim()) payload.atApiKey = atApiKey.trim();
      await API.put("/notification-settings", payload);
      showToast("success", "Africa's Talking settings saved");
      setAtApiKey("");
      loadSettings();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to save Africa's Talking settings");
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async (channel) => {
    const to = testTo[channel]?.trim();
    if (!to) return showToast("error", "Enter a destination to send the test to");
    setTesting((prev) => ({ ...prev, [channel]: true }));
    try {
      const res = await API.post("/notification-settings/test", { channel, to });
      showToast("success", res.data?.message || "Test sent");
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Test failed to send");
    } finally {
      setTesting((prev) => ({ ...prev, [channel]: false }));
    }
  };

  return (
    <Screen>
      <Toast toast={toast} />
      <PageHeader
        title="Notification settings"
        Icon={Settings2}
        desc="Credentials for the email, SMS and WhatsApp services that broadcast notifications send through."
        actions={
          <>
            <Button Icon={ArrowLeft} onClick={() => navigate("/notifications")}>Notifications</Button>
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </>
        }
      >
        {settings?.updatedAt && (
          <p className="dc-muted" style={{ fontSize: 12.5, margin: "6px 0 0" }}>
            Last saved {new Date(settings.updatedAt).toLocaleString()}{settings.updatedByName ? ` by ${settings.updatedByName}` : ""}
          </p>
        )}
      </PageHeader>

      {loading ? (
        <div className="dc-grid dc-grid-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="dc-panel"><div className="dc-panel-body" style={{ display: "grid", gap: 14 }}>
              <Skeleton w="45%" h={16} /><Skeleton h={38} /><Skeleton h={38} /><Skeleton h={38} />
            </div></div>
          ))}
        </div>
      ) : (
        <div className="dc-grid dc-grid-2" style={{ alignItems: "start" }}>
          <Panel title="Email (SMTP)" Icon={Mail} delay={0} actions={settings && <SourceBadge source={settings.email.source} />}>
            <div className="dc-form-2">
              <Field label="SMTP host"><input className="dc-input" placeholder="smtp.gmail.com" value={emailHost} onChange={(e) => setEmailHost(e.target.value)} /></Field>
              <Field label="Port"><input className="dc-input" placeholder="587" value={emailPort} onChange={(e) => setEmailPort(e.target.value)} /></Field>
              <Field label="SMTP username" span><input className="dc-input" placeholder="notifications@school.ac.ke" value={emailUser} onChange={(e) => setEmailUser(e.target.value)} /></Field>
              <div style={{ gridColumn: "1 / -1" }}>
                <PasswordField
                  id="emailPassword"
                  label="SMTP password"
                  autoComplete="new-password"
                  placeholder={settings?.email?.passwordSet ? "••••••••" : "App password or SMTP password"}
                  hint={settings?.email?.passwordSet ? savedHint : undefined}
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                />
              </div>
              <Field label="From address (optional)" span><input className="dc-input" placeholder="Defaults to the SMTP username" value={emailFrom} onChange={(e) => setEmailFrom(e.target.value)} /></Field>
            </div>
            <label style={check}>
              <input type="checkbox" checked={emailSecure} onChange={(e) => setEmailSecure(e.target.checked)} style={{ marginTop: 3 }} />
              Use TLS/SSL (usually on for port 465, off for 587)
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
              <Button variant="primary" Icon={Save} onClick={saveEmail} disabled={saving}>Save email settings</Button>
            </div>
            <TestRow label="Send a test email to" placeholder="someone@example.com" value={testTo.email}
              onChange={(e) => setTestTo((p) => ({ ...p, email: e.target.value }))} onSend={() => sendTest("email")} busy={testing.email} />
          </Panel>

          <Panel title="SMS (Africa's Talking)" Icon={MessageSquare} delay={1} actions={settings && <SourceBadge source={settings.africastalking?.source || "none"} />}>
            <div className="dc-form-2">
              <Field label="Send SMS using" span>
                <select className="dc-select" value={smsProvider} onChange={(e) => setSmsProvider(e.target.value)}>
                  <option value="">Automatic (Africa's Talking if set up, otherwise Twilio)</option>
                  <option value="africastalking">Africa's Talking only</option>
                  <option value="twilio">Twilio only</option>
                </select>
              </Field>
              <Field label="Username"><input className="dc-input" placeholder="App username or sandbox" value={atUsername} onChange={(e) => setAtUsername(e.target.value)} /></Field>
              <Field label="Sender ID (optional)"><input className="dc-input" placeholder="e.g. DORAVO" value={atSenderId} onChange={(e) => setAtSenderId(e.target.value)} /></Field>
              <div style={{ gridColumn: "1 / -1" }}>
                <PasswordField
                  id="atApiKey"
                  label="API key"
                  autoComplete="off"
                  placeholder={settings?.africastalking?.apiKeySet ? "••••••••" : "API key"}
                  hint={settings?.africastalking?.apiKeySet ? savedHint : undefined}
                  value={atApiKey}
                  onChange={(e) => setAtApiKey(e.target.value)}
                />
              </div>
            </div>
            <label style={check}>
              <input type="checkbox" checked={atSandbox} onChange={(e) => setAtSandbox(e.target.checked)} style={{ marginTop: 3 }} />
              Sandbox mode. For testing only: the username must be "sandbox" and no real SMS is delivered.
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
              <Button variant="primary" Icon={Save} onClick={saveAfricasTalking} disabled={saving}>Save Africa's Talking settings</Button>
            </div>
            <TestRow label="Send a test SMS to" placeholder="+2547XXXXXXXX" value={testTo.sms}
              onChange={(e) => setTestTo((p) => ({ ...p, sms: e.target.value }))} onSend={() => sendTest("sms")} busy={testing.sms} />
          </Panel>

          <Panel title="WhatsApp and SMS fallback (Twilio)" Icon={Smartphone} delay={2} actions={settings && <SourceBadge source={settings.sms.source} />}>
            <div className="dc-form-2">
              <Field label="Account SID" span><input className="dc-input" placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" value={twilioAccountSid} onChange={(e) => setTwilioAccountSid(e.target.value)} /></Field>
              <div style={{ gridColumn: "1 / -1" }}>
                <PasswordField
                  id="twilioAuthToken"
                  label="Auth token"
                  autoComplete="off"
                  placeholder={settings?.sms?.authTokenSet ? "••••••••" : "Auth token"}
                  hint={settings?.sms?.authTokenSet ? savedHint : undefined}
                  value={twilioAuthToken}
                  onChange={(e) => setTwilioAuthToken(e.target.value)}
                />
              </div>
              <Field label="SMS sender number (fallback only)"><input className="dc-input" placeholder="+15551234567" value={twilioSmsFrom} onChange={(e) => setTwilioSmsFrom(e.target.value)} /></Field>
              <Field label="WhatsApp sender number"><input className="dc-input" placeholder="+15551234567" value={twilioWhatsappFrom} onChange={(e) => setTwilioWhatsappFrom(e.target.value)} /></Field>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
              <Button variant="primary" Icon={Save} onClick={saveTwilio} disabled={saving}>Save Twilio settings</Button>
            </div>
            <TestRow label="Send a test WhatsApp to" placeholder="+2547XXXXXXXX" value={testTo.whatsapp}
              onChange={(e) => setTestTo((p) => ({ ...p, whatsapp: e.target.value }))} onSend={() => sendTest("whatsapp")} busy={testing.whatsapp} />
          </Panel>
        </div>
      )}
    </Screen>
  );
}
