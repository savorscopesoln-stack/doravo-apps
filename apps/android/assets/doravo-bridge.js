/* Doravo Core Android app: page bridge (injected into every Doravo page).
   A plain Android WebView ignores <a download> on blob:/data: links, window.print()
   and blank windows, which the website uses to save PDFs, CSVs and to print.
   This hands them to the app (window.DoravoNative). Safe to inject more than once. */
(function () {
  if (window.__doravoBridge) return;
  var N = window.DoravoNative;
  if (!N) return;
  window.__doravoBridge = 1;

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
})();
