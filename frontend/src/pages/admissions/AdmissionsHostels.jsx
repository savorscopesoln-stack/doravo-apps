/* Admissions ▸ Hostels (Boarding & Welfare module) — hostels (boys / girls / mixed), their rooms and bed counts,
   occupancy, and who sleeps where. Rooms can be added one at a time or as a numbered run ("Room" 1 to 12, 4 beds each). */
import React, { useCallback, useEffect, useState } from "react";
import { Plus, BedDouble, PenLine, Trash2, Users, Save, X } from "lucide-react";
import { Panel, Button, Badge, EmptyState, Skeleton, ProgressBar, useConfirm } from "../../components/dashboard/DashboardKit";
import { listHostels, saveHostel, addRooms, updateRoom, deleteRoom, occupants, errMsg, hostelGenderLabel } from "../../components/admissions/admissionsApi";

const CSS = `
.hs-list { display: grid; gap: 16px; }
.hs-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: 10px; align-items: end; }
.hs-stats { display: flex; gap: 18px; flex-wrap: wrap; font-size: 13px; color: var(--text-muted); margin-bottom: 10px; }
.hs-stats b { color: var(--text); font-variant-numeric: tabular-nums; }
.hs-sub { font-size: 13px; font-weight: 600; margin: 18px 0 8px; }
.hs-num, .dc-table th.hs-num { text-align: right; font-variant-numeric: tabular-nums; }
.hs-actions { display: flex; gap: 6px; justify-content: flex-end; }
`;

const EMPTY_HOSTEL = { name: "", gender: "mixed", warden: "", notes: "", active: true };

function HostelForm({ initial, onSave, onCancel, busy }) {
  const [h, setH] = useState(initial || EMPTY_HOSTEL);
  const set = (k) => (e) => setH((s) => ({ ...s, [k]: e.target.value }));
  return (
    <form className="hs-form" onSubmit={(e) => { e.preventDefault(); onSave(h); }}>
      <label className="dc-field"><span className="dc-field-label">Hostel name</span><input className="dc-input" value={h.name} onChange={set("name")} placeholder="e.g. Nyayo" /></label>
      <label className="dc-field"><span className="dc-field-label">For</span>
        <select className="dc-select" value={h.gender} onChange={set("gender")}><option value="male">Boys</option><option value="female">Girls</option><option value="mixed">Mixed</option></select>
      </label>
      <label className="dc-field"><span className="dc-field-label">Warden / patron</span><input className="dc-input" value={h.warden || ""} onChange={set("warden")} /></label>
      {initial && (
        <label className="dc-field"><span className="dc-field-label">Status</span>
          <select className="dc-select" value={h.active ? "1" : "0"} onChange={(e) => setH((s) => ({ ...s, active: e.target.value === "1" }))}><option value="1">Open</option><option value="0">Closed</option></select>
        </label>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <Button type="submit" variant="primary" Icon={Save} loading={busy} disabled={busy || !h.name.trim()}>{initial ? "Save" : "Add hostel"}</Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

function RoomRow({ room, onSaved, onDelete, notify }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState({ name: room.name, beds: String(room.beds), active: room.active });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await updateRoom(room.id, { ...v, beds: Number(v.beds) }); setEdit(false); onSaved(); notify("Room saved"); }
    catch (e) { notify(errMsg(e), "error"); } finally { setBusy(false); }
  };
  if (edit) {
    return (
      <tr>
        <td><input className="dc-input" aria-label="Room name" value={v.name} onChange={(e) => setV((s) => ({ ...s, name: e.target.value }))} /></td>
        <td><input className="dc-input" aria-label="Beds" type="number" min={1} max={100} value={v.beds} onChange={(e) => setV((s) => ({ ...s, beds: e.target.value }))} style={{ width: 90 }} /></td>
        <td className="hs-num">{room.occupied}</td>
        <td><select className="dc-select" aria-label="Room status" value={v.active ? "1" : "0"} onChange={(e) => setV((s) => ({ ...s, active: e.target.value === "1" }))}><option value="1">Open</option><option value="0">Closed</option></select></td>
        <td><div className="hs-actions"><Button size="sm" variant="primary" Icon={Save} loading={busy} onClick={save}>Save</Button><Button size="sm" variant="ghost" Icon={X} onClick={() => setEdit(false)} aria-label="Cancel" /></div></td>
      </tr>
    );
  }
  return (
    <tr>
      <td style={{ fontWeight: 500 }}>{room.name}</td>
      <td className="hs-num">{room.beds}</td>
      <td className="hs-num">{room.occupied}</td>
      <td>{room.active ? (room.freeBeds.length ? <Badge tone="success">{room.freeBeds.length} free</Badge> : <Badge>Full</Badge>) : <Badge tone="warning">Closed</Badge>}</td>
      <td><div className="hs-actions">
        <Button size="sm" variant="ghost" Icon={PenLine} onClick={() => setEdit(true)} aria-label={`Edit ${room.name}`} />
        <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => onDelete(room)} aria-label={`Delete ${room.name}`} disabled={room.occupied > 0} />
      </div></td>
    </tr>
  );
}

function HostelCard({ h, notify, reload, delay }) {
  const askConfirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState({ prefix: "Room", from: "1", to: "10", beds: "4" });
  const [people, setPeople] = useState(null);

  const save = async (body) => {
    setBusy(true);
    try { await saveHostel(h.id, body); setEditing(false); notify("Hostel saved"); reload(); } catch (e) { notify(errMsg(e), "error"); } finally { setBusy(false); }
  };
  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await addRooms(h.id, { prefix: run.prefix, from: Number(run.from), to: Number(run.to), beds: Number(run.beds) });
      notify(`${r.added} room${r.added === 1 ? "" : "s"} added${r.skipped ? `, ${r.skipped} already existed` : ""}`);
      reload();
    } catch (err) { notify(errMsg(err), "error"); } finally { setBusy(false); }
  };
  const remove = async (room) => {
    if (!(await askConfirm(`Delete ${room.name} from ${h.name}?`, { confirmLabel: "Delete room", danger: true }))) return;
    try { const r = await deleteRoom(room.id); notify(r.closed ? `${room.name} closed (it has past allocations)` : `${room.name} deleted`); reload(); }
    catch (e) { notify(errMsg(e), "error"); }
  };
  const showPeople = async () => {
    if (people) { setPeople(null); return; }
    try { setPeople(await occupants(h.id)); } catch (e) { notify(errMsg(e), "error"); }
  };

  return (
    <Panel title={h.name} Icon={BedDouble} delay={delay}
      desc={`${hostelGenderLabel(h.gender)}${h.warden ? ` · Warden: ${h.warden}` : ""}${h.active ? "" : " · Closed"}`}
      actions={<>
        <Button size="sm" variant="ghost" Icon={Users} onClick={showPeople} aria-pressed={!!people}>{people ? "Hide students" : "Students"}</Button>
        <Button size="sm" Icon={PenLine} onClick={() => setEditing((x) => !x)}>{editing ? "Close" : "Edit"}</Button>
      </>}>
      <style>{CSS}</style>
      {editing && <div style={{ marginBottom: 16 }}><HostelForm initial={h} busy={busy} onSave={save} onCancel={() => setEditing(false)} /></div>}
      <div className="hs-stats">
        <span>Rooms <b>{h.rooms.filter((r) => r.active).length}</b></span>
        <span>Beds <b>{h.capacity}</b></span>
        <span>Occupied <b>{h.occupied}</b></span>
        <span>Free <b>{Math.max(0, h.capacity - h.occupied)}</b></span>
      </div>
      <ProgressBar value={h.occupied} max={Math.max(1, h.capacity)} />

      {people && (
        <>
          <div className="hs-sub">Students in {h.name}</div>
          {people.length ? (
            <div className="dc-table-wrap" style={{ maxHeight: 360 }}>
              <table className="dc-table" aria-label={`Students in ${h.name}`}>
                <thead><tr><th>Room</th><th>Bed</th><th>Name</th><th>Admission no.</th><th>Class</th></tr></thead>
                <tbody>{people.map((p) => <tr key={p.student_id}><td>{p.room}</td><td>{p.bed_no}</td><td>{p.name}</td><td>{p.admissionNo || "Not assigned"}</td><td>{p.studentClass}</td></tr>)}</tbody>
              </table>
            </div>
          ) : <div className="dc-muted" style={{ fontSize: 13 }}>Nobody is allocated here yet.</div>}
        </>
      )}

      <div className="hs-sub">Rooms</div>
      {h.rooms.length ? (
        <div className="dc-table-wrap" style={{ maxHeight: 420 }}>
          <table className="dc-table" aria-label={`Rooms in ${h.name}`}>
            <thead><tr><th>Room</th><th className="hs-num">Beds</th><th className="hs-num">Occupied</th><th>Status</th><th /></tr></thead>
            <tbody>{h.rooms.map((r) => <RoomRow key={r.id} room={r} onSaved={reload} onDelete={remove} notify={notify} />)}</tbody>
          </table>
        </div>
      ) : <div className="dc-muted" style={{ fontSize: 13, marginBottom: 6 }}>No rooms yet. Add them below.</div>}

      <div className="hs-sub">Add rooms</div>
      <form className="hs-form" onSubmit={add}>
        <label className="dc-field"><span className="dc-field-label">Name</span><input className="dc-input" value={run.prefix} onChange={(e) => setRun((s) => ({ ...s, prefix: e.target.value }))} placeholder="Room / Cube / Dorm" /></label>
        <label className="dc-field"><span className="dc-field-label">From no.</span><input className="dc-input" type="number" min={0} value={run.from} onChange={(e) => setRun((s) => ({ ...s, from: e.target.value }))} /></label>
        <label className="dc-field"><span className="dc-field-label">To no.</span><input className="dc-input" type="number" min={0} value={run.to} onChange={(e) => setRun((s) => ({ ...s, to: e.target.value }))} /></label>
        <label className="dc-field"><span className="dc-field-label">Beds per room</span><input className="dc-input" type="number" min={1} max={100} value={run.beds} onChange={(e) => setRun((s) => ({ ...s, beds: e.target.value }))} /></label>
        <div><Button type="submit" Icon={Plus} loading={busy} disabled={busy}>Add {Math.max(0, Number(run.to) - Number(run.from) + 1) || 0} rooms</Button></div>
      </form>
    </Panel>
  );
}

export default function AdmissionsHostels({ notify, refreshMeta }) {
  const [hostels, setHostels] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    listHostels().then((h) => { if (alive) { setHostels(h); setError(""); } }).catch((e) => { if (alive) setError(errMsg(e, "Could not load hostels.")); });
    return () => { alive = false; };
  }, [tick]);
  const reload = useCallback(() => { setTick((n) => n + 1); refreshMeta(); }, [refreshMeta]);

  const add = async (body) => {
    setBusy(true);
    try { await saveHostel(null, body); setAdding(false); notify("Hostel added"); reload(); } catch (e) { notify(errMsg(e), "error"); } finally { setBusy(false); }
  };

  const totals = (hostels || []).filter((h) => h.active).reduce((a, h) => ({ cap: a.cap + h.capacity, occ: a.occ + h.occupied }), { cap: 0, occ: 0 });

  return (
    <div className="hs-list">
      <style>{CSS}</style>
      <Panel title="Hostels" Icon={BedDouble} desc={hostels ? `${totals.occ} of ${totals.cap} beds occupied across open hostels.` : "Boarding houses, rooms and beds."}
        actions={!adding && <Button size="sm" variant="primary" Icon={Plus} onClick={() => setAdding(true)}>Add hostel</Button>} delay={0}>
        {adding ? <HostelForm busy={busy} onSave={add} onCancel={() => setAdding(false)} />
          : <div className="dc-muted" style={{ fontSize: 13 }}>Boys' and girls' hostels only accept students of that gender. Beds are chosen at admission or from a student's record.</div>}
      </Panel>
      {error && <div className="dc-alert" role="alert">{error}</div>}
      {hostels === null && !error ? <Skeleton h={160} />
        : hostels && hostels.length === 0 ? <Panel><EmptyState Icon={BedDouble} title="No hostels yet" hint="Add a hostel, then its rooms and beds." /></Panel>
          : (hostels || []).map((h, i) => <HostelCard key={h.id} h={h} notify={notify} reload={reload} delay={Math.min(i + 1, 4)} />)}
    </div>
  );
}
