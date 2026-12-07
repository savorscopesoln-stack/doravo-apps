import useTenantPageAccess from "../hooks/useTenantPageAccess";
import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import API from "../api";
import * as XLSX from "xlsx";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard, ClipboardList, Users, UserRound, ShieldCheck,
  MonitorCheck, FolderOpen, DoorOpen, FlaskConical, Utensils,
  CalendarCheck, GraduationCap, Search, Download, RefreshCw, Upload,
  Pencil, Trash2, Save, AlertTriangle, X, Award, Activity, KeyRound, Bell,
  Settings, Vote, SlidersHorizontal, UserRoundCog, Building2, Plus, Wallet, Receipt,
  BookOpen, Lock, Database, FileSpreadsheet, ScanLine,
} from "lucide-react";
import { hasPage } from "../permissions";
import {
  useShellHeaderRight, MetricStrip, Panel, Button, Badge, ProgressBar, EmptyState,
  Skeleton, Toast, greeting, longDate,
} from "../components/dashboard/DashboardKit";
import AdminInsights from "../components/dashboard/AdminInsights";

/* The sidebar and top bar come from components/dashboard/AdminLayout.jsx (shared by every admin page). */
const ROUTES = {
  Dashboard:"/dashboard", Registration:"/registration", Students:"/students",
  Teachers:"/teachers", Marks:"/marks", Users:"/users",
  "E-Assessments":"/e-assessments", Reports:"/reports", "Leave-out":"/leave-out",
  Practicum:"/practicum", Invigilation:"/invigilation", Meals:"/meals", AttendanceReport:"/attendance-report", "Check-in":"/attendance-checkin",
  Graduation:"/graduation", "Password Reset":"/password-reset",
  Notifications:"/notifications", "Notification Settings":"/notification-settings",
  "Student Council":"/student-council",
  Gate:"/gate", Kitchen:"/kitchen",
  "Profile Change Requests":"/profile-change-requests",
  "Portal Pages":"/portal-pages",
  Website:"/website",
  "School Settings":"/school-settings",
  Wallet:"/wallet",
  Fees:"/fees",
  LMS:"/lms",
};

const CORE_TYPES = ["students", "teachers", "users"];

// The exact columns /api/upload reads per type.
const UPLOAD_TEMPLATE_COLUMNS = {
  students: { name: "", admissionNo: "", studentClass: "", gender: "", yearOfStudy: "", phone: "", status: "", assessmentNumber: "" },
  teachers: { name: "", staffId: "", subject: "", phone: "", email: "" },
  users: { username: "", role: "", email: "", password: "" },
};

const formatYear = (y) => {
  if (!y) return "—";
  if (y === 4) return "Graduated";
  return `Year ${y}`;
};

const formatRole = (r = "") => String(r).replace(/_/g, " ");


export default function DashboardPage() {
  return <Dashboard />;
}

function Dashboard() {
  const user    = JSON.parse(localStorage.getItem("user") || "{}");
  const navigate = useNavigate();

  const { isAdminPageOff } = useTenantPageAccess();
  const canSee = (page) => hasPage(user, page) && !isAdminPageOff(page);

  /* ─ data state ─ */
  const [stats, setStats]                     = useState({ users:0, students:0, teachers:0, activeStudents:0 });
  const [roles, setRoles]                     = useState([]);
  const [uploadType, setUploadType]           = useState("students");
  const [tables, setTables]                   = useState([]);
  const [tablesLoading, setTablesLoading]     = useState(false);
  const [primaryKeyCol, setPrimaryKeyCol]     = useState("id");
  const [identityColumn, setIdentityColumn]   = useState(null);
  const [showAddForm, setShowAddForm]         = useState(false);
  const [newRecord, setNewRecord]             = useState({});
  const [creating, setCreating]               = useState(false);
  const [file, setFile]                       = useState(null);
  const [uploading, setUploading]             = useState(false);
  const [searchLoading, setSearchLoading]     = useState(false);
  const [loadingRecords, setLoadingRecords]   = useState(false);
  const [previewData, setPreviewData]         = useState([]);
  const [previewHeaders, setPreviewHeaders]   = useState([]);
  const [searchTerm, setSearchTerm]           = useState("");
  const [activeData, setActiveData]           = useState([]);
  const [selectedIndex, setSelectedIndex]     = useState(null);
  const [editMode, setEditMode]               = useState(false);
  const [graduated, setGraduated]             = useState([]);

  /* ─ ui state ─ */
  const [toast, setToast]                       = useState(null);
  const [statsLoading, setStatsLoading]         = useState(true);
  const [statsError, setStatsError]             = useState(false);
  const [lastUpdated, setLastUpdated]           = useState(null);
  const [graduatedLoading, setGraduatedLoading] = useState(true);
  const [graduatedError, setGraduatedError]     = useState(false);
  const [confirmDelete, setConfirmDelete]       = useState(false);
  const [confirmPromote, setConfirmPromote]     = useState(false);
  const [checkedIds, setCheckedIds]             = useState(() => new Set());
  const [bulkConfirm, setBulkConfirm]           = useState(false);
  const [bulkTyped, setBulkTyped]               = useState("");
  const [bulkDeleting, setBulkDeleting]         = useState(false);
  const lastCheckedIdxRef = useRef(null);
  const firstStatsLoad = useRef(true);
  const firstGradLoad  = useRef(true);
  const toastTimer = useRef(null);

  const isAdmin = user.role === "admin";

  const showToast = (msg, type = "success") => {
    clearTimeout(toastTimer.current);
    setToast({ msg, type, id: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  };

  /* ─── API ─── */
  const loadStats = useCallback(async () => {
    try {
      const res = await API.get("/stats");
      setStats({
        users:          res.data.users          || 0,
        students:       res.data.students       || 0,
        teachers:       res.data.teachers       || 0,
        activeStudents: res.data.activeStudents || 0,
      });
      setRoles((res.data.roles || []).map((r) => ({ name: r.role, value: Number(r.count) || 0 })));
      setStatsError(false);
      setLastUpdated(new Date());
    } catch (err) {
      console.log(err);
      setStatsError(true);
    } finally {
      if (firstStatsLoad.current) { setStatsLoading(false); firstStatsLoad.current = false; }
    }
  }, []);

  const fetchGraduated = async () => {
    try {
      const res = await API.get("/graduations");
      setGraduated(res.data.data || []);
      setGraduatedError(false);
    } catch (err) {
      console.log(err);
      setGraduatedError(true);
    } finally {
      if (firstGradLoad.current) { setGraduatedLoading(false); firstGradLoad.current = false; }
    }
  };

  useEffect(() => {
    loadStats();
    fetchGraduated();
    const interval = setInterval(loadStats, 5000);
    return () => clearInterval(interval);
  }, [loadStats]);

  // "students"/"teachers"/"users" stay lowercase (the bulk-import endpoint expects them);
  // every other table uses its real name from the schema.
  useEffect(() => {
    if (!isAdmin) return;
    (async () => {
      try {
        setTablesLoading(true);
        const res = await API.get("/records/tables");
        setTables(res.data?.tables || []);
      } catch (err) {
        console.log(err);
      } finally {
        setTablesLoading(false);
      }
    })();
  }, [isAdmin]);

  /* ── bulk selection ── */
  const rowKey = (row) => {
    const v = row?.[primaryKeyCol] ?? row?.id ?? row?._id;
    return v === undefined || v === null || v === "" ? null : String(v);
  };
  const clearChecked = () => {
    setCheckedIds(new Set());
    setBulkConfirm(false);
    setBulkTyped("");
    lastCheckedIdxRef.current = null;
  };
  const selectableKeys = activeData.map(rowKey).filter((k) => k !== null);
  const allChecked = selectableKeys.length > 0 && selectableKeys.every((k) => checkedIds.has(k));
  const someChecked = checkedIds.size > 0 && !allChecked;
  const toggleAllChecked = () => {
    setBulkConfirm(false); setBulkTyped("");
    setCheckedIds(allChecked ? new Set() : new Set(selectableKeys));
  };
  // Shift-click selects the range since the last click.
  const toggleChecked = (i, shift) => {
    const key = rowKey(activeData[i]);
    if (key === null) return;
    setBulkConfirm(false); setBulkTyped("");
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (shift && lastCheckedIdxRef.current !== null) {
        const [a, b] = [lastCheckedIdxRef.current, i].sort((x, y) => x - y);
        const turnOn = !prev.has(key);
        for (let n = a; n <= b; n++) {
          const k = rowKey(activeData[n]);
          if (k === null) continue;
          if (turnOn) next.add(k); else next.delete(k);
        }
      } else if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    lastCheckedIdxRef.current = i;
  };

  const handleBulkDelete = async () => {
    if (!checkedIds.size || bulkDeleting) return;
    const ids = [...checkedIds];
    try {
      setBulkDeleting(true);
      const res = await API.post("/update-records/bulk-delete", { type: uploadType, ids });
      const idSet = new Set(ids);
      setActiveData((prev) => prev.filter((r) => !idSet.has(rowKey(r))));
      setPreviewData((prev) => prev.filter((r) => !idSet.has(rowKey(r))));
      setSelectedIndex(null);
      setEditMode(false);
      setConfirmDelete(false);
      clearChecked();
      showToast(res.data?.message || `Deleted ${ids.length} records`);
    } catch (err) {
      console.log(err);
      showToast(err?.response?.data?.message || "Bulk delete failed — nothing was deleted.", "error");
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleFileSelect = (f) => {
    setFile(f);
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const wb   = XLSX.read(e.target.result, { type: "binary" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json  = XLSX.utils.sheet_to_json(sheet);
      setPreviewHeaders(json.length ? Object.keys(json[0]) : []);
      setPreviewData(json);
      setActiveData(JSON.parse(JSON.stringify(json)));
      setSelectedIndex(null);
      setEditMode(false);
      clearChecked();
    };
    reader.readAsBinaryString(f);
  };

  const applyRecordsResponse = (res) => {
    const data = res.data?.records || [];
    setPreviewData(data);
    setActiveData(JSON.parse(JSON.stringify(data)));
    // Trust the backend's column list so an empty table still shows its headers.
    setPreviewHeaders(res.data?.columns || []);
    setPrimaryKeyCol(res.data?.primaryKey || "id");
    setIdentityColumn(res.data?.identityColumn || null);
    setSelectedIndex(null);
    setEditMode(false);
    clearChecked();
  };

  const quickSearch = async () => {
    try {
      setSearchLoading(true);
      const res = await API.get("/records", { params: { type: uploadType, search: searchTerm, page: 1, limit: 200 } });
      applyRecordsResponse(res);
    } catch (err) { console.log(err); showToast("Search failed", "error"); }
    finally { setSearchLoading(false); }
  };

  const pullRecords = async () => {
    try {
      setLoadingRecords(true);
      const res  = await API.get("/records", { params: { type: uploadType, page: 1, limit: 100 } });
      applyRecordsResponse(res);
    } catch (err) { console.log(err); showToast("Failed to load records", "error"); }
    finally { setLoadingRecords(false); }
  };

  // If the table hasn't been loaded yet, fetch its columns first so the form isn't blank.
  const openAddForm = async () => {
    let headers = previewHeaders;
    let identity = identityColumn;
    if (!headers.length) {
      try {
        const res = await API.get("/records", { params: { type: uploadType, page: 1, limit: 1 } });
        headers = res.data?.columns || [];
        identity = res.data?.identityColumn || null;
        setPreviewHeaders(headers);
        setPrimaryKeyCol(res.data?.primaryKey || "id");
        setIdentityColumn(identity);
      } catch (err) {
        console.log(err);
        showToast("Couldn't load table columns", "error");
        return;
      }
    }
    const blank = {};
    headers.filter((h) => h !== identity).forEach((h) => { blank[h] = ""; });
    setNewRecord(blank);
    setShowAddForm(true);
  };

  const handleNewRecordChange = (col, value) => {
    setNewRecord((prev) => ({ ...prev, [col]: value }));
  };

  const submitNewRecord = async () => {
    try {
      setCreating(true);
      const res = await API.post("/records/create", { type: uploadType, data: newRecord });
      showToast(res.data?.message || "Record created");
      setShowAddForm(false);
      setNewRecord({});
      await pullRecords();
    } catch (err) {
      console.error("CREATE ERROR:", err.response?.data || err.message || err);
      showToast(err.response?.data?.message || "Create failed", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleEdit = (i, key, value) => {
    const updated = [...activeData];
    updated[i] = { ...updated[i], [key]: value };
    setActiveData(updated);
  };

  const handleSelect = (i) => { setSelectedIndex(i); setEditMode(false); setConfirmDelete(false); };

  const handleDelete = async () => {
    if (selectedIndex === null) return;
    const record = activeData[selectedIndex];
    try {
      await API.post("/update-records/delete", { type: uploadType, id: record[primaryKeyCol] ?? record.id ?? record._id });
      const updated = [...activeData];
      updated.splice(selectedIndex, 1);
      setActiveData(updated);
      setSelectedIndex(null);
      setEditMode(false);
      setConfirmDelete(false);
      showToast("Record deleted");
    } catch (err) { console.log(err); showToast("Delete failed", "error"); }
  };

  const pushRecords = async () => {
    try {
      if (!activeData.length) { showToast("No records to update", "error"); return; }
      const res = await API.post("/update-records", { type: uploadType, data: activeData });
      showToast(res.data?.message || "Changes saved");
      await pullRecords();
    } catch (err) {
      console.error("PUSH ERROR:", err.response?.data || err.message || err);
      showToast(err.response?.data?.message || "Save failed", "error");
    }
  };

  const handleUpload = async () => {
    if (!file) { showToast("Choose a file first", "error"); return; }
    const formData = new FormData();
    formData.append("file", file);
    formData.append("type", uploadType);
    try {
      setUploading(true);
      const res = await API.post("/upload", formData, { headers: { "Content-Type": "multipart/form-data" } });
      showToast(`Imported ${res.data.inserted || 0} records`);
    } catch (err) {
      console.error("UPLOAD ERROR:", err.response?.data || err.message || err);
      showToast(err.response?.data?.message || "Upload failed", "error");
    } finally { setUploading(false); }
  };

  const downloadTemplate = () => {
    const template = [UPLOAD_TEMPLATE_COLUMNS[uploadType] || UPLOAD_TEMPLATE_COLUMNS.students];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, `${uploadType}_template.xlsx`);
  };

  const promoteYear = async () => {
    setConfirmPromote(false);
    try {
      const res = await API.post("/promote-years");
      showToast(res.data?.message || "Students promoted");
      pullRecords();
      loadStats();
      fetchGraduated();
    } catch (err) { console.log(err); showToast(err?.response?.data?.message || "Promotion failed. Nothing was changed.", "error"); }
  };


  const retryStats = () => { setStatsLoading(true); firstStatsLoad.current = true; loadStats(); };
  const retryGraduated = () => { setGraduatedLoading(true); firstGradLoad.current = true; fetchGraduated(); };

  const changeTable = (value) => {
    setUploadType(value);
    setActiveData([]); setPreviewHeaders([]); setSelectedIndex(null);
    setShowAddForm(false); setNewRecord({}); setIdentityColumn(null);
    setConfirmPromote(false); clearChecked();
  };

  /* ─── derived ─── */
  const activePct = stats.students ? Math.round((stats.activeStudents / stats.students) * 100) : 0;
  const metrics = [
    { label: "Students",        value: stats.students,       Icon: GraduationCap, foot: `${stats.activeStudents.toLocaleString()} currently active` },
    { label: "Teachers",        value: stats.teachers,       Icon: UserRound,     foot: stats.teachers && stats.students ? `1 : ${Math.round(stats.students / stats.teachers)} teacher–student ratio` : "—" },
    { label: "Active students", value: stats.activeStudents, Icon: Activity,      foot: <span style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}><span style={{ flex: 1, maxWidth: 90 }}><ProgressBar value={activePct} tone="success" height={4} /></span>{activePct}%</span> },
    { label: "User accounts",   value: stats.users,          Icon: Users,         foot: `${roles.length} role${roles.length === 1 ? "" : "s"}` },
    { label: "Graduated",       value: graduated.length,     Icon: Award,         foot: "All-time records" },
  ];
  const roleTotal = roles.reduce((s, r) => s + r.value, 0);
  const sortedRoles = [...roles].sort((a, b) => b.value - a.value);
  const isCoreType = CORE_TYPES.includes(uploadType);

  const updatedLabel = lastUpdated
    ? lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  // The live status sits in the shared top bar (AdminLayout's AppShell).
  const liveStatus = useMemo(() => (
    <span className="dc-date" style={{ display: "inline-flex", alignItems: "center", gap: 7 }} title="Statistics refresh every 5 seconds">
      <span className="dc-live" data-tone={statsError ? "muted" : undefined} />
      {statsError ? "Offline" : updatedLabel ? `Updated ${updatedLabel}` : "Connecting…"}
    </span>
  ), [statsError, updatedLabel]);
  useShellHeaderRight(liveStatus);

  return (
    <>
      <Toast toast={toast} />

      <div className="dc-page">
        <header className="dc-hero dc-rise" style={{ "--d": 0 }}>
          <div>
            <div className="dc-eyebrow">{longDate()}</div>
            <h1 className="dc-h1">{greeting()}, {user.username || "there"}</h1>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {canSee("Students") && <Button Icon={Users} onClick={() => navigate(ROUTES.Students)}>Students</Button>}
            {canSee("Reports") && <Button Icon={FolderOpen} onClick={() => navigate(ROUTES.Reports)}>Reports</Button>}
            {canSee("Fees") && <Button Icon={Wallet} onClick={() => navigate(ROUTES.Fees)}>Fees</Button>}
            {canSee("Notifications") && <Button Icon={Bell} onClick={() => navigate(ROUTES.Notifications)}>Send a notice</Button>}
          </div>
        </header>

        {statsError && !statsLoading && (
          <div className="dc-alert" role="alert">
            <AlertTriangle size={16} />
            <span style={{ flex: 1 }}>Couldn't load dashboard statistics.</span>
            <Button size="sm" onClick={retryStats}>Retry</Button>
          </div>
        )}

        <MetricStrip items={metrics} loading={statsLoading} delay={1} />

        {/* update 34: approvals, fee collection, attendance, enrolment, performance and recent activity */}
        <AdminInsights canSee={canSee} />

        <div className="dc-grid dc-grid-main">
          {/* ── Graduation records ── */}
          <Panel
            title="Graduation records"
            desc="Students who have completed their programme."
            actions={<Badge>{graduated.length}</Badge>}
            delay={2}
          >
            {graduatedError && !graduatedLoading && (
              <div className="dc-alert" role="alert" style={{ marginBottom: 14 }}>
                <AlertTriangle size={16} />
                <span style={{ flex: 1 }}>Couldn't load graduation records.</span>
                <Button size="sm" onClick={retryGraduated}>Retry</Button>
              </div>
            )}
            {graduatedLoading ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 4 }}>
                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} h={18} w={`${90 - i * 8}%`} />)}
              </div>
            ) : graduated.length === 0 ? (
              <EmptyState Icon={GraduationCap} title="No graduates yet" hint="Records appear here once students are promoted past their final year." />
            ) : (
              <div className="dc-table-wrap" style={{ maxHeight: 320 }}>
                <table className="dc-table" aria-label="Graduation records">
                  <thead>
                    <tr>{["Name", "Admission no.", "Class", "Year", "Graduated"].map((h) => <th key={h}>{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {graduated.map((g) => (
                      <tr key={g.id}>
                        <td style={{ fontWeight: 500 }}>{g.name}</td>
                        <td className="dc-num dc-muted">{g.admissionNo}</td>
                        <td>{g.studentClass}</td>
                        <td><Badge tone={g.yearOfStudy === 4 ? "success" : undefined}>{formatYear(g.yearOfStudy)}</Badge></td>
                        <td className="dc-num">{g.graduationYear || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {/* ── Accounts by role (real data from /stats) ── */}
          <Panel title="Accounts by role" desc={`${roleTotal.toLocaleString()} accounts in total`} delay={3}>
            {statsLoading ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i}><Skeleton w="40%" h={12} /><Skeleton h={6} style={{ marginTop: 8 }} /></div>
                ))}
              </div>
            ) : sortedRoles.length === 0 ? (
              <EmptyState Icon={ShieldCheck} title="No accounts yet" hint="Staff accounts appear here by role once they are added in Staff & Users." />
            ) : (
              <table className="dc-table dc-role-table" aria-label="Accounts by role">
                <thead>
                  <tr><th>Role</th><th style={{ textAlign: "right" }}>Accounts</th><th style={{ textAlign: "right" }}>Share</th></tr>
                </thead>
                <tbody>
                  {sortedRoles.map((r, i) => {
                    const pct = roleTotal ? Math.round((r.value / roleTotal) * 100) : 0;
                    return (
                      <tr key={r.name}>
                        <td style={{ width: "100%" }}>
                          <div style={{ fontWeight: 500, textTransform: "capitalize", marginBottom: 7 }}>{formatRole(r.name)}</div>
                          <ProgressBar value={r.value} max={sortedRoles[0].value} tone={i === 0 ? undefined : "muted"} delay={i} height={5} />
                        </td>
                        <td className="dc-num" style={{ textAlign: "right" }}>{r.value.toLocaleString()}</td>
                        <td className="dc-num dc-muted" style={{ textAlign: "right" }}>{pct === 0 && r.value > 0 ? "<1" : pct}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Panel>
        </div>

        {/* ── Data manager (admin only) ── */}
        {isAdmin && (
          <Panel
            title="Data manager"
            Icon={Database}
            desc="Browse, edit, import and remove records in any table."
            actions={<Badge tone="primary"><Lock size={11} strokeWidth={2.4} /> Admin</Badge>}
            delay={4}
            style={{ marginBottom: 20 }}
          >
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
              <label className="dc-field" style={{ width: 190 }}>
                <span className="dc-field-label">Table</span>
                <select
                  className="dc-select"
                  value={uploadType}
                  onChange={(e) => changeTable(e.target.value)}
                  disabled={tablesLoading}
                >
                  <option value="students">Students</option>
                  <option value="teachers">Teachers</option>
                  <option value="users">Users</option>
                  {tables
                    .filter((t) => !CORE_TYPES.includes(t.toLowerCase()))
                    .map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>

              <label className="dc-field" style={{ flex: "1 1 240px" }}>
                <span className="dc-field-label">Search</span>
                <div className="dc-input-wrap">
                  <Search size={15} />
                  <input
                    className="dc-input"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") quickSearch(); }}
                    placeholder="Search any text column and press Enter"
                  />
                </div>
              </label>

              <Button Icon={Search} onClick={quickSearch} loading={searchLoading} disabled={searchLoading}>Search</Button>
              <Button Icon={RefreshCw} onClick={pullRecords} loading={loadingRecords} disabled={loadingRecords}>Load</Button>
              <Button variant="primary" Icon={Plus} onClick={openAddForm}>Add record</Button>
            </div>

            {/* Bulk import / template / promotion only apply to the three core record types. */}
            {isCoreType && (
              <>
                <hr className="dc-divider" />
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <span className="dc-field-label" style={{ marginRight: 4, display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <FileSpreadsheet size={15} color="var(--text-muted)" /> Bulk import
                  </span>
                  <label className="dc-btn dc-btn-secondary" style={{ position: "relative" }}>
                    <FolderOpen size={15} strokeWidth={2} />
                    {file ? "Change file" : "Choose file"}
                    <input
                      type="file"
                      style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}
                      onChange={(e) => handleFileSelect(e.target.files[0])}
                      aria-label="Choose file to upload"
                    />
                  </label>
                  {file && <Badge style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis" }}>{file.name}</Badge>}
                  <Button variant="primary" Icon={Upload} onClick={handleUpload} disabled={uploading || !file} loading={uploading}>
                    {uploading ? "Uploading…" : "Upload"}
                  </Button>
                  <Button variant="ghost" Icon={Download} onClick={downloadTemplate}>Template</Button>
                  <span style={{ flex: 1 }} />
                  <Button Icon={GraduationCap} onClick={() => setConfirmPromote(true)}>Promote year</Button>
                </div>
              </>
            )}

            {confirmPromote && (
              <div className="dc-inline" data-tone="warning" role="alertdialog" aria-label="Confirm promotion">
                <AlertTriangle size={16} color="var(--warning)" />
                <span className="dc-inline-text">Move every student up one year of study? Final-year students will be marked as graduated.</span>
                <Button size="sm" onClick={() => setConfirmPromote(false)}>Cancel</Button>
                <Button size="sm" variant="primary" onClick={promoteYear}>Promote students</Button>
              </div>
            )}

            {checkedIds.size > 0 && !bulkConfirm && (
              <div className="dc-inline">
                <span className="dc-inline-text">{checkedIds.size} row{checkedIds.size !== 1 ? "s" : ""} selected</span>
                {!allChecked && selectableKeys.length > checkedIds.size && (
                  <Button size="sm" onClick={toggleAllChecked}>Select all {selectableKeys.length}</Button>
                )}
                <Button size="sm" variant="ghost" onClick={clearChecked}>Clear</Button>
                <Button size="sm" variant="danger" Icon={Trash2} onClick={() => { setBulkConfirm(true); setBulkTyped(""); }}>
                  Delete {checkedIds.size}
                </Button>
              </div>
            )}
            {checkedIds.size > 0 && bulkConfirm && (
              <div className="dc-inline" data-tone="danger" role="alertdialog" aria-label="Confirm bulk delete">
                <AlertTriangle size={16} color="var(--destructive)" />
                <span className="dc-inline-text">
                  Permanently delete {checkedIds.size} record{checkedIds.size !== 1 ? "s" : ""}? This can't be undone.
                  {checkedIds.size > 10 && <> Type <strong>DELETE</strong> to confirm.</>}
                </span>
                {checkedIds.size > 10 && (
                  <input
                    className="dc-input"
                    value={bulkTyped}
                    onChange={(e) => setBulkTyped(e.target.value)}
                    placeholder="DELETE"
                    aria-label="Type DELETE to confirm"
                    style={{ width: 110, height: 30 }}
                    autoFocus
                  />
                )}
                <Button size="sm" onClick={() => { setBulkConfirm(false); setBulkTyped(""); }} disabled={bulkDeleting}>Cancel</Button>
                <Button
                  size="sm"
                  variant="danger"
                  Icon={Trash2}
                  onClick={handleBulkDelete}
                  loading={bulkDeleting}
                  disabled={bulkDeleting || (checkedIds.size > 10 && bulkTyped.trim() !== "DELETE")}
                >
                  {bulkDeleting ? "Deleting…" : `Delete ${checkedIds.size}`}
                </Button>
              </div>
            )}

            {selectedIndex !== null && !confirmDelete && (
              <div className="dc-inline">
                <span className="dc-inline-text">Row {selectedIndex + 1} selected{editMode ? " — editing" : ""}</span>
                <Button size="sm" Icon={editMode ? Lock : Pencil} onClick={() => setEditMode((p) => !p)}>{editMode ? "Lock" : "Edit"}</Button>
                <Button size="sm" variant="danger" Icon={Trash2} onClick={() => setConfirmDelete(true)}>Delete</Button>
                <Button size="sm" variant="primary" Icon={Save} onClick={pushRecords}>Save changes</Button>
              </div>
            )}

            {selectedIndex !== null && confirmDelete && (
              <div className="dc-inline" data-tone="danger" role="alertdialog" aria-label="Confirm delete">
                <AlertTriangle size={16} color="var(--destructive)" />
                <span className="dc-inline-text">Delete row {selectedIndex + 1}? This can't be undone.</span>
                <Button size="sm" onClick={() => setConfirmDelete(false)}>Cancel</Button>
                <Button size="sm" variant="danger" Icon={Trash2} onClick={handleDelete}>Delete</Button>
              </div>
            )}

            {/* One input per writable column (the auto-increment key is left out). */}
            {showAddForm && (
              <div className="dc-inline" style={{ display: "block", padding: 16 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>New record in <span style={{ color: "var(--primary)" }}>{uploadType}</span></span>
                  <button className="dc-icon-btn" onClick={() => setShowAddForm(false)} aria-label="Cancel new record"><X size={16} /></button>
                </div>
                {Object.keys(newRecord).length ? (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 12 }}>
                    {Object.keys(newRecord).map((col) => (
                      <label key={col} className="dc-field">
                        <span className="dc-field-label">{col}</span>
                        <input
                          className="dc-input"
                          value={newRecord[col]}
                          onChange={(e) => handleNewRecordChange(col, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="dc-muted" style={{ fontSize: 13, margin: 0 }}>This table has no writable columns.</p>
                )}
                <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                  <Button variant="primary" Icon={Save} onClick={submitNewRecord} loading={creating} disabled={creating || !Object.keys(newRecord).length}>
                    {creating ? "Saving…" : "Save record"}
                  </Button>
                  <Button variant="ghost" onClick={() => setShowAddForm(false)}>Cancel</Button>
                </div>
              </div>
            )}

            {/* Records table — shown once columns are known, even with zero rows. */}
            {previewHeaders.length > 0 && (
              <div style={{ marginTop: 18, animation: "dcRise .45s var(--ease) both" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>Records</span>
                  <span className="dc-muted dc-num" style={{ fontSize: 13 }}>{activeData.length.toLocaleString()} rows</span>
                  <span className="dc-muted" style={{ fontSize: 12.5, marginLeft: "auto" }}>Click a row to edit · Shift-click checkboxes to select a range</span>
                </div>
                {activeData.length === 0 ? (
                  <div style={{ border: "1px dashed var(--border-strong)", borderRadius: "var(--radius-sm)" }}>
                    <EmptyState title="No records in this table" hint="Use Add record or Bulk import to create some." />
                  </div>
                ) : (
                  <div className="dc-table-wrap">
                    <table className="dc-table" aria-label={`${uploadType} records`}>
                      <thead>
                        <tr>
                          <th style={{ width: 40 }}>
                            <input
                              type="checkbox"
                              checked={allChecked}
                              ref={(el) => { if (el) el.indeterminate = someChecked; }}
                              onChange={toggleAllChecked}
                              disabled={selectableKeys.length === 0}
                              aria-label="Select all rows"
                            />
                          </th>
                          {previewHeaders.map((h) => <th key={h}>{h}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {activeData.map((row, i) => {
                          const k = rowKey(row);
                          const checked = k !== null && checkedIds.has(k);
                          return (
                            <tr
                              key={i}
                              className={`is-clickable${selectedIndex === i ? " is-selected" : ""}${checked ? " is-checked" : ""}`}
                              onClick={() => handleSelect(i)}
                              aria-selected={selectedIndex === i}
                            >
                              <td onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={k === null}
                                  onChange={() => {}}
                                  onClick={(e) => { e.stopPropagation(); toggleChecked(i, e.shiftKey); }}
                                  aria-label={`Select row ${i + 1}`}
                                />
                              </td>
                              {previewHeaders.map((h) => (
                                <td key={h}>
                                  {editMode && selectedIndex === i ? (
                                    <input
                                      className="dc-cell-input"
                                      value={row[h] || ""}
                                      onChange={(e) => handleEdit(i, h, e.target.value)}
                                      onClick={(e) => e.stopPropagation()}
                                      aria-label={`Edit ${h}`}
                                    />
                                  ) : (
                                    <span className={row[h] == null || row[h] === "" ? "dc-muted" : undefined}>{row[h] ?? "—"}</span>
                                  )}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
