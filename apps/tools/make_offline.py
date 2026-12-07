"""Writes the offline page for both apps (1.3.0). One design; the words and the Try again action differ."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
TPL = r"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>Doravo Core: no connection</title>
<!-- 1.3.0: the offline page of the %%APP%% app. Light or dark like the last Doravo page (?theme=dark).
     Tries again by itself (sooner when the connection comes back) and shows a spinner while it does. -->
<style>
  :root{--bg:#F8FAFC;--card:#FFFFFF;--text:#0F172A;--muted:#64748B;--line:#E2E8F0;--accent:#8B1E2D;--accent2:#D98A95;--soft:rgba(139,30,45,.09);--btn:#8B1E2D}
  html.dark{--bg:#0F1115;--card:#171A21;--text:#F1F5F9;--muted:#9198A6;--line:#2A2F3A;--accent:#E8A0A8;--accent2:#B84C5C;--soft:rgba(232,160,168,.12);--btn:#B84C5C}
  *{box-sizing:border-box}
  html,body{margin:0;height:100%;background:var(--bg);color:var(--text);font-family:%%FONT%%;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
  .box{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:32px 24px calc(32px + env(safe-area-inset-bottom));text-align:center;animation:up .5s cubic-bezier(.05,.7,.1,1) both}
  .art{position:relative;width:132px;height:132px;margin-bottom:26px}
  .halo{position:absolute;inset:10px;border-radius:50%;background:var(--soft);animation:pulse 2.6s ease-in-out infinite}
  .ring{position:absolute;inset:0;border-radius:50%;border:2px solid var(--line)}
  .ring.ping{border-color:var(--accent);opacity:0;animation:ping 2.6s cubic-bezier(0,0,.2,1) infinite}
  .art svg{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;overflow:visible}
  .wave{fill:none;stroke:var(--accent);stroke-width:2.2;stroke-linecap:round;opacity:.25;animation:wave 2.4s ease-in-out infinite}
  .w2{animation-delay:.25s}.w3{animation-delay:.5s}
  .dot{fill:var(--accent)}
  .slash{stroke:var(--accent);stroke-width:2.4;stroke-linecap:round;stroke-dasharray:34;stroke-dashoffset:34;animation:draw .6s .35s ease forwards}
  h1{font-size:22px;font-weight:800;letter-spacing:-.01em;margin:0 0 8px}
  p.lead{margin:0 auto 22px;line-height:1.55;max-width:380px;color:var(--muted);font-size:15px}
  .btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:10px;min-width:176px;height:50px;padding:0 28px;border:0;border-radius:25px;background:var(--btn);color:#fff;font:inherit;font-size:16px;font-weight:600;cursor:pointer;box-shadow:0 6px 18px -6px rgba(139,30,45,.55);transition:transform .15s ease,box-shadow .2s ease,opacity .2s}
  .btn:active{transform:scale(.97)}
  .btn:focus-visible{outline:3px solid var(--accent2);outline-offset:3px}
  .btn[disabled]{opacity:.85;cursor:progress}
  .spin{display:none;width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(255,255,255,.35);border-top-color:#fff;animation:rot .8s linear infinite}
  .busy .spin{display:inline-block}
  .status{margin-top:14px;min-height:20px;font-size:13px;color:var(--muted);transition:opacity .3s}
  .status b{color:var(--text);font-weight:600}
  .tips{margin:26px auto 0;max-width:380px;width:100%;padding:14px 18px;border:1px solid var(--line);border-radius:16px;background:var(--card);text-align:left;font-size:13.5px;line-height:1.5;color:var(--muted);animation:up .6s .15s cubic-bezier(.05,.7,.1,1) both}
  .tips b{display:block;margin-bottom:6px;color:var(--text);font-size:13.5px}
  .tips li{margin:4px 0 4px 2px;padding-left:4px}
  .tips ul{margin:0;padding-left:18px}
  .tips li::marker{color:var(--accent)}
  .toast{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translate(-50%,20px);opacity:0;padding:10px 16px;border-radius:12px;background:var(--text);color:var(--bg);font-size:13.5px;transition:all .3s cubic-bezier(.05,.7,.1,1)}
  .toast.on{transform:translate(-50%,0);opacity:1}
  @keyframes up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
  @keyframes pulse{0%,100%{transform:scale(.9);opacity:.7}50%{transform:scale(1.06);opacity:1}}
  @keyframes ping{0%{transform:scale(.75);opacity:.55}80%,100%{transform:scale(1.25);opacity:0}}
  @keyframes wave{0%,100%{opacity:.22}40%{opacity:1}}
  @keyframes draw{to{stroke-dashoffset:0}}
  @keyframes rot{to{transform:rotate(360deg)}}
  @media (prefers-reduced-motion:reduce){*{animation-duration:.01s!important;animation-iteration-count:1!important}}
</style></head>
<body><main class="box" role="main">
  <div class="art" aria-hidden="true"><div class="halo"></div><div class="ring"></div><div class="ring ping"></div>
    <svg viewBox="0 0 24 24"><path class="wave w3" d="M2.5 9a14 14 0 0 1 19 0"/><path class="wave w2" d="M5.5 12.5a9.5 9.5 0 0 1 13 0"/><path class="wave" d="M8.6 15.8a5 5 0 0 1 6.8 0"/><circle class="dot" cx="12" cy="19.2" r="1.5"/><path class="slash" d="M3.5 3.5l17 17"/></svg>
  </div>
  <h1>You are offline</h1>
  <p class="lead">%%LEAD%%</p>
  <button class="btn" id="retry" type="button"><span class="spin" aria-hidden="true"></span><span id="label">Try again</span></button>
  <div class="status" id="status" aria-live="polite"></div>
  <div class="tips"><b>Things to check</b><ul>%%TIPS%%</ul></div>
</main>
<div class="toast" id="toast" role="status"></div>
<script>
(function () {
  var q = location.search;
  if (/[?&]theme=dark/.test(q) || (!/[?&]theme=light/.test(q) && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches)) document.documentElement.className = "dark";
  var btn = document.getElementById("retry"), label = document.getElementById("label"), status = document.getElementById("status"), toast = document.getElementById("toast");
  var waits = [8, 15, 30, 60], tries = 0, left = 0, timer = null, busy = false;
  function show(msg) { toast.textContent = msg; toast.className = "toast on"; setTimeout(function () { toast.className = "toast"; }, 2600); }
  function go() {
    if (busy) return;
    busy = true; clearInterval(timer);
    btn.className = "btn busy"; btn.disabled = true; label.textContent = "Connecting\u2026";
    status.textContent = "";
    %%RETRY%%
    // still here after 12 s: the connection is not back yet
    setTimeout(function () { busy = false; btn.className = "btn"; btn.disabled = false; label.textContent = "Try again"; tries++; countdown(); }, 12000);
  }
  function countdown() {
    clearInterval(timer);
    left = waits[Math.min(tries, waits.length - 1)];
    var tick = function () {
      if (left <= 0) { clearInterval(timer); go(); return; }
      status.innerHTML = (navigator.onLine === false ? "No network yet. " : "") + "Trying again in <b>" + left + " s</b>";
      left--;
    };
    tick(); timer = setInterval(tick, 1000);
  }
  btn.addEventListener("click", function () { tries = 0; go(); });
  window.addEventListener("online", function () { show("Connection is back. Opening Doravo\u2026"); setTimeout(go, 600); });
  window.addEventListener("offline", function () { status.textContent = "No network on this %%DEVICE%%."; });
  countdown();
})();
</script></body></html>
"""
SPEC = {
  "android": dict(APP="Android", FONT='system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', DEVICE="phone",
    LEAD="Doravo Core could not reach your school. Once you have signed in online, your saved timetable, results and fees still open without internet.",
    TIPS="<li>Mobile data or Wi-Fi is on, and airplane mode is off.</li><li>You still have data bundles or airtime.</li><li>Pull down or tap Try again. Doravo also reconnects by itself.</li>",
    RETRY='try { window.DoravoNative.retry(); } catch (e) { location.reload(); }',
    OUT=ROOT / "android/assets/offline.html"),
  "windows": dict(APP="Windows", FONT='"Segoe UI Variable","Segoe UI",system-ui,sans-serif', DEVICE="computer",
    LEAD="Doravo Core could not reach your school. Computers set up for offline mode by the school keep working with saved data once they have opened Doravo online.",
    TIPS="<li>The computer is connected to Wi-Fi or a network cable.</li><li>The router or modem is on and has internet.</li><li>Press F5 or click Try again. Doravo also tries again by itself.</li>",
    RETRY='var m = /[?&]url=([^&]+)/.exec(location.search), u = "https://www.doravocore.co.ke/login?source=app";\n    try { var t = m && decodeURIComponent(m[1]); if (t && /^https:\\/\\/([a-z0-9-]+\\.)*doravocore\\.co\\.ke(\\/|$)/i.test(t)) u = t; } catch (e) { /* keep the sign-in page */ }\n    setTimeout(function () { location.href = u; }, 350);',
    OUT=ROOT / "windows/app/offline.html"),
}
for k, v in SPEC.items():
    html = TPL
    for key in ("APP", "FONT", "DEVICE", "LEAD", "TIPS", "RETRY"):
        html = html.replace("%%" + key + "%%", v[key])
    if k == "android":   # the app injects its bridge into this page; keep it free of a CSP
        html = "\n".join(l for l in html.split("\n") if "Content-Security-Policy" not in l)
    assert "%%" not in html
    v["OUT"].write_text(html)
    print("wrote", v["OUT"], len(html))
