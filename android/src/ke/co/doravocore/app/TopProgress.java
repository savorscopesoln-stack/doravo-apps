package ke.co.doravocore.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.os.SystemClock;
import android.view.View;

/**
 * A 3 dp bar along the top for full page loads after the app has opened (update 28). Moves with the
 * real page progress, creeps on its own while the page is silent, then runs to the end and fades.
 * Page changes inside Doravo (which are not full loads) get the website's own bar instead.
 */
public class TopProgress extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private int accent, accent2;
    private float shown = 0f, target = 0f, alpha = 0f;
    private boolean active = false;
    private long lastFrame = 0, doneAt = 0;

    public TopProgress(Context c, boolean dark) {
        super(c);
        accent = Color.parseColor(dark ? "#E8A0A8" : "#8B1E2D");
        accent2 = Color.parseColor(dark ? "#B84C5C" : "#D98A95");
        setWillNotDraw(false);
    }

    /** The page switched between light and dark (1.3.0). */
    public void setDark(boolean dark) {
        accent = Color.parseColor(dark ? "#E8A0A8" : "#8B1E2D");
        accent2 = Color.parseColor(dark ? "#B84C5C" : "#D98A95");
    }

    public void start() {
        active = true; doneAt = 0; shown = 0f; target = 12f; alpha = 1f;
        postInvalidateOnAnimation();
    }

    public void progress(int pct) {
        if (!active) return;
        if (pct >= 100) { done(); return; }
        target = Math.max(target, Math.min(92f, pct));
        postInvalidateOnAnimation();
    }

    public void done() {
        if (!active) return;
        active = false; target = 100f; doneAt = SystemClock.uptimeMillis();
        postInvalidateOnAnimation();
    }

    @Override
    protected void onDraw(Canvas c) {
        long now = SystemClock.uptimeMillis();
        float dt = lastFrame == 0 ? 0.016f : Math.min(0.1f, (now - lastFrame) / 1000f);
        lastFrame = now;
        if (active) target = Math.min(92f, target + (92f - target) * 0.08f * dt); // keep creeping while quiet
        shown += (target - shown) * Math.min(1f, dt * (active ? 5f : 12f));
        if (!active && doneAt > 0 && now - doneAt > 220) alpha = Math.max(0f, alpha - dt * 4f);
        if (alpha <= 0f) { shown = 0f; lastFrame = 0; return; }
        float w = getWidth() * shown / 100f;
        p.setShader(new LinearGradient(0, 0, Math.max(1f, w), 0, accent, accent2, Shader.TileMode.CLAMP));
        p.setAlpha(Math.round(255 * alpha));
        c.drawRect(0, 0, w, getHeight(), p);
        postInvalidateOnAnimation();
    }
}
