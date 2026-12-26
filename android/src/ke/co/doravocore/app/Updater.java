package ke.co.doravocore.app;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

/**
 * In-app updates (update 30).
 *
 * 1. While the app is open and online, it reads latest-android.json from the Doravo website
 *    (which forwards to the newest GitHub release) and quietly downloads a newer APK.
 *    The file must match the SHA-256 in that file, be our package, and have the version it says.
 * 2. When the person leaves the app (Home, Back, switching apps, closing it from Recents), a job
 *    installs it 90 s later. On Android 12+ this needs no tap once "Install unknown apps" is
 *    allowed for Doravo, because the app is updating itself.
 * 3. If that could not happen (Android 7-11, permission not yet allowed, phone off), the next
 *    time Doravo opens it shows a full-screen "Update Doravo" step first. Updates are not optional.
 *
 * Android always checks that the new APK is signed with the same key as the installed app.
 */
final class Updater {

    static final String[] FEEDS = {
        "https://www.doravocore.co.ke/app-updates/android/latest-android.json",
        "https://github.com/savorscopesoln-stack/doravo-apps/releases/latest/download/latest-android.json",
    };
    /** Where an APK may come from: the Doravo site or this GitHub repository's releases. */
    private static final Pattern ALLOWED_URL = Pattern.compile(
        "^https://(www\\.)?doravocore\\.co\\.ke/.+|^https://github\\.com/savorscopesoln-stack/doravo-apps/releases/download/.+",
        Pattern.CASE_INSENSITIVE);
    /** Pages where Doravo never installs in the background: an exam or quiz may be open. */
    private static final Pattern BUSY_PAGE = Pattern.compile(
        "/(take-assessment|exam-room)(/|$|\\?)|/courses/[^/]+/quizzes/[^/?]+/?(\\?|$)");

    static final String ACTION_STATUS = "ke.co.doravocore.app.UPDATE_STATUS";
    static final long CHECK_EVERY_MS = 3L * 60 * 60 * 1000;
    static final long INSTALL_AFTER_LEAVING_MS = 90_000;
    static final int MAX_FAILURES = 3;
    private static final int JOB_ID = 3071;
    static final long PROCESS_START = System.currentTimeMillis();

    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static final AtomicBoolean busy = new AtomicBoolean(false);

    private Updater() { }

    /** Off when Google Play installed the app (Play updates it) or when this build cannot install packages (the Play bundle). */
    @SuppressWarnings("deprecation")
    static boolean enabled(Context c) {
        try {
            String installer = Build.VERSION.SDK_INT >= 30
                ? c.getPackageManager().getInstallSourceInfo(c.getPackageName()).getInstallingPackageName()
                : c.getPackageManager().getInstallerPackageName(c.getPackageName());
            if ("com.android.vending".equals(installer)) return false;
            String[] perms = c.getPackageManager().getPackageInfo(c.getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
            if (perms != null) for (String x : perms) if ("android.permission.REQUEST_INSTALL_PACKAGES".equals(x)) return true;
        } catch (Exception ignored) { }
        return false;
    }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("doravo_update", Context.MODE_PRIVATE); }

    static long currentCode(Context c) {
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (PackageManager.NameNotFoundException e) { return 0; }
    }

    static File dir(Context c) {
        File d = new File(c.getFilesDir(), "updates");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    // ------------------------------------------------------------------ state

    /** The downloaded, checked APK that is newer than this app, or null. */
    static File ready(Context c) {
        if (!enabled(c)) return null;
        SharedPreferences p = prefs(c);
        long code = p.getLong("ready_code", 0);
        String path = p.getString("ready_path", null);
        if (code <= currentCode(c) || path == null) {
            if (code != 0) clear(c);
            return null;
        }
        File f = new File(path);
        if (!f.isFile()) { clear(c); return null; }
        if (p.getLong("fail_code", 0) == code && p.getInt("fail_count", 0) >= MAX_FAILURES) return null;
        return f;
    }

    /** True when the update was ready before this run of the app started, so it is overdue. */
    static boolean overdue(Context c) {
        return ready(c) != null && prefs(c).getLong("ready_at", Long.MAX_VALUE) < PROCESS_START;
    }

    static String readyVersion(Context c) { return prefs(c).getString("ready_version", ""); }

    static void clear(Context c) {
        prefs(c).edit().remove("ready_code").remove("ready_path").remove("ready_version").remove("ready_at").apply();
        File[] old = dir(c).listFiles();
        if (old != null) for (File f : old) f.delete();
    }

    static void notePage(Context c, String url) {
        if (url != null) prefs(c).edit().putString("page", url).apply();
    }

    static boolean onBusyPage(Context c) {
        return busyUrl(prefs(c).getString("page", ""));
    }

    /** An exam or quiz page (1.3.0: also used to turn pull-to-refresh off there). */
    static boolean busyUrl(String url) {
        String u = url;
        try { u = Uri.parse(url).getPath(); } catch (Exception ignored) { }
        return u != null && BUSY_PAGE.matcher(u).find();
    }

    /** Doravo may install packages: always below Android 8; from 8 on, "Install unknown apps" must be on. */
    static boolean mayInstall(Context c) {
        return Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls();
    }

    /** Android 12+ lets an app update itself with no tap (when it may install packages). */
    static boolean canInstallSilently(Context c) {
        return Build.VERSION.SDK_INT >= 31 && mayInstall(c);
    }

    // ------------------------------------------------------------------ check and download

    static boolean online(Context c) {
        try {
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkInfo n = cm != null ? cm.getActiveNetworkInfo() : null;
            return n != null && n.isConnected();
        } catch (Exception e) { return true; }
    }

    /** Check for a newer version (at most every 3 hours unless `force`) and download it in the background. */
    static void check(final Context ctx, boolean force) {
        final Context c = ctx.getApplicationContext();
        long last = prefs(c).getLong("last_check", 0);
        if (!force && System.currentTimeMillis() - last < CHECK_EVERY_MS) return;
        if (!enabled(c)) return;
        if (!online(c) || !busy.compareAndSet(false, true)) return;
        worker.execute(new Runnable() { public void run() {
            try { checkNow(c); } catch (Throwable ignored) { } finally { busy.set(false); }
        }});
    }

    private static void checkNow(Context c) throws Exception {
        JSONObject m = null;
        for (String feed : FEEDS) {
            try { m = new JSONObject(new String(get(feed, 64 * 1024), "UTF-8")); break; } catch (Exception ignored) { }
        }
        if (m == null) return;
        prefs(c).edit().putLong("last_check", System.currentTimeMillis()).apply();

        long code = m.optLong("versionCode", 0);
        String version = m.optString("version", "");
        String url = m.optString("url", "");
        String sha = m.optString("sha256", "").toLowerCase(Locale.ROOT);
        long size = m.optLong("size", 0);
        if (code <= currentCode(c)) { clear(c); return; }
        if (!ALLOWED_URL.matcher(url).matches() || sha.length() != 64 || size <= 0 || size > 200L * 1024 * 1024) return;

        SharedPreferences p = prefs(c);
        if (p.getLong("ready_code", 0) == code && ready(c) != null) return;     // already downloaded
        if (p.getLong("fail_code", 0) != code) p.edit().putLong("fail_code", code).putInt("fail_count", 0).apply();
        if (p.getInt("fail_count", 0) >= MAX_FAILURES) return;

        File part = new File(dir(c), "doravo-" + code + ".apk.part");
        File apk = new File(dir(c), "doravo-" + code + ".apk");
        File[] others = dir(c).listFiles();
        if (others != null) for (File f : others) if (!f.equals(part)) f.delete();

        download(url, part, size);
        if (!sha.equals(sha256(part))) { part.delete(); return; }
        PackageInfo info = c.getPackageManager().getPackageArchiveInfo(part.getPath(), 0);
        long fileCode = info == null ? -1 : (Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode);
        if (info == null || !c.getPackageName().equals(info.packageName) || fileCode != code) { part.delete(); return; }
        if (!part.renameTo(apk)) return;
        p.edit().putLong("ready_code", code).putString("ready_path", apk.getPath())
            .putString("ready_version", version).putLong("ready_at", System.currentTimeMillis()).apply();
    }

    private static HttpURLConnection open(String url, long from) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setInstanceFollowRedirects(true);
        h.setConnectTimeout(20_000);
        h.setReadTimeout(30_000);
        h.setRequestProperty("User-Agent", "DoravoApp/" + BuildInfo.VERSION + " (Android) updater");
        h.setRequestProperty("Cache-Control", "no-cache");
        if (from > 0) h.setRequestProperty("Range", "bytes=" + from + "-");
        return h;
    }

    private static byte[] get(String url, int max) throws Exception {
        HttpURLConnection h = open(url, 0);
        try {
            if (h.getResponseCode() != 200) throw new Exception("HTTP " + h.getResponseCode());
            InputStream in = h.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) { out.write(b, 0, n); if (out.size() > max) throw new Exception("too big"); }
            return out.toByteArray();
        } finally { h.disconnect(); }
    }

    /** Downloads to `part`, carrying on from where an interrupted download stopped. */
    private static void download(String url, File part, long size) throws Exception {
        long have = part.isFile() ? part.length() : 0;
        if (have >= size) { if (have > size) part.delete(); else return; have = 0; }
        HttpURLConnection h = open(url, have);
        try {
            int rc = h.getResponseCode();
            boolean append = have > 0 && rc == 206;
            if (rc != 200 && rc != 206) throw new Exception("HTTP " + rc);
            InputStream in = h.getInputStream();
            OutputStream out = new FileOutputStream(part, append);
            try {
                byte[] b = new byte[16384]; int n; long total = append ? have : 0;
                while ((n = in.read(b)) > 0) {
                    out.write(b, 0, n); total += n;
                    if (total > size) throw new Exception("larger than expected");
                }
            } finally { out.close(); }
        } finally { h.disconnect(); }
        if (part.length() != size) throw new Exception("incomplete");
    }

    static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new FileInputStream(f);
        try { byte[] b = new byte[16384]; int n; while ((n = in.read(b)) > 0) md.update(b, 0, n); }
        finally { in.close(); }
        StringBuilder s = new StringBuilder();
        for (byte x : md.digest()) s.append(String.format(Locale.ROOT, "%02x", x));
        return s.toString();
    }

    // ------------------------------------------------------------------ install

    /** Install the ready APK. `userPresent` = the person is looking at the app (a confirm screen may show). */
    static boolean install(Context ctx, boolean userPresent) {
        Context c = ctx.getApplicationContext();
        File apk = ready(c);
        if (apk == null || !mayInstall(c)) return false;
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo s : pi.getMySessions()) {
            try { pi.abandonSession(s.getSessionId()); } catch (Exception ignored) { }
        }
        PackageInstaller.Session session = null;
        try {
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(c.getPackageName());
            params.setSize(apk.length());
            if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int id = pi.createSession(params);
            session = pi.openSession(id);
            OutputStream out = session.openWrite("doravo.apk", 0, apk.length());
            InputStream in = new FileInputStream(apk);
            try { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n); session.fsync(out); }
            finally { in.close(); out.close(); }
            Intent status = new Intent(c, UpdateReceiver.class).setAction(ACTION_STATUS).putExtra("userPresent", userPresent);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent done = PendingIntent.getBroadcast(c, id, status, flags);
            prefs(c).edit().putLong("installing_at", System.currentTimeMillis()).apply();
            session.commit(done.getIntentSender());
            return true;
        } catch (Exception e) {
            if (session != null) try { session.abandon(); } catch (Exception ignored) { }
            failed(c, String.valueOf(e.getMessage()));
            return false;
        } finally {
            if (session != null) try { session.close(); } catch (Exception ignored) { }
        }
    }

    static void failed(Context c, String why) {
        SharedPreferences p = prefs(c);
        p.edit().putInt("fail_count", p.getInt("fail_count", 0) + 1).putString("last_error", why).apply();
    }

    // ------------------------------------------------------------------ install after leaving the app

    static void scheduleInstall(Context c) {
        if (ready(c) == null || !canInstallSilently(c)) return;
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, UpdateJob.class))
            .setMinimumLatency(INSTALL_AFTER_LEAVING_MS)
            .setOverrideDeadline(INSTALL_AFTER_LEAVING_MS + 60_000)
            .build();
        js.schedule(job);
    }

    static void cancelInstall(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(JOB_ID);
    }
}
