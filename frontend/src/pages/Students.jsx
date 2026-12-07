import React, { useEffect, useMemo, useState } from "react";
import API from "../api";
import { downloadTablesPdf } from "../utils/pdfExport";
const prettyHead = (h) => String(h).replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
import * as XLSX from "xlsx";
import {
  Search, ChevronDown, Download, Printer, Pencil, Save, X,
  ShieldCheck, ShieldOff, Inbox, GraduationCap, Columns3, Filter, UserCheck, UserX, Users,
} from "lucide-react";
import {
  Screen, PageHeader, Panel, Button, Badge, Skeleton, EmptyState, MetricStrip, Toast,
} from "../components/dashboard/DashboardKit";

/* Filter choices come from the rows actually loaded (no fixed Year 1–4 / A–Z lists):
   a value appears only if at least one student in the table has it. */
const naturalSort = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
const distinctValues = (rows, pick) => {
  const seen = new Map(); // lower-case key -> first spelling seen
  rows.forEach((r) => {
    const v = pick(r);
    if (v === null || v === undefined) return;
    const t = String(v).trim();
    if (!t) return;
    const k = t.toLowerCase();
    if (!seen.has(k)) seen.set(k, t);
  });
  return [...seen.values()].sort(naturalSort);
};

/* Small checkbox dropdown used by every filter on this page. */
function FilterMenu({ id, label, Icon = Filter, count, open, onToggle, options, isChecked, onChange, renderLabel }) {
  return (
    <div className="tc-dd">
      <Button size="sm" Icon={Icon} onClick={(e) => { e.stopPropagation(); onToggle(id); }} aria-expanded={open} variant={count ? "primary" : "secondary"}>
        {label}{count > 0 && ` (${count})`} <ChevronDown size={13} />
      </Button>
      {open && (
        <div className="tc-menu" onClick={(e) => e.stopPropagation()}>
          {options.length === 0 && <div className="dc-muted" style={{ fontSize: 12.5, padding: "6px 10px" }}>No values in the table yet</div>}
          {options.map((o) => (
            <label key={o} className="tc-menu-item">
              <input type="checkbox" checked={isChecked(o)} onChange={() => onChange(o)} />
              {renderLabel ? renderLabel(o) : o}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================= STUDENTS PAGE ================= */
export default function Students() {
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  const [uploadType] = useState("students");

  const [activeData, setActiveData] = useState([]);
  const [previewHeaders, setPreviewHeaders] = useState([]);

  const [searchTerm, setSearchTerm] = useState("");

  const [selectedRows, setSelectedRows] = useState([]);

  const [yearFilter, setYearFilter] = useState([]);
  const [genderFilter, setGenderFilter] = useState([]);
  const [streamFilter, setStreamFilter] = useState([]);
  const [statusFilter, setStatusFilter] = useState([]);

  const [openFilter, setOpenFilter] = useState(null);

  /* ================= COLUMN VISIBILITY ================= */
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [columnVisibility, setColumnVisibility] = useState({});

  /* ================= EDIT STATES ================= */
  const [editingRow, setEditingRow] = useState(null);
  const [tempRow, setTempRow] = useState({});

  useEffect(() => {
    pullRecords();

    const handleClickOutside = () => {
      setOpenFilter(null);
      setShowColumnsMenu(false);
    };

    window.addEventListener("click", handleClickOutside);

    return () => window.removeEventListener("click", handleClickOutside);
  }, []);

  /* ================= LOAD ================= */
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

      const visibilityInit = {};

      headers.forEach((h) => {
        visibilityInit[h] = true;
      });

      setColumnVisibility(visibilityInit);

    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  /* ================= SAVE ================= */
  const autoSaveRecord = async (updatedRow) => {
    return await API.post("/update-records", {
      type: uploadType,
      data: [updatedRow],
    });
  };

  /* ================= STATUS ================= */
  const setStatus = async (id, status) => {
    const row = activeData.find((r) => r.id === id);

    if (!row) return;

    const updatedRow = {
      ...row,
      status,
    };

    try {
      await autoSaveRecord(updatedRow);

      setActiveData((prev) =>
        prev.map((r) =>
          r.id === id ? updatedRow : r
        )
      );

    } catch (err) {
      console.log(err);
      notify("Status update failed", "error");
    }
  };

  /* ================= SELECT ================= */
  const toggleSelectRow = (id) => {
    setSelectedRows((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    setSelectedRows(filteredData().map((r) => r.id));
  };

  const clearSelection = () => setSelectedRows([]);

  /* ================= MASS STATUS ================= */
  const massUpdateStatus = async (status) => {
    try {

      const updated = activeData.map((row) => {
        if (!selectedRows.includes(row.id)) return row;

        return {
          ...row,
          status,
        };
      });

      setActiveData(updated);

      const changedRows = updated.filter((r) =>
        selectedRows.includes(r.id)
      );

      await API.post("/update-records", {
        type: uploadType,
        data: changedRows,
      });

      notify(`${changedRows.length} student${changedRows.length === 1 ? "" : "s"} set to ${status}`);

    } catch (err) {
      console.log(err);
      notify("Bulk update failed", "error");
    }
  };

  /* ================= FILTER OPTIONS (from the table) ================= */
  const yearOptions = useMemo(() => distinctValues(activeData, (r) => r.yearOfStudy), [activeData]);
  const genderOptions = useMemo(() => distinctValues(activeData, (r) => r.gender), [activeData]);
  const classOptions = useMemo(() => distinctValues(activeData, (r) => r.studentClass), [activeData]);
  const statusOptions = useMemo(() => distinctValues(activeData, (r) => String(r.status || "").toLowerCase()), [activeData]);

  /* ================= FILTER ================= */
  const filteredData = () =>
    activeData.filter((row) => {

      const search = searchTerm.toLowerCase();

      const matchesSearch =
        !search ||
        String(row.name || "")
          .toLowerCase()
          .includes(search) ||
        String(row.admissionNo || "")
          .toLowerCase()
          .includes(search);

      return (
        matchesSearch &&
        (yearFilter.length === 0 ||
          yearFilter.includes(String(row.yearOfStudy ?? "").trim())) &&
        (genderFilter.length === 0 ||
          genderFilter.some((g) => g.toLowerCase() === String(row.gender || "").trim().toLowerCase())) &&
        (streamFilter.length === 0 ||
          streamFilter.some((c) => c.toLowerCase() === String(row.studentClass || "").trim().toLowerCase())) &&
        (statusFilter.length === 0 ||
          statusFilter.includes(
            String(row.status || "").toLowerCase()
          ))
      );
    });

  /* ================= FILTER TOGGLE ================= */
  const toggleArray = (value, state, setState) => {
    setState(
      state.includes(value)
        ? state.filter((v) => v !== value)
        : [...state, value]
    );
  };

  /* ================= COLUMN TOGGLE ================= */
  const toggleColumn = (col) => {
    setColumnVisibility((prev) => ({
      ...prev,
      [col]: !prev[col],
    }));
  };

  const visibleHeaders = previewHeaders.filter(
    (h) => columnVisibility[h] !== false
  );

  /* ================= EXCEL ================= */
  const handleDownloadExcel = () => {
    const ws = XLSX.utils.json_to_sheet(filteredData());

    const wb = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(wb, ws, "Students");

    XLSX.writeFile(wb, "students_records.xlsx");
  };

  /* ================= PRINT =================
     Update 19: a PDF in the house style (server-drawn and registered, LS-; the browser makes the
     classic copy when offline). The old printout wrote names straight into a new window's HTML. */
  const handlePrint = async () => {
    const printHeaders = visibleHeaders.filter((h) => h !== "createdAt");
    const filters = [`Year: ${yearFilter.join(", ") || "All"}`, `Gender: ${genderFilter.join(", ") || "All"}`, `Class: ${streamFilter.join(", ") || "All"}`, `Status: ${statusFilter.join(", ") || "All"}`].join(" · ");
    const data = filteredData();
    try {
      await downloadTablesPdf({
        title: "Students", subtitle: `${data.length} record(s) · ${filters}`, filename: "students",
        orientation: printHeaders.length > 6 ? "landscape" : "portrait",
        sections: [{ head: printHeaders.map(prettyHead), body: data.map((row) => printHeaders.map((h) => String(row[h] ?? ""))) }],
      });
    } catch { /* downloadTablesPdf already fell back to the browser copy */ }
  };

  const rows = filteredData();
  const isActive = (r) => String(r.status).toLowerCase() === "active";
  const activeCount = activeData.filter(isActive).length;
  const allVisibleSelected = rows.length > 0 && rows.every((r) => selectedRows.includes(r.id));
  const filterCount = yearFilter.length + genderFilter.length + streamFilter.length + statusFilter.length;
  const toggleMenu = (id) => { setShowColumnsMenu(false); setOpenFilter(openFilter === id ? null : id); };

  const saveRow = async (row) => {
    const updatedRow = {
      ...row,
      ...tempRow,
    };

    try {
      await autoSaveRecord(updatedRow);
      setActiveData((prev) =>
        prev.map((r) =>
          r.id === row.id ? updatedRow : r
        )
      );
      setEditingRow(null);
      setTempRow({});
      notify("Student updated");
    } catch (err) {
      console.log(err);
      notify("Update failed", "error");
    }
  };

  return (
    <Screen>
      <style>{TEACHERS_CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Students"
        Icon={GraduationCap}
        desc="Student records, classes and account status."
        actions={
          <>
            <Button Icon={Download} onClick={handleDownloadExcel} disabled={!rows.length}>Excel</Button>
            <Button Icon={Printer} onClick={handlePrint} disabled={!rows.length}>Print</Button>
          </>
        }
      />

      <MetricStrip
        loading={loading}
        items={[
          { label: "Students", value: activeData.length, Icon: Users, foot: "All records" },
          { label: "Active", value: activeCount, Icon: UserCheck, foot: activeData.length ? `${Math.round((activeCount / activeData.length) * 100)}% of students` : "—" },
          { label: "Inactive", value: activeData.length - activeCount, Icon: UserX, foot: "Cannot sign in" },
          { label: "Selected", value: selectedRows.length, Icon: ShieldCheck, foot: selectedRows.length ? "Ready for bulk action" : "Tick rows to act on them" },
        ]}
      />

      <Panel
        title="Student records"
        desc={loading ? "Loading…" : `${rows.length} of ${activeData.length} shown${filterCount ? ` · ${filterCount} filter${filterCount === 1 ? "" : "s"}` : ""}`}
        delay={1}
      >
        <div className="tc-toolbar">
          <div className="dc-input-wrap" style={{ flex: "0 1 380px" }}>
            <Search size={15} />
            <input
              className="dc-input"
              placeholder="Search by name or admission number"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search students"
            />
          </div>

          <FilterMenu id="year" label="Year" count={yearFilter.length} open={openFilter === "year"} onToggle={toggleMenu}
            options={yearOptions} isChecked={(y) => yearFilter.includes(y)} onChange={(y) => toggleArray(y, yearFilter, setYearFilter)} renderLabel={(y) => (/^\d+$/.test(y) ? `Year ${y}` : y)} />
          <FilterMenu id="gender" label="Gender" count={genderFilter.length} open={openFilter === "gender"} onToggle={toggleMenu}
            options={genderOptions} isChecked={(g) => genderFilter.includes(g)} onChange={(g) => toggleArray(g, genderFilter, setGenderFilter)} />
          <FilterMenu id="stream" label="Class" count={streamFilter.length} open={openFilter === "stream"} onToggle={toggleMenu}
            options={classOptions} isChecked={(s) => streamFilter.includes(s)} onChange={(s) => toggleArray(s, streamFilter, setStreamFilter)} />
          <FilterMenu id="status" label="Status" count={statusFilter.length} open={openFilter === "status"} onToggle={toggleMenu}
            options={statusOptions} isChecked={(s) => statusFilter.includes(s)} onChange={(s) => toggleArray(s, statusFilter, setStatusFilter)} renderLabel={(s) => <span style={{ textTransform: "capitalize" }}>{s}</span>} />

          <div className="tc-dd">
            <Button size="sm" Icon={Columns3} onClick={(e) => { e.stopPropagation(); setOpenFilter(null); setShowColumnsMenu(!showColumnsMenu); }} aria-expanded={showColumnsMenu}>
              Columns <ChevronDown size={13} />
            </Button>
            {showColumnsMenu && (
              <div className="tc-menu" onClick={(e) => e.stopPropagation()}>
                <div className="dc-muted" style={{ fontSize: 12, padding: "4px 10px 6px" }}>Shown in the table and the printout</div>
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
            <Button size="sm" variant="ghost" Icon={X} onClick={() => { setYearFilter([]); setGenderFilter([]); setStreamFilter([]); setStatusFilter([]); }}>Clear filters</Button>
          )}
        </div>

        {selectedRows.length > 0 && (
          <div className="tc-bulk" role="region" aria-label="Bulk actions">
            <span><b>{selectedRows.length}</b> selected</span>
            <Button size="sm" variant="ghost" onClick={clearSelection}>Clear</Button>
            {!allVisibleSelected && <Button size="sm" variant="ghost" onClick={selectAllFiltered}>Select all {rows.length} shown</Button>}
            <span style={{ flex: 1 }} />
            <Button size="sm" Icon={ShieldCheck} onClick={() => massUpdateStatus("active")}>Activate</Button>
            <Button size="sm" variant="danger" Icon={ShieldOff} onClick={() => massUpdateStatus("inactive")}>Deactivate</Button>
          </div>
        )}

        {loading ? (
          <div style={{ display: "grid", gap: 10 }}>
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} h={40} />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState Icon={Inbox} title="No matching students" hint={searchTerm || filterCount ? "Try a different search or clear the filters." : undefined} />
        ) : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="Students">
              <thead>
                <tr>
                  <th style={{ width: 44 }}>
                    <input type="checkbox" className="tc-check" checked={allVisibleSelected} onChange={() => (allVisibleSelected ? clearSelection() : selectAllFiltered())} aria-label="Select all" />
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

                      {visibleHeaders.map((h) => (
                        <td key={h}>
                          {isEditing ? (
                            <input
                              className="dc-input"
                              style={{ height: 32, minWidth: 110 }}
                              value={tempRow[h] ?? row[h] ?? ""}
                              onChange={(e) =>
                                setTempRow({
                                  ...tempRow,
                                  [h]: e.target.value,
                                })
                              }
                              aria-label={h}
                            />
                          ) : h === "status" ? (
                            row[h] ? (
                              <Badge tone={String(row[h]).toLowerCase() === "active" ? "success" : "danger"}>
                                {String(row[h]).charAt(0).toUpperCase() + String(row[h]).slice(1).toLowerCase()}
                              </Badge>
                            ) : <Badge>Unset</Badge>
                          ) : (
                            <span>{row[h] ?? ""}</span>
                          )}
                        </td>
                      ))}

                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          {isEditing ? (
                            <>
                              <Button size="sm" variant="primary" Icon={Save} onClick={() => saveRow(row)}>Save</Button>
                              <Button size="sm" variant="ghost" Icon={X} onClick={() => { setEditingRow(null); setTempRow({}); }}>Cancel</Button>
                            </>
                          ) : (
                            <>
                              <Button size="sm" Icon={Pencil} onClick={() => { setEditingRow(row.id); setTempRow(row); }}>Edit</Button>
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
