import React, { useEffect, useState } from "react";
import API from "../../api";
import { Bell, Inbox, CheckCheck, Archive, Loader2 } from "lucide-react";
import { Screen, PageHeader, Panel, Button, Tabs, EmptyState, Badge } from "../../components/dashboard/DashboardKit";

const NOTIF_CSS = `
.sn-list { display: grid; }
.sn-row { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; gap: 4px 12px; align-items: baseline; width: 100%; text-align: left; font: inherit; color: inherit;
  background: transparent; border: 0; border-bottom: 1px solid var(--border); padding: 14px 4px; }
.sn-row:last-child { border-bottom: 0; }
.sn-row[data-unread="true"] { cursor: pointer; }
.sn-row[data-unread="true"]:hover { background: var(--hover); }
.sn-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--primary); align-self: center; }
.sn-title { font-size: 14px; font-weight: 500; color: var(--text); min-width: 0; }
.sn-row[data-unread="true"] .sn-title { font-weight: 600; }
.sn-time { font-size: 12px; color: var(--text-muted); white-space: nowrap; }
.sn-msg { grid-column: 2 / 4; font-size: 13.5px; line-height: 1.55; color: var(--text-secondary); }
@media (max-width: 640px) { .sn-row { grid-template-columns: 10px minmax(0, 1fr); } .sn-time { grid-column: 2; } .sn-msg { grid-column: 2; } }
`;

export default function StudentNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  // Read notifications are archived server-side the moment they're read.
  // A row you just read stays visible until you reload or switch tabs.
  const [view, setView] = useState("inbox"); // "inbox" | "archived"

  const loadNotifications = async (which = view) => {
    setError("");
    try {
      const res = await API.get("/notifications", which === "archived" ? { params: { archived: 1 } } : undefined);
      setNotifications(res.data || []);
    } catch (err) {
      console.log(err);
      setError("Notifications could not be loaded. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    setNotifications([]);
    loadNotifications(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const markRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await API.put(`/notifications/${id}/read`);
    } catch (err) {
      console.log(err);
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await API.put("/notifications/read-all");
    } catch (err) {
      console.log(err);
    } finally {
      setMarkingAll(false);
    }
  };

  const unreadCount = view === "inbox" ? notifications.filter((n) => !n.isRead).length : 0;

  const formatTime = (d) => {
    if (!d) return "";
    try {
      return new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  return (
    <Screen>
      <style>{NOTIF_CSS}</style>
      <PageHeader
        title="Notifications"
        desc="Alerts and updates from the college."
        Icon={Bell}
        actions={unreadCount > 0 && (
          <Button Icon={CheckCheck} onClick={markAllRead} loading={markingAll}>
            Mark all {unreadCount} as read
          </Button>
        )}
      />

      <Tabs
        tabs={[
          { key: "inbox", label: "Inbox", Icon: Inbox, count: unreadCount || undefined },
          { key: "archived", label: "Archived", Icon: Archive },
        ]}
        value={view}
        onChange={setView}
      />

      <Panel>
        {loading ? (
          <div className="dc-muted" style={{ display: "flex", alignItems: "center", gap: 8, padding: "24px 4px", fontSize: 13.5 }}>
            <Loader2 size={16} className="dc-spin" /> Loading notifications…
          </div>
        ) : error ? (
          <div className="dc-inline" style={{ marginTop: 0 }} data-tone="danger">{error}</div>
        ) : notifications.length === 0 ? (
          <EmptyState
            Icon={view === "archived" ? Archive : Inbox}
            title={view === "archived" ? "No archived notifications" : "You're all caught up"}
            hint={view === "archived" ? "Notifications you have read appear here." : "New notifications from the college will appear here."}
          />
        ) : (
          <div className="sn-list">
            {notifications.map((n) => {
              const unread = view === "inbox" && !n.isRead;
              return (
                <button
                  key={n.id}
                  type="button"
                  className="sn-row"
                  data-unread={unread ? "true" : undefined}
                  onClick={() => unread && markRead(n.id)}
                  title={unread ? "Mark as read" : undefined}
                  tabIndex={unread ? 0 : -1}
                >
                  {unread ? <span className="sn-dot" aria-label="Unread" /> : <span />}
                  <span className="sn-title">{n.title || "Notification"}</span>
                  <span className="sn-time">{formatTime(n.createdAt)}</span>
                  {n.message && <span className="sn-msg">{n.message}</span>}
                </button>
              );
            })}
          </div>
        )}
      </Panel>
      {view === "inbox" && !loading && notifications.length > 0 && unreadCount === 0 && (
        <p className="dc-muted" style={{ fontSize: 12.5, margin: "12px 2px 0" }}>
          Read notifications move to <Badge>Archived</Badge> the next time you open this page.
        </p>
      )}
    </Screen>
  );
}
