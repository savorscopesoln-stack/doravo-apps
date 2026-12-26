// Update 30: checks the in-app updater's rules with Java's own regex engine (the one Android uses).
// The patterns are read from src/.../Updater.java, so the test always checks the real code.
// Run from apps/android:  java test/UpdaterRulesTest.java      (JDK 17+)
import java.nio.file.*;
import java.util.regex.*;

public class UpdaterRulesTest {
    static int pass = 0, fail = 0;
    static void check(String name, boolean ok) {
        if (ok) pass++; else fail++;
        System.out.println((ok ? "PASS " : "FAIL ") + name);
    }
    static String javaString(String src, String field) {
        Matcher m = Pattern.compile(field + "\\s*=\\s*Pattern\\.compile\\(\\s*((?:\"(?:[^\"\\\\]|\\\\.)*\"\\s*\\+?\\s*)+)", Pattern.DOTALL).matcher(src);
        if (!m.find()) throw new IllegalStateException(field + " not found in Updater.java");
        StringBuilder out = new StringBuilder();
        Matcher lit = Pattern.compile("\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(m.group(1));
        while (lit.find()) out.append(lit.group(1).replace("\\\\", "\\").replace("\\\"", "\""));
        return out.toString();
    }
    public static void main(String[] a) throws Exception {
        String src = Files.readString(Path.of("src/ke/co/doravocore/app/Updater.java"));
        Pattern allowed = Pattern.compile(javaString(src, "ALLOWED_URL"), Pattern.CASE_INSENSITIVE);
        Pattern busy = Pattern.compile(javaString(src, "BUSY_PAGE"));
        String site = "https://www.doravocore.co.ke";

        check("APK from GitHub releases of doravo-apps is allowed",
            allowed.matcher("https://github.com/savorscopesoln-stack/doravo-apps/releases/download/v1.2.0/Doravo-Core-1.2.0.apk").matches());
        check("APK from the Doravo site is allowed", allowed.matcher(site + "/app-updates/android/Doravo-Core.apk").matches()
            && allowed.matcher("https://doravocore.co.ke/x.apk").matches());
        check("other GitHub repositories are refused", !allowed.matcher("https://github.com/someone/doravo-apps/releases/download/v9/x.apk").matches()
            && !allowed.matcher("https://github.com/savorscopesoln-stack/doravo-apps-evil/releases/download/v9/x.apk").matches());
        check("look-alike hosts and plain http are refused", !allowed.matcher("https://www.doravocore.co.ke.evil.com/x.apk").matches()
            && !allowed.matcher("http://www.doravocore.co.ke/x.apk").matches()
            && !allowed.matcher("https://evil.com/?https://www.doravocore.co.ke/x.apk").matches());

        String[] busyPages = { "/take-assessment", "/take-assessment/12", "/student/take-assessment/abc?x=1", "/exam-room",
            "/student/courses/7/quizzes/3", "/student/courses/7/quizzes/3/" };
        boolean allBusy = true;
        for (String p : busyPages) allBusy &= busy.matcher(site + p).find();
        check("exam, e-assessment and quiz pages count as busy (no background install)", allBusy);
        String[] freePages = { "/student/dashboard", "/student/courses/7", "/student/courses/7/quizzes", "/teacher/e-assessments",
            "/admin/take-assessments-report", "/student/courses/7/quizzes/3/results" };
        boolean noneBusy = true;
        for (String p : freePages) { boolean b = busy.matcher(site + p).find(); if (b) System.out.println("   busy by mistake: " + p); noneBusy &= !b; }
        check("ordinary pages are not busy", noneBusy);

        Path manifest = Path.of("../release/out/latest-android.json");
        if (Files.exists(manifest)) {
            String m = Files.readString(manifest);
            String props = Files.readString(Path.of("app.properties"));
            Matcher code = Pattern.compile("\"versionCode\"\\s*:\\s*(\\d+)").matcher(m);
            Matcher url = Pattern.compile("\"url\"\\s*:\\s*\"([^\"]+)\"").matcher(m);
            Matcher pc = Pattern.compile("versionCode\\s*=\\s*(\\d+)").matcher(props);
            check("release manifest: versionCode matches app.properties", code.find() && pc.find() && code.group(1).equals(pc.group(1)));
            check("release manifest: the APK address is one the app accepts", url.find() && allowed.matcher(url.group(1)).matches());
        } else {
            System.out.println("SKIP release manifest (run node apps/release/publish.mjs --dry-run first)");
        }
        System.out.println(pass + "/" + (pass + fail) + " passed");
        System.exit(fail == 0 ? 0 : 1);
    }
}
