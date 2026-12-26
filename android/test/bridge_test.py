"""Checks assets/doravo-bridge.js in Chromium (the engine of Android's WebView) with a stand-in
for the app's DoravoNative object. Run: python3 test/bridge_test.py"""
import asyncio, base64, json, pathlib
from playwright.async_api import async_playwright

BRIDGE = (pathlib.Path(__file__).parent.parent / "assets" / "doravo-bridge.js").read_text()
PAGE = """<!doctype html><html><body>
<a id="csv" download="Marks list.csv">CSV</a> <a id="plain" href="/other">plain link</a> <a id="data" download="note.txt" href="data:text/plain;base64,SGVsbG8=">data</a>
<script>
window.calls = [];
window.DoravoNative = {
  saveFile: function (b64, name, mime, open) { calls.push({ fn: 'saveFile', b64: b64, name: name, mime: mime, open: open }); },
  print: function () { calls.push({ fn: 'print' }); },
  printWindow: function () { calls.push({ fn: 'printWindow' }); },
  toast: function (t) { calls.push({ fn: 'toast', t: t }); },
  retry: function () {}, version: function () { return 'test'; }
};
// frontend/src/utils/serverPdf.js saveBlob (as on the live site)
window.saveBlob = function (blob, filename) {
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
// FileSaver / jsPDF doc.save() style: dispatches a click event and revokes at once
window.fileSaver = function (blob, name) {
  const a = document.createElement('a'); a.download = name; a.href = URL.createObjectURL(blob);
  a.dispatchEvent(new MouseEvent('click')); URL.revokeObjectURL(a.href);
};
document.getElementById('csv').href = URL.createObjectURL(new Blob(['a,b\\n1,2'], { type: 'text/csv' }));
</script></body></html>"""

PAGE13 = """<!doctype html><html data-theme="light"><head><meta name="theme-color" content="#8B1E2D"></head>
<body style="margin:0"><header style="height:80px">Top</header>
<div id="list" style="height:300px;overflow:auto"><div style="height:2000px">Long list</div></div>
<input id="name" style="display:block;height:40px">
<script>
window.calls = [];
window.DoravoNative = {
  saveFile: function () {}, print: function () {}, printWindow: function () {}, toast: function () {}, retry: function () {}, version: function () { return 'test'; },
  pullable: function (ok) { calls.push({ fn: 'pullable', ok: ok }); },
  chrome: function (c, t) { calls.push({ fn: 'chrome', c: c, t: t }); },
  haptic: function (k) { calls.push({ fn: 'haptic', k: k }); }
};
</script></body></html>"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context()
        pg = await ctx.new_page()
        await ctx.route("https://www.doravocore.co.ke/**", lambda r: r.fulfill(status=200, content_type="text/html", body=PAGE))
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        await pg.goto("https://www.doravocore.co.ke/test")
        await pg.evaluate(BRIDGE)
        await pg.evaluate(BRIDGE)   # injected again on the same page: must not double up
        # the page made its CSV link before the bridge: re-create it after (as the site does on click)
        await pg.evaluate("document.getElementById('csv').href = URL.createObjectURL(new Blob(['a,b\\n1,2'], {type:'text/csv'}))")

        results = []
        def check(name, ok, detail=""):
            results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (" — " + detail if detail and not ok else ""))

        async def calls():
            await pg.wait_for_timeout(400)
            c = await pg.evaluate("window.calls.splice(0)")
            return c

        await pg.evaluate("saveBlob(new Blob(['%PDF-1.7 test'], {type:'application/pdf'}), 'Report form - Jane.pdf')")
        c = await calls()
        check("saveBlob (server PDFs) is saved by the app", len(c) == 1 and c[0]["fn"] == "saveFile" and c[0]["name"] == "Report form - Jane.pdf"
              and c[0]["mime"] == "application/pdf" and base64.b64decode(c[0]["b64"]) == b"%PDF-1.7 test", json.dumps(c)[:300])

        await pg.evaluate("fileSaver(new Blob(['x'], {type:'application/pdf'}), 'timetable.pdf')")
        c = await calls()
        check("jsPDF/FileSaver click event with instant revoke is saved once", len(c) == 1 and c[0]["name"] == "timetable.pdf", json.dumps(c)[:300])

        url_before = pg.url
        await pg.click("#csv")
        c = await calls()
        check("tapping a blob download link saves it and stays on the page", len(c) == 1 and c[0]["name"] == "Marks list.csv"
              and base64.b64decode(c[0]["b64"]) == b"a,b\n1,2" and pg.url == url_before, json.dumps(c)[:300])

        await pg.click("#data")
        c = await calls()
        check("data: download link is saved", len(c) == 1 and c[0]["name"] == "note.txt" and base64.b64decode(c[0]["b64"]) == b"Hello", json.dumps(c)[:300])

        r = await pg.evaluate("(() => { const w = window.open(URL.createObjectURL(new Blob(['%PDF'], {type:'application/pdf'}))); w.focus(); return typeof w; })()")
        c = await calls()
        check("window.open(blob PDF) is saved and opened, caller gets a window-like object", r == "object" and len(c) == 1 and c[0]["open"] is True and c[0]["mime"] == "application/pdf", json.dumps(c)[:300])

        await pg.evaluate("(() => { const w = window.open('', '', 'width=400,height=600'); w.document.write('<h1>Gate pass</h1>'); w.document.close(); w.print(); })()")
        c = await calls()
        check("blank window + document.write + print() goes to the app's print", [x["fn"] for x in c] == ["printWindow"], json.dumps(c)[:300])

        await pg.evaluate("window.print()")
        c = await calls()
        check("window.print() goes to the app's print", [x["fn"] for x in c] == ["print"], json.dumps(c)[:300])

        async with pg.expect_navigation():
            await pg.click("#plain")
        c = await calls()
        check("ordinary links are left alone", c == [] and pg.url.endswith("/other"), pg.url)

        # ---- 1.3.0: pull-to-refresh report, bar colours, haptics (a touch screen this time)
        tctx = await b.new_context(has_touch=True, viewport={"width": 400, "height": 700})
        tp = await tctx.new_page()
        await tctx.route("https://www.doravocore.co.ke/**", lambda r: r.fulfill(status=200, content_type="text/html", body=PAGE13))
        tp.on("pageerror", lambda e: errors.append(str(e)))
        await tp.goto("https://www.doravocore.co.ke/app")
        await tp.evaluate(BRIDGE)
        async def native():
            await tp.wait_for_timeout(250)
            return await tp.evaluate("window.calls.splice(0)")

        c = await native()
        check("1.3.0: the page colour and theme are reported", {"fn": "chrome", "c": "#8B1E2D", "t": "light"} in c, json.dumps(c))
        await tp.evaluate("document.documentElement.setAttribute('data-theme','dark'); document.querySelector('meta[name=theme-color]').setAttribute('content','#0F1115')")
        c = await native()
        check("1.3.0: a switch to dark is reported", c and c[-1] == {"fn": "chrome", "c": "#0F1115", "t": "dark"}, json.dumps(c))

        await tp.touchscreen.tap(200, 40)
        c = await native()
        check("1.3.0: touch at the top of an unscrolled page allows a pull", {"fn": "pullable", "ok": True} in c, json.dumps(c))
        await tp.evaluate("document.getElementById('list').scrollTop = 120")
        await tp.touchscreen.tap(200, 300)
        c = await native()
        check("1.3.0: touch inside a scrolled list does not", {"fn": "pullable", "ok": False} in c and {"fn": "pullable", "ok": True} not in c, json.dumps(c))
        await tp.evaluate("document.getElementById('list').scrollTop = 0")
        await tp.fill("#name", "Jane")
        await tp.touchscreen.tap(200, 40)
        c = await native()
        check("1.3.0: no pull once something has been typed on the page", {"fn": "pullable", "ok": False} in c and {"fn": "pullable", "ok": True} not in c, json.dumps(c))
        await tp.evaluate("history.pushState({}, '', '/other-page'); document.body.insertAdjacentHTML('beforeend', '<div role=dialog aria-modal=true>Dialog</div>')")
        await tp.touchscreen.tap(200, 40)
        c = await native()
        check("1.3.0: no pull while a dialog is open", {"fn": "pullable", "ok": False} in c and {"fn": "pullable", "ok": True} not in c, json.dumps(c))

        await tp.evaluate("navigator.vibrate(60); navigator.vibrate([10, 10]); navigator.vibrate(0)")
        c = await native()
        check("1.3.0: navigator.vibrate becomes a haptic tick", [x for x in c if x["fn"] == "haptic"] == [{"fn": "haptic", "k": "confirm"}, {"fn": "haptic", "k": "tick"}], json.dumps(c))
        await tctx.close()

        check("no page errors", not errors, "; ".join(errors))
        await b.close()
        print(f"{sum(ok for _, ok in results)}/{len(results)} passed")
        raise SystemExit(0 if all(ok for _, ok in results) else 1)

asyncio.run(main())
