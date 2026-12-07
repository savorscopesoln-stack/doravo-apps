import React, { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api";
import { useTheme } from "../context/ThemeContext";
import {
  Send, Clock, Users, GraduationCap, ShieldCheck, UserRound,
  Layers, Search, X, Mail, MessageSquare, Smartphone, Bell, RefreshCw,
  CheckCircle2, XCircle, Trash2, Inbox as InboxIcon, Settings,
} from "lucide-react";
import NotificationInbox from "../components/NotificationInbox";
import DirectSmsPanel from "../components/DirectSmsPanel";
import ExportButtons from "../components/ExportButtons";
import {
  Screen, PageHeader, Panel, Button, Badge, EmptyState, Skeleton, Tabs, Toast, ThemeToggle,
} from "../components/dashboard/DashboardKit";

const CHANNEL_OPTIONS = [
  { key: "in_app", label: "In-app", Icon: Bell },
  { key: "email", label: "Email", Icon: Mail },
  { key: "sms", label: "SMS", Icon: MessageSquare },
  { key: "whatsapp", label: "WhatsApp", Icon: Smartphone },
];

const RECIPIENT_OPTIONS = [
  { key: "all", label: "Everyone", sub: "Students, teachers and admins", Icon: Layers },
  { key: "students", label: "All students", sub: "Every active student", Icon: GraduationCap },
  { key: "teachers", label: "All teachers", sub: "Every teacher account", Icon: UserRound },
  { key: "admins", label: "Admins", sub: "Admin and sub-admin accounts", Icon: ShieldCheck },
  { key: "class", label: "One class", sub: "Pick a specific class", Icon: Users },
  { key: "specific", label: "Specific people", sub: "Hand-pick individuals", Icon: Search },
];

/* Selectable option tile: 1px outline + tint when on (no thick borders). */
const optionStyle = (active) => ({
  display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 10, textAlign: "left",
  border: `1px solid ${active ? "color-mix(in srgb, var(--primary) 45%, transparent)" : "var(--border)"}`,
  background: active ? "var(--primary-tint)" : "var(--card)",
  color: active ? "var(--primary)" : "var(--text-secondary)",
  font: "inherit", fontSize: 13.5, fontWeight: 500, cursor: "pointer",
  transition: "background-color .15s ease, border-color .15s ease, color .15s ease",
});
const sectionLabel = { display: "block", fontSize: 13, fontWeight: 600, color: "var(--text)", margin: "0 0 10px" };

export default function AdminNotifications() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const isFullAdmin = String(user?.role || "").toLowerCase() === "admin";

  // Inbox (received) vs Compose (send/broadcast) — this page used to be
  // compose-only, with nowhere for admin/sub-admin accounts to see
  // notifications addressed to *them*.
  const [tab, setTab] = useState("inbox");
  const [inboxUnread, setInboxUnread] = useState(0);

  const [toast, setToast] = useState(null);
  const showToast = useCallback((type, msg) => {
    setToast({ type, msg, id: Date.now() });
    setTimeout(() => setToast(null), 4000);
  }, []);

  /* ── compose form state ── */
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [channels, setChannels] = useState(["in_app"]);
  const [recipientType, setRecipientType] = useState("all");
  const [studentClass, setStudentClass] = useState("");
  const [classes, setClasses] = useState([]);
  const [sendMode, setSendMode] = useState("now"); // now | later
  const [scheduledFor, setScheduledFor] = useState("");
  const [sending, setSending] = useState(false);

  /* ── specific-person picker ── */
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerResults, setPickerResults] = useState([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [selectedPeople, setSelectedPeople] = useState([]); // [{id, source, name, userType}]
  const searchTimer = useRef(null);

  /* ── history ── */
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const loadDirectoryMeta = useCallback(async () => {
    try {
      const res = await API.get("/broadcast-notifications/recipients");
      setClasses(res.data?.classes || []);
    } catch (err) {
      console.error("Failed to load classes", err);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await API.get("/broadcast-notifications");
      setHistory(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to load notification history", err);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectoryMeta();
    loadHistory();
  }, [loadDirectoryMeta, loadHistory]);

  /* debounced people search */
  useEffect(() => {
    if (recipientType !== "specific") return;
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(async () => {
      setPickerLoading(true);
      try {
        const res = await API.get("/broadcast-notifications/recipients", {
          params: pickerSearch ? { search: pickerSearch } : {},
        });
        setPickerResults(res.data?.results || []);
      } catch (err) {
        console.error("Recipient search failed", err);
      } finally {
        setPickerLoading(false);
      }
    }, 300);
    return () => clearTimeout(searchTimer.current);
  }, [pickerSearch, recipientType]);

  const toggleChannel = (key) => {
    setChannels((prev) => (prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key]));
  };

  const togglePerson = (person) => {
    setSelectedPeople((prev) => {
      const exists = prev.find((p) => p.id === person.id && p.source === person.source);
      if (exists) return prev.filter((p) => !(p.id === person.id && p.source === person.source));
      return [...prev, person];
    });
  };

  const resetForm = () => {
    setTitle("");
    setMessage("");
    setChannels(["in_app"]);
    setRecipientType("all");
    setStudentClass("");
    setSendMode("now");
    setScheduledFor("");
    setSelectedPeople([]);
    setPickerSearch("");
    setPickerResults([]);
  };

  const handleSend = async () => {
    if (!message.trim()) return showToast("error", "Message is required");
    if (!channels.length) return showToast("error", "Pick at least one channel");
    if (recipientType === "class" && !studentClass) return showToast("error", "Pick a class");
    if (recipientType === "specific" && !selectedPeople.length) return showToast("error", "Pick at least one person");
    if (sendMode === "later" && !scheduledFor) return showToast("error", "Pick a date & time to schedule for");

    setSending(true);
    try {
      const payload = {
        title: title.trim() || "Notification",
        message: message.trim(),
        channels,
        recipientType,
        studentClass: recipientType === "class" ? studentClass : undefined,
        recipientIds: recipientType === "specific"
          ? selectedPeople.map((p) => ({ id: p.id, source: p.source }))
          : undefined,
        scheduledFor: sendMode === "later" ? new Date(scheduledFor).toISOString() : undefined,
      };

      const res = await API.post("/broadcast-notifications", payload);

      if (res.data?.status === "sent") {
        const s = res.data.summary || {};
        showToast("success", `Sent to ${s.recipientCount ?? "?"} recipient(s)`);
      } else {
        showToast("success", res.data?.message || "Notification scheduled");
      }

      resetForm();
      loadHistory();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to send notification");
    } finally {
      setSending(false);
    }
  };

  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const handleCancel = async (id) => {
    setConfirmCancelId(null);
    try {
      await API.delete(`/broadcast-notifications/${id}`);
      showToast("success", "Cancelled");
      loadHistory();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to cancel");
    }
  };

  const recipientLabel = (row) => {
    if (row.recipientType === "class") return `Class: ${row.studentClass || "—"}`;
    if (row.recipientType === "specific") return `${(row.recipientIds || []).length} specific people`;
    const opt = RECIPIENT_OPTIONS.find((o) => o.key === row.recipientType);
    return opt?.label || row.recipientType;
  };

  const statusBadge = (status) => {
    if (status === "sent") return <Badge tone="success"><CheckCircle2 size={12} /> Sent</Badge>;
    if (status === "pending") return <Badge tone="info"><Clock size={12} /> Scheduled</Badge>;
    if (status === "failed") return <Badge tone="danger"><XCircle size={12} /> Failed</Badge>;
    if (status === "cancelled") return <Badge><X size={12} /> Cancelled</Badge>;
    return <Badge>{status}</Badge>;
  };

  return (
    <Screen>
      <Toast toast={toast} />
      <PageHeader
        title="Notifications"
        Icon={Bell}
        desc={
          tab === "inbox"
            ? "Notifications addressed to your account."
            : tab === "sms"
            ? "Send an SMS straight to any phone number, and keep a list of contacts."
            : "Send or schedule a broadcast to any group by in-app message, email, SMS or WhatsApp."
        }
        actions={
          <>
            {isFullAdmin && <Button Icon={Settings} onClick={() => navigate("/notification-settings")}>Settings</Button>}
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "inbox", label: "Inbox", Icon: InboxIcon, count: inboxUnread > 0 ? inboxUnread : undefined },
          { key: "compose", label: "Compose", Icon: Send },
          { key: "sms", label: "Direct SMS", Icon: MessageSquare },
        ]}
      />

      <div key={tab} className="dc-route">
      {tab === "inbox" ? (
        <NotificationInbox onCountChange={setInboxUnread} />
      ) : tab === "sms" ? (
        <DirectSmsPanel showToast={showToast} />
      ) : (
      <div className="dc-grid dc-grid-main" style={{ alignItems: "start" }}>
        {/* ══════════ COMPOSE ══════════ */}
        <Panel title="New notification" delay={0}>
          <label className="dc-field">
            <span className="dc-field-label">Title (optional)</span>
            <input className="dc-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Closing date for Term 3" />
          </label>
          <label className="dc-field" style={{ marginTop: 12 }}>
            <span className="dc-field-label">Message</span>
            <textarea className="dc-input dc-textarea" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write your notification" />
          </label>

          <hr className="dc-divider" />

          <span style={sectionLabel}>Send via</span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 8 }}>
            {CHANNEL_OPTIONS.map(({ key, label, Icon }) => {
              const on = channels.includes(key);
              return (
                <button key={key} type="button" aria-pressed={on} style={optionStyle(on)} onClick={() => toggleChannel(key)}>
                  <Icon size={15} /> {label}
                  {on && <CheckCircle2 size={14} style={{ marginLeft: "auto" }} />}
                </button>
              );
            })}
          </div>

          <hr className="dc-divider" />

          <span style={sectionLabel}>Recipients</span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 8 }}>
            {RECIPIENT_OPTIONS.map(({ key, label, sub, Icon }) => {
              const on = recipientType === key;
              return (
                <button key={key} type="button" aria-pressed={on} style={{ ...optionStyle(on), alignItems: "flex-start" }} onClick={() => setRecipientType(key)}>
                  <Icon size={15} style={{ marginTop: 2, flexShrink: 0 }} />
                  <span>
                    <span style={{ display: "block", fontWeight: 500 }}>{label}</span>
                    <span style={{ display: "block", fontSize: 12, color: "var(--text-muted)", marginTop: 1 }}>{sub}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {recipientType === "class" && (
            <select className="dc-select" value={studentClass} onChange={(e) => setStudentClass(e.target.value)} style={{ width: "100%", marginTop: 12 }} aria-label="Class">
              <option value="">Select a class</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}

          {recipientType === "specific" && (
            <div style={{ marginTop: 12 }}>
              <div className="dc-input-wrap">
                <Search size={15} />
                <input className="dc-input" placeholder="Name, admission no., staff ID or username" value={pickerSearch} onChange={(e) => setPickerSearch(e.target.value)} aria-label="Search people" />
              </div>

              {selectedPeople.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                  {selectedPeople.map((p) => (
                    <span key={`${p.source}-${p.id}`} className="dc-badge" data-tone="primary" style={{ paddingRight: 4 }}>
                      {p.name}
                      <button type="button" onClick={() => togglePerson(p)} aria-label={`Remove ${p.name}`} style={{ border: 0, background: "transparent", color: "inherit", cursor: "pointer", display: "grid", placeItems: "center", padding: 2 }}>
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="dc-table-wrap" style={{ marginTop: 10, maxHeight: 240 }}>
                {pickerLoading ? (
                  <div style={{ display: "grid", gap: 10, padding: 14 }}>{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} h={16} />)}</div>
                ) : pickerResults.length === 0 ? (
                  <p className="dc-muted" style={{ padding: 14, fontSize: 13, margin: 0 }}>No matches. Try a different search.</p>
                ) : (
                  <table className="dc-table" aria-label="Matching people">
                    <tbody>
                      {pickerResults.map((r) => {
                        const isSelected = selectedPeople.some((p) => p.id === r.id && p.source === r.source);
                        return (
                          <tr key={`${r.source}-${r.id}`} className={`is-clickable${isSelected ? " is-checked" : ""}`} onClick={() => togglePerson(r)}>
                            <td style={{ fontWeight: 500 }}>{r.name}</td>
                            <td className="dc-muted" style={{ textTransform: "capitalize" }}>{r.userType}{r.studentClass ? ` · ${r.studentClass}` : ""}</td>
                            <td style={{ width: 24 }}>{isSelected && <CheckCircle2 size={14} color="var(--primary)" />}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          <hr className="dc-divider" />

          <span style={sectionLabel}>When</span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" aria-pressed={sendMode === "now"} style={optionStyle(sendMode === "now")} onClick={() => setSendMode("now")}><Send size={14} /> Send now</button>
            <button type="button" aria-pressed={sendMode === "later"} style={optionStyle(sendMode === "later")} onClick={() => setSendMode("later")}><Clock size={14} /> Schedule</button>
            {sendMode === "later" && (
              <input type="datetime-local" className="dc-input" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} style={{ flex: "1 1 220px" }} aria-label="Send at" />
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 22 }}>
            <Button variant="ghost" onClick={resetForm} disabled={sending}>Clear</Button>
            <Button variant="primary" Icon={sendMode === "later" ? Clock : Send} loading={sending} disabled={sending} onClick={handleSend}>
              {sending ? "Sending…" : sendMode === "later" ? "Schedule notification" : "Send notification"}
            </Button>
          </div>
        </Panel>

        {/* ══════════ HISTORY ══════════ */}
        <Panel
          title="History"
          desc={historyLoading ? undefined : `${history.length} notification${history.length === 1 ? "" : "s"}`}
          delay={1}
          actions={
            <>
              <ExportButtons title="Notification History" subtitle={`${history.length} notification(s)`} filename="notification-history" orientation="landscape"
                disabled={!history.length}
                head={["Date", "Title", "Message", "Recipients", "Channels", "Status", "Count"]}
                rows={history.map((row) => [
                  (() => { const d = row.createdAt || row.created_at || row.sentAt || row.scheduledFor; return d ? new Date(d).toLocaleString() : ""; })(), row.title || "Notification", row.message || "", recipientLabel(row),
                  (row.channels || []).map((c) => CHANNEL_OPTIONS.find((o) => o.key === c)?.label || c).join(", "), row.status || "",
                  row.recipientCount ?? row.resultSummary?.recipientCount ?? "",
                ])} />
              <button type="button" className="dc-icon-btn" onClick={loadHistory} title="Refresh" aria-label="Refresh history">
                <span className={historyLoading ? "dc-spin" : undefined} style={{ display: "inline-flex" }}><RefreshCw size={15} /></span>
              </button>
            </>
          }
        >
          {historyLoading ? (
            <div style={{ display: "grid", gap: 16 }}>
              {Array.from({ length: 4 }).map((_, i) => <div key={i}><Skeleton w="60%" h={14} /><Skeleton h={12} style={{ marginTop: 8 }} /></div>)}
            </div>
          ) : history.length === 0 ? (
            <EmptyState Icon={Send} title="No notifications sent yet" />
          ) : (
            <div className="dc-list" style={{ maxHeight: 680, overflowY: "auto" }}>
              {history.map((row) => (
                <div key={row.id} style={{ padding: "14px 0", borderBottom: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <p style={{ margin: 0, fontWeight: 500, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row.title || "Notification"}</p>
                      <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{row.message}</p>
                    </div>
                    {statusBadge(row.status)}
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                    <Badge>{recipientLabel(row)}</Badge>
                    {(row.channels || []).map((c) => <Badge key={c}>{CHANNEL_OPTIONS.find((o) => o.key === c)?.label || c}</Badge>)}
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, gap: 8, flexWrap: "wrap" }}>
                    <span className="dc-muted dc-num" style={{ fontSize: 12 }}>
                      {row.status === "pending" && row.scheduledFor
                        ? `Scheduled for ${new Date(row.scheduledFor).toLocaleString()}`
                        : row.sentAt
                        ? `Sent ${new Date(row.sentAt).toLocaleString()}`
                        : new Date(row.createdAt).toLocaleString()}
                      {row.resultSummary && <> · {row.recipientCount ?? row.resultSummary.recipientCount ?? 0} recipients</>}
                      {row.resultSummary?.errors?.length > 0 && <span style={{ color: "var(--warning)" }}> · {row.resultSummary.errors.length} issues</span>}
                    </span>
                    {row.status === "pending" && (
                      confirmCancelId === row.id ? (
                        <span style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 12.5 }}>
                          Cancel this send?
                          <Button size="sm" onClick={() => setConfirmCancelId(null)}>Keep</Button>
                          <Button size="sm" variant="danger" onClick={() => handleCancel(row.id)}>Cancel send</Button>
                        </span>
                      ) : (
                        <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => setConfirmCancelId(row.id)} style={{ color: "var(--destructive)" }}>Cancel</Button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
      )}
      </div>
    </Screen>
  );
}
