import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api";
import { Inbox, CheckCheck, Archive, ChevronRight, AlertTriangle, RefreshCw } from "lucide-react";
import { useDashboardStyles, Tabs, Button, EmptyState, Skeleton } from "./dashboard/DashboardKit";

/* Read-side of the notifications system: lists whatever landed in
   Notifications for the logged-in account (admin/Users, teacher/
   Teachers, or student/Students — the API scopes it server-side by
   req.user.id + req.user.source), with mark-read / mark-all-read.

   Deliberately has no header/page-chrome of its own — the page that
   renders it (AdminNotifications' Inbox tab, TeacherNotifications)
   supplies the title/subtitle/back-button so this stays a drop-in
   list for any portal.

   Read notifications are archived server-side (the moment they're marked
   read), so this has two views: "Inbox" (not archived) and "Archived"
   (read history). A row you just read stays visible until you reload or
   switch tabs, then it lives under Archived.

   Was: pill tabs, a padded box with rows that grew extra padding (and shifted)
   when unread, full locale timestamps, "Loading…" text, and failures that only
   went to the console (an outage looked like "No notifications yet").
   Now: the dashboard's underline tabs (Inbox shows the unread count), a kit
   panel of rows. Unread rows have a dot, a bold title and a light tint — same
   size as read rows so nothing jumps. Times are relative ("5 min ago", full
   date on hover). Rows that do something are real buttons (keyboard + screen
   reader) with a chevron when they open a page. Skeleton loading, an empty
   state per view, and a "Couldn't load notifications · Try again" state.

   Props (unchanged): onCountChange. */

const CSS = `
.ni-root { font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.ni-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.ni-bar .dc-tabs { flex: 1; min-width: 220px; }
.ni-bar .ni-markall { margin-bottom: 20px; }
.ni-panel { border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); box-shadow: var(--shadow-sm); overflow: hidden; }
.ni-row { display: flex; align-items: flex-start; gap: 12px; width: 100%; padding: 14px 18px; border: 0; border-top: 1px solid var(--border);
  background: transparent; color: var(--text); font: inherit; text-align: left; box-sizing: border-box; }
.ni-row:first-child { border-top: 0; }
button.ni-row { cursor: pointer; transition: background-color .15s ease; }
button.ni-row:hover { background: var(--hover); }
button.ni-row:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
.ni-row.is-unread { background: color-mix(in srgb, var(--primary-tint) 70%, transparent); }
button.ni-row.is-unread:hover { background: var(--primary-tint); }
.ni-dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; flex-shrink: 0; background: transparent; }
.ni-row.is-unread .ni-dot { background: var(--primary); }
.ni-main { flex: 1; min-width: 0; }
.ni-top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.ni-title { font-size: 14px; font-weight: 500; color: var(--text); overflow-wrap: anywhere; }
.ni-row.is-unread .ni-title { font-weight: 600; }
.ni-time { font-size: 12px; color: var(--text-muted); flex-shrink: 0; font-variant-numeric: tabular-nums; }
.ni-msg { margin-top: 3px; font-size: 13px; line-height: 1.55; color: var(--text-secondary); overflow-wrap: anywhere; }
.ni-from { margin-top: 5px; font-size: 12px; color: var(--text-muted); }
.ni-go { color: var(--text-muted); margin-top: 2px; flex-shrink: 0; }
.ni-skel { display: flex; gap: 12px; padding: 16px 18px; border-top: 1px solid var(--border); }
.ni-skel:first-child { border-top: 0; }
`;

const fullTime = (d) => {
  if (!d) return "";
  try { return new Date(d).toLocaleString(); } catch { return ""; }
};

const relTime = (d) => {
  if (!d) return "";
  const t = new Date(d).getTime();
  if (Number.isNaN(t)) return "";
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return "Just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  try { return new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: new Date(d).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }); } catch { return ""; }
};

export default function NotificationInbox({ onCountChange }) {
  useDashboardStyles();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [view, setView] = useState("inbox"); // "inbox" | "archived"

  const loadNotifications = async (which = view) => {
    setFailed(false);
    try {
      const res = await API.get("/notifications", which === "archived" ? { params: { archived: 1 } } : undefined);
      setNotifications(res.data || []);
    } catch (err) {
      console.log(err);
      setFailed(true);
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

  useEffect(() => {
    // The unread badge only ever reflects the inbox (unread items are never archived).
    if (!onCountChange || view !== "inbox") return;
    onCountChange(notifications.filter((n) => !n.isRead).length);
  }, [notifications, onCountChange, view]);

  const markRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await API.put(`/notifications/${id}/read`);
    } catch (err) {
      console.log(err);
    }
  };

  // Clicking a notification marks it read (if needed) and, when it
  // carries a link back to the relevant leave/record, takes the user
  // straight there.
  const handleRowClick = (n) => {
    if (view === "inbox" && !n.isRead) markRead(n.id);
    if (n.link) navigate(n.link);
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

  const renderRow = (n) => {
    const unread = view === "inbox" && !n.isRead;
    const actionable = unread || !!n.link;
    const Tag = actionable ? "button" : "div";
    const when = relTime(n.createdAt);
    return (
      <Tag
        key={n.id}
        className={`ni-row${unread ? " is-unread" : ""}`}
        {...(actionable ? { type: "button", onClick: () => handleRowClick(n) } : {})}
        aria-label={actionable ? `${unread ? "Unread: " : ""}${n.title || "Notification"}${n.link ? " — open" : " — mark as read"}` : undefined}
      >
        <span className="ni-dot" aria-hidden="true" />
        <span className="ni-main">
          <span className="ni-top">
            <span className="ni-title">{n.title || "Notification"}</span>
            {when && <time className="ni-time" dateTime={n.createdAt} title={fullTime(n.createdAt)}>{when}</time>}
          </span>
          {n.message && <span className="ni-msg" style={{ display: "block" }}>{n.message}</span>}
          {n.createdByName && <span className="ni-from" style={{ display: "block" }}>From {n.createdByName}</span>}
        </span>
        {n.link && <ChevronRight size={16} className="ni-go" aria-hidden="true" />}
      </Tag>
    );
  };

  return (
    <div className="ni-root">
      <style>{CSS}</style>
      <div className="ni-bar">
        <Tabs
          value={view}
          onChange={setView}
          tabs={[
            { key: "inbox", label: "Inbox", Icon: Inbox, count: view === "inbox" && unreadCount > 0 ? unreadCount : undefined },
            { key: "archived", label: "Archived", Icon: Archive },
          ]}
        />
        {unreadCount > 0 && (
          <Button size="sm" className="ni-markall" Icon={CheckCheck} loading={markingAll} disabled={markingAll} onClick={markAllRead}>
            {markingAll ? "Marking…" : `Mark all ${unreadCount} as read`}
          </Button>
        )}
      </div>

      <div className="ni-panel" aria-busy={loading || undefined}>
        {loading ? (
          [0, 1, 2, 3].map((i) => (
            <div key={i} className="ni-skel" aria-hidden="true">
              <Skeleton w={8} h={8} r={8} style={{ marginTop: 5 }} />
              <div style={{ flex: 1 }}>
                <Skeleton w={`${45 - i * 5}%`} h={13} />
                <Skeleton w={`${85 - i * 8}%`} h={11} style={{ marginTop: 9 }} />
              </div>
            </div>
          ))
        ) : failed ? (
          <EmptyState Icon={AlertTriangle} title="Couldn't load notifications" hint="Check your connection and try again.">
            <Button size="sm" Icon={RefreshCw} onClick={() => { setLoading(true); loadNotifications(view); }}>Try again</Button>
          </EmptyState>
        ) : notifications.length === 0 ? (
          view === "archived"
            ? <EmptyState Icon={Archive} title="No archived notifications" hint="Notifications move here once you have read them." />
            : <EmptyState Icon={Inbox} title="No notifications yet" hint="You're all caught up." />
        ) : (
          notifications.map(renderRow)
        )}
      </div>
    </div>
  );
}
