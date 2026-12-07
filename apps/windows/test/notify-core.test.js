/* node test/notify-core.test.js — school notifications on Windows (1.4.0). */
"use strict";
const assert = require("assert");
const c = require("../app/notify-core");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const hex = "0123456789abcdef0123456789abcdef0123456789abcdef";

t("device tokens: <school>.<48 lowercase hex> only", () => {
  assert.ok(c.validToken("default." + hex));
  assert.ok(!c.validToken("default." + hex.toUpperCase()));
  assert.ok(!c.validToken("x." + hex.slice(1)));
  assert.ok(!c.validToken(null));
  assert.ok(!c.validToken("a/b." + hex));
});
t("only the Doravo server over https", () => {
  assert.ok(c.validApi("https://www.doravocore.co.ke/api"));
  assert.ok(c.validApi("https://asumbi-backend.onrender.com/api"));
  assert.ok(!c.validApi("http://www.doravocore.co.ke/api"));
  assert.ok(!c.validApi("https://www.doravocore.co.ke.evil.com/api"));
  assert.ok(!c.validApi("https://www.doravocore.co.ke@evil.com/api"));
  assert.ok(!c.validApi("https://evildoravocore.co.ke/api"));
});
t("a click opens a Doravo page only", () => {
  assert.strictEqual(c.safePath("/student/notifications"), "/student/notifications");
  assert.strictEqual(c.safePath("//evil.com"), "/notifications");
  assert.strictEqual(c.safePath("https://evil.com"), "/notifications");
  assert.strictEqual(c.safePath("/\\evil.com"), "/notifications");
});
t("feed address: ?after= only once known", () => {
  assert.strictEqual(c.feedUrl("https://x.onrender.com/api/", null), "https://x.onrender.com/api/app-devices/feed");
  assert.strictEqual(c.feedUrl("https://x.onrender.com/api", 41), "https://x.onrender.com/api/app-devices/feed?after=41");
});
t("first look: nothing old pops up, the counter shows and the newest id is kept", () => {
  const p = c.plan({ after: null }, { unread: 3, latestId: 50, items: [{ id: 50, title: "x" }] });
  assert.deepStrictEqual(p, { after: 50, unread: 3, show: [], clear: false });
});
t("later looks: only newer ones, oldest first, at most 5, trimmed", () => {
  const items = [60, 59, 58, 57, 56, 55, 49].map((id) => ({ id, title: "T" + id, message: "m".repeat(400) }));
  const p = c.plan({ after: 50 }, { unread: 7, latestId: 60, items });
  assert.deepStrictEqual(p.show.map((x) => x.id), [56, 57, 58, 59, 60]);
  assert.strictEqual(p.show[0].message.length, 240);
  assert.strictEqual(p.after, 60);
});
t("everything read: clear; a bad answer never goes backwards", () => {
  assert.strictEqual(c.plan({ after: 60 }, { unread: 0, latestId: 60, items: [] }).clear, true);
  assert.strictEqual(c.plan({ after: 60 }, {}).after, 60);
  assert.deepStrictEqual(c.plan({ after: 60 }, null).show, []);
});
t("taskbar picture: none, 1..9, 9+", () => {
  assert.strictEqual(c.badgeName(0), null);
  assert.strictEqual(c.badgeName(-2), null);
  assert.strictEqual(c.badgeName(4), "4");
  assert.strictEqual(c.badgeName(12), "9plus");
  const fs = require("fs"), path = require("path");
  for (const b of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "9plus"]) assert.ok(fs.existsSync(path.join(__dirname, "..", "app", "badges", `${b}.png`)), b);
});
t("main.js only listens to Doravo pages of the main window, and gives them the preload", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "app", "main.js"), "utf8");
  assert.ok(/const fromSite = \(e\) => win && !win\.isDestroyed\(\) && e\.sender === win\.webContents && isDoravo\(e\.sender\.getURL\(\)\)/.test(src));
  assert.ok(/if \(!fromSite\(e\)/.test(src));
  assert.ok(/preload: path\.join\(__dirname, "site-preload\.js"\)/.test(src));
});
console.log(`${n} passed`);
