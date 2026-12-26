// Apps 1.4.0: checks the notification rules (src/.../NotifyRules.java) by compiling the real file.
// Run from apps/android:  java test/NotifierRulesTest.java      (JDK 17+)
import java.lang.reflect.Method;
import java.net.URLClassLoader;
import java.nio.file.*;
import javax.tools.ToolProvider;

public class NotifierRulesTest {
    static int pass = 0, fail = 0;
    static void check(String name, boolean ok) { if (ok) pass++; else fail++; System.out.println((ok ? "PASS " : "FAIL ") + name); }
    public static void main(String[] a) throws Exception {
        Path out = Files.createTempDirectory("notifyrules");
        int rc = ToolProvider.getSystemJavaCompiler().run(null, null, null, "-d", out.toString(), "src/ke/co/doravocore/app/NotifyRules.java");
        if (rc != 0) throw new IllegalStateException("NotifyRules.java does not compile");
        Class<?> c = new URLClassLoader(new java.net.URL[]{ out.toUri().toURL() }).loadClass("ke.co.doravocore.app.NotifyRules");
        Method tok = c.getDeclaredMethod("validToken", String.class), api = c.getDeclaredMethod("validApi", String.class), path = c.getDeclaredMethod("safePath", String.class);
        tok.setAccessible(true); api.setAccessible(true); path.setAccessible(true);
        String hex = "0123456789abcdef0123456789abcdef0123456789abcdef";
        check("a device token is <school>.<48 lowercase hex>", (boolean) tok.invoke(null, "default." + hex) && (boolean) tok.invoke(null, "asumbi_2." + hex));
        check("anything else is refused", !(boolean) tok.invoke(null, "default." + hex.toUpperCase()) && !(boolean) tok.invoke(null, "default." + hex.substring(1))
            && !(boolean) tok.invoke(null, (Object) null) && !(boolean) tok.invoke(null, "Default." + hex) && !(boolean) tok.invoke(null, "a/b." + hex));
        check("the Doravo server over https is allowed", (boolean) api.invoke(null, "https://www.doravocore.co.ke/api") && (boolean) api.invoke(null, "https://api.doravocore.co.ke/api")
            && (boolean) api.invoke(null, "https://asumbi-backend.onrender.com/api"));
        check("http, look-alike hosts and user@host are refused", !(boolean) api.invoke(null, "http://www.doravocore.co.ke/api")
            && !(boolean) api.invoke(null, "https://www.doravocore.co.ke.evil.com/api") && !(boolean) api.invoke(null, "https://evildoravocore.co.ke/api")
            && !(boolean) api.invoke(null, "https://www.doravocore.co.ke@evil.com/api") && !(boolean) api.invoke(null, (Object) null));
        check("a tap opens a page of the Doravo site only", "/student/notifications".equals(path.invoke(null, "/student/notifications"))
            && "/notifications".equals(path.invoke(null, "//evil.com")) && "/notifications".equals(path.invoke(null, "https://evil.com"))
            && "/notifications".equals(path.invoke(null, (Object) null)) && "/notifications".equals(path.invoke(null, "/\\evil.com")));
        System.out.println(pass + "/" + (pass + fail) + " passed");
        System.exit(fail == 0 ? 0 : 1);
    }
}
