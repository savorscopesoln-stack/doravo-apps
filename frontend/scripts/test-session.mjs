/* Run: node scripts/test-session.mjs   (no framework — plain node:assert)
   Update 31: every sign-in is page one; Back after sign-out shows the landing page (src/utils/sessionHistory.js),
   sign-out keeps only what belongs to the device (src/utils/deviceKeep.js). */
import assert from "node:assert/strict";
import fs from "node:fs";
import { whoOf, currentEpoch, startNewEpoch, isStale, stampState, isPublicPath, installSessionHistory, EPOCH_KEY } from "../src/utils/sessionHistory.js";
import { clearSignedInData } from "../src/utils/deviceKeep.js";

let n = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); n++; console.log("  ok  ", name); }
  catch (e) { failed++; console.log("  FAIL", name, "\n      ", e.stack || e.message); }
};
function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
    clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, _m: m,
  };
}
const ADMIN = { id: 1, role: "admin", tenant: "default" };
const STUDENT = { id: 9, role: "student", tenant: "default" };
const signIn = (st, u) => { st.setItem("token", "t" + u.id); st.setItem("user", JSON.stringify(u)); };
const signOutOf = (st) => { st.removeItem("token"); st.removeItem("user"); };

/* A small stand-in for window: history entries across documents, popstate, pageshow, location.replace. */
function fakeWindow(storage, path = "/", state = null) {
  const listeners = {};
  const win = {
    localStorage: storage,
    location: { pathname: path, replaced: [], replace(u) { this.replaced.push(u); } },
    document: { documentElement: { style: {} } },
    setTimeout: (f) => f(),
    addEventListener: (t, f, cap) => { (listeners[t] = listeners[t] || []).push({ f, cap }); },
    fire(t, ev = {}) {
      let stopped = false;
      const e = { ...ev, stopImmediatePropagation: () => { stopped = true; } };
      for (const l of (listeners[t] || []).filter((x) => x.cap)) { l.f(e); if (stopped) return "stopped"; }
      for (const l of (listeners[t] || []).filter((x) => !x.cap)) l.f(e);
      return "ran";
    },
  };
  const entries = [{ state, path }];
  let at = 0;
  win.history = {
    get state() { return entries[at].state; },
    pushState(s, _t, url) { entries.splice(at + 1); entries.push({ state: s, path: url || win.location.pathname }); at += 1; win.location.pathname = url || win.location.pathname; },
    replaceState(s, _t, url) { entries[at] = { state: s, path: url || entries[at].path }; if (url) win.location.pathname = url; },
    back() { at -= 1; win.location.pathname = entries[at].path; return win.fire("popstate", { state: entries[at].state }); },
  };
  win._entries = entries;
  return win;
}

console.log("sessionHistory");

await test("who: signed out, signed in, and a refreshed token of the same person is the same person", () => {
  const st = memStorage();
  assert.equal(whoOf(st), "out");
  signIn(st, ADMIN);
  const a = whoOf(st);
  st.setItem("token", "refreshed");
  assert.equal(whoOf(st), a);
  signIn(st, STUDENT);
  assert.notEqual(whoOf(st), a);
});

await test("a new session starts when the person changes; sign-out always starts one", () => {
  const st = memStorage();
  signIn(st, ADMIN);
  const e1 = currentEpoch(st);
  assert.equal(currentEpoch(st), e1, "same person, same session");
  signIn(st, STUDENT);
  const e2 = currentEpoch(st);
  assert.notEqual(e2, e1);
  const e3 = startNewEpoch(st);
  assert.notEqual(e3, e2);
  assert.equal(st.getItem(EPOCH_KEY), e3);
});

await test("stale: another session's entry; an unstamped signed-in page only counts when signed out", () => {
  assert.equal(isStale({ dvE: "a" }, "/dashboard", "b", true), true);
  assert.equal(isStale({ dvE: "b" }, "/dashboard", "b", true), false);
  assert.equal(isStale(null, "/dashboard", "b", false), true);
  assert.equal(isStale(null, "/dashboard", "b", true), false);
  assert.equal(isStale(null, "/", "b", false), false);
  assert.equal(isStale(null, "/verify/doc/x/1", "b", false), false);
  assert.deepEqual(stampState({ usr: 1, key: "k" }, "e"), { usr: 1, key: "k", dvE: "e" });
  assert.deepEqual(stampState(null, "e"), { dvE: "e" });
  assert.equal(isPublicPath("/take-assessment/5"), true);
  assert.equal(isPublicPath("/student/marks"), false);
});

await test("the router's pushes are stamped with the session", () => {
  const st = memStorage(); signIn(st, ADMIN);
  const win = fakeWindow(st, "/dashboard");
  installSessionHistory({ win, homeFor: () => "/dashboard" });
  win.history.pushState({ usr: null, key: "a" }, "", "/students");
  assert.equal(win.history.state.dvE, currentEpoch(st));
  assert.equal(win.history.state.key, "a");
});

await test("admin signs in, then a student on the same tab: Back never draws the admin's pages, it opens the student's home", () => {
  const st = memStorage();
  const win = fakeWindow(st, "/");
  let signedInCalls = 0;
  installSessionHistory({ win, homeFor: (u) => (u?.role === "student" ? "/student" : "/dashboard"), onSignedIn: () => { signedInCalls += 1; } });
  win.history.pushState(null, "", "/login");
  signIn(st, ADMIN);
  win.history.replaceState(null, "", "/dashboard");
  win.history.pushState(null, "", "/students");
  assert.equal(signedInCalls, 1, "the app hears about the sign-in once");
  // the admin's session ends inside the page (another account signs in on the same tab)
  signIn(st, STUDENT);
  win.history.pushState(null, "", "/student");
  assert.equal(signedInCalls, 2);
  const r = win.history.back();   // into /students of the admin
  assert.equal(r, "stopped", "the router never sees it");
  assert.deepEqual(win.location.replaced, ["/student"]);
  assert.equal(win.document.documentElement.style.visibility, "hidden");
});

await test("signed out: Back into the previous person's page opens the landing page", () => {
  const st = memStorage(); signIn(st, ADMIN);
  const e = currentEpoch(st);
  // sign-out: storage cleared, new session, a full load of /login (new document)
  signOutOf(st); startNewEpoch(st);
  const win = fakeWindow(st, "/dashboard", { dvE: e, key: "x" });  // the browser loads the old entry again
  const s = installSessionHistory({ win, homeFor: () => "/dashboard" });
  assert.equal(s.leaving, true, "main.jsx does not draw the page");
  assert.deepEqual(win.location.replaced, ["/"]);
});

await test("the browser's quick-back copy (bfcache) of a signed-in page goes to the landing page after sign-out", () => {
  const st = memStorage(); signIn(st, ADMIN);
  const win = fakeWindow(st, "/dashboard");
  installSessionHistory({ win, homeFor: () => "/dashboard" });
  signOutOf(st); startNewEpoch(st);
  win.fire("pageshow", { persisted: true });
  assert.deepEqual(win.location.replaced, ["/"]);
});

await test("an old entry that already is the right page is just re-stamped (no reload loop)", () => {
  const st = memStorage();
  const win = fakeWindow(st, "/", { dvE: "old" });
  const s = installSessionHistory({ win });
  assert.equal(s.leaving, false);
  assert.deepEqual(win.location.replaced, []);
  assert.equal(win.history.state.dvE, currentEpoch(st));
});

await test("another tab signs out: a signed-in page here goes to the sign-in page", () => {
  const st = memStorage(); signIn(st, ADMIN);
  const win = fakeWindow(st, "/dashboard");
  installSessionHistory({ win, homeFor: () => "/dashboard" });
  signOutOf(st);
  win.fire("storage", { key: "token" });
  assert.deepEqual(win.location.replaced, ["/login"]);
});

await test("installing twice is harmless; a fresh visit is stamped", () => {
  const st = memStorage();
  const win = fakeWindow(st, "/plans");
  assert.ok(installSessionHistory({ win }));
  assert.equal(installSessionHistory({ win }), null);
  assert.ok(win.history.state.dvE);
});

console.log("sign-out keeps only the device's things");

await test("clearSignedInData: \"Don't show again\" on the fingerprint / face offer survives sign-out", () => {
  const st = memStorage({ token: "t", user: "{}", doravo_bio_off_teacher_12: "1", doravo_bio_done_student_7: "1", loginAt: "1" });
  clearSignedInData(st);
  assert.equal(st.getItem("doravo_bio_off_teacher_12"), "1");
  assert.equal(st.getItem("doravo_bio_done_student_7"), "1");
  assert.equal(st.getItem("token"), null);
  assert.equal(st.getItem("loginAt"), null);
});

await test("clearSignedInData: the person's data goes; device settings, waiting work and the wipe mark stay", () => {
  const st = memStorage({
    token: "t", user: "{}", loginAt: "1", lastActivityAt: "2", "doravo.lms.readcache.v1.student-9": "x", pz_logs: "[]",
    "doravo_bio_done_admin_1": "1", "dv:app-notify": "{}",
    doravo_exam_mode: "{}", doravo_offline_computer: "{}", theme: "dark", "dc-sidebar-collapsed": "1",
    "doravo.lms.offline.v1.student-9": "[{\"a\":1}]", "doravo.lms.wipe.pending.v1": "[\"student-9\"]", exam_device_id: "d",
  });
  clearSignedInData(st);
  for (const k of ["token", "user", "loginAt", "lastActivityAt", "doravo.lms.readcache.v1.student-9", "pz_logs", "dv:app-notify"]) assert.equal(st.getItem(k), null, k);
  for (const k of ["doravo_exam_mode", "doravo_offline_computer", "theme", "dc-sidebar-collapsed", "doravo.lms.offline.v1.student-9", "doravo.lms.wipe.pending.v1", "exam_device_id", "doravo_bio_done_admin_1"]) assert.notEqual(st.getItem(k), null, k);
});

console.log("every sign-out goes through utils/signOut.js");

await test("no sign-out button, idle sign-out or expired session clears storage by itself any more", () => {
  const files = ["src/pages/Student/StudentLayout.jsx", "src/components/dashboard/AdminLayout.jsx", "src/pages/teacher/TeacherLayout.jsx",
    "src/pages/Login.jsx", "src/pages/CompleteProfile.jsx", "src/pages/ForcePasswordChange.jsx", "src/components/TrialBanner.jsx", "src/App.jsx", "src/hooks/useSessionTimeout.js", "src/api.js"];
  for (const f of files) {
    const s = fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
    assert.ok(/signOut\(/.test(s) || /signOutEverywhere\(/.test(s), `${f} uses signOut()`);
    assert.ok(!/clearSignedInData\(\);\s*\/\/ keeps/.test(s), `${f} still clears by itself`);
  }
  const main = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
  assert.ok(main.indexOf("installSessionHistory(") < main.indexOf(".render("), "installed before the router");
  const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.ok(/to=\{home && home !== window\.location\.pathname \? home : "\/unauthorized"\}/.test(app), "another role's page opens this person's home");
});

console.log(`\n${n} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
