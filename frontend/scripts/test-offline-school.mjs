/* Run: node scripts/test-offline-school.mjs   (update 10: offline school computer copy + outbox + sync, exam mode on the device) */
import assert from "node:assert/strict";
import { createOfflineSchool, onlineOnly, copyable, serverDown, ownerOfStaff, COMPUTER_KEY } from "../src/utils/offlineSchool.js";
import { memoryBackend } from "../src/utils/lmsOfflinePacks.js";
import { examModeActive, examModeRedirect, saveExamMode, readExamMode, lockedUser, serverNow, EXAM_MODE_KEY } from "../src/utils/examMode.js";
import { clearSignedInData, DEVICE_KEYS } from "../src/utils/deviceKeep.js";

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed += 1; console.log(`  ok   ${name}`); }
  catch (e) { failed += 1; console.log(`  FAIL ${name}\n       ${e.stack || e.message}`); }
}
function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), _m: m };
}
const ADMIN = { id: 1, role: "admin", name: "Admin A", tenant: "default" };
const TEACHER = { id: 7, role: "teacher", name: "Teacher T", tenant: "default" };
const STUDENT = { id: 9, role: "student", name: "Stu" };
const computer = { id: 3, secret: "s".repeat(43), name: "Office PC", enabled: true, lastServerAt: 1000 };

function setup({ withComputer = true, t = 5000 } = {}) {
  const storage = memStorage(withComputer ? { [COMPUTER_KEY]: JSON.stringify(computer) } : {});
  let now = t;
  const os = createOfflineSchool({ backend: memoryBackend(), storage, now: () => now });
  return { os, storage, setNow: (v) => { now = v; } };
}

console.log("offline school (update 10)");

await test("only staff on an approved, offline-ready computer use the copy", () => {
  const { os, storage } = setup();
  assert.equal(os.activeFor(ADMIN), true);
  assert.equal(os.activeFor(TEACHER), true);
  assert.equal(os.activeFor(STUDENT), false);
  assert.equal(os.activeFor({ ...ADMIN, examOnly: true }), false);
  assert.equal(os.activeFor({ id: 2, role: "finance" }), false, "Doravo billing desk is not a school account");
  storage.setItem(COMPUTER_KEY, JSON.stringify({ ...computer, enabled: false }));
  assert.equal(os.activeFor(ADMIN), false, "school switched offline mode off");
  assert.equal(setup({ withComputer: false }).os.activeFor(ADMIN), false, "no key on this computer");
  assert.equal(ownerOfStaff(ADMIN), "default:admin:1");
});

await test("online-only: M-Pesa, card, sign-in, sitting exams and votes never wait in the outbox", () => {
  for (const u of ["/student-fees/me/pay/mpesa", "/api/student-fees/me/pay/card", "/auth/change-password", "/e-assessments/4/autosave", "/e-assessments/submit", "/student-council/student/elections/2/vote"]) assert.equal(onlineOnly(u), true, u);
  for (const u of ["/attendance/save", "/marks/save", "/student-fees/admin/payments", "/broadcast-notifications", "/students/3"]) assert.equal(onlineOnly(u), false, u);
});

await test("copy: never keeps sign-in, exam questions or exam sessions", () => {
  for (const u of ["/auth/me", "/e-assessments/4/questions", "/e-assessments/exam-session/status", "/offline-school/computer/me", "/exam-mode/status"]) assert.equal(copyable(u), false, u);
  for (const u of ["/students", "/attendance?date=2026-12-01&session=Morning", "/e-assessments/admin/exam-sessions"]) assert.equal(copyable(u), true, u);
});

await test("copy is per person: one staff member never reads another's copy", async () => {
  const { os } = setup();
  await os.saveCopy("default:admin:1", "/students", undefined, [{ id: 1 }]);
  assert.deepEqual((await os.readCopy("default:admin:1", "/students")).data, [{ id: 1 }]);
  assert.equal(await os.readCopy("default:teacher:7", "/students"), null);
  await os.saveCopy("default:admin:1", "/auth/me", undefined, { secret: 1 });
  assert.equal(await os.readCopy("default:admin:1", "/auth/me"), null);
});

await test("serverDown: no answer / 502-504 / HTML page wait; a JSON 500 or 4xx is a real answer", () => {
  assert.equal(serverDown({ code: "ERR_NETWORK" }), true);
  assert.equal(serverDown({}), true);
  assert.equal(serverDown({ response: { status: 503, data: {} } }), true);
  assert.equal(serverDown({ response: { status: 200, data: "<!doctype html><p>wifi login" } }), true);
  assert.equal(serverDown({ response: { status: 500, data: { message: "bug" } } }), false);
  assert.equal(serverDown({ response: { status: 422, data: {} } }), false);
});

await test("queue: a register saved offline waits, keeps its id, and shows on the register screen", async () => {
  const { os } = setup({ t: 9000 });
  await os.saveCopy("default:teacher:7", "/attendance?date=2026-12-01&session=Morning", undefined, []);
  const op = await os.queue({ method: "post", url: "/attendance/save", data: JSON.stringify({ date: "2026-12-01", session: "Morning", records: [{ studentId: 4, status: "Absent" }] }), headers: { "X-Offline-Op": "op-fixed-123456" } }, TEACHER);
  assert.equal(op.id, "op-fixed-123456");
  assert.equal(op.status, "waiting");
  assert.equal(op.author.name, "Teacher T");
  assert.ok(op.baseAt <= 9000);
  const reg = await os.readCopy("default:teacher:7", "/attendance?session=Morning&date=2026-12-01");
  assert.deepEqual(reg.data, [{ studentId: 4, status: "Absent" }]);
  assert.equal((await os.listOps()).length, 1);
});

await test("queue: marks saved offline update the mark sheet copy", async () => {
  const { os } = setup();
  await os.saveCopy("default:teacher:7", "/marks/5", { subjectId: 2 }, [{ studentId: 1, subjectId: 2, score: 40 }, { studentId: 2, subjectId: 2, score: 50 }]);
  await os.queue({ method: "post", url: "/marks/save", data: { assessmentId: 5, subjectId: 2, data: [{ studentId: 2, rawScore: 77 }] } }, TEACHER);
  const sheet = (await os.readCopy("default:teacher:7", "/marks/5", { subjectId: "2" })).data;
  assert.equal(sheet.find((m) => m.studentId === 2).score, 77);
  assert.equal(sheet.find((m) => m.studentId === 1).score, 40);
});

/* fake server for sync */
function server({ revoked = false, clashIds = [], fail = {}, enabled = true } = {}) {
  const calls = [];
  const http = async (cfg) => {
    calls.push(cfg);
    const u = cfg.url;
    if (u.startsWith("/offline-school/computer/me")) {
      if (revoked) throw { response: { status: 410, data: { code: "COMPUTER_REVOKED" } } };
      return { data: { ok: true, name: "Office PC", enabled } };
    }
    if (u === "/offline-school/computer/check") return { data: { results: cfg.data.ops.map((o) => (clashIds.includes(o.id) ? { id: o.id, status: "clash", changedAt: "2026-12-01T09:00:00Z", changedBy: "Teacher B" } : { id: o.id, status: "ok" })) } };
    if (u === "/offline-school/computer/clashes") return cfg.method === "get" ? { data: { clashes: [] } } : { data: { saved: cfg.data.ops.length } };
    const f = fail[u];
    if (f === "down") throw { code: "ERR_NETWORK" };
    if (f) throw { response: { status: f, data: { message: `refused ${f}` } } };
    return { status: 200, data: { ok: true } };
  };
  return { http, calls };
}

await test("sync: changes go out oldest first as their author, with the computer key and their id", async () => {
  const { os, setNow } = setup();
  await os.rememberSignIn({ username: "teacher.t", password: "pw-123456", user: TEACHER, token: "tok-T" });
  setNow(6000); await os.queue({ method: "post", url: "/leave-outs", data: { a: 1 } }, TEACHER);
  setNow(7000); await os.queue({ method: "put", url: "/students/3", data: { b: 2 } }, TEACHER);
  const srv = server();
  const r = await os.sync({ http: srv.http, currentUser: () => null });
  assert.equal(r.ok, true);
  assert.equal(r.sent, 2);
  const sent = srv.calls.filter((c) => !c.url.startsWith("/offline-school"));
  assert.deepEqual(sent.map((c) => c.url), ["/leave-outs", "/students/3"]);
  assert.equal(sent[0].headers.Authorization, "Bearer tok-T");
  assert.equal(sent[0].headers["X-Offline-Computer"], `3.${"s".repeat(43)}`);
  assert.match(sent[0].headers["X-Offline-Op"], /^op-/);
  assert.equal((await os.listOps()).length, 0);
});

await test("sync: a clash goes to the admin and stays here marked 'clash'; the rest still go", async () => {
  const { os } = setup();
  await os.rememberSignIn({ username: "admin", password: "pw-123456", user: ADMIN, token: "tok-A" });
  const a = await os.queue({ method: "post", url: "/attendance/save", data: { date: "2026-12-01", session: "Morning", records: [] } }, ADMIN);
  await os.queue({ method: "post", url: "/students", data: {} }, ADMIN);
  const srv = server({ clashIds: [a.id] });
  const r = await os.sync({ http: srv.http });
  assert.equal(r.sent, 1);
  assert.equal(r.clashes, 1);
  const left = await os.listOps();
  assert.equal(left.length, 1);
  assert.equal(left[0].status, "clash");
  assert.match(left[0].message, /Teacher B/);
  const handed = srv.calls.find((c) => c.url === "/offline-school/computer/clashes" && c.method === "post");
  assert.equal(handed.data.ops[0].authorName, "Admin A");
});

await test("sync: no saved sign-in -> waits for the author; a 4xx -> refused; the server going down stops the run", async () => {
  const { os, setNow } = setup();
  setNow(6000); await os.queue({ method: "post", url: "/a", data: {} }, TEACHER); // nobody signed in here as the teacher
  let r = await os.sync({ http: server().http });
  assert.equal(r.waiting, 1);
  assert.equal((await os.listOps())[0].status, "needs-sign-in");

  await os.rememberSignIn({ username: "teacher.t", password: "pw-123456", user: TEACHER, token: "tok-T" });
  setNow(7000); await os.queue({ method: "post", url: "/b", data: {} }, TEACHER);
  setNow(8000); await os.queue({ method: "post", url: "/c", data: {} }, TEACHER);
  r = await os.sync({ http: server({ fail: { "/b": 404, "/c": "down" } }).http });
  const by = Object.fromEntries((await os.listOps()).map((o) => [o.url, o.status]));
  assert.equal(by["/a"], undefined, "sent once the teacher's sign-in was known");
  assert.equal(by["/b"], "refused");
  assert.equal(by["/c"], "waiting");
  assert.equal(r.ok, false);
  assert.equal(r.reason, "unreachable");
});

await test("sync: the author signed in now replays through the main API (so 'Confirm it's you' can appear)", async () => {
  const { os } = setup();
  await os.queue({ method: "post", url: "/marks/save", data: { assessmentId: 1, subjectId: 2, data: [] } }, TEACHER);
  const viaMain = [];
  const r = await os.sync({ http: server().http, currentUser: () => TEACHER, sendAsCurrent: async (cfg) => { viaMain.push(cfg); return { status: 200 }; } });
  assert.equal(r.sent, 1);
  assert.equal(viaMain.length, 1);
  assert.equal(viaMain[0]._offlineReplay, true);
});

await test("sync: a cut-off computer deletes its copy, outbox, sign-ins and key", async () => {
  const { os, storage } = setup();
  await os.saveCopy("default:admin:1", "/students", undefined, [1]);
  await os.rememberSignIn({ username: "admin", password: "pw-123456", user: ADMIN, token: "t" });
  await os.queue({ method: "post", url: "/x", data: {} }, ADMIN);
  const r = await os.sync({ http: server({ revoked: true }).http });
  assert.equal(r.reason, "revoked");
  assert.equal(storage.getItem(COMPUTER_KEY), null);
  assert.equal((await os.listOps()).length, 0);
  assert.equal(await os.readCopy("default:admin:1", "/students"), null);
  assert.equal(await os.checkSignIn("admin", "pw-123456"), null);
});

await test("sync: the school switching offline mode off is remembered (copy no longer used)", async () => {
  const { os } = setup();
  await os.sync({ http: server({ enabled: false }).http });
  assert.equal(os.activeFor(ADMIN), false);
});

await test("offline sign-in: right password works, wrong one and other people do not; only staff are remembered", async () => {
  const { os } = setup();
  assert.equal(await os.rememberSignIn({ username: "Admin", password: "correct horse", user: ADMIN, token: "tok" }), true);
  assert.equal(await os.rememberSignIn({ username: "stu", password: "x1234567", user: STUDENT, token: "t" }), false);
  const ok = await os.checkSignIn("admin", "correct horse");
  assert.equal(ok.user.id, 1);
  assert.equal(ok.token, "tok");
  assert.equal(await os.checkSignIn("admin", "wrong"), null);
  assert.equal(await os.checkSignIn("stu", "x1234567"), null);
  assert.equal(await setup({ withComputer: false }).os.rememberSignIn({ username: "a", password: "b", user: ADMIN, token: "t" }), false, "not an approved computer");
});

console.log("exam mode on the device (update 10)");
const T0 = Date.parse("2026-12-07T08:00:00Z");
const H = 3600e3;
const saved = (extra = {}) => ({ tenant: "default", serverTime: new Date(T0).toISOString(), savedAt: T0, manual: { on: false, offAt: null }, windows: [{ id: 1, start: new Date(T0 + H).toISOString(), end: new Date(T0 + 3 * H).toISOString() }], ...extra });

await test("a saved period locks the device on time with no internet, and unlocks at the end", () => {
  const s = saved();
  assert.equal(examModeActive(s, T0), false);
  assert.equal(examModeActive(s, T0 + H), true);
  assert.equal(examModeActive(s, T0 + 3 * H), false);
  assert.equal(examModeActive(saved({ manual: { on: true } }), T0), true);
  assert.equal(examModeActive(saved({ manual: { on: false, offAt: new Date(T0 + 2 * H).toISOString() } }), T0 + 2.5 * H), false, "switched off during the period");
});

await test("a wrong device clock does not move the lock (uses the server time saved with it)", () => {
  const s = saved({ savedAt: T0 - 2 * H }); // device clock was 2 hours behind when saved
  assert.equal(serverNow(s, T0 - H), T0 + H);
  assert.equal(examModeActive(s, T0 - H), true);
});

await test("who is locked: students, exam-only and signed-out; staff pass", () => {
  const s = saved({ manual: { on: true } });
  assert.equal(examModeRedirect({ saved: s, user: null, path: "/" }), "/take-assessment");
  assert.equal(examModeRedirect({ saved: s, user: STUDENT, path: "/student/marks" }), "/take-assessment");
  assert.equal(examModeRedirect({ saved: s, user: { ...TEACHER, examOnly: true }, path: "/teacher" }), "/take-assessment");
  assert.equal(examModeRedirect({ saved: s, user: TEACHER, path: "/teacher" }), null);
  assert.equal(examModeRedirect({ saved: s, user: ADMIN, path: "/dashboard" }), null);
  assert.equal(examModeRedirect({ saved: s, user: null, path: "/take-assessment/12" }), null, "the exam itself");
  assert.equal(examModeRedirect({ saved: s, user: null, path: "/login" }), null, "staff sign-in stays open");
  assert.equal(examModeRedirect({ saved: saved(), user: STUDENT, path: "/student" , now: T0 }), null, "outside a period");
  assert.equal(lockedUser({ role: "sub_admin" }), false);
});

await test("saving: signed out, another school's answer never replaces the saved one", () => {
  const st = memStorage();
  saveExamMode({ tenant: "eregi", serverTime: "x", manual: { on: true }, windows: [] }, { signedIn: true, storage: st, now: 1 });
  assert.equal(readExamMode(st).tenant, "eregi");
  saveExamMode({ tenant: "default", manual: { on: false }, windows: [] }, { signedIn: false, storage: st, now: 2 });
  assert.equal(readExamMode(st).tenant, "eregi");
  assert.equal(readExamMode(st).manual.on, true);
  saveExamMode({ tenant: "default", manual: { on: false }, windows: [] }, { signedIn: true, storage: st, now: 3 });
  assert.equal(readExamMode(st).tenant, "default");
  saveExamMode({ nonsense: true }, { signedIn: true, storage: st });
  assert.equal(readExamMode(st).tenant, "default", "a bad answer is ignored");
});

await test("sign-out keeps the device's exam-mode schedule and offline key, clears the rest", () => {
  const st = memStorage({ token: "t", user: "{}", [EXAM_MODE_KEY]: "{\"a\":1}", [COMPUTER_KEY]: "{\"id\":1}", other: "x" });
  clearSignedInData(st);
  assert.equal(st.getItem("token"), null);
  assert.equal(st.getItem("other"), null);
  assert.equal(st.getItem(EXAM_MODE_KEY), "{\"a\":1}");
  assert.equal(st.getItem(COMPUTER_KEY), "{\"id\":1}");
  assert.deepEqual(DEVICE_KEYS, [EXAM_MODE_KEY, COMPUTER_KEY]);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
