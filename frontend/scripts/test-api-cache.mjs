/* Run: node scripts/test-api-cache.mjs   (no framework — plain node:assert) */
import assert from "node:assert/strict";
import { createApiCache, makeKey, policyFor, isNever, normalizeUrl, persistableRequest, createLastSeenStore, LAST_SEEN_PREFIX } from "../src/utils/apiCache.js";

let n = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); n++; console.log("  ok  ", name); }
  catch (e) { failed++; console.log("  FAIL", name, "\n      ", e.message); }
};
const ok = (data) => ({ status: 200, data, headers: {}, config: {} });
const mk = () => { let t = 1000; const clock = { now: () => t, tick: (ms) => { t += ms; } }; return { clock, c: createApiCache({ now: clock.now }) }; };
const req = (c, url, fetcher, extra = {}) => c.request({ key: makeKey("s", url, extra.params), url, fetcher, prefetch: !!extra.prefetch });
const counter = (data = { v: 1 }) => { let calls = 0; return { fn: async () => { calls++; return ok(structuredClone(data)); }, get calls() { return calls; } }; };

console.log("apiCache");

await test("policy tiers + never list", () => {
  assert.equal(policyFor("/api/subjects").tier, "reference");
  assert.equal(policyFor("/school-settings").tier, "reference");
  assert.equal(policyFor("/records?x=1").tier, "list");
  assert.equal(policyFor("/student/marks").tier, "none");
  assert.ok(isNever("/auth/login") && isNever("/e-assessments/12/questions") && isNever("/marks/5") && isNever("/finance/x"));
  assert.ok(!isNever("/e-assessments/grading-system"), "grading-system is an allowed exception");
  assert.ok(isNever("/offline-exams/invigilate/rooms/2") && isNever("/api/offline-exams/me/today"), "offline exams are live");
  assert.ok(isNever("/student-fees/me") && isNever("/student-fees/me/intents/9") && isNever("/student-fees/admin/payments"), "money data is never cached");
  assert.equal(normalizeUrl("/api/Students/?a=1"), "/students");
});

await test("identical in-flight GETs share one request", async () => {
  const { c } = mk(); const s = counter();
  const [a, b] = await Promise.all([req(c, "/students", s.fn), req(c, "/students", s.fn)]);
  assert.equal(s.calls, 1); assert.deepEqual(a.data, b.data);
});

await test("TTL: hit within window, refetch after it (list = 45s)", async () => {
  const { c, clock } = mk(); const s = counter();
  await req(c, "/stats", s.fn); await req(c, "/stats", s.fn); assert.equal(s.calls, 1);
  clock.tick(46000); await req(c, "/stats", s.fn); assert.equal(s.calls, 2);
});

await test("uncached endpoints always go to the server", async () => {
  const { c } = mk(); const s = counter();
  await req(c, "/student/marks", s.fn); await req(c, "/student/marks", s.fn); assert.equal(s.calls, 2);
});

await test("different params are different entries", async () => {
  const { c } = mk(); const s = counter();
  await req(c, "/records", s.fn, { params: { page: 1, type: "a" } });
  await req(c, "/records", s.fn, { params: { type: "a", page: 1 } }); // same, reordered
  await req(c, "/records", s.fn, { params: { page: 2, type: "a" } });
  assert.equal(s.calls, 2);
});

await test("prefetch on an uncached endpoint is served ONCE, then Refresh hits the server", async () => {
  const { c } = mk(); const s = counter();
  await req(c, "/student/marks", s.fn, { prefetch: true }); assert.equal(s.calls, 1);
  await req(c, "/student/marks", s.fn); assert.equal(s.calls, 1, "page's first ask uses the prefetch");
  await req(c, "/student/marks", s.fn); assert.equal(s.calls, 2, "second ask is a real request");
});

await test("prefetch hold expires (20s) so old data is never shown", async () => {
  const { c, clock } = mk(); const s = counter();
  await req(c, "/student/marks", s.fn, { prefetch: true }); clock.tick(21000);
  await req(c, "/student/marks", s.fn); assert.equal(s.calls, 2);
});

await test("real request joining an in-flight prefetch gets it and leaves nothing stale behind", async () => {
  const { c } = mk(); const s = counter();
  const p = req(c, "/student/marks", s.fn, { prefetch: true });
  const r = req(c, "/student/marks", s.fn); // joins the flight
  await Promise.all([p, r]); assert.equal(s.calls, 1);
  await req(c, "/student/marks", s.fn); assert.equal(s.calls, 2, "nothing left in the hold");
});

await test("prefetch on a TTL endpoint warms the normal cache (stays for the TTL)", async () => {
  const { c } = mk(); const s = counter();
  await req(c, "/subjects", s.fn, { prefetch: true });
  await req(c, "/subjects", s.fn); await req(c, "/subjects", s.fn); assert.equal(s.calls, 1);
});

await test("a write clears list entries; reference entries only for the same resource", async () => {
  const { c } = mk(); const l = counter(), r1 = counter(), r2 = counter();
  await req(c, "/students", l.fn); await req(c, "/subjects", r1.fn); await req(c, "/school-settings", r2.fn);
  c.invalidateAfterWrite("/records/create"); // unrelated resource
  await req(c, "/students", l.fn); await req(c, "/subjects", r1.fn); await req(c, "/school-settings", r2.fn);
  assert.equal(l.calls, 2, "list cleared by any write"); assert.equal(r1.calls, 1); assert.equal(r2.calls, 1);
  c.invalidateAfterWrite("/subjects/7");
  await req(c, "/subjects", r1.fn); assert.equal(r1.calls, 2, "same-resource write clears reference entry");
});

await test("a read that was in flight when a write happened is NOT stored", async () => {
  const { c } = mk(); let calls = 0; let release;
  const slow = () => new Promise((res) => { calls++; release = () => res(ok({ old: true })); });
  const p = req(c, "/students", slow);
  c.invalidateAfterWrite("/students/1"); release(); await p;
  const s = counter({ fresh: true });
  const r = await req(c, "/students", s.fn);
  assert.equal(s.calls, 1); assert.deepEqual(r.data, { fresh: true });
});

await test("callers get their own copy (in-place edits can't corrupt the cache)", async () => {
  const { c } = mk(); const s = counter({ rows: [3, 1, 2] });
  const a = await req(c, "/students", s.fn); a.data.rows.sort(); a.data.rows.push(99);
  const b = await req(c, "/students", s.fn); assert.deepEqual(b.data.rows, [3, 1, 2]);
  const d = await req(c, "/students", s.fn); d.data.rows.length = 0;
  const e = await req(c, "/students", s.fn); assert.deepEqual(e.data.rows, [3, 1, 2]);
});

await test("failures are not cached and propagate", async () => {
  const { c } = mk(); let calls = 0;
  const bad = async () => { calls++; throw new Error("boom"); };
  await assert.rejects(req(c, "/students", bad)); await assert.rejects(req(c, "/students", bad));
  assert.equal(calls, 2);
});

await test("non-200 / empty bodies are not cached", async () => {
  const { c } = mk(); let calls = 0;
  const f = async () => { calls++; return { status: 204, data: undefined, headers: {}, config: {} }; };
  await req(c, "/students", f); await req(c, "/students", f); assert.equal(calls, 2);
});

await test("clear() drops everything and orphans in-flight stores", async () => {
  const { c } = mk(); const s = counter();
  await req(c, "/students", s.fn); c.clear(); await req(c, "/students", s.fn); assert.equal(s.calls, 2);
});

await test("entry cap evicts oldest", async () => {
  const c = createApiCache({ now: () => 0, maxEntries: 3 }); const s = counter();
  for (const i of [1, 2, 3, 4]) await req(c, `/students/${i}`, s.fn);
  assert.equal(c._store.size, 3);
});

console.log("last seen (persisted stale-while-revalidate)");
const memStorage = () => {
  const m = new Map();
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, _m: m };
};
const realClock = () => Date.now();
const mkP = (storage = memStorage(), graceMs = 30) => ({ storage, c: createApiCache({ now: realClock, persist: createLastSeenStore(storage), graceMs }) });
const preq = (c, url, fetcher, params) => c.request({ key: makeKey("scopeA", url, params), url, fetcher, persist: persistableRequest(url, params) });
const slow = (data, ms) => async () => { await new Promise((r) => setTimeout(r, ms)); return ok(structuredClone(data)); };

await test("allowlist: lists + settings yes; money, marks, exams, generic records never", () => {
  for (const u of ["/school-settings", "/subjects", "/students", "/teachers", "/users", "/stats", "/tenant/pages", "/portal-pages/teacher"]) assert.ok(persistableRequest(u), u);
  for (const u of ["/student-fees/me", "/finance/x", "/marks/2", "/e-assessments/grading-system", "/e-assessments/marking-option", "/main-exams", "/attendance/x", "/wallet", "/student/marks", "/auth/me", "/records/tables"]) assert.ok(!persistableRequest(u), u);
  assert.ok(persistableRequest("/records", { type: "students", page: 1 }) && persistableRequest("/records?type=teachers"));
  assert.ok(!persistableRequest("/records", { type: "Marks" }) && !persistableRequest("/records", { type: "fees" }) && !persistableRequest("/records"));
  assert.ok(!persistableRequest("/students/fees-summary") && !persistableRequest("/students?view=marks"), "keyword guard");
});

await test("fast server: fresh answer, last-seen copy not used", async () => {
  const { storage, c } = mkP();
  await preq(c, "/students", slow({ v: 1 }, 0));
  assert.ok(storage.getItem(LAST_SEEN_PREFIX + makeKey("scopeA", "/students")), "stored on disk");
  const c2 = createApiCache({ now: realClock, persist: createLastSeenStore(storage), graceMs: 30 });
  const r = await preq(c2, "/students", slow({ v: 2 }, 0));
  assert.deepEqual(r.data, { v: 2 }); assert.ok(!r.stale);
});

await test("slow server: last-seen copy at once, fresh copy later + onFreshData", async () => {
  const { storage, c } = mkP();
  await preq(c, "/subjects", slow({ v: 1 }, 0));
  const c2 = createApiCache({ now: realClock, persist: createLastSeenStore(storage), graceMs: 30 });
  const seen = []; c2.onFreshData((i) => seen.push(i.url));
  const t0 = Date.now();
  const r = await preq(c2, "/subjects", slow({ v: 2 }, 200));
  assert.ok(Date.now() - t0 < 150, "did not wait for the server"); assert.ok(r.stale); assert.deepEqual(r.data, { v: 1 });
  await new Promise((res) => setTimeout(res, 260));
  assert.deepEqual(seen, ["/subjects"]);
  const again = await preq(c2, "/subjects", slow({ v: 3 }, 0));
  assert.deepEqual(again.data, { v: 2 }, "fresh copy now served from memory");
});

await test("slow server, same data: no remount signal", async () => {
  const { storage, c } = mkP();
  await preq(c, "/subjects", slow({ v: 1 }, 0));
  const c2 = createApiCache({ now: realClock, persist: createLastSeenStore(storage), graceMs: 20 });
  let fired = 0; c2.onFreshData(() => fired++);
  await preq(c2, "/subjects", slow({ v: 1 }, 80)); await new Promise((r) => setTimeout(r, 120));
  assert.equal(fired, 0);
});

await test("offline (no answer at all): last-seen copy; server error answers are never hidden", async () => {
  const { storage, c } = mkP();
  await preq(c, "/teachers", slow([1], 0));
  const c2 = createApiCache({ now: realClock, persist: createLastSeenStore(storage), graceMs: 50 });
  const r = await preq(c2, "/teachers", async () => { throw Object.assign(new Error("Network Error"), { isAxiosError: true }); });
  assert.ok(r.stale); assert.deepEqual(r.data, [1]);
  const c3 = createApiCache({ now: realClock, persist: createLastSeenStore(storage), graceMs: 50 });
  await assert.rejects(preq(c3, "/teachers", async () => { throw Object.assign(new Error("403"), { response: { status: 403 } }); }));
});

await test("money / marks are never written to disk", async () => {
  const { storage, c } = mkP();
  await c.request({ key: makeKey("scopeA", "/records", { type: "fees" }), url: "/records", fetcher: slow([9], 0), persist: persistableRequest("/records", { type: "fees" }) });
  await c.request({ key: makeKey("scopeA", "/student/marks"), url: "/student/marks", fetcher: slow([9], 0), persist: persistableRequest("/student/marks") });
  assert.equal([...storage._m.keys()].filter((k) => k.startsWith(LAST_SEEN_PREFIX)).length, 0);
});

await test("a write drops last-seen lists (and reference data of the same resource); clear() wipes the disk", async () => {
  const { storage, c } = mkP();
  await preq(c, "/students", slow([1], 0)); await preq(c, "/subjects", slow([1], 0)); await preq(c, "/school-settings", slow({ a: 1 }, 0));
  c.invalidateAfterWrite("/subjects/4");
  const left = [...storage._m.keys()].filter((k) => k.startsWith(LAST_SEEN_PREFIX)).map((k) => k.split("|")[1]);
  assert.deepEqual(left, ["/school-settings"]);
  c.clear();
  assert.equal([...storage._m.keys()].filter((k) => k.startsWith("doravo_swr")).length, 0);
});

await test("signed-out scope is never stored; too-large bodies skipped; entry cap", async () => {
  const st = memStorage(); const store = createLastSeenStore(st, { maxEntries: 2, maxChars: 90 });
  store.write("anon|/subjects|", { at: 1, tier: "reference", seg: "subjects", data: [1] });
  assert.equal(st.length, 0);
  store.write("s|/students|", { at: 1, tier: "list", seg: "students", data: "x".repeat(100) });
  assert.equal(store.read("s|/students|"), null);
  for (const i of [1, 2, 3]) store.write(`s|/subjects/${i}|`, { at: i, tier: "reference", seg: "subjects", data: i });
  assert.equal(store.read("s|/subjects/1|"), null, "oldest evicted"); assert.equal(store.read("s|/subjects/3|").data, 3);
});

await test("expired last-seen copy is not shown", async () => {
  const st = memStorage();
  st.setItem(LAST_SEEN_PREFIX + makeKey("scopeA", "/students"), JSON.stringify({ at: Date.now() - 13 * 3600 * 1000, tier: "list", seg: "students", data: [0] }));
  const c = createApiCache({ now: realClock, persist: createLastSeenStore(st), graceMs: 10 });
  const r = await preq(c, "/students", slow([5], 40));
  assert.deepEqual(r.data, [5]); assert.ok(!r.stale);
});

console.log(`\n${n} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
