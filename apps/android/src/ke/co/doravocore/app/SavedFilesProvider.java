package ke.co.doravocore.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;

/**
 * Lets a PDF viewer open a file the app saved, on Android 7 to 9 (Android 10+ uses the Downloads
 * collection instead). Read-only, and only files inside the two Doravo download folders.
 */
public class SavedFilesProvider extends ContentProvider {
    static final String AUTHORITY = "ke.co.doravocore.app.files";

    static Uri uriFor(Context c, File f) {
        String kind = f.getAbsolutePath().startsWith(appDir(c).getAbsolutePath()) ? "app" : "public";
        return new Uri.Builder().scheme("content").authority(AUTHORITY).appendPath(kind).appendPath(f.getName()).build();
    }

    private static File appDir(Context c) { return new File(c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Doravo"); }
    @SuppressWarnings("deprecation")
    private static File publicDir() { return new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Doravo"); }

    private File fileFor(Uri uri) throws FileNotFoundException {
        if (uri.getPathSegments().size() != 2) throw new FileNotFoundException();
        File dir = "app".equals(uri.getPathSegments().get(0)) ? appDir(getContext()) : publicDir();
        File f = new File(dir, uri.getPathSegments().get(1));
        try {
            if (!f.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) throw new FileNotFoundException();
        } catch (IOException e) {
            throw new FileNotFoundException();
        }
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(fileFor(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) { return MainActivity.guessMime(uri.getLastPathSegment()); }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
        try {
            File f = fileFor(uri);
            MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
            c.addRow(new Object[]{f.getName(), f.length()});
            return c;
        } catch (FileNotFoundException e) {
            return null;
        }
    }

    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
