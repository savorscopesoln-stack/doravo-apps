package ke.co.doravocore.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.SystemClock;
import android.view.View;

/**
 * A Material-style circular spinner (1.3.0): an arc that turns while it grows and shrinks.
 * In "pull" mode it follows a finger instead (pull-to-refresh): the arc grows with the pull.
 * Drawn by hand, so it costs nothing when hidden and needs no library.
 */
class Spinner extends View {
    private final Paint arc = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF r = new RectF();
    private final long t0 = SystemClock.uptimeMillis();
    private boolean spinning = true, showTrack = false;
    private float pull = 0f;    // 0..1 in pull mode
    private float stroke;

    Spinner(Context c, int color) {
        super(c);
        stroke = Ui.dp(c, 3);
        arc.setStyle(Paint.Style.STROKE);
        arc.setStrokeCap(Paint.Cap.ROUND);
        arc.setStrokeWidth(stroke);
        arc.setColor(color);
        track.setStyle(Paint.Style.STROKE);
        track.setStrokeWidth(stroke);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    void setColor(int color) { arc.setColor(color); invalidate(); }
    void setStroke(float px) { stroke = px; arc.setStrokeWidth(px); track.setStrokeWidth(px); invalidate(); }
    void setTrack(int color) { showTrack = true; track.setColor(color); invalidate(); }

    /** Follow a pull (0 = nothing, 1 = far enough to refresh). */
    void setPull(float p) { spinning = false; pull = Math.max(0f, p); invalidate(); }

    void spin() { spinning = true; postInvalidateOnAnimation(); }

    @Override
    protected void onDraw(Canvas c) {
        float pad = stroke / 2f + getPaddingLeft();
        r.set(pad, pad, getWidth() - pad, getHeight() - pad);
        if (showTrack) c.drawOval(r, track);
        if (!spinning) {
            float p = Math.min(1f, pull);
            arc.setAlpha(Math.round(255 * (0.35f + 0.65f * p)));
            c.drawArc(r, -90f + p * 200f + Math.max(0f, pull - 1f) * 160f, 10f + p * 260f, false, arc);
            return;
        }
        if (getVisibility() != VISIBLE || getAlpha() == 0f) return;
        arc.setAlpha(255);
        long t = SystemClock.uptimeMillis() - t0;
        float rot = (t % 1568) / 1568f * 360f;               // the whole thing turns
        long cycle = t / 1333;
        float f = (t % 1333) / 1333f;                         // one grow-and-shrink
        float head, tail;
        if (f < 0.5f) { tail = 0f; head = ease(f * 2f) * 250f; }
        else { head = 250f; tail = ease((f - 0.5f) * 2f) * 250f; }
        float base = (cycle * 250f) % 360f;
        c.drawArc(r, -90f + rot + base + tail, 20f + head - tail, false, arc);
        postInvalidateOnAnimation();
    }

    @Override
    protected void onVisibilityChanged(View v, int visibility) {
        super.onVisibilityChanged(v, visibility);
        if (visibility == VISIBLE && spinning) postInvalidateOnAnimation();
    }

    private static float ease(float x) { return x < 0.5f ? 4 * x * x * x : 1 - (float) Math.pow(-2 * x + 2, 3) / 2; }
}
