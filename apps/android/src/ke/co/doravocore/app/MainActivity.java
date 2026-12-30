package ke.co.doravocore.app;

import android.Manifest;
import android.animation.ArgbEvaluator;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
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
import android.widget.ImageView;
import android.window.BackEvent;
import android.window.OnBackAnimationCallback;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Locale;

/**
 * Doravo Core for Android: the school's Doravo site in an app window.
 * Everything (sign-in, offline copies, exams) is the website itself; this class only adds what a
 * plain WebView lacks: saving downloads, printing, the file picker with the camera, camera and
 * location permissions for check-in, the back button, edge-to-edge insets and an offline page.
 *
 * 1.3.0 (native polish): pull down to reload, bottom messages with actions instead of toasts, haptic
 * feedback, status and navigation bars that follow the page's colour and light/dark theme, a sliding
 * window for print views with predictive Back, a long-press menu for links, full-screen video,
 * "offline" and "back online" notices with automatic reconnect, and an animated update screen.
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
    private static final int REQ_NOTIFY = 25;

    private Shell root;
    private WebView web;
    // Exam kiosk (1.8.0): the school's exam mode, remembered by the app itself.
    private boolean examKioskOn;        // desired state (persisted): screen-pinned + immersive while true
    private boolean examKioskPinned;    // lock-task is (or was, before an escape) engaged
    private boolean examScreenKept;     // we set FLAG_KEEP_SCREEN_ON for the exam
    private final Runnable examWatchdog = new Runnable() { public void run() { examWatchdogTick(); } };
    private PullRefresh pull;
    private Snack snack;
    private Sheet sheet;
    private boolean dark;
    private Ui.Palette pal;
    private int pageColor;                  // the page's <meta name="theme-color">
    private boolean pageColorFromPage = false;
    private int barTop, barBottom;
    private ValueAnimator barAnim;
    private volatile boolean pageIsFile = false;   // the offline page is showing
    private String failedUrl;               // the address that could not be opened (Try again opens it)
    private TopProgress popupBar;
    private TextView popupTitle;
    private View customView;                // full-screen video
    private WebChromeClient.CustomViewCallback customCallback;
    private ConnectivityManager.NetworkCallback netCallback;
    private boolean wentOffline = false;
    private boolean backRegistered = false;
    private View popupBox;          // a window opened by the page (print views, letters, gate pass)
    private WebView popupWeb;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String bridgeJs = "";
    private volatile boolean trusted = false;   // the main page is a Doravo page (or the offline page)
    // 1.4.0 (lag): the bridge is put on each page ONCE (it used to be re-sent on every progress step)
    private final java.util.WeakHashMap<WebView, Boolean> bridged = new java.util.WeakHashMap<WebView, Boolean>();
    private long cookiesFlushedAt = 0;
    private boolean clearHistoryAfterLoad = false;   // 1.4.0: signed out, the sign-in page becomes page one

    private ValueCallback<Uri[]> fileCallback;
    private WebChromeClient.FileChooserParams fileParams;
    private Uri cameraUri;
    private PermissionRequest pendingWebPermission;

    /** Grants a page's camera / microphone request with whatever the phone allows now (1.5.0). */
    private boolean grantWeb(PermissionRequest request) {
        java.util.ArrayList<String> give = new java.util.ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && granted(Manifest.permission.CAMERA)) give.add(r);
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && granted(Manifest.permission.RECORD_AUDIO)) give.add(r);
        }
        if (give.isEmpty()) { request.deny(); return false; }
        request.grant(give.toArray(new String[0]));
        return true;
    }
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
    private FrameLayout gate;
    private TextView gateTitle;
    private TextView gateBody;
    private TextView gateChip;
    private Button gateButton;
    private Spinner gateSpinner;
    private ValueAnimator gateBreath;
    private boolean gateInstallStarted = false;

    // 1.6.0: app lock and one-scan sign-in (BioKey). While signed in, Doravo opens with a fingerprint or face scan
    // (the phone's PIN as the backup), and again after it was left for LOCK_AFTER_MS.
    private static final int REQ_CONFIRM = 31;
    static final long LOCK_AFTER_MS = 3 * 60 * 1000L;
    private FrameLayout lock;
    private TextView lockBody;
    private Button lockButton;
    private boolean prompting = false;      // a fingerprint / face / PIN check is on screen
    private boolean lockAutoTried = false;  // the check starts by itself once each time the lock shows
    private long hiddenAt = 0L;             // when the app was left (elapsedRealtime)
    private AuthDone pendingAuth;           // the screen-lock check (older Android) answers in onActivityResult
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
        + "if(!((r.innerText||'').trim().length>0||r.querySelector('img,svg,canvas,video')))return 'wait';"
        // 1.4.0: and the page's data has arrived (the site says so); never more than 15 s after it first drew
        + "if(typeof window.__doravoSettled==='function'){if(!window.__dvSeenAt)window.__dvSeenAt=Date.now();"
        + "if(!window.__doravoSettled()&&Date.now()-window.__dvSeenAt<15000)return 'wait';}"
        + "return th;"
        + "}catch(e){return 'wait'}})()";

    // ------------------------------------------------------------------ lifecycle

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        bridgeJs = readAsset("doravo-bridge.js");

        prefs = getSharedPreferences("doravo", MODE_PRIVATE);
        examKioskOn = prefs.getBoolean("exam_kiosk", false);   // 1.8.0: the app remembers exam mode itself
        dark = "dark".equals(prefs.getString("theme", "light"));   // the theme the page had last time
        pal = Ui.palette(dark);
        pageColor = defaultPageColor(dark);

        root = new Shell(this);
        root.setBackgroundColor(pal.bg);
        web = makeWebView(false);
        web.setBackgroundColor(pal.bg);
        web.setOnLongClickListener(new View.OnLongClickListener() { public boolean onLongClick(View v) { return linkMenu(); } });
        pull = new PullRefresh(this, dark, new PullRefresh.Host() {
            @Override public boolean canPull() {
                return loader == null && gate == null && lock == null && popupBox == null && customView == null && !sheet.isShowing()
                    && web.getScrollY() == 0 && !Updater.busyUrl(web.getUrl());
            }
            @Override public void onRefresh() { refreshPage(); }
        });
        pull.setContent(web);
        root.addView(pull, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        snack = new Snack(root, dark);
        sheet = new Sheet(root, new Runnable() { public void run() { updateBack(); } });
        topBar = new TopProgress(this, dark);
        root.addView(topBar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP));
        loader = new LoaderView(this, dark, new Runnable() { public void run() { retryLoad(); } });
        root.addView(loader, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        if (lockWanted()) showLock();   // 1.6.0: signed in: the fingerprint / face scan first
        applyEdgeToEdge();
        refreshBars(false);
        updateBack();
        watchNetwork();

        if (state != null) web.restoreState(state);
        if (state == null || web.getUrl() == null) web.loadUrl(urlFrom(getIntent()));
        startReadyPoll();

        current = new java.lang.ref.WeakReference<MainActivity>(this);
        ui.postDelayed(new Runnable() { public void run() { Updater.check(MainActivity.this, true); } }, 8000);
        wakeServer();
    }

    // ------------------------------------------------------------------ in-app updates (update 30)

    @Override
    protected void onStart() {
        super.onStart();
        foreground = true;
        current = new java.lang.ref.WeakReference<MainActivity>(this);
        Updater.cancelInstall(this);
        showUpdateGate();
        // 1.6.0: back after a few minutes away: the scan again
        if (lock == null && !prompting && hiddenAt > 0 && SystemClock.elapsedRealtime() - hiddenAt > LOCK_AFTER_MS && lockWanted()) showLock();
        hiddenAt = 0L;
        if (Notifier.active(this)) Notifier.pollSoon(this);   // 1.4.0: new school notifications as soon as the app is opened
    }

    @Override
    protected void onStop() {
        foreground = false;
        if (!prompting && !isChangingConfigurations()) hiddenAt = SystemClock.elapsedRealtime();   // 1.6.0
        CookieManager.getInstance().flush();   // 1.4.0: the sign-in is saved when the app is left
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
            if (gate != null) {
                final View g = gate;
                gate = null;
                if (gateBreath != null) { gateBreath.cancel(); gateBreath = null; }
                g.animate().alpha(0f).setDuration(220).withEndAction(new Runnable() { public void run() { root.removeView(g); } }).start();
                refreshBars(true);
            }
            gateInstallStarted = false;
            return;
        }
        if (gate == null) buildGate();
        String v = Updater.readyVersion(this);
        String which = v.isEmpty() ? "A new version of Doravo" : "Doravo " + v;
        gateChip.setText(v.isEmpty() ? "New version" : "Version " + BuildInfo.VERSION + "  \u2192  " + v);
        if (!Updater.mayInstall(this)) {
            gateTitle.setText("Allow Doravo to update");
            gateBody.setText(which + " is ready. Allow Doravo to install its own updates.\n\nYou only do this once. After that, updates install by themselves when you leave the app.");
            gateButton.setText("Allow updates");
            gateButton.setVisibility(View.VISIBLE);
            gateSpinner.setVisibility(View.INVISIBLE);
            gateButton.setOnClickListener(new View.OnClickListener() { public void onClick(View b) {
                Ui.haptic(b, Ui.TICK);
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                } catch (ActivityNotFoundException e) { toast("Open Settings, Apps, Doravo Core, and allow Install unknown apps."); }
            }});
        } else if (updateCancelled) {
            gateTitle.setText("Update needed");
            gateBody.setText("The update was cancelled. Doravo needs " + (v.isEmpty() ? "this update" : "version " + v) + " to keep working.");
            gateButton.setText("Install update");
            gateButton.setVisibility(View.VISIBLE);
            gateSpinner.setVisibility(View.INVISIBLE);
            gateButton.setOnClickListener(new View.OnClickListener() { public void onClick(View b) {
                Ui.haptic(b, Ui.TICK);
                updateCancelled = false; gateInstallStarted = false; showUpdateGate();
            }});
        } else {
            gateTitle.setText("Updating Doravo");
            gateBody.setText("Installing " + which.replace("A new version of Doravo", "the update") + "\u2026\n\n"
                + (Updater.canInstallSilently(this) ? "Doravo closes by itself when it is done. Open it again to carry on." : "Tap Install or Update when Android asks. Then open Doravo again."));
            gateButton.setVisibility(View.GONE);
            gateSpinner.setVisibility(View.VISIBLE);
            gateSpinner.spin();
            if (!gateInstallStarted) {
                gateInstallStarted = true;
                new Thread(new Runnable() { public void run() {
                    if (!Updater.install(MainActivity.this, true)) refreshUpdateGate();
                }}).start();
            }
        }
    }

    /** The update screen: the Doravo mark in a spinning ring, what is happening, and one button when needed. */
    private void buildGate() {
        Ui.Palette p = pal;
        gate = new FrameLayout(this);
        gate.setBackgroundColor(p.bg);
        gate.setClickable(true);   // nothing behind it can be pressed
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(32), dp(32), dp(32), dp(32));

        FrameLayout stage = new FrameLayout(this);
        View halo = new View(this);
        android.graphics.drawable.GradientDrawable h = new android.graphics.drawable.GradientDrawable();
        h.setShape(android.graphics.drawable.GradientDrawable.OVAL);
        h.setColor(p.accentSoft);
        halo.setBackground(h);
        stage.addView(halo, new FrameLayout.LayoutParams(dp(88), dp(88), Gravity.CENTER));
        gateSpinner = new Spinner(this, p.accent);
        gateSpinner.setTrack(p.line);
        stage.addView(gateSpinner, new FrameLayout.LayoutParams(dp(112), dp(112), Gravity.CENTER));
        ImageView mark = new ImageView(this);
        try { mark.setImageResource(R.mipmap.ic_launcher_foreground); } catch (Exception ignored) { }
        mark.setColorFilter(p.accent);
        stage.addView(mark, new FrameLayout.LayoutParams(dp(96), dp(96), Gravity.CENTER));
        col.addView(stage, new LinearLayout.LayoutParams(dp(112), dp(112)));
        // the mark breathes gently
        if (gateBreath != null) gateBreath.cancel();
        ValueAnimator breathe = gateBreath = ValueAnimator.ofFloat(0.94f, 1.04f);
        breathe.setDuration(1200);
        breathe.setRepeatMode(ValueAnimator.REVERSE);
        breathe.setRepeatCount(ValueAnimator.INFINITE);
        final View m = mark, hv = halo;
        breathe.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() { public void onAnimationUpdate(ValueAnimator a) {
            float f = (Float) a.getAnimatedValue();
            m.setScaleX(f); m.setScaleY(f); hv.setScaleX(2f - f); hv.setScaleY(2f - f);
        }});
        breathe.start();

        gateChip = new TextView(this);
        gateChip.setTextColor(p.accent);
        gateChip.setTextSize(12.5f);
        gateChip.setTypeface(android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.BOLD));
        gateChip.setPadding(dp(12), dp(5), dp(12), dp(5));
        gateChip.setBackground(Ui.rounded(p.accentSoft, dp(99)));
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clp.topMargin = dp(22);
        col.addView(gateChip, clp);

        gateTitle = new TextView(this);
        gateTitle.setTextSize(23);
        gateTitle.setTypeface(android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD));
        gateTitle.setTextColor(p.text);
        gateTitle.setGravity(Gravity.CENTER);
        gateTitle.setPadding(0, dp(14), 0, dp(8));
        col.addView(gateTitle);
        gateBody = new TextView(this);
        gateBody.setTextSize(15);
        gateBody.setLineSpacing(0, 1.3f);
        gateBody.setTextColor(p.muted);
        gateBody.setGravity(Gravity.CENTER);
        gateBody.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        col.addView(gateBody, new LinearLayout.LayoutParams(Math.min(dp(380), getResources().getDisplayMetrics().widthPixels - dp(64)), ViewGroup.LayoutParams.WRAP_CONTENT));
        gateButton = new Button(this);
        Ui.styleButton(gateButton, p, true);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(26);
        col.addView(gateButton, lp);
        gate.addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        root.addView(gate, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        gate.setAlpha(0f);
        gate.animate().alpha(1f).setDuration(260).start();
        col.setTranslationY(dp(28));
        col.animate().translationY(0f).setDuration(420).setInterpolator(Ui.ENTER).start();
        refreshBars(true);
    }

    // ------------------------------------------------------------------ loading screen (update 28)

    private void startReadyPoll() {
        if (polling || loader == null) return;
        polling = true;
        ui.postDelayed(readyPoll, 350);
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
            if (loader != null) ui.postDelayed(this, 350);   // 1.4.0: was 250 ms
            else polling = false;
        }
    };

    private void pageReady(String theme) {
        if (loader == null) return;
        final LoaderView l = loader;
        loader = null;
        // 1.3.0: the loading screen opens out (fades and grows a little) to show the page
        l.animate().alpha(0f).scaleX(1.05f).scaleY(1.05f).setDuration(420).setInterpolator(Ui.MOVE).withEndAction(new Runnable() { public void run() {
            l.stop();
            root.removeView(l);
        }}).start();
        if (web.getUrl() != null && !web.getUrl().startsWith("file:")) applyTheme("dark".equals(theme), true);
        else refreshBars(true);
        updateBack();
    }

    private void retryLoad() {
        if (loader != null) loader.restart();
        web.loadUrl(START_URL);
    }

    /** Try again (offline page, network back): the address that failed, or the sign-in page. */
    private void reconnect() {
        String u = failedUrl != null ? failedUrl : START_URL;
        if (loader == null && !pull.isRefreshing()) topBar.start();
        web.loadUrl(u);
    }

    /** Pull-to-refresh let go past the line. */
    private void refreshPage() {
        if (pageIsFile) reconnect();
        else web.reload();
        ui.removeCallbacks(stopRefresh);
        ui.postDelayed(stopRefresh, 20000);   // never spin for ever
    }

    private final Runnable stopRefresh = new Runnable() { public void run() { pull.setRefreshing(false); } };

    // ------------------------------------------------------------------ theme and system bars (1.3.0)

    static int defaultPageColor(boolean dark) { return Color.parseColor(dark ? "#0F1115" : "#8B1E2D"); }

    /** The page is light or dark: the app's own screens, messages and bars follow it. */
    private void applyTheme(boolean d, boolean animate) {
        prefs.edit().putString("theme", d ? "dark" : "light").apply();
        if (!pageColorFromPage) pageColor = defaultPageColor(d);
        if (d != dark) {
            dark = d;
            pal = Ui.palette(d);
            topBar.setDark(d);
            pull.setDark(d);
            snack.setDark(d);
            web.setBackgroundColor(pal.bg);
            root.setBackgroundColor(pal.bg);
        }
        refreshBars(animate);
    }

    /** Status bar and navigation bar colours for what is on screen now. */
    private void refreshBars(boolean animate) {
        int t, b;
        if (customView != null) { t = Color.BLACK; b = Color.BLACK; }
        else if (loader != null || gate != null || pageIsFile) { t = pal.bg; b = pal.bg; }
        else if (popupBox != null) { t = pal.surface; b = Color.WHITE; }
        else { t = pageColor; b = dark ? pal.bg : Color.WHITE; }
        setBars(t, b, animate);
    }

    private void setBars(final int top, final int bottom, boolean animate) {
        if (barAnim != null) barAnim.cancel();
        applyBarIcons(top, bottom);
        final int fromT = barTop, fromB = barBottom;
        if (!animate || (fromT == top && fromB == bottom)) { paintBars(top, bottom); return; }
        final ArgbEvaluator mix = new ArgbEvaluator();
        barAnim = ValueAnimator.ofFloat(0f, 1f);
        barAnim.setDuration(320);
        barAnim.setInterpolator(Ui.MOVE);
        barAnim.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() { public void onAnimationUpdate(ValueAnimator a) {
            float f = (Float) a.getAnimatedValue();
            paintBars((Integer) mix.evaluate(f, fromT, top), (Integer) mix.evaluate(f, fromB, bottom));
        }});
        barAnim.start();
    }

    @SuppressWarnings("deprecation")
    private void paintBars(int top, int bottom) {
        barTop = top;
        barBottom = bottom;
        if (Build.VERSION.SDK_INT >= 35) { root.setBars(top, bottom); return; }   // edge-to-edge: the app paints behind the bars
        getWindow().setStatusBarColor(top);
        getWindow().setNavigationBarColor(bottom);
    }

    @SuppressWarnings("deprecation")
    private void applyBarIcons(int top, int bottom) {
        boolean darkIconsTop = Ui.isLight(top), darkIconsBottom = Ui.isLight(bottom);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) c.setSystemBarsAppearance(
                (darkIconsTop ? WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS : 0) | (darkIconsBottom ? WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS : 0),
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            return;
        }
        View d = getWindow().getDecorView();
        int f = d.getSystemUiVisibility() & ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        if (darkIconsTop) f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (darkIconsBottom && Build.VERSION.SDK_INT >= 26) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        d.setSystemUiVisibility(f);
    }

    /** The app's root: on Android 15+ (edge to edge) it paints the strips behind the status and navigation bars. */
    static final class Shell extends FrameLayout {
        private final Paint paint = new Paint();
        private int top, bottom;
        Shell(Context c) { super(c); setWillNotDraw(false); }
        void setBars(int t, int b) { top = t; bottom = b; invalidate(); }
        @Override protected void onDraw(Canvas c) {
            super.onDraw(c);
            int w = getWidth(), h = getHeight();
            paint.setColor(top);
            if (getPaddingTop() > 0) c.drawRect(0, 0, w, getPaddingTop(), paint);
            paint.setColor(bottom);
            if (getPaddingBottom() > 0) c.drawRect(0, h - getPaddingBottom(), w, h, paint);
            if (getPaddingLeft() > 0) c.drawRect(0, 0, getPaddingLeft(), h, paint);
            if (getPaddingRight() > 0) c.drawRect(w - getPaddingRight(), 0, w, h, paint);
        }
    }

    // ------------------------------------------------------------------ network (1.3.0)

    /** The offline page reconnects by itself (1.6.0: the "You are offline" / "Back online" notices were removed). */
    private void watchNetwork() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return;
        netCallback = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network n) {
                ui.post(new Runnable() { public void run() { onNetwork(true); } });
            }
            @Override public void onLost(Network n) {
                ui.postDelayed(new Runnable() { public void run() { if (!Updater.online(MainActivity.this)) onNetwork(false); } }, 1500);
            }
        };
        try { cm.registerDefaultNetworkCallback(netCallback); } catch (Exception e) { netCallback = null; }
    }

    private void onNetwork(boolean on) {
        if (isFinishing()) return;
        boolean onOfflinePage = web.getUrl() != null && web.getUrl().startsWith(OFFLINE_PAGE);
        if (on) {
            // 1.6.0: no "Back online" notice any more (the school asked that offline mode not announce itself)
            wentOffline = false;
            if (onOfflinePage) ui.postDelayed(new Runnable() { public void run() { if (pageIsFile) reconnect(); } }, 800);
        } else if (!wentOffline) {
            wentOffline = true;   // 1.6.0: no "You are offline" notice any more; pages opened before still work and Doravo reconnects by itself
        }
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
        if (examKioskOn) engageExamKiosk(false);   // 1.8.0: re-assert the kiosk (no fresh pin prompt on resume)
        Updater.check(this, false);
        showUpdateGate();   // e.g. back from "Install unknown apps"
        if (lock != null && !lockAutoTried && !prompting) {   // 1.6.0
            lockAutoTried = true;
            ui.postDelayed(new Runnable() { public void run() { if (lock != null && !prompting) unlockNow(); } }, 280);
        }
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (examKioskOn) examEvent("app_backgrounded");   // 1.8.0: Home / app switch during the exam kiosk
    }

    @Override
    protected void onPause() {
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null && backRegistered) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
            backRegistered = false;
        }
        if (netCallback != null) {
            try { ((ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE)).unregisterNetworkCallback(netCallback); } catch (Exception ignored) { }
        }
        ui.removeCallbacks(readyPoll);
        ui.removeCallbacks(stopRefresh);
        ui.removeCallbacks(examWatchdog);
        if (barAnim != null) barAnim.cancel();
        if (gateBreath != null) gateBreath.cancel();
        if (loader != null) loader.stop();
        closePopup(false);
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
            // 1.4.0 (lag): no setOffscreenPreRaster any more. Drawing the whole page ahead used a lot of memory and
            // made scrolling and typing stutter on 2 GB phones.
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
        if (bridgeJs.isEmpty() || Boolean.TRUE.equals(bridged.get(v))) return;
        bridged.put(v, Boolean.TRUE);
        v.evaluateJavascript(bridgeJs, null);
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
            if (popup && view == popupWeb && (view.getUrl() == null || "about:blank".equals(view.getUrl()))) closePopup(true);
            return true;
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            if (view == web) {
                Updater.notePage(MainActivity.this, url);   // update 30: no background install during an exam
                updateBack();
            }
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
            if (view == web) {
                trusted = url != null && (url.startsWith(OFFLINE_PAGE) || isDoravo(Uri.parse(url)));
                boolean wasFile = pageIsFile;
                pageIsFile = url != null && url.startsWith("file:");
                if (loader != null) startReadyPoll();
                else if (!pageIsFile && !pull.isRefreshing()) topBar.start();   // a full page load after the app has opened
                if (wasFile != pageIsFile && loader == null) refreshBars(true);
            } else if (view == popupWeb && popupBar != null) {
                popupBar.start();
            }
            bridged.remove(view);   // a new document: it needs the bridge again
            injectBridge(view);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            bridged.remove(view);   // once more when the page has finished (the early copy may have landed on the old document)
            injectBridge(view);
            long now = SystemClock.uptimeMillis();   // 1.4.0 (lag): writing cookies to storage at most every 30 s (and when the app is left)
            if (now - cookiesFlushedAt > 30000) { cookiesFlushedAt = now; CookieManager.getInstance().flush(); }
            if (view == web && clearHistoryAfterLoad && url != null && !url.startsWith("file:")) { clearHistoryAfterLoad = false; web.clearHistory(); }
            if (view == web) {
                topBar.done();
                if (pull.isRefreshing()) { ui.removeCallbacks(stopRefresh); ui.postDelayed(stopRefresh, 250); }
                if (url != null && !url.startsWith("file:")) failedUrl = null;
                updateBack();
            } else if (view == popupWeb && popupBar != null) {
                popupBar.done();
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (view == web && req.isForMainFrame() && !req.getUrl().toString().startsWith("file:")) {
                failedUrl = req.getUrl().toString();
                view.loadUrl(OFFLINE_PAGE + "?theme=" + (dark ? "dark" : "light"));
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
            if (progress >= 40) injectBridge(view);   // once per page (see injectBridge)
            if (view == web) {
                if (loader != null) loader.setProgress(progress);
                else topBar.progress(progress);
            } else if (view == popupWeb && popupBar != null) {
                popupBar.progress(progress);
            }
        }

        @Override
        public void onReceivedTitle(WebView view, String title) {
            if (view == popupWeb && popupTitle != null && title != null && !title.trim().isEmpty() && !title.startsWith("about:")) popupTitle.setText(title.trim());
        }

        // 1.3.0: videos can go full screen
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (customView != null) { callback.onCustomViewHidden(); return; }
            customView = view;
            customCallback = callback;
            view.setBackgroundColor(Color.BLACK);
            ((FrameLayout) getWindow().getDecorView()).addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            immersive(true);
            refreshBars(false);
            updateBack();
        }

        @Override
        public void onHideCustomView() { hideCustomView(); }

        @Override
        public boolean onCreateWindow(WebView view, boolean dialog, boolean gesture, android.os.Message msg) {
            openPopup();
            WebView.WebViewTransport t = (WebView.WebViewTransport) msg.obj;
            t.setWebView(popupWeb);
            msg.sendToTarget();
            return true;
        }

        @Override
        public void onCloseWindow(WebView window) { closePopup(true); }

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
                // camera (QR / face check-in, photos, Live Classes) and, from 1.5.0, the microphone (Live Classes)
                boolean video = false, audio = false;
                for (String r : request.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) video = true;
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
                }
                if (!video && !audio) { request.deny(); return; }
                java.util.ArrayList<String> ask = new java.util.ArrayList<>();
                if (video && !granted(Manifest.permission.CAMERA)) ask.add(Manifest.permission.CAMERA);
                if (audio && !granted(Manifest.permission.RECORD_AUDIO)) ask.add(Manifest.permission.RECORD_AUDIO);
                if (ask.isEmpty()) { grantWeb(request); return; }
                pendingWebPermission = request;
                requestPermissions(ask.toArray(new String[0]), REQ_CAMERA_WEB);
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

    /** A window opened by the page slides up over it, with Close and Print along the top (1.3.0 look). */
    private void openPopup() {
        closePopup(false);
        Ui.Palette p = pal;
        final LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(p.surface);
        box.setClickable(true);
        box.setElevation(dp(16));

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(p.surface);
        bar.setPadding(dp(4), 0, dp(12), 0);

        TextView close = new TextView(this);
        close.setText("\u2715");
        close.setTextSize(18);
        close.setTextColor(p.text);
        close.setGravity(Gravity.CENTER);
        close.setBackground(Ui.roundRipple(p.accentSoft));
        close.setContentDescription("Close");
        close.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { Ui.haptic(v, Ui.TICK); closePopup(true); } });
        bar.addView(close, new LinearLayout.LayoutParams(dp(48), dp(48)));

        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        titles.setPadding(dp(8), 0, dp(10), 0);
        popupTitle = new TextView(this);
        popupTitle.setText("Doravo Core");
        popupTitle.setTextColor(p.text);
        popupTitle.setTextSize(16);
        popupTitle.setTypeface(android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.BOLD));
        popupTitle.setSingleLine(true);
        popupTitle.setEllipsize(android.text.TextUtils.TruncateAt.END);
        titles.addView(popupTitle);
        TextView sub = new TextView(this);
        sub.setText("\uD83D\uDD12 Doravo Core");
        sub.setTextColor(p.muted);
        sub.setTextSize(12);
        sub.setSingleLine(true);
        titles.addView(sub);
        bar.addView(titles, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView print = new TextView(this);
        print.setText("Print / PDF");
        print.setTextColor(p.onButton);
        print.setTextSize(14);
        print.setTypeface(android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL));
        print.setGravity(Gravity.CENTER);
        print.setPadding(dp(16), 0, dp(16), 0);
        print.setBackground(Ui.pressable(p.button, Color.argb(70, 255, 255, 255), dp(20)));
        print.setContentDescription("Print or save as PDF");
        Ui.pressScale(print);
        print.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { Ui.haptic(v, Ui.TICK); printView(popupWeb); } });
        bar.addView(print, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40)));

        View divider = new View(this);
        divider.setBackgroundColor(p.line);

        FrameLayout body = new FrameLayout(this);
        popupWeb = makeWebView(true);
        popupWeb.setBackgroundColor(Color.WHITE);
        body.addView(popupWeb, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        popupBar = new TopProgress(this, dark);
        body.addView(popupBar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP));

        box.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(60)));
        box.addView(divider, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1) / 2)));
        box.addView(body, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        popupBox = box;
        root.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        popupBar.start();

        box.setTranslationY(root.getHeight() > 0 ? root.getHeight() : dp(720));
        box.animate().translationY(0f).setDuration(340).setInterpolator(Ui.ENTER).start();
        refreshBars(true);
        updateBack();
    }

    /** Close the page's window: it slides away (animate) or goes at once. */
    private void closePopup(boolean animate) {
        final View box = popupBox;
        final WebView w = popupWeb;
        popupBox = null;
        popupWeb = null;
        popupBar = null;
        popupTitle = null;
        if (box == null) return;
        if (!animate || isFinishing()) {
            root.removeView(box);
            if (w != null) w.destroy();
        } else {
            box.animate().cancel();
            box.animate().translationY(Math.max(box.getHeight(), dp(400))).scaleX(1f).scaleY(1f).setDuration(260).setInterpolator(Ui.EXIT)
                .withEndAction(new Runnable() { public void run() { root.removeView(box); if (w != null) w.destroy(); } }).start();
        }
        refreshBars(animate);
        updateBack();
    }

    // ------------------------------------------------------------------ full-screen video and long-pressed links (1.3.0)

    private void hideCustomView() {
        if (customView == null) return;
        ((FrameLayout) getWindow().getDecorView()).removeView(customView);
        customView = null;
        if (customCallback != null) customCallback.onCustomViewHidden();
        customCallback = null;
        immersive(false);
        refreshBars(false);
        updateBack();
    }

    @SuppressWarnings("deprecation")
    private void immersive(boolean on) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            if (on) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            } else {
                c.show(WindowInsets.Type.systemBars());
            }
            return;
        }
        View d = getWindow().getDecorView();
        if (on) d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        else d.setSystemUiVisibility(0);
    }

    /* ---- exam kiosk (1.8.0) ------------------------------------------------
       The school's exam mode (utils/examMode.js in the website) is remembered
       by THIS app (prefs: exam_kiosk + exam_mode_json). While it is on, the
       app screen-pins itself (startLockTask: Android asks the first time per
       device, then locks silently), hides the system bars, keeps the screen
       on and swallows Back. Escapes are reported to the exam page as
       "doravo:exam-event" CustomEvents (app_backgrounded, lock_escaped,
       close_attempted) so they count as integrity flags; an escape from the
       pin is re-pinned at once. Staff sign-in (the page calls examKiosk(false)
       via the gate) or the school switching exam mode off releases it. */

    private int lockTaskState() {
        if (Build.VERSION.SDK_INT < 23) return ActivityManager.LOCK_TASK_MODE_NONE;
        try {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            return am != null ? am.getLockTaskModeState() : ActivityManager.LOCK_TASK_MODE_NONE;
        } catch (Exception ignored) {
            return ActivityManager.LOCK_TASK_MODE_NONE;
        }
    }

    private void engageExamKiosk(boolean allowPin) {
        if (!examKioskOn || web == null) return;
        if (lockTaskState() == ActivityManager.LOCK_TASK_MODE_NONE) {
            if (allowPin) {
                try { startLockTask(); } catch (Exception ignored) { /* declined / not allowed: immersive + flags still apply */ }
            }
        } else {
            examKioskPinned = true;
        }
        immersive(true);
        if (!examScreenKept) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            examScreenKept = true;
        }
        if (lockTaskState() != ActivityManager.LOCK_TASK_MODE_NONE) examKioskPinned = true;
        ui.removeCallbacks(examWatchdog);
        ui.postDelayed(examWatchdog, 2000);
    }

    private void releaseExamKiosk() {
        try {
            if (lockTaskState() != ActivityManager.LOCK_TASK_MODE_NONE) stopLockTask();
        } catch (Exception ignored) { }
        examKioskPinned = false;
        ui.removeCallbacks(examWatchdog);
        if (examScreenKept) {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            examScreenKept = false;
        }
        immersive(false);
        refreshBars(false);
    }

    private void examWatchdogTick() {
        if (!examKioskOn) return;
        if (lockTaskState() == ActivityManager.LOCK_TASK_MODE_NONE) {
            if (examKioskPinned) {                 // was pinned, now escaped: flag it and re-pin
                examKioskPinned = false;
                examEvent("lock_escaped");
                ui.postDelayed(new Runnable() { public void run() { engageExamKiosk(true); } }, 1200);
            }
        } else {
            examKioskPinned = true;
        }
        ui.postDelayed(examWatchdog, 2000);
    }

    private void examEvent(final String type) {
        if (web == null) return;
        web.post(new Runnable() { public void run() {
            try {
                web.evaluateJavascript("window.dispatchEvent(new CustomEvent('doravo:exam-event',{detail:{type:'" + type + "'}}))", null);
            } catch (Exception ignored) { }
        } });
    }

    /** A link held down: open, copy or share it. */
    private boolean linkMenu() {
        WebView.HitTestResult h = web.getHitTestResult();
        if (h == null || h.getType() != WebView.HitTestResult.SRC_ANCHOR_TYPE) return false;
        final String url = h.getExtra();
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) return false;
        final Uri u = Uri.parse(url);
        final boolean ours = isDoravo(u);
        Ui.haptic(web, Ui.LONG_PRESS);
        sheet.show(pal, ours ? "Doravo link" : "Link", url,
            new String[]{ ours ? "Open" : "Open in browser", "Copy link", "Share link" },
            new String[]{ "\u2197", "\u29C9", "\u21AA" },
            new Runnable[]{
                new Runnable() { public void run() { if (ours) web.loadUrl(url); else openOutside(u); } },
                new Runnable() { public void run() {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Link", url));
                    if (Build.VERSION.SDK_INT < 33) snack.show("Link copied", Snack.SUCCESS);   // Android 13+ shows its own notice
                } },
                new Runnable() { public void run() {
                    Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url);
                    try { startActivity(Intent.createChooser(send, "Share link")); } catch (Exception e) { toast("No app on this phone can share links."); }
                } },
            });
        return true;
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
                snack.show("Printing is not available on this phone.", Snack.ERROR);
            }
        }}, 350);
    }

    // ------------------------------------------------------------------ the bridge used by the page

    private class Bridge {
        /* 1.8.0 exam kiosk: the website's ExamModeGate calls examKiosk(on)
           whenever the school's exam mode + the signed-in user say this
           device should be locked (or released for staff). The desired state
           is persisted here, so the kiosk re-engages after a restart, and
           examModeStore/examModeStored carry the switch + schedule natively
           (browsers remember nothing). */
        @JavascriptInterface
        public void examKiosk(final boolean on) {
            if (!trusted) return;
            runOnUiThread(new Runnable() { public void run() {
                examKioskOn = on;
                prefs.edit().putBoolean("exam_kiosk", on).apply();
                if (on) engageExamKiosk(true); else releaseExamKiosk();
            } });
        }

        @JavascriptInterface
        public void examModeStore(String json) {
            if (!trusted || json == null || json.length() > 65536) return;
            prefs.edit().putString("exam_mode_json", json).apply();
        }

        @JavascriptInterface
        public String examModeStored() {
            if (!trusted) return "";
            String s = prefs.getString("exam_mode_json", "");
            return s == null ? "" : s;
        }

        @JavascriptInterface
        public void saveSchoolServer(final String envelope, final String name, final String id) {
            if (!trusted) return;
            final String safeId = id == null ? "" : id.replaceAll("[^A-Za-z0-9_-]", "");
            final String safeName = name == null ? "" : name;
            new Thread(new Runnable() { public void run() {
                String error = null;
                try {
                    if (envelope == null || envelope.length() > 65536 || !safeName.matches("[A-Za-z0-9_.-]+\\.exe")) throw new IllegalArgumentException("Invalid school server configuration.");
                    org.json.JSONObject parsed = new org.json.JSONObject(envelope);
                    if (parsed.optInt("v") != 1 || parsed.optString("payload", "").isEmpty() || parsed.optString("signature", "").isEmpty()) throw new IllegalArgumentException("Invalid school server signature envelope.");
                    byte[] bytes = envelope.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                    byte[] magic = "DORAVO-SCHOOL-LAN-CONFIG-V1\n".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
                    byte[] length = ByteBuffer.allocate(8).putLong(bytes.length).array();
                    String folder = "Downloads/Doravo"; Uri uri = null; OutputStream out = null;
                    if (Build.VERSION.SDK_INT >= 29) {
                        ContentValues cv = new ContentValues(); cv.put(MediaStore.Downloads.DISPLAY_NAME, safeName); cv.put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream"); cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Doravo"); cv.put(MediaStore.Downloads.IS_PENDING, 1);
                        uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv); if (uri == null) throw new IllegalStateException("Could not create the download."); out = getContentResolver().openOutputStream(uri);
                        if (out == null) throw new IllegalStateException("Could not open the download.");
                        try (InputStream in = getAssets().open("Doravo-School-Server-template.exe")) { byte[] buffer = new byte[65536]; int n; while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n); } out.write(bytes); out.write(length); out.write(magic); out.close(); out = null;
                        cv.clear(); cv.put(MediaStore.Downloads.IS_PENDING, 0); getContentResolver().update(uri, cv, null, null);
                    } else {
                        File dir; if (granted(Manifest.permission.WRITE_EXTERNAL_STORAGE)) dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Doravo"); else { dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Doravo"); folder = "the app's Downloads folder"; }
                        if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Could not create Downloads/Doravo."); File f;
                        synchronized (FileNames.class) { f = FileNames.unique(dir, safeName); out = new FileOutputStream(f); }
                        try (InputStream in = getAssets().open("Doravo-School-Server-template.exe")) { byte[] buffer = new byte[65536]; int n; while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n); } out.write(bytes); out.write(length); out.write(magic); out.close(); out = null;
                    }
                    final String savedTo = folder;
                    ui.post(new Runnable() { public void run() { snack.show("Saved to " + savedTo + ": " + safeName, Snack.SUCCESS); } });
                } catch (Exception e) { error = e.getMessage() == null ? "Could not save the school server." : e.getMessage(); }
                final String message = error;
                ui.post(new Runnable() { public void run() { if (web != null) web.evaluateJavascript("window.__doravoSchoolServerResult&&window.__doravoSchoolServerResult(" + jsString(safeId) + "," + (message == null) + "," + jsString(message == null ? "" : message) + ")", null); } });
            }}).start();
        }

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
            ui.post(new Runnable() { public void run() { reconnect(); } });
        }

        /** 1.3.0: on each touch the page says whether a pull-to-refresh may start there. */
        @JavascriptInterface
        public void pullable(boolean ok) { if (trusted && pull != null) pull.setPageAllows(ok); }

        /** 1.3.0: the page's colour (meta theme-color) and theme, whenever they change. */
        @JavascriptInterface
        public void chrome(final String color, final String theme) {
            if (!trusted) return;
            ui.post(new Runnable() { public void run() {
                if (pageIsFile) return;
                boolean d = "dark".equals(theme);
                pageColor = Ui.parseColor(color, defaultPageColor(d));
                pageColorFromPage = true;
                if (loader == null) applyTheme(d, true);
            }});
        }

        /** 1.3.0: navigator.vibrate() and app events give a short haptic tick (no vibration permission needed). */
        @JavascriptInterface
        public void haptic(final String kind) {
            if (!trusted) return;
            ui.post(new Runnable() { public void run() {
                Ui.haptic(web, "confirm".equals(kind) ? Ui.CONFIRM : "reject".equals(kind) ? Ui.REJECT : "long".equals(kind) ? Ui.LONG_PRESS : Ui.TICK);
            }});
        }

        @JavascriptInterface
        public String version() { return BuildInfo.VERSION; }

        /** 1.5.1: Teacher Docs preview. While on, Android blocks screenshots and screen recording of the app
            (FLAG_SECURE); the page switches it off again when the preview closes or the document is paid. */
        @JavascriptInterface
        public void secure(final boolean on) {
            if (!trusted && on) return;
            ui.post(new Runnable() { public void run() {
                if (on) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
                else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            }});
        }

        /* ---- 1.4.0: sign-in / sign-out, notifications, the icon counter --------------------------------- */

        /** Signed in: this page is page one; Back cannot go to the pages before the sign-in. */
        @JavascriptInterface
        public void signedIn() {
            if (!trusted) return;
            prefs.edit().putBoolean("appLock", true).apply();   // 1.6.0: the app lock is on while signed in
            ui.post(new Runnable() { public void run() { web.clearHistory(); updateBack(); } });
        }

        /** 1.6.0: the page says on every start whether someone is signed in (people signed in before 1.6.0 get the lock too). */
        @JavascriptInterface
        public void session(boolean signedIn) {
            if (!trusted) return;
            prefs.edit().putBoolean("appLock", signedIn).apply();
        }

        /* ---- 1.6.0: fingerprint / face sign-in (frontend utils/nativeBio.js, backend routes/appKey.js) ---- */

        @JavascriptInterface
        public String bioInfo() {
            if (!trusted) return "{}";
            boolean ok = BioKey.canAuthenticate(MainActivity.this);
            return "{\"ok\":" + ok + ",\"key\":" + (ok && BioKey.hasKey(prefs)) + "}";
        }

        @JavascriptInterface
        public void bioEnrol(final String id, final String text) {
            if (!trusted || id == null || text == null) return;
            ui.post(new Runnable() { public void run() { bioRun(id, text, true); } });
        }

        @JavascriptInterface
        public void bioSign(final String id, final String text) {
            if (!trusted || id == null || text == null) return;
            ui.post(new Runnable() { public void run() { bioRun(id, text, false); } });
        }

        @JavascriptInterface
        public void bioForget() {
            if (!trusted) return;
            BioKey.forget(prefs);
        }

        /** Signed out: forget the notification token, clear the notifications and the pages of this person. */
        @JavascriptInterface
        public void signedOut() {
            if (!trusted) return;
            Notifier.stop(MainActivity.this);
            prefs.edit().putBoolean("appLock", false).apply();   // 1.6.0: no lock on the sign-in page (the phone's key stays)
            ui.post(new Runnable() { public void run() { clearHistoryAfterLoad = true; web.clearHistory(); updateBack(); } });
        }

        /** The page's unread count: the same number on the app icon (and 0 clears the phone's notices). */
        @JavascriptInterface
        public void badge(int count) {
            if (!trusted) return;
            Notifier.badge(MainActivity.this, Math.max(0, count));
        }

        /** Where the school server is: the app wakes it while it opens next time. */
        @JavascriptInterface
        public void apiBase(String api) {
            if (!trusted || !Notifier.validApi(api)) return;
            prefs.edit().putString("api", api.replaceAll("/+$", "")).apply();
        }

        /** Signed in: the device token for notifications on this phone and the page a tap opens. */
        @JavascriptInterface
        public void notifications(final String token, final String api, final String path) {
            if (!trusted) return;
            Notifier.start(MainActivity.this, token, api, path);
            ui.post(new Runnable() { public void run() { askNotifyPermission(); } });
        }
    }

    // ------------------------------------------------------------------ 1.6.0: app lock and one-scan sign-in

    interface AuthDone { void done(boolean ok, String error); }

    private boolean lockWanted() {
        return prefs.getBoolean("appLock", false) && BioKey.canAuthenticate(this);
    }

    /** The fingerprint / face check (the phone's PIN as the backup). Answers once: ok, or an error "cancel" / "nolock" / "busy" / "error". */
    @SuppressWarnings("deprecation")
    private void authenticate(final String title, final AuthDone cb) {
        if (prompting) { cb.done(false, "busy"); return; }
        if (!BioKey.deviceSecure(this)) { cb.done(false, "nolock"); return; }
        prompting = true;
        final boolean[] answered = {false};
        final AuthDone end = new AuthDone() { public void done(boolean ok, String e) {
            if (answered[0]) return;
            answered[0] = true;
            prompting = false;
            cb.done(ok, e);
        }};
        if (Build.VERSION.SDK_INT >= 28) {
            try {
                android.hardware.biometrics.BiometricPrompt.Builder b = new android.hardware.biometrics.BiometricPrompt.Builder(this)
                    .setTitle(title)
                    .setSubtitle("Use your fingerprint or face");
                if (Build.VERSION.SDK_INT >= 30) {
                    b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG
                        | android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                } else if (Build.VERSION.SDK_INT == 29) {
                    b.setDeviceCredentialAllowed(true);
                } else {
                    b.setNegativeButton("Use phone PIN", getMainExecutor(), new android.content.DialogInterface.OnClickListener() {
                        public void onClick(android.content.DialogInterface d, int w) { confirmWithLock(title, end); }
                    });
                }
                b.build().authenticate(new android.os.CancellationSignal(), getMainExecutor(),
                    new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                        @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult r) { end.done(true, null); }
                        @Override public void onAuthenticationError(int code, CharSequence msg) {
                            if (code == 10 || code == 5) { end.done(false, "cancel"); return; }   // closed by the person / the system
                            if (code == 13) return;                                                // "Use phone PIN": the button opens it
                            confirmWithLock(title, end);   // no fingerprint set up, no sensor, too many tries: the screen lock instead
                        }
                    });
                return;
            } catch (Throwable t) { /* the screen lock instead */ }
        }
        confirmWithLock(title, end);
    }

    /** Android 7-9 (and a fallback): the phone's own screen-lock check, which takes the fingerprint on most phones. */
    @SuppressWarnings("deprecation")
    private void confirmWithLock(String title, AuthDone end) {
        try {
            android.app.KeyguardManager k = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            Intent i = k == null ? null : k.createConfirmDeviceCredentialIntent(title, "Use your fingerprint, face or phone PIN");
            if (i == null) { end.done(false, "nolock"); return; }
            prompting = true;
            pendingAuth = end;
            startActivityForResult(i, REQ_CONFIRM);
        } catch (Throwable t) { end.done(false, "error"); }
    }

    private void bioAnswer(String id, String json) {
        if (web != null) web.evaluateJavascript("window.__doravoBio&&window.__doravoBio(" + jsString(id) + "," + jsString(json) + ")", null);
    }
    private static String bioError(String e) { return "{\"ok\":false,\"error\":\"" + (e == null ? "error" : e.replaceAll("[^a-z]", "")) + "\"}"; }
    private static String b64(String v) { return v == null ? "" : v.replaceAll("[^A-Za-z0-9+/=_-]", ""); }

    /** Turn on (enrol) or sign in / confirm (sign): only for the Doravo page itself, and only Doravo's own challenge text. */
    private void bioRun(final String id, final String text, final boolean enrol) {
        String url = web.getUrl();
        if (popupWeb != null || url == null || !isDoravo(Uri.parse(url)) || !text.startsWith("doravo-app-key|") || text.length() > 300) {
            bioAnswer(id, bioError("error"));
            return;
        }
        if (!BioKey.canAuthenticate(this)) { bioAnswer(id, bioError("nolock")); return; }
        if (enrol) {
            final String[] made;
            try { made = BioKey.create(prefs); } catch (Throwable t) { bioAnswer(id, bioError("error")); return; }
            authenticate("Turn on fingerprint / face sign-in", new AuthDone() { public void done(boolean ok, String e) {
                if (!ok) { BioKey.forget(prefs); bioAnswer(id, bioError(e)); return; }
                try {
                    String sig = BioKey.sign(text);
                    bioAnswer(id, "{\"ok\":true,\"keyId\":\"" + b64(made[0]) + "\",\"publicKey\":\"" + b64(made[1]) + "\",\"signature\":\"" + b64(sig) + "\"}");
                } catch (Throwable t) { BioKey.forget(prefs); bioAnswer(id, bioError("error")); }
            }});
            return;
        }
        if (!BioKey.hasKey(prefs)) { bioAnswer(id, bioError("nokey")); return; }
        final String keyId = b64(BioKey.keyId(prefs));
        try {
            // the phone was unlocked or the app lock was passed a few seconds ago: no second scan
            bioAnswer(id, "{\"ok\":true,\"keyId\":\"" + keyId + "\",\"signature\":\"" + b64(BioKey.sign(text)) + "\"}");
            return;
        } catch (BioKey.Invalid e) {
            BioKey.forget(prefs); bioAnswer(id, bioError("invalid")); return;
        } catch (BioKey.NeedsAuth e) {
            // the scan first, below
        } catch (Throwable t) {
            bioAnswer(id, bioError("error")); return;
        }
        authenticate("Sign in to Doravo", new AuthDone() { public void done(boolean ok, String e) {
            if (!ok) { bioAnswer(id, bioError(e)); return; }
            try {
                bioAnswer(id, "{\"ok\":true,\"keyId\":\"" + keyId + "\",\"signature\":\"" + b64(BioKey.sign(text)) + "\"}");
            } catch (BioKey.Invalid x) { BioKey.forget(prefs); bioAnswer(id, bioError("invalid")); }
            catch (Throwable t) { bioAnswer(id, bioError("error")); }
        }});
    }

    /** The lock screen: the Doravo mark, "Doravo is locked", one Unlock button. Nothing behind it shows or can be pressed. */
    private void showLock() {
        if (lock != null) return;
        lockAutoTried = false;
        Ui.Palette p = pal;
        lock = new FrameLayout(this);
        lock.setBackgroundColor(p.bg);
        lock.setClickable(true);
        lock.setFocusable(true);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(32), dp(32), dp(32), dp(32));
        FrameLayout badge = new FrameLayout(this);
        View halo = new View(this);
        android.graphics.drawable.GradientDrawable h = new android.graphics.drawable.GradientDrawable();
        h.setShape(android.graphics.drawable.GradientDrawable.OVAL);
        h.setColor(p.accentSoft);
        halo.setBackground(h);
        badge.addView(halo, new FrameLayout.LayoutParams(dp(96), dp(96), Gravity.CENTER));
        ImageView mark = new ImageView(this);
        try { mark.setImageResource(R.mipmap.ic_launcher_foreground); } catch (Exception ignored) { }
        mark.setColorFilter(p.accent);
        badge.addView(mark, new FrameLayout.LayoutParams(dp(96), dp(96), Gravity.CENTER));
        col.addView(badge, new LinearLayout.LayoutParams(dp(96), dp(96)));
        TextView title = new TextView(this);
        title.setText("Doravo is locked");
        title.setTextSize(22);
        title.setTypeface(android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD));
        title.setTextColor(p.text);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, dp(18), 0, dp(6));
        col.addView(title);
        lockBody = new TextView(this);
        lockBody.setText("Use your fingerprint or face to open Doravo.");
        lockBody.setTextSize(15);
        lockBody.setLineSpacing(0, 1.3f);
        lockBody.setTextColor(p.muted);
        lockBody.setGravity(Gravity.CENTER);
        lockBody.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        col.addView(lockBody, new LinearLayout.LayoutParams(Math.min(dp(340), getResources().getDisplayMetrics().widthPixels - dp(64)), ViewGroup.LayoutParams.WRAP_CONTENT));
        lockButton = new Button(this);
        lockButton.setText("Unlock");
        Ui.styleButton(lockButton, p, true);
        lockButton.setOnClickListener(new View.OnClickListener() { public void onClick(View b) { Ui.haptic(b, Ui.TICK); unlockNow(); } });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(24);
        col.addView(lockButton, lp);
        lock.addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        root.addView(lock, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        updateBack();
    }

    private void unlockNow() {
        if (lock == null || prompting) return;
        if (!BioKey.canAuthenticate(this)) { hideLock(); return; }   // the screen lock was removed: nothing to check with
        authenticate("Unlock Doravo", new AuthDone() { public void done(boolean ok, String e) {
            if (ok) { hideLock(); return; }
            if ("nolock".equals(e)) { hideLock(); return; }
            if (lockBody != null) lockBody.setText("Press Unlock and use your fingerprint, face or phone PIN.");
        }});
    }

    private void hideLock() {
        if (lock == null) return;
        final View l = lock;
        lock = null;
        lockBody = null;
        lockButton = null;
        hiddenAt = 0L;
        l.animate().alpha(0f).setDuration(200).withEndAction(new Runnable() { public void run() { root.removeView(l); } }).start();
        updateBack();
    }

    /** Android 13+: notifications need the person's yes. Asked once, after sign-in (never during an exam). */
    private void askNotifyPermission() {
        if (Build.VERSION.SDK_INT < 33 || granted("android.permission.POST_NOTIFICATIONS")) return;
        if (prefs.getBoolean("notifyAsked", false) || Updater.busyUrl(web.getUrl())) return;
        prefs.edit().putBoolean("notifyAsked", true).apply();
        requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIFY);
    }

    /** 1.4.0: a sleeping school server (free hosting) wakes while the app's loading screen shows. */
    private void wakeServer() {
        final String api = prefs.getString("api", "");
        if (!Notifier.validApi(api)) return;
        new Thread(new Runnable() { public void run() {
            try {
                java.net.HttpURLConnection h = (java.net.HttpURLConnection) new java.net.URL(api + "/health").openConnection();
                h.setConnectTimeout(15000); h.setReadTimeout(30000);
                h.getResponseCode();
                h.disconnect();
            } catch (Exception ignored) { }
        }}).start();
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
                ui.post(new Runnable() { public void run() {
                    Ui.haptic(web, Ui.REJECT);
                    snack.show("The file could not be saved. Please try again.", Snack.ERROR);
                } });
                return;
            }
            final Uri saved = uri;
            final String folder = where;
            ui.post(new Runnable() { public void run() {
                Ui.haptic(web, Ui.CONFIRM);
                snack.show("Saved to " + folder + ": " + name, Snack.SUCCESS, "Open", new Runnable() { public void run() { openFile(saved, mime); } });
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
            snack.show("No app on this phone opens this kind of file. It is saved in Downloads/Doravo.", Snack.INFO);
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
                snack.show("Downloading " + name + "\u2026 It goes to Downloads/Doravo.", Snack.INFO);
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
        if (request == REQ_CONFIRM) {   // 1.6.0: the phone's screen-lock check
            AuthDone d = pendingAuth;
            pendingAuth = null;
            if (d != null) d.done(result == RESULT_OK, result == RESULT_OK ? null : "cancel");
            return;
        }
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
                    if (!grantWeb(pendingWebPermission)) toast("Allow the camera and microphone in Settings › Apps › Doravo Core to use them on Doravo.");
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
            case REQ_NOTIFY:
                if (ok) Notifier.pollSoon(this);
                else snack.show("Notifications are off. Turn them on in Settings › Apps › Doravo Core › Notifications.", Snack.INFO);
                break;
            default:
                super.onRequestPermissionsResult(request, permissions, results);
        }
    }

    // ------------------------------------------------------------------ back button

    /**
     * Android 13+: the app takes Back only while there is something to go back to (a sheet, video, the
     * page's window or page history). Otherwise Android handles it, with its predictive "back to home"
     * animation. Android 14+: the page's window follows the Back gesture as it is made.
     */
    private void updateBack() {
        if (Build.VERSION.SDK_INT < 33 || web == null) return;
        boolean need = lock != null || sheet.isShowing() || customView != null || popupBox != null || web.canGoBack();
        if (backCallback == null) backCallback = Build.VERSION.SDK_INT >= 34 ? new BackAnim() : new OnBackInvokedCallback() {
            @Override public void onBackInvoked() { goBack(); }
        };
        if (need && !backRegistered) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
            backRegistered = true;
        } else if (!need && backRegistered) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
            backRegistered = false;
        }
    }

    /** Android 14+: the page's window shrinks and moves with the Back gesture; let go to close it. */
    private final class BackAnim implements OnBackAnimationCallback {
        @Override public void onBackStarted(BackEvent e) { }
        @Override public void onBackProgressed(BackEvent e) {
            if (popupBox == null || sheet.isShowing()) return;
            float f = e.getProgress();
            float dir = e.getSwipeEdge() == BackEvent.EDGE_LEFT ? 1f : -1f;
            popupBox.setScaleX(1f - 0.08f * f);
            popupBox.setScaleY(1f - 0.08f * f);
            popupBox.setTranslationX(dir * dp(24) * f);
        }
        @Override public void onBackCancelled() {
            if (popupBox != null) popupBox.animate().scaleX(1f).scaleY(1f).translationX(0f).setDuration(200).setInterpolator(Ui.MOVE).start();
        }
        @Override public void onBackInvoked() { goBack(); }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { goBack(); }   // Android 12 and older

    private void goBack() {
        if (examKioskOn) { examEvent("close_attempted"); return; }   // 1.8.0: the exam kiosk swallows Back (and flags it)
        if (lock != null) { moveTaskToBack(true); return; }   // 1.6.0: locked: Back leaves the app
        if (sheet.isShowing()) { sheet.dismiss(); return; }
        if (customView != null) { hideCustomView(); return; }
        if (popupBox != null) { closePopup(true); return; }
        if (web.canGoBack()) { web.goBack(); updateBack(); return; }
        moveTaskToBack(true);   // keep the app (and its sign-in) ready instead of closing it
    }

    // ------------------------------------------------------------------ edge-to-edge (Android 15+)

    private void applyEdgeToEdge() {
        // the bars' colours and icons follow the page (refreshBars); no grey scrim over the navigation bar
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setStatusBarContrastEnforced(false);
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

    /** Messages now appear as a bar at the bottom (Snack), not as an Android toast. */
    private void toast(String text) {
        if (snack != null) snack.show(text, Snack.INFO);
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
