package ke.co.doravocore.app;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Locale;

/**
 * Doravo Core for Android: the school's Doravo site in an app window.
 * Everything (sign-in, offline copies, exams) is the website itself; this class only adds what a
 * plain WebView lacks: saving downloads, printing, the file picker with the camera, camera and
 * location permissions for check-in, the back button, edge-to-edge insets and an offline page.
 */
public class MainActivity extends Activity {

    static final String START_URL = "https://www.doravocore.co.ke/login?source=app";
    static final String SITE = "doravocore.co.ke";
    static final String OFFLINE_PAGE = "file:///android_asset/offline.html";
    static final String UA_TAG = " DoravoApp/" + BuildInfo.VERSION + " (Android)";

    private static final int REQ_FILE = 11;
    private static final int REQ_CAMERA_WEB = 21;
    private static final int REQ_CAMERA_PICK = 22;
    private static final int REQ_LOCATION = 23;
    private static final int REQ_STORAGE = 24;

    private FrameLayout root;
    private WebView web;
    private View popupBox;          // a window opened by the page (print views, letters, gate pass)
    private WebView popupWeb;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String bridgeJs = "";
    private volatile boolean trusted = false;   // the main page is a Doravo page (or the offline page)

    private ValueCallback<Uri[]> fileCallback;
    private WebChromeClient.FileChooserParams fileParams;
    private Uri cameraUri;
    private PermissionRequest pendingWebPermission;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;
    private PendingSave pendingSave;
    private OnBackInvokedCallback backCallback;

    // update 28: loading screen until the page has drawn, then a thin bar for later full page loads
    private LoaderView loader;
    private TopProgress topBar;
    private SharedPreferences prefs;
    private boolean polling = false;

    // update 30: in-app updates (see Updater)
    static volatile boolean foreground = false;
    static volatile boolean updateCancelled = false;
    private static java.lang.ref.WeakReference<MainActivity> current = new java.lang.ref.WeakReference<MainActivity>(null);
    private LinearLayout gate;
    private TextView gateBody;
    private Button gateButton;
    private boolean gateInstallStarted = false;
    /** "wait" until the Doravo page has drawn something; then the page's theme ("light" / "dark"). */
    static final String READY_JS = "(function(){try{"
        + "if(location.protocol==='file:')return document.readyState==='loading'?'wait':'light';"
        + "if(!document.body||location.href==='about:blank')return 'wait';"
        + "var th=document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';"
        + "var r=document.getElementById('root');"
        + "if(!r)return document.readyState==='complete'?th:'wait';"
        + "if(document.getElementById('dv-boot'))return 'wait';"
        + "var c=r.children,has=false;for(var i=0;i<c.length;i++){var t=c[i].tagName;if(t!=='SCRIPT'&&t!=='NOSCRIPT'&&t!=='TEMPLATE'&&t!=='STYLE')has=true;}"
        + "if(!has)return 'wait';"
        + "return (r.innerText||'').trim().length>0||r.querySelector('img,svg,canvas,video')?th:'wait';"
        + "}catch(e){return 'wait'}})()";

    // ------------------------------------------------------------------ lifecycle

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        bridgeJs = readAsset("doravo-bridge.js");

        prefs = getSharedPreferences("doravo", MODE_PRIVATE);
        boolean dark = "dark".equals(prefs.getString("theme", "light"));   // the theme the page had last time

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#8B1E2D"));
        web = makeWebView(false);
        web.setBackgroundColor(Color.parseColor(dark ? "#0F1115" : "#F8FAFC"));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        topBar = new TopProgress(this, dark);
        root.addView(topBar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP));
        loader = new LoaderView(this, dark, new Runnable() { public void run() { retryLoad(); } });
        root.addView(loader, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        applyEdgeToEdge();
        registerBack();

        if (state != null) web.restoreState(state);
        if (state == null || web.getUrl() == null) web.loadUrl(urlFrom(getIntent()));
        startReadyPoll();

        current = new java.lang.ref.WeakReference<MainActivity>(this);
        ui.postDelayed(new Runnable() { public void run() { Updater.check(MainActivity.this, true); } }, 8000);
    }

    // ------------------------------------------------------------------ in-app updates (update 30)

    @Override
    protected void onStart() {
        super.onStart();
        foreground = true;
        current = new java.lang.ref.WeakReference<MainActivity>(this);
        Updater.cancelInstall(this);
        showUpdateGate();
    }

    @Override
    protected void onStop() {
        foreground = false;
        if (!isChangingConfigurations()) Updater.scheduleInstall(this);
        super.onStop();
    }

    static void refreshUpdateGate() {
        final MainActivity a = current.get();
        if (a == null) return;
        a.ui.post(new Runnable() { public void run() { a.gateInstallStarted = false; a.showUpdateGate(); } });
    }

    /** An update downloaded earlier that did not install when the app was left: install it now, before anything else. */
    private void showUpdateGate() {
        if (!Updater.overdue(this)) {
            if (gate != null) { root.removeView(gate); gate = null; }
            gateInstallStarted = false;
            return;
        }
        if (gate == null) buildGate();
        String v = Updater.readyVersion(this);
        String which = v.isEmpty() ? "A new version of Doravo" : "Doravo " + v;
        if (!Updater.mayInstall(this)) {
            gateBody.setText(which + " is ready. Allow Doravo to install its own updates.\n\nYou only do this once. After that, updates install by themselves when you leave the app.");
            gateButton.setText("Allow updates");
            gateButton.setVisibility(View.VISIBLE);
            gateButton.setOnClickListener(new View.OnClickListener() { public void onClick(View b) {
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                } catch (ActivityNotFoundException e) { toast("Open Settings, Apps, Doravo Core, and allow Install unknown apps."); }
            }});
        } else if (updateCancelled) {
            gateBody.setText("The update was cancelled. Doravo needs " + (v.isEmpty() ? "this update" : "version " + v) + " to keep working.");
            gateButton.setText("Install update");
            gateButton.setVisibility(View.VISIBLE);
            gateButton.setOnClickListener(new View.OnClickListener() { public void onClick(View b) {
                updateCancelled = false; gateInstallStarted = false; showUpdateGate();
            }});
        } else {
            gateBody.setText("Installing " + which.replace("A new version of Doravo", "the update") + "\u2026\n\n"
                + (Updater.canInstallSilently(this) ? "Doravo closes by itself when it is done. Open it again to carry on." : "Tap Install or Update when Android asks. Then open Doravo again."));
            gateButton.setVisibility(View.GONE);
            if (!gateInstallStarted) {
                gateInstallStarted = true;
                new Thread(new Runnable() { public void run() {
                    if (!Updater.install(MainActivity.this, true)) refreshUpdateGate();
                }}).start();
            }
        }
    }

    private void buildGate() {
        gate = new LinearLayout(this);
        gate.setOrientation(LinearLayout.VERTICAL);
        gate.setGravity(Gravity.CENTER);
        gate.setPadding(dp(32), dp(32), dp(32), dp(32));
        gate.setBackgroundColor(Color.parseColor("#F8FAFC"));
        gate.setClickable(true);   // nothing behind it can be pressed
        TextView mark = new TextView(this);
        mark.setText("D");
        mark.setTextSize(30);
        mark.setTextColor(Color.WHITE);
        mark.setGravity(Gravity.CENTER);
        mark.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
        bg.setColor(Color.parseColor("#8B1E2D")); bg.setCornerRadius(dp(18));
        mark.setBackground(bg);
        gate.addView(mark, new LinearLayout.LayoutParams(dp(64), dp(64)));
        TextView title = new TextView(this);
        title.setText("Update Doravo");
        title.setTextSize(22);
        title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        title.setTextColor(Color.parseColor("#0F172A"));
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, dp(20), 0, dp(10));
        gate.addView(title);
        gateBody = new TextView(this);
        gateBody.setTextSize(15);
        gateBody.setLineSpacing(0, 1.25f);
        gateBody.setTextColor(Color.parseColor("#334155"));
        gateBody.setGravity(Gravity.CENTER);
        gate.addView(gateBody, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        gateButton = new Button(this);
        gateButton.setAllCaps(false);
        gateButton.setTextColor(Color.WHITE);
        android.graphics.drawable.GradientDrawable bb = new android.graphics.drawable.GradientDrawable();
        bb.setColor(Color.parseColor("#8B1E2D")); bb.setCornerRadius(dp(10));
        gateButton.setBackground(bb);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48));
        lp.topMargin = dp(24);
        gateButton.setPadding(dp(28), 0, dp(28), 0);
        gate.addView(gateButton, lp);
        root.addView(gate, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    // ------------------------------------------------------------------ loading screen (update 28)

    private void startReadyPoll() {
        if (polling || loader == null) return;
        polling = true;
        ui.postDelayed(readyPoll, 250);
    }

    private final Runnable readyPoll = new Runnable() {
        @Override public void run() {
            if (loader == null) { polling = false; return; }
            try {
                web.evaluateJavascript(READY_JS, new ValueCallback<String>() {
                    @Override public void onReceiveValue(String v) {
                        String r = v == null ? "" : v.replace("\"", "");
                        if (r.equals("light") || r.equals("dark")) pageReady(r);
                    }
                });
            } catch (Exception ignored) { }
            if (loader != null) ui.postDelayed(this, 250);
            else polling = false;
        }
    };

    private void pageReady(String theme) {
        if (loader == null) return;
        if (web.getUrl() != null && !web.getUrl().startsWith("file:")) prefs.edit().putString("theme", theme).apply();
        final LoaderView l = loader;
        loader = null;
        l.animate().alpha(0f).setDuration(380).withEndAction(new Runnable() { public void run() {
            l.stop();
            root.removeView(l);
        }}).start();
    }

    private void retryLoad() {
        if (loader != null) loader.restart();
        web.loadUrl(START_URL);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri data = intent.getData();
        if (data != null && isDoravo(data)) web.loadUrl(data.toString());
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        Updater.check(this, false);
        showUpdateGate();   // e.g. back from "Install unknown apps"
    }

    @Override
    protected void onPause() {
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
        }
        ui.removeCallbacks(readyPoll);
        if (loader != null) loader.stop();
        closePopup();
        web.destroy();
        super.onDestroy();
    }

    private String urlFrom(Intent intent) {
        Uri data = intent != null ? intent.getData() : null;
        return data != null && isDoravo(data) ? data.toString() : START_URL;
    }

    // ------------------------------------------------------------------ the WebView

    private WebView makeWebView(boolean popup) {
        WebView v = new WebView(this);
        WebSettings s = v.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportMultipleWindows(!popup);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);       // use the browser cache and the site's saved app files
        if (!popup) {
            s.setOffscreenPreRaster(true);              // draw the page before it scrolls into view: smoother, quicker screens
            if (Build.VERSION.SDK_INT >= 26) v.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
        }
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + UA_TAG);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(v, true);
        v.addJavascriptInterface(new Bridge(), "DoravoNative");
        v.setWebViewClient(new Client(popup));
        v.setWebChromeClient(new Chrome());
        v.setDownloadListener(new Downloads());
        return v;
    }

    private void injectBridge(WebView v) {
        if (!bridgeJs.isEmpty()) v.evaluateJavascript(bridgeJs, null);
    }

    static boolean isDoravo(Uri u) {
        if (u == null) return false;
        String scheme = u.getScheme(), host = u.getHost();
        if (scheme == null || host == null) return false;
        host = host.toLowerCase(Locale.ROOT);
        return "https".equalsIgnoreCase(scheme) && (host.equals(SITE) || host.endsWith("." + SITE));
    }

    private class Client extends WebViewClient {
        private final boolean popup;
        Client(boolean popup) { this.popup = popup; }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
            if (isDoravo(u)) return false;                          // stays in the app
            if (scheme.equals("blob") || scheme.equals("data") || scheme.equals("about")) return false;
            openOutside(u);                                          // other sites, tel:, mailto:, WhatsApp…
            if (popup && view == popupWeb && (view.getUrl() == null || "about:blank".equals(view.getUrl()))) closePopup();
            return true;
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            if (view == web) Updater.notePage(MainActivity.this, url);   // update 30: no background install during an exam
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
            if (view == web) {
                trusted = url != null && (url.startsWith(OFFLINE_PAGE) || isDoravo(Uri.parse(url)));
                if (loader != null) startReadyPoll();
                else if (url != null && !url.startsWith("file:")) topBar.start();   // a full page load after the app has opened
            }
            injectBridge(view);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            injectBridge(view);
            CookieManager.getInstance().flush();
            if (view == web) topBar.done();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (view == web && req.isForMainFrame() && !req.getUrl().toString().startsWith("file:")) {
                view.loadUrl(OFFLINE_PAGE);
            }
        }

        @Override
        public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
            // The page's process stopped (low memory). Start again instead of closing the app.
            recreate();
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int progress) {
            if (progress >= 40) injectBridge(view);
            if (view == web) {
                if (loader != null) loader.setProgress(progress);
                else topBar.progress(progress);
            }
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean dialog, boolean gesture, android.os.Message msg) {
            openPopup();
            WebView.WebViewTransport t = (WebView.WebViewTransport) msg.obj;
            t.setWebView(popupWeb);
            msg.sendToTarget();
            return true;
        }

        @Override
        public void onCloseWindow(WebView window) { closePopup(); }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            fileParams = params;
            if (wantsImages(params) && Build.VERSION.SDK_INT >= 29 && !granted(Manifest.permission.CAMERA)) {
                requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA_PICK);
            } else {
                launchChooser();
            }
            return true;
        }

        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            ui.post(new Runnable() { public void run() {
                if (!isDoravo(request.getOrigin())) { request.deny(); return; }
                boolean video = false;
                for (String r : request.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) video = true;
                if (!video) { request.deny(); return; }
                if (granted(Manifest.permission.CAMERA)) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    pendingWebPermission = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA_WEB);
                }
            }});
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            if (!isDoravo(Uri.parse(origin))) { callback.invoke(origin, false, false); return; }
            if (granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                callback.invoke(origin, true, false);
                return;
            }
            geoOrigin = origin;
            geoCallback = callback;
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
        }
    }

    // ------------------------------------------------------------------ windows opened by the page

    private void openPopup() {
        closePopup();
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(Color.WHITE);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(Color.parseColor("#8B1E2D"));
        int pad = dp(8);
        bar.setPadding(pad, pad, pad, pad);

        Button close = barButton("Close");
        close.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { closePopup(); } });
        TextView title = new TextView(this);
        title.setText("Doravo Core");
        title.setTextColor(Color.WHITE);
        title.setTextSize(16);
        title.setPadding(dp(12), 0, dp(12), 0);
        Button print = barButton("Print / Save PDF");
        print.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { printView(popupWeb); } });

        bar.addView(close);
        bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        bar.addView(print);

        popupWeb = makeWebView(true);
        box.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        box.addView(popupWeb, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        popupBox = box;
        root.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.requestApplyInsets();
    }

    private Button barButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextColor(Color.parseColor("#8B1E2D"));
        b.setBackgroundColor(Color.WHITE);
        b.setPadding(dp(14), 0, dp(14), 0);
        return b;
    }

    private void closePopup() {
        if (popupBox != null) root.removeView(popupBox);
        if (popupWeb != null) popupWeb.destroy();
        popupBox = null;
        popupWeb = null;
    }

    // ------------------------------------------------------------------ printing

    private void printView(final WebView v) {
        if (v == null) return;
        ui.postDelayed(new Runnable() { public void run() {
            try {
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                String job = "Doravo Core document";
                pm.print(job, v.createPrintDocumentAdapter(job), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            } catch (Exception e) {
                toast("Printing is not available on this phone.");
            }
        }}, 350);
    }

    // ------------------------------------------------------------------ the bridge used by the page

    private class Bridge {
        @JavascriptInterface
        public void saveFile(String base64, String name, String mime, boolean open) {
            if (!trusted) return;
            final PendingSave p = new PendingSave(base64, name, mime, open);
            ui.post(new Runnable() { public void run() { save(p); } });
        }

        @JavascriptInterface
        public void print() {
            if (!trusted) return;
            ui.post(new Runnable() { public void run() { printView(popupWeb != null ? popupWeb : web); } });
        }

        @JavascriptInterface
        public void printWindow() {
            if (!trusted) return;
            ui.post(new Runnable() { public void run() { printView(popupWeb != null ? popupWeb : web); } });
        }

        @JavascriptInterface
        public void toast(final String text) {
            ui.post(new Runnable() { public void run() { MainActivity.this.toast(text); } });
        }

        @JavascriptInterface
        public void retry() {
            ui.post(new Runnable() { public void run() { topBar.start(); web.loadUrl(START_URL); } });
        }

        @JavascriptInterface
        public String version() { return BuildInfo.VERSION; }
    }

    // ------------------------------------------------------------------ saving files

    static final class PendingSave {
        final String base64, name, mime; final boolean open;
        PendingSave(String b, String n, String m, boolean o) { base64 = b; name = n; mime = m; open = o; }
    }

    private void save(PendingSave p) {
        if (Build.VERSION.SDK_INT < 29 && !granted(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
            // Android 7 to 9 keep the file in the app's own folder if storage is refused.
            pendingSave = p;
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
            return;
        }
        writeAndOpen(p);
    }

    private void writeAndOpen(final PendingSave p) {
        final String mime = p.mime == null || p.mime.isEmpty() ? guessMime(p.name) : p.mime.split(";")[0].trim();
        final String name = FileNames.clean(p.name, mime);
        new Thread(new Runnable() { public void run() {
            Uri uri = null;
            String where = "Downloads";
            try {
                byte[] bytes = Base64.decode(p.base64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Doravo");
                    cv.put(MediaStore.Downloads.IS_PENDING, 1);
                    uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) throw new IllegalStateException("no uri");
                    OutputStream out = getContentResolver().openOutputStream(uri);
                    out.write(bytes);
                    out.close();
                    cv.clear();
                    cv.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(uri, cv, null, null);
                    where = "Downloads/Doravo";
                } else {
                    File dir;
                    if (granted(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
                        dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Doravo");
                        where = "Downloads/Doravo";
                    } else {
                        dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Doravo");
                        where = "the app's Downloads folder";
                    }
                    if (!dir.exists()) dir.mkdirs();
                    File f;
                    FileOutputStream out;
                    synchronized (FileNames.class) { // pick the name and create the file in one step: two quick saves never share a file
                        f = FileNames.unique(dir, name);
                        out = new FileOutputStream(f);
                    }
                    out.write(bytes);
                    out.close();
                    uri = SavedFilesProvider.uriFor(MainActivity.this, f);
                }
            } catch (Exception e) {
                ui.post(new Runnable() { public void run() { toast("The file could not be saved. Please try again."); } });
                return;
            }
            final Uri saved = uri;
            final String folder = where;
            ui.post(new Runnable() { public void run() {
                toast("Saved to " + folder + ": " + name);
                if (p.open) openFile(saved, mime);
            }});
        }}).start();
    }

    private void openFile(Uri uri, String mime) {
        Intent view = new Intent(Intent.ACTION_VIEW);
        view.setDataAndType(uri, mime);
        view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(view);
        } catch (ActivityNotFoundException e) {
            // No app for this file type: it stays in Downloads.
        }
    }

    static String guessMime(String name) {
        String n = name == null ? "" : name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".pdf")) return "application/pdf";
        if (n.endsWith(".csv")) return "text/csv";
        if (n.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if (n.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".zip")) return "application/zip";
        return "application/octet-stream";
    }

    /** Ordinary file links (not made in the page): handed to Android's download manager. */
    private class Downloads implements DownloadListener {
        @Override
        public void onDownloadStart(String url, String userAgent, String disposition, String mime, long length) {
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                web.evaluateJavascript("(function(){var a=document.createElement('a');a.href=" + jsString(url) + ";a.download='';a.click();})()", null);
                return;
            }
            if (!url.startsWith("https://") && !url.startsWith("http://")) return;
            try {
                String name = FileNames.clean(URLUtil.guessFileName(url, disposition, mime), mime);
                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                String cookies = CookieManager.getInstance().getCookie(url);
                if (cookies != null) r.addRequestHeader("Cookie", cookies);
                r.addRequestHeader("User-Agent", userAgent);
                r.setMimeType(mime);
                r.setTitle(name);
                r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "Doravo/" + name);
                ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
                toast("Downloading " + name + "…");
            } catch (Exception e) {
                openOutside(Uri.parse(url));
            }
        }
    }

    static String jsString(String s) {
        return "'" + s.replace("\\", "\\\\").replace("'", "\\'").replace("\n", "") + "'";
    }

    // ------------------------------------------------------------------ file picker and camera

    private static boolean wantsImages(WebChromeClient.FileChooserParams p) {
        if (p == null) return false;
        String[] types = p.getAcceptTypes();
        if (types == null || types.length == 0) return true;
        for (String t : types) {
            if (t == null || t.trim().isEmpty()) return true;
            for (String one : t.split(",")) {
                String x = one.trim().toLowerCase(Locale.ROOT);
                if (x.startsWith("image/") || x.equals(".jpg") || x.equals(".jpeg") || x.equals(".png")) return true;
            }
        }
        return false;
    }

    private void launchChooser() {
        Intent pick;
        try {
            pick = fileParams.createIntent();
        } catch (Exception e) {
            pick = new Intent(Intent.ACTION_GET_CONTENT).setType("*/*");
        }
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        if (fileParams.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
            pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        ArrayList<Intent> extra = new ArrayList<Intent>();
        cameraUri = null;
        if (wantsImages(fileParams) && Build.VERSION.SDK_INT >= 29 && granted(Manifest.permission.CAMERA)) {
            try {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.Images.Media.DISPLAY_NAME, "doravo-photo-" + System.currentTimeMillis() + ".jpg");
                cv.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                cv.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Doravo");
                cameraUri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                if (cameraUri != null) {
                    Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    cam.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                    cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    if (cam.resolveActivity(getPackageManager()) != null) extra.add(cam);
                }
            } catch (Exception ignored) {
                cameraUri = null;
            }
        }
        Intent chooser = Intent.createChooser(pick, "Choose a file");
        if (!extra.isEmpty()) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, extra.toArray(new Intent[0]));
        try {
            startActivityForResult(chooser, REQ_FILE);
        } catch (ActivityNotFoundException e) {
            finishChooser(null);
            toast("No app on this phone can pick files.");
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != REQ_FILE) { super.onActivityResult(request, result, data); return; }
        Uri[] picked = null;
        if (result == RESULT_OK) {
            if (data != null && data.getClipData() != null) {
                int n = data.getClipData().getItemCount();
                picked = new Uri[n];
                for (int i = 0; i < n; i++) picked[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data != null && data.getData() != null) {
                picked = new Uri[]{data.getData()};
            } else if (cameraUri != null && hasContent(cameraUri)) {
                picked = new Uri[]{cameraUri};
            }
        }
        if ((picked == null || picked.length == 0 || picked[0] != cameraUri) && cameraUri != null && !hasContent(cameraUri)) {
            try { getContentResolver().delete(cameraUri, null, null); } catch (Exception ignored) { }
        }
        finishChooser(picked);
    }

    private boolean hasContent(Uri uri) {
        try {
            InputStream in = getContentResolver().openInputStream(uri);
            if (in == null) return false;
            boolean any = in.read() != -1;
            in.close();
            return any;
        } catch (Exception e) {
            return false;
        }
    }

    private void finishChooser(Uri[] picked) {
        if (fileCallback != null) fileCallback.onReceiveValue(picked);
        fileCallback = null;
        fileParams = null;
        cameraUri = null;
    }

    // ------------------------------------------------------------------ Android permissions

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        for (int r : results) if (r == PackageManager.PERMISSION_GRANTED) ok = true;
        switch (request) {
            case REQ_CAMERA_WEB:
                if (pendingWebPermission != null) {
                    if (ok) pendingWebPermission.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                    else { pendingWebPermission.deny(); toast("Allow the camera in Settings › Apps › Doravo Core to scan or take photos."); }
                }
                pendingWebPermission = null;
                break;
            case REQ_CAMERA_PICK:
                if (fileCallback != null) launchChooser();
                break;
            case REQ_LOCATION:
                if (geoCallback != null) geoCallback.invoke(geoOrigin, ok, false);
                geoCallback = null;
                geoOrigin = null;
                break;
            case REQ_STORAGE:
                if (pendingSave != null) writeAndOpen(pendingSave);
                pendingSave = null;
                break;
            default:
                super.onRequestPermissionsResult(request, permissions, results);
        }
    }

    // ------------------------------------------------------------------ back button

    private void registerBack() {
        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = new OnBackInvokedCallback() {
                @Override public void onBackInvoked() { goBack(); }
            };
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { goBack(); }   // Android 12 and older

    private void goBack() {
        if (popupBox != null) { closePopup(); return; }
        if (web.canGoBack()) { web.goBack(); return; }
        moveTaskToBack(true);   // keep the app (and its sign-in) ready instead of closing it
    }

    // ------------------------------------------------------------------ edge-to-edge (Android 15+)

    private void applyEdgeToEdge() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) c.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        }
        if (Build.VERSION.SDK_INT < 35) return;   // older Android keeps the page between the bars
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                android.graphics.Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets ime = in.getInsets(WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                return WindowInsets.CONSUMED;
            }
        });
    }

    // ------------------------------------------------------------------ helpers

    private void openOutside(Uri u) {
        try {
            Intent i;
            if ("intent".equalsIgnoreCase(u.getScheme())) {
                i = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME);
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null);
                i.setSelector(null);
            } else {
                i = new Intent(Intent.ACTION_VIEW, u);
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            toast("No app on this phone can open that link.");
        }
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private String readAsset(String name) {
        try {
            InputStream in = getAssets().open(name);
            byte[] buf = new byte[in.available()];
            int off = 0, n;
            while (off < buf.length && (n = in.read(buf, off, buf.length - off)) > 0) off += n;
            in.close();
            return new String(buf, 0, off, "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }
}
