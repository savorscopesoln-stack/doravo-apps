package ke.co.doravocore.app;

import java.io.File;
import java.util.Locale;

/** Safe, readable names for saved downloads. */
final class FileNames {
    private FileNames() { }

    static String clean(String name, String mime) {
        String n = name == null ? "" : name.trim();
        int slash = Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\'));
        if (slash >= 0) n = n.substring(slash + 1);
        n = n.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replaceAll("\\s+", " ").trim();
        if (n.isEmpty() || n.equals(".") || n.equals("..")) n = "Doravo-document";
        if (n.length() > 120) n = n.substring(0, 120);
        if (n.indexOf('.') < 0 || n.endsWith(".bin")) {
            String ext = extensionFor(mime);
            if (!ext.isEmpty()) n = n.replaceAll("\\.bin$", "") + ext;
        }
        return n;
    }

    static String extensionFor(String mime) {
        String m = mime == null ? "" : mime.toLowerCase(Locale.ROOT);
        if (m.contains("pdf")) return ".pdf";
        if (m.contains("csv")) return ".csv";
        if (m.contains("spreadsheetml")) return ".xlsx";
        if (m.contains("ms-excel")) return ".xls";
        if (m.contains("wordprocessingml")) return ".docx";
        if (m.contains("png")) return ".png";
        if (m.contains("jpeg")) return ".jpg";
        if (m.contains("json")) return ".json";
        if (m.contains("zip")) return ".zip";
        if (m.startsWith("text/")) return ".txt";
        return "";
    }

    /** report.pdf, report (1).pdf, report (2).pdf … */
    static File unique(File dir, String name) {
        File f = new File(dir, name);
        if (!f.exists()) return f;
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name, ext = dot > 0 ? name.substring(dot) : "";
        for (int i = 1; i < 1000; i++) {
            f = new File(dir, base + " (" + i + ")" + ext);
            if (!f.exists()) return f;
        }
        return new File(dir, base + " " + System.currentTimeMillis() + ext);
    }
}
