import React, { useEffect, useMemo, useState } from "react";
import API from "../api";
import { useTheme } from "../context/ThemeContext";
import { Users as UsersIcon, Search, AlertTriangle, ShieldCheck, Presentation, GraduationCap, UserCog } from "lucide-react";
import {
  Screen, PageHeader, Panel, Badge, Skeleton, EmptyState, Tabs, MetricStrip, ThemeToggle, initials,
} from "../components/dashboard/DashboardKit";

const PAGE_SCOPED = new Set(["sub_admin", "sub_admin_2", "module_admin"]);
const ROLE_LABEL = {
  admin: "Admin", module_admin: "Module admin", sub_admin: "Sub admin", sub_admin_2: "Sub admin 2",
  teacher: "Teacher", student: "Student",
};
const ROLE_TONE = {
  admin: "danger", module_admin: "danger", sub_admin: "warning", sub_admin_2: "warning", teacher: "info", student: "success",
};

const FILTERS = [
  { key: "all", label: "All" },
  { key: "staff", label: "Admins & sub-admins", Icon: ShieldCheck },
  { key: "teacher", label: "Teachers", Icon: Presentation },
  { key: "student", label: "Students", Icon: GraduationCap },
];

export default function Users() {
  const { theme, toggleTheme } = useTheme();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const res = await API.get("/users");
        setUsers(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.log(err);
        setError("Failed to load users");
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, []);

  const inFilter = (u, f) =>
    f === "all" ? true : f === "staff" ? u.role !== "teacher" && u.role !== "student" : u.role === f;

  // FILTER USERS
  const filteredUsers = useMemo(() => {
    const q = search.toLowerCase();
    return users.filter((u) =>
      inFilter(u, filter) &&
      ((u.username || "").toLowerCase().includes(q) || (u.email || "").toLowerCase().includes(q))
    );
  }, [users, search, filter]);

  const counts = useMemo(() => {
    const c = {};
    FILTERS.forEach((f) => { c[f.key] = users.filter((u) => inFilter(u, f.key)).length; });
    return c;
  }, [users]);

  return (
    <Screen>
      <PageHeader
        title="Users"
        Icon={UsersIcon}
        desc="Every login account, its role and the pages it can open."
        actions={<ThemeToggle theme={theme} onToggle={toggleTheme} />}
      />

      {error && (
        <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>
      )}

      <MetricStrip
        loading={loading}
        items={[
          { label: "Accounts", value: counts.all || 0, Icon: UsersIcon, foot: "All roles" },
          { label: "Admins & sub-admins", value: counts.staff || 0, Icon: ShieldCheck, foot: `${users.filter((u) => PAGE_SCOPED.has(u.role)).length} page-scoped` },
          { label: "Teachers", value: counts.teacher || 0, Icon: Presentation, foot: "Teacher portal" },
          { label: "Students", value: counts.student || 0, Icon: GraduationCap, foot: "Student portal" },
        ]}
      />

      <Tabs value={filter} onChange={setFilter} tabs={FILTERS.map((f) => ({ ...f, count: loading ? undefined : counts[f.key] }))} />

      <Panel
        title="Accounts"
        desc={loading ? "Loading…" : `${filteredUsers.length} of ${users.length} shown`}
        actions={
          <div className="dc-input-wrap" style={{ width: 280 }}>
            <Search size={15} />
            <input className="dc-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search username or email" aria-label="Search users" />
          </div>
        }
      >
        {loading ? (
          <div style={{ display: "grid", gap: 10 }}>
            {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} h={44} />)}
          </div>
        ) : filteredUsers.length === 0 ? (
          <EmptyState Icon={UserCog} title="No users found" hint={search ? "Try a different search." : undefined} />
        ) : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="User accounts">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Role</th>
                  <th>Email</th>
                  <th>Page access</th>
                  <th style={{ textAlign: "right" }}>ID</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => {
                  const perms = Array.isArray(user.permissions) ? user.permissions : [];
                  return (
                    <tr key={user.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: "50%", background: "var(--hover)", color: "var(--text-secondary)", display: "grid", placeItems: "center", fontSize: 11.5, fontWeight: 600, flexShrink: 0 }}>
                            {initials(user.username || "?")}
                          </span>
                          <span style={{ fontWeight: 500 }}>{user.username}</span>
                        </div>
                      </td>
                      <td><Badge tone={ROLE_TONE[user.role] || "success"}>{ROLE_LABEL[user.role] || user.role || "User"}</Badge></td>
                      <td className="dc-muted">{user.email || "—"}</td>
                      <td>
                        {/* Page-scoped tiers only — plain admins have full access */}
                        {PAGE_SCOPED.has(user.role) ? (
                          perms.length > 0 ? (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                              {perms.map((p) => <Badge key={p}>{p}</Badge>)}
                            </div>
                          ) : (
                            <Badge tone="danger">No pages granted</Badge>
                          )
                        ) : (
                          <span className="dc-muted">{user.role === "admin" ? "All pages" : "Own portal"}</span>
                        )}
                      </td>
                      <td className="dc-num dc-muted" style={{ textAlign: "right" }}>{user.id}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </Screen>
  );
}
