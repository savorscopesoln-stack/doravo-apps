package ke.co.doravocore.app;

import java.net.URI;
import java.util.Locale;

/** Plain-Java rules for notifications (apps 1.4.0), kept free of Android classes so test/NotifierRulesTest.java checks them. */
final class NotifyRules {
    private NotifyRules() { }

    /** A device token is <school>.<48 lowercase hex> (backend utils/appDevices.js). */
    static boolean validToken(String t) { return t != null && t.matches("[a-z0-9_-]{1,40}\\.[a-f0-9]{48}"); }

    /** Only the Doravo server over https: doravocore.co.ke and its subdomains, or the school server's host. */
    static boolean validApi(String api) {
        if (api == null || !api.startsWith("https://")) return false;
        try {
            URI u = new URI(api);
            if (!"https".equals(u.getScheme()) || u.getUserInfo() != null) return false;
            String host = u.getHost();
            if (host == null) return false;
            host = host.toLowerCase(Locale.ROOT);
            return host.equals("doravocore.co.ke") || host.endsWith(".doravocore.co.ke") || host.endsWith(".onrender.com") || host.endsWith(".azurewebsites.net");
        } catch (Exception e) { return false; }
    }

    /** The page a tap opens: a path on the Doravo site only. */
    static String safePath(String path) {
        return path != null && path.startsWith("/") && !path.startsWith("//") && !path.contains("\\") && path.length() < 200 ? path : "/notifications";
    }
}
