import React, { useState, useMemo } from "react";
import API from "../../api";
import useApiQuery from "../../hooks/useApiQuery";
import { Users, Search, IdCard, GraduationCap, Wallet, Phone, UserX } from "lucide-react";
import { Screen, PageHeader, Panel, Badge, Button, EmptyState, Skeleton, PageOverlay, initials } from "../../components/dashboard/DashboardKit";

const TS_CSS = `
.tst-search { position: relative; }
.tst-search svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; }
.tst-search .dc-input { padding-left: 32px; width: 280px; }
.tst-name { display: flex; align-items: center; gap: 10px; min-width: 0; }
.tst-name .dc-avatar { width: 30px; height: 30px; font-size: 11.5px; flex: none; }
.tst-row { cursor: pointer; }
.tst-row:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
.tst-code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; color: var(--text-secondary); }
.tst-sections { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.tst-sec { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 16px; }
.tst-sec h3 { margin: 0 0 14px; display: flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 600; color: var(--text); }
.tst-sec h3 svg { color: var(--text-muted); }
.tst-dl { margin: 0; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 10px 20px; font-size: 13.5px; }
.tst-dl dt { color: var(--text-muted); }
.tst-dl dd { margin: 0; color: var(--text); font-weight: 500; overflow-wrap: anywhere; }
.tst-who { display: flex; align-items: center; gap: 14px; margin-bottom: 20px; }
.tst-who .dc-avatar { width: 48px; height: 48px; font-size: 16px; }
.tst-who h2 { margin: 0; font-size: 18px; font-weight: 600; color: var(--text); }
.tst-who p { margin: 2px 0 0; font-size: 13px; color: var(--text-secondary); }
@media (max-width: 760px) { .tst-sections { grid-template-columns: minmax(0, 1fr); } .tst-search .dc-input { width: 100%; } .tst-hide-sm { display: none; } }
`;

const Section = ({ title, Icon, children }) => (
  <section className="tst-sec">
    <h3><Icon size={15} strokeWidth={2} />{title}</h3>
    <dl className="tst-dl">{children}</dl>
  </section>
);

const Row = ({ label, children }) => (
  <>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </>
);

export default function TeacherStudents() {
  const [search, setSearch] = useState("");

  const [selected, setSelected] = useState(null);

  /* ================= LOAD STUDENTS =================
     Stale-while-revalidate: a revisit paints the last list instantly and re-checks in the
     background (and the list is usually already warm from prefetch). */
  const { data, loading } = useApiQuery("teacher:students", () => API.get("/students"), {
    select: (res) => res.data || [],
  });
  const students = useMemo(() => data || [], [data]);

  /* ================= FILTER LOGIC ================= */
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const nameString = s.name ? String(s.name) : "";
      const admString = s.admissionNo ? String(s.admissionNo) : "";
      return `${nameString} ${admString}`.toLowerCase().includes(search.toLowerCase());
    });
  }, [students, search]);

  const openOnKey = (e, s) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelected(s);
    }
  };

  /* ================= PROFILE ================= */
  if (selected) {
    const cls = selected.class || selected.studentClass;
    const owes = selected.feeBalance && String(selected.feeBalance) !== "0";
    const inactive = selected.status === "Inactive";
    return (
      <PageOverlay title="Student profile" desc="Read-only record from the school register." Icon={IdCard} onClose={() => setSelected(null)} backLabel="Back to students">
        <style>{TS_CSS}</style>
        <div className="tst-who">
          <span className="dc-avatar">{initials(selected.name || "?")}</span>
          <div>
            <h2>{selected.name}</h2>
            <p>
              <span className="tst-code">{selected.admissionNo}</span>
              {cls ? ` · ${cls}` : ""}
              {selected.stream ? ` ${selected.stream}` : ""}
            </p>
          </div>
          <Badge tone={inactive ? "danger" : "success"} style={{ marginLeft: "auto" }}>{selected.status || "Active"}</Badge>
        </div>

        <div className="tst-sections">
          <Section title="Basic information" Icon={IdCard}>
            <Row label="Full name">{selected.name}</Row>
            <Row label="Admission no.">{selected.admissionNo || "—"}</Row>
            <Row label="Gender">{selected.gender || "Not specified"}</Row>
          </Section>
          <Section title="Academic" Icon={GraduationCap}>
            <Row label="Class">{cls || "—"}</Row>
            <Row label="Stream">{selected.stream || "—"}</Row>
            <Row label="Status">{selected.status || "Active"}</Row>
          </Section>
          <Section title="Administrative" Icon={Wallet}>
            <Row label="Admitted">{selected.admissionDate || "—"}</Row>
            <Row label="Fee balance">
              <span style={{ color: owes ? "var(--destructive)" : "var(--success)" }}>KES {selected.feeBalance || "0"}</span>
            </Row>
            <Row label="Boarding">{selected.boarding || "Day"}</Row>
          </Section>
          <Section title="Emergency contacts" Icon={Phone}>
            <Row label="Phone">{selected.phone || "—"}</Row>
            <Row label="Guardian">{selected.guardian || "—"}</Row>
          </Section>
        </div>
      </PageOverlay>
    );
  }

  return (
    <Screen>
      <style>{TS_CSS}</style>
      <PageHeader title="Students" desc="Learners in your classes. Select a row to see the full record." Icon={Users} />

      <Panel
        title="Student directory"
        desc={loading ? "Loading…" : `${filteredStudents.length} of ${students.length} students`}
        Icon={Users}
        actions={
          <label className="tst-search">
            <Search size={15} />
            <input className="dc-input" type="search" placeholder="Search name or admission no." aria-label="Search students" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
        }
      >
        {loading ? (
          <div style={{ display: "grid", gap: 12 }}>
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={36} />)}
          </div>
        ) : filteredStudents.length === 0 ? (
          <EmptyState Icon={UserX} title={students.length ? "No matches" : "No students yet"} hint={students.length ? "Try a different name or admission number." : "Students assigned to your classes appear here."}>
            {search && <Button size="sm" onClick={() => setSearch("")}>Clear search</Button>}
          </EmptyState>
        ) : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="Student directory">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Admission no.</th>
                  <th>Class</th>
                  <th className="tst-hide-sm">Gender</th>
                  <th className="tst-hide-sm">Boarding</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s) => (
                  <tr key={s.id} className="tst-row" tabIndex={0} onClick={() => setSelected(s)} onKeyDown={(e) => openOnKey(e, s)}>
                    <td>
                      <span className="tst-name"><span className="dc-avatar">{initials(s.name || "?")}</span><span style={{ fontWeight: 500 }}>{s.name}</span></span>
                    </td>
                    <td><span className="tst-code">{s.admissionNo || "—"}</span></td>
                    <td>{[s.class || s.studentClass, s.stream].filter(Boolean).join(" ") || "—"}</td>
                    <td className="tst-hide-sm">{s.gender || "—"}</td>
                    <td className="tst-hide-sm">{s.boarding || "Day"}</td>
                    <td><Badge tone={s.status === "Inactive" ? "danger" : "success"}>{s.status || "Active"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </Screen>
  );
}
