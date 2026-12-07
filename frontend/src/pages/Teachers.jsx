import React, { useEffect, useState } from "react";
import API from "../api";
import { downloadTablesPdf } from "../utils/pdfExport";
const prettyHead = (h) => String(h).replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
import * as XLSX from "xlsx";
import {
  Search, ChevronDown, Download, Printer, Pencil, Save, X,
  ShieldCheck, ShieldOff, Inbox, Presentation, Columns3, Filter, UserCheck, UserX, Users,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import {
  Screen, PageHeader, Panel, Button, Badge, Skeleton, EmptyState, MetricStrip, Toast, ThemeToggle,
} from "../components/dashboard/DashboardKit";

/* ================= TEACHERS PAGE ================= */
export default function Teachers() {
  const { theme, toggleTheme } = useTheme();
  const [toast, setToast] = useState(null);
  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  const [uploadType] = useState("teachers");

  const [activeData, setActiveData] = useState([]);
  const [previewHeaders, setPreviewHeaders] = useState([]);

  const [searchTerm, setSearchTerm] = useState("");

  const [selectedRows, setSelectedRows] = useState([]);

  const [statusFilter, setStatusFilter] = useState([]);
  const [subjectFilter, setSubjectFilter] = useState([]);

  const [openFilter, setOpenFilter] = useState(null);

  /* ================= COLUMN VISIBILITY ================= */
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [columnVisibility, setColumnVisibility] = useState({});

  /* ================= EDIT MODE ================= */
  const [editingRow, setEditingRow] = useState(null);
  const [tempRow, setTempRow] = useState({});

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    pullRecords();

    const handleClick = () => {
      setOpenFilter(null);
      setShowColumnsMenu(false);
    };

    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, []);

  /* ================= FETCH ================= */
  const pullRecords = async () => {
    setLoading(true);
    try {
      const res = await API.get("/records", {
        params: { type: uploadType, page: 1, limit: 500 },
      });

      const data = res.data.records || [];
      setActiveData(data);

      const headers = data.length ? Object.keys(data[0]) : [];
      setPreviewHeaders(headers);

      const init = {};
      headers.forEach((h) => (init[h] = true));
      setColumnVisibility(init);
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  /* ================= AUTO SAVE ================= */
  const autoSave = async (row) => {
    try {
      await API.post("/update-records", {
        type: uploadType,
        data: [row],
      });
    } catch (err) {
      console.log(err);
    }
  };

  /* ================= INLINE EDIT ================= */
  const handleEditClick = (row) => {
    setEditingRow(row.id);
    setTempRow(row);
  };

  const handleSave = async (row) => {
    const updatedRow = { ...row, ...tempRow };

    try {
      await autoSave(updatedRow);

      setActiveData((prev) =>
        prev.map((r) => (r.id === row.id ? updatedRow : r))
      );

      setEditingRow(null);
      setTempRow({});
    } catch (err) {
      console.log(err);
      notify("Update failed", "error");
    }
  };

  const handleCancel = () => {
    setEditingRow(null);
    setTempRow({});
  };

  /* ================= STATUS ================= */
  const setStatus = async (id, status) => {
    const row = activeData.find((r) => r.id === id);
    if (!row) return;

    const updated = { ...row, status };

    try {
      await autoSave(updated);

      setActiveData((prev) =>
        prev.map((r) => (r.id === id ? updated : r))
      );
    } catch (err) {
      console.log(err);
      notify("Status update failed", "error");
    }
  };

  /* ================= MASS STATUS ================= */
  const massUpdateStatus = async (status) => {
    const updated = activeData.map((row) => {
      if (!selectedRows.includes(row.id)) return row;
      return { ...row, status };
    });

    setActiveData(updated);

    const changed = updated.filter((r) =>
      selectedRows.includes(r.id)
    );

    try {
      await API.post("/update-records", {
        type: uploadType,
        data: changed,
      });
      notify(`${changed.length} teacher${changed.length === 1 ? "" : "s"} set to ${status}`);
    } catch (err) {
      console.log(err);
      notify("Status update failed", "error");
    }
  };

  /* ================= HELPERS ================= */
  const toggleArray = (value, state, setState) => {
    setState(
      state.includes(value)
        ? state.filter((v) => v !== value)
        : [...state, value]
    );
  };

  const toggleSelectRow = (id) => {
    setSelectedRows((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id]
    );
  };

  const selectAll = () => {
    setSelectedRows(filteredData().map((r) => r.id));
  };

  const clearSelection = () => setSelectedRows([]);

  /* ================= FILTER ================= */
  const filteredData = () =>
    activeData.filter((row) => {
      const search = searchTerm.toLowerCase();

      const matchesSearch =
        !search ||
        String(row.name || "").toLowerCase().includes(search) ||
        String(row.staffId || "").toLowerCase().includes(search);

      return (
        matchesSearch &&
        (statusFilter.length === 0 ||
          statusFilter.includes(row.status)) &&
        (subjectFilter.length === 0 ||
          subjectFilter.includes(row.subject))
      );
    });

  /* ================= COLUMN CONTROL ================= */
  const toggleColumn = (col) => {
    setColumnVisibility((prev) => ({
      ...prev,
      [col]: !prev[col],
    }));
  };

  const visibleHeaders = previewHeaders.filter(
    (h) => columnVisibility[h] !== false
  );

  /* ================= EXPORT ================= */
  const handleExcel = () => {
    const ws = XLSX.utils.json_to_sheet(filteredData());
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Teachers");
    XLSX.writeFile(wb, "teachers.xlsx");
  };

  // Update 19: a PDF in the house style (server-drawn and registered, LS-; browser copy when offline).
  const handlePrint = async () => {
    const data = filteredData();
    try {
      await downloadTablesPdf({
        title: "Teachers", subtitle: `${data.length} record(s)`, filename: "teachers",
        orientation: visibleHeaders.length > 6 ? "landscape" : "portrait",
        sections: [{ head: visibleHeaders.map(prettyHead), body: data.map((r) => visibleHeaders.map((h) => String(r[h] ?? ""))) }],
      });
    } catch { /* already fell back to the browser copy */ }
  };

  /* ================= SUBJECTS ================= */
  const subjects = [
    "Mathematics",
    "English",
    "Kiswahili",
    "Science & Technology",
    "Social Studies",
    "CRE",
    "IRE",
    "Biology",
    "Chemistry",
    "Physics",
    "Computer Studies",
    "Business Studies",
    "Agriculture",
    "Music",
    "Art & Design",
    "Educational Psychology",
    "Teaching Practice",
  ];

  const rows = filteredData();
  const isActive = (r) => String(r.status).toLowerCase() === "active";
  const activeCount = activeData.filter(isActive).length;
  const allVisibleSelected = rows.length > 0 && rows.every((r) => selectedRows.includes(r.id));
  const filterCount = statusFilter.length + subjectFilter.length;

  return (
    <Screen>
      <style>{TEACHERS_CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Teachers"
        Icon={Presentation}
        desc="Staff records, subjects and account status."
        actions={
          <>
            <Button Icon={Download} onClick={handleExcel} disabled={!rows.length}>Excel</Button>
            <Button Icon={Printer} onClick={handlePrint} disabled={!rows.length}>Print</Button>
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </>
        }
      />

      <MetricStrip
        loading={loading}
        items={[
          { label: "Teachers", value: activeData.length, Icon: Users, foot: "All records" },
          { label: "Active", value: activeCount, Icon: UserCheck, foot: activeData.length ? `${Math.round((activeCount / activeData.length) * 100)}% of staff` : "—" },
          { label: "Inactive", value: activeData.length - activeCount, Icon: UserX, foot: "Cannot sign in" },
          { label: "Selected", value: selectedRows.length, Icon: ShieldCheck, foot: selectedRows.length ? "Ready for bulk action" : "Tick rows to act on them" },
        ]}
      />

      <Panel
        title="Staff records"
        desc={loading ? "Loading…" : `${rows.length} of ${activeData.length} shown${filterCount ? ` · ${filterCount} filter${filterCount === 1 ? "" : "s"}` : ""}`}
        delay={1}
      >
        {/* SEARCH + FILTERS */}
        <div className="tc-toolbar">
          <div className="dc-input-wrap" style={{ flex: "0 1 380px" }}>
            <Search size={15} />
            <input
              className="dc-input"
              placeholder="Search by name or staff ID"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search teachers"
            />
          </div>

          {/* SUBJECT */}
          <div className="tc-dd">
            <Button size="sm" Icon={Filter} onClick={(e) => { e.stopPropagation(); setShowColumnsMenu(false); setOpenFilter(openFilter === "subject" ? null : "subject"); }} aria-expanded={openFilter === "subject"}>
              Subject{subjectFilter.length > 0 && ` (${subjectFilter.length})`} <ChevronDown size={13} />
            </Button>
            {openFilter === "subject" && (
              <div className="tc-menu" onClick={(e) => e.stopPropagation()}>
                {subjects.map((s) => (
                  <label key={s} className="tc-menu-item">
                    <input type="checkbox" checked={subjectFilter.includes(s)} onChange={() => toggleArray(s, subjectFilter, setSubjectFilter)} />
                    {s}
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* STATUS */}
          <div className="tc-dd">
            <Button size="sm" Icon={Filter} onClick={(e) => { e.stopPropagation(); setShowColumnsMenu(false); setOpenFilter(openFilter === "status" ? null : "status"); }} aria-expanded={openFilter === "status"}>
              Status{statusFilter.length > 0 && ` (${statusFilter.length})`} <ChevronDown size={13} />
            </Button>
            {openFilter === "status" && (
              <div className="tc-menu" onClick={(e) => e.stopPropagation()}>
                {["active", "inactive"].map((s) => (
                  <label key={s} className="tc-menu-item">
                    <input type="checkbox" checked={statusFilter.includes(s)} onChange={() => toggleArray(s, statusFilter, setStatusFilter)} />
                    <span style={{ textTransform: "capitalize" }}>{s}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* COLUMN VISIBILITY */}
          <div className="tc-dd">
            <Button size="sm" Icon={Columns3} onClick={(e) => { e.stopPropagation(); setOpenFilter(null); setShowColumnsMenu(!showColumnsMenu); }} aria-expanded={showColumnsMenu}>
              Columns <ChevronDown size={13} />
            </Button>
            {showColumnsMenu && (
              <div className="tc-menu" onClick={(e) => e.stopPropagation()}>
                {previewHeaders.map((col) => (
                  <label key={col} className="tc-menu-item">
                    <input type="checkbox" checked={columnVisibility[col] !== false} onChange={() => toggleColumn(col)} />
                    {col}
                  </label>
                ))}
              </div>
            )}
          </div>

          {filterCount > 0 && (
            <Button size="sm" variant="ghost" Icon={X} onClick={() => { setStatusFilter([]); setSubjectFilter([]); }}>Clear filters</Button>
          )}
        </div>

        {/* BULK BAR — only while rows are selected */}
        {selectedRows.length > 0 && (
          <div className="tc-bulk" role="region" aria-label="Bulk actions">
            <span><b>{selectedRows.length}</b> selected</span>
            <Button size="sm" variant="ghost" onClick={clearSelection}>Clear</Button>
            <span style={{ flex: 1 }} />
            <Button size="sm" Icon={ShieldCheck} onClick={() => massUpdateStatus("active")}>Activate</Button>
            <Button size="sm" variant="danger" Icon={ShieldOff} onClick={() => massUpdateStatus("inactive")}>Deactivate</Button>
          </div>
        )}

        {/* TABLE */}
        {loading ? (
          <div style={{ display: "grid", gap: 10 }}>
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} h={40} />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState Icon={Inbox} title="No matching teachers" hint={searchTerm || filterCount ? "Try a different search or clear the filters." : undefined} />
        ) : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="Teachers">
              <thead>
                <tr>
                  <th style={{ width: 44 }}>
                    <input
                      type="checkbox"
                      className="tc-check"
                      checked={allVisibleSelected}
                      onChange={() => (allVisibleSelected ? clearSelection() : selectAll())}
                      aria-label="Select all"
                    />
                  </th>
                  {visibleHeaders.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((row) => {
                  const isEditing = editingRow === row.id;
                  const isChecked = selectedRows.includes(row.id);

                  return (
                    <tr key={row.id} className={isChecked ? "tc-selected" : undefined}>
                      <td>
                        <input type="checkbox" className="tc-check" checked={isChecked} onChange={() => toggleSelectRow(row.id)} aria-label={`Select ${row.name || row.id}`} />
                      </td>

                      {visibleHeaders.map((h) => {
                        const isStatusField = h.toLowerCase() === "status";
                        const cellValue = row[h];

                        return (
                          <td key={h}>
                            {isEditing ? (
                              <input
                                className="dc-input"
                                style={{ height: 32, minWidth: 110 }}
                                value={tempRow[h] ?? cellValue ?? ""}
                                onChange={(e) =>
                                  setTempRow({
                                    ...tempRow,
                                    [h]: e.target.value,
                                  })
                                }
                                aria-label={h}
                              />
                            ) : isStatusField ? (
                              cellValue ? (
                                <Badge tone={String(cellValue).toLowerCase() === "active" ? "success" : "danger"}>
                                  {String(cellValue).charAt(0).toUpperCase() + String(cellValue).slice(1).toLowerCase()}
                                </Badge>
                              ) : "—"
                            ) : (
                              <span>{cellValue ?? "—"}</span>
                            )}
                          </td>
                        );
                      })}

                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          {isEditing ? (
                            <>
                              <Button size="sm" variant="primary" Icon={Save} onClick={() => handleSave(row)}>Save</Button>
                              <Button size="sm" variant="ghost" Icon={X} onClick={handleCancel}>Cancel</Button>
                            </>
                          ) : (
                            <>
                              <Button size="sm" Icon={Pencil} onClick={() => handleEditClick(row)}>Edit</Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                Icon={isActive(row) ? ShieldOff : ShieldCheck}
                                onClick={() => setStatus(row.id, isActive(row) ? "inactive" : "active")}
                                title={isActive(row) ? "Deactivate" : "Activate"}
                                aria-label={isActive(row) ? `Deactivate ${row.name || ""}` : `Activate ${row.name || ""}`}
                              />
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
    </Screen>
  );
}

const TEACHERS_CSS = `
  .tc-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
  .tc-dd { position: relative; }
  .tc-menu { position: absolute; top: calc(100% + 6px); left: 0; z-index: 30; min-width: 220px; max-height: 280px; overflow-y: auto; padding: 6px;
    background: var(--card-elevated); border: 1px solid var(--border); border-radius: var(--radius-sm); box-shadow: var(--shadow-lg); }
  .tc-menu-item { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 6px; font-size: 13px; cursor: pointer; color: var(--text); }
  .tc-menu-item:hover { background: var(--hover); }
  .tc-menu-item input, .tc-check { accent-color: var(--primary); width: 15px; height: 15px; cursor: pointer; }
  .tc-bulk { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 10px 8px 14px; margin-bottom: 14px; border-radius: var(--radius-sm); background: var(--primary-tint); font-size: 13.5px; }
  .dc-table tr.tc-selected td { background: var(--primary-tint); }
`;
