package ke.co.doravocore.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Phone notifications and the counter on the app icon (apps 1.4.0, website update 31).
 *
 * After sign-in the page gives the app a DEVICE TOKEN (backend utils/appDevices.js: "<school>.<48 hex>", only its
 * hash is kept on the server). The app then asks GET /api/app-devices/feed every 15 minutes (Android's shortest
 * background interval), when it is opened, and when the page's own counter goes up. New unread notifications appear
 * in the phone's notification centre; every one carries the unread count (Notification.setNumber), which is the
 * number most launchers show on the Doravo icon. When nothing is unread any more they are removed.
 *
 * Signing out forgets the token (and tells the server), cancels the background check and clears the notifications.
 * No Firebase, no Google services: works on every phone, including ones without Google Play.
 */
final class Notifier {
    static final String CHANNEL = "doravo-notices";
    private static final int JOB_ID = 4711;
    private static final String TAG = "doravo";
    private static final long PERIOD_MS = 15 * 60 * 1000L;

    private Notifier() { }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("doravo-notify", Context.MODE_PRIVATE); }

    static boolean active(Context c) { return !prefs(c).getString("token", "").isEmpty(); }

    static boolean validToken(String t) { return NotifyRules.validToken(t); }
    static boolean validApi(String api) { return NotifyRules.validApi(api); }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "School notifications", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Messages, results, fees and reminders from your school");
        ch.setShowBadge(true);
        nm.createNotificationChannel(ch);
    }

    /** Signed in: keep the token, start the background check and look once now. */
    static void start(Context c, String token, String api, String path) {
        if (!validToken(token) || !validApi(api)) return;
        SharedPreferences p = prefs(c);
        String old = p.getString("token", "");
        SharedPreferences.Editor e = p.edit().putString("token", token).putString("api", api.replaceAll("/+$", ""))
            .putString("path", NotifyRules.safePath(path));
        if (!token.equals(old)) e.remove("after");   // a new person: start from now, never show the last person's notices
        e.apply();
        if (!token.equals(old)) cancelAll(c);
        ensureChannel(c);
        schedule(c);
        pollSoon(c);
    }

    /** Signed out: forget everything; the server forgets the token too. */
    static void stop(final Context c) {
        SharedPreferences p = prefs(c);
        final String token = p.getString("token", ""), api = p.getString("api", "");
        p.edit().clear().apply();
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(JOB_ID);
        cancelAll(c);
        if (validToken(token) && validApi(api)) {
            new Thread(new Runnable() { public void run() {
                try {
                    HttpURLConnection h = (HttpURLConnection) new URL(api + "/app-devices").openConnection();
                    h.setRequestMethod("DELETE");
                    h.setRequestProperty("Authorization", "Device " + token);
                    h.setConnectTimeout(15000); h.setReadTimeout(15000);
                    h.getResponseCode();
                    h.disconnect();
                } catch (Exception ignored) { /* the token expires on its own after 90 days */ }
            }}).start();
        }
    }

    static void schedule(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == JOB_ID) return;   // already planned
        JobInfo.Builder b = new JobInfo.Builder(JOB_ID, new ComponentName(c, NotifyJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(PERIOD_MS)
            .setPersisted(true);   // survives a restart of the phone (RECEIVE_BOOT_COMPLETED)
        try { js.schedule(b.build()); } catch (Exception ignored) { }
    }

    /** The page's counter changed: the same number on the app icon; 0 = everything read, clear the notices. */
    static void badge(Context c, int count) {
        SharedPreferences p = prefs(c);
        int before = p.getInt("count", 0);
        p.edit().putInt("count", count).apply();
        if (count <= 0) cancelAll(c);
        else if (count > before && active(c)) pollSoon(c);
    }

    private static long lastPoll = 0;
    static void pollSoon(final Context c) {
        long now = System.currentTimeMillis();
        if (now - lastPoll < 20000) return;   // the page and the app opening at once: one look is enough
        lastPoll = now;
        final Context app = c.getApplicationContext();
        new Thread(new Runnable() { public void run() { poll(app); } }).start();
    }

    /** One look at the server. Safe on any thread except the main one. */
    static synchronized void poll(Context c) {
        SharedPreferences p = prefs(c);
        String token = p.getString("token", ""), api = p.getString("api", "");
        if (!validToken(token) || !validApi(api)) return;
        long after = p.getLong("after", -1);
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(api + "/app-devices/feed" + (after >= 0 ? "?after=" + after : "")).openConnection();
            h.setRequestProperty("Authorization", "Device " + token);
            h.setRequestProperty("Accept", "application/json");
            h.setRequestProperty("User-Agent", "DoravoApp/" + BuildInfo.VERSION + " (Android)");
            h.setConnectTimeout(20000); h.setReadTimeout(30000);   // a sleeping server takes a while to wake
            int code = h.getResponseCode();
            if (code == 404) { if (token.equals(prefs(c).getString("token", ""))) { prefs(c).edit().clear().apply(); cancelAll(c); } return; }
            if (code != 200) return;
            JSONObject o = new JSONObject(read(h.getInputStream()));
            if (!token.equals(prefs(c).getString("token", ""))) return;   // signed out while asking
            int unread = o.optInt("unread", 0);
            long latest = o.optLong("latestId", 0);
            JSONArray items = o.optJSONArray("items");
            p.edit().putLong("after", Math.max(after, latest)).putInt("count", unread).apply();
            if (unread <= 0) { cancelAll(c); return; }
            if (items != null) {
                for (int i = items.length() - 1; i >= 0; i--) {   // oldest first, so the newest ends on top
                    JSONObject it = items.optJSONObject(i);
                    if (it != null && it.optLong("id", 0) > after) show(c, it, unread, p.getString("path", "/notifications"));
                }
            }
            renumber(c, unread);
        } catch (Exception ignored) {
            // offline or a slow server: the next look tries again
        } finally {
            if (h != null) h.disconnect();
        }
    }

    private static String read(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[8192]; int n; long total = 0;
        while ((n = in.read(b)) > 0) { out.write(b, 0, n); total += n; if (total > 256 * 1024) break; }
        in.close();
        return out.toString("UTF-8");
    }

    static Notification.Builder builder(Context c) {
        return Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
    }

    private static void show(Context c, JSONObject it, int unread, String path) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        ensureChannel(c);
        long id = it.optLong("id", 0);
        String title = it.optString("title", "Notification");
        String msg = it.optString("message", "");
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www." + MainActivity.SITE + NotifyRules.safePath(path)), c, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, (int) (id % Integer.MAX_VALUE), open,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        Notification.Builder b = builder(c)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(0xFF8B1E2D)
            .setContentTitle(title)
            .setContentText(msg)
            .setStyle(new Notification.BigTextStyle().bigText(msg))
            .setNumber(unread)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .setGroup(TAG)
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setShowWhen(true);
        if (Build.VERSION.SDK_INT < 26) b.setDefaults(Notification.DEFAULT_SOUND | Notification.DEFAULT_VIBRATE);
        try { nm.notify(TAG, (int) (id % Integer.MAX_VALUE), b.build()); } catch (SecurityException ignored) { /* notifications not allowed */ }
    }

    /** Every notice carries the current unread count (the icon's number on most launchers). */
    private static void renumber(Context c, int unread) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || Build.VERSION.SDK_INT < 23) return;
        try {
            for (StatusBarNotification s : nm.getActiveNotifications()) {
                if (!TAG.equals(s.getTag())) continue;
                Notification n = s.getNotification();
                if (n.number == unread) continue;
                n.number = unread;
                nm.notify(TAG, s.getId(), n);
            }
        } catch (Exception ignored) { }
    }

    static void cancelAll(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            if (Build.VERSION.SDK_INT >= 23) { for (StatusBarNotification s : nm.getActiveNotifications()) if (TAG.equals(s.getTag())) nm.cancel(TAG, s.getId()); }
            else nm.cancelAll();
        } catch (Exception ignored) { }
    }
}
