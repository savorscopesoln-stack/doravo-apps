/* Doravo Core Android app: page bridge (injected into every Doravo page).
   A plain Android WebView ignores <a download> on blob:/data: links, window.print()
   and blank windows, which the website uses to save PDFs, CSVs and to print.
   This hands them to the app (window.DoravoNative). Safe to inject more than once. */
(function () {
  if (window.__doravoBridge) return;
  var N = window.DoravoNative;
  if (!N) return;
  window.__doravoBridge = 1;
  if (N.saveSchoolServer) {
    var schoolWait = {};
    window.__doravoSchoolServerResult = function (id, ok, message) { var p = schoolWait[id]; if (!p) return; clearTimeout(p.timer); delete schoolWait[id]; if (ok) p.resolve({ saved: true, message: message }); else p.reject(new Error(message || 'Could not save the school server.')); };
    window.DoravoSchoolServer = { saveSchoolServer: function (envelope, name) { return new Promise(function (resolve, reject) { var id = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 10); var timer = setTimeout(function () { if (!schoolWait[id]) return; delete schoolWait[id]; reject(new Error('Saving timed out. Check Downloads/Doravo and try again.')); }, 120000); schoolWait[id] = { resolve: resolve, reject: reject, timer: timer }; try { N.saveSchoolServer(envelope, name, id); } catch (e) { clearTimeout(timer); delete schoolWait[id]; reject(e); } }); } };
  }

  var blobs = {};
  var create = URL.createObjectURL, revoke = URL.revokeObjectURL;
  URL.createObjectURL = function (obj) {
    var url = create.call(URL, obj);
    try { if (obj instanceof Blob) blobs[url] = obj; } catch (e) { /* ignore */ }
    return url;
  };
  URL.revokeObjectURL = function (url) {
    setTimeout(function () { delete blobs[url]; }, 120000); // keep it while it is being saved
    return revoke.call(URL, url);
  };

  function send(blob, name, open) {
    var r = new FileReader();
    r.onload = function () {
      var s = String(r.result || ""), i = s.indexOf(",");
      N.saveFile(i >= 0 ? s.slice(i + 1) : "", String(name || ""), String(blob.type || ""), !!open);
    };
    r.onerror = function () { N.toast("The file could not be saved. Please try again."); };
    r.readAsDataURL(blob);
  }
  function grab(url, name, open) {
    if (blobs[url]) { send(blobs[url], name, open); return; }
    fetch(url).then(function (res) { return res.blob(); })
      .then(function (b) { send(b, name, open); })
      .catch(function () { N.toast("The file could not be saved. Please try again."); });
  }
  function isLocalFile(href) { return /^(blob:|data:)/i.test(String(href || "")); }
  function handle(a) {
    var href = a && a.href;
    if (!isLocalFile(href)) return false;
    grab(href, a.getAttribute("download") || "", true);
    return true;
  }

  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (handle(this)) return;
    return click.apply(this, arguments);
  };
  // FileSaver / jsPDF doc.save(): a click event dispatched on a link that is not in the page.
  var dispatch = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = function (ev) {
    if (ev && ev.type === "click" && this instanceof HTMLAnchorElement && handle(this)) return false;
    return dispatch.apply(this, arguments);
  };
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (a && handle(a)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  var stub = { closed: false, focus: function () {}, close: function () {}, blur: function () {}, print: function () {}, location: {}, document: { write: function () {}, close: function () {} } };
  var open = window.open;
  window.open = function (url) {
    var u = url ? String(url) : "";
    if (isLocalFile(u)) { grab(u, "", true); return stub; }
    var w = open.apply(window, arguments);
    if (w && (!u || u === "about:blank")) {
      // A blank window filled with document.write() and then printed (gate pass, letters, lists).
      try { w.print = function () { N.printWindow(); }; } catch (e) { /* ignore */ }
    }
    return w;
  };
  window.print = function () { N.print(); };

  /* ---- 1.3.0: native polish ---------------------------------------------------------------- */

  // Pull-to-refresh: on each touch, tell the app whether a pull may start here. Not when the page or
  // anything under the finger is scrolled, a dialog is open, or something typed on this page would be lost.
  var dirtyAt = null;
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) dirtyAt = location.href;
  }, true);
  // 1.4.0 (lag): the cheap checks first; the dialog search (which makes the browser measure the page) only when
  // everything else allows a pull.
  function pullable(target) {
    if ((window.scrollY || document.documentElement.scrollTop || 0) > 0) return false;
    if (dirtyAt && dirtyAt === location.href) return false;
    for (var el = target, depth = 0; el && el.nodeType === 1 && el !== document.documentElement && depth < 40; el = el.parentElement, depth++) {
      if (el.scrollTop > 0) return false;
      if (el.hasAttribute && el.hasAttribute("data-no-pull")) return false;
      var tag = el.tagName;
      if (tag === "CANVAS" || tag === "VIDEO" || tag === "IFRAME" || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return false;
    }
    var dlg = document.querySelectorAll("[aria-modal='true'],dialog[open],[role='dialog'],[role='alertdialog']");
    for (var i = 0; i < dlg.length; i++) if (dlg[i].getClientRects().length) return false;   // a dialog on screen
    return true;
  }
  if (N.pullable) {
    document.addEventListener("touchstart", function (e) {
      var ok = false;
      try { ok = e.touches.length === 1 && pullable(e.target); } catch (err) { ok = false; }
      N.pullable(ok);   // every touch: the app forgets the answer when a finger goes down
    }, { capture: true, passive: true });
  }

  // Status and navigation bars follow the page's colour (meta theme-color) and light/dark theme.
  if (N.chrome && location.protocol !== "file:") {
    var lastChrome = "";
    var reportChrome = function () {
      var m = document.querySelector("meta[name='theme-color']");
      var th = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      var c = (m && m.getAttribute("content")) || "";
      var k = c + "|" + th;
      if (k !== lastChrome) { lastChrome = k; N.chrome(c, th); }
    };
    var watchChrome = function () {
      try {
        // 1.4.0 (lag): no longer every change inside <head> (styles and scripts come and go on each screen);
        // only the theme attribute, tags added to / removed from <head>, and the theme-color tag itself.
        var mo = new MutationObserver(reportChrome);
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
        var metaSeen = null;
        var watchMeta = function () {
          var m = document.querySelector("meta[name='theme-color']");
          if (m && m !== metaSeen) { metaSeen = m; mo.observe(m, { attributes: true, attributeFilter: ["content"] }); }
        };
        if (document.head) new MutationObserver(function () { watchMeta(); reportChrome(); }).observe(document.head, { childList: true });
        watchMeta();
      } catch (err) { /* old WebView */ }
      reportChrome();
    };
    if (document.head) watchChrome();
    else document.addEventListener("DOMContentLoaded", watchChrome);
    window.addEventListener("load", reportChrome);
  }

  // navigator.vibrate() (for example the QR scanner's buzz) becomes a haptic tick: a WebView cannot vibrate.
  if (N.haptic && window.navigator) {
    try {
      navigator.vibrate = function (p) {
        var ms = Array.isArray(p) ? p.reduce(function (a, b) { return a + (+b || 0); }, 0) : +p || 0;
        if (ms > 0) N.haptic(ms >= 40 ? "confirm" : "tick");
        return true;
      };
    } catch (err) { /* read-only */ }
  }
})();
