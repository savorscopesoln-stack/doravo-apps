package ke.co.doravocore.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;

/**
 * The loading screen shown from the moment the app opens until the Doravo page has drawn (update 28).
 * Same look as the website's own loading screen (index.html): the Doravo mark breathing inside two
 * spinning rings with an orbiting comet, changing status lines, a progress bar fed by the real page
 * progress and, on a slow line, tips about Doravo. After 35 seconds a Try again button appears.
 * Drawn by hand on a Canvas so it starts instantly, before the web engine is ready.
 */
public class LoaderView extends FrameLayout {

    static final String[] MSG = {
        "Connecting to your school\u2026", "Getting your dashboard ready\u2026", "Loading your timetable and results\u2026",
        "Bringing in the latest updates\u2026", "Almost there\u2026"
    };
    static final String SLOW = "Still loading, hang on\u2026";   // 1.6.0: calm wording, no alarm about the connection
    static final String[] TIPS = {
        "Once you have signed in, your timetable, results and fees open even without internet.",
        "Press Guides on any page and Doravo shows you how, step by step, on the real screen.",
        "Every Doravo document has a QR code. Anyone can scan it to check that it is genuine.",
        "Report cards and receipts you download are saved in Downloads, in a folder called Doravo.",
        "Parents and students can pay fees with M-Pesa straight from the student portal.",
        "Teachers: schemes of work fill themselves from the KICD curriculum designs.",
        "Exams can run with no internet at all and send their results when the line is back."
    };
    static final long SLOW_AFTER_MS = 6000, RETRY_AFTER_MS = 35000, MSG_EVERY_MS = 2400, TIP_EVERY_MS = 5500;

    private final Anim anim;
    private final Button retry;
    private final long t0 = SystemClock.uptimeMillis();
    private volatile int pageProgress = 0;
    private boolean running = true;

    public LoaderView(Context c, boolean dark, final Runnable onRetry) {
        super(c);
        anim = new Anim(c, dark);
        addView(anim, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        retry = new Button(c);
        retry.setText("Try again");
        Ui.styleButton(retry, Ui.palette(dark), false);   // 1.3.0: outlined pill with a ripple
        retry.setVisibility(View.GONE);
        retry.setOnClickListener(new OnClickListener() {
            @Override public void onClick(View v) { Ui.haptic(v, Ui.TICK); retry.setVisibility(View.GONE); onRetry.run(); }
        });
        LayoutParams lp = new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        lp.bottomMargin = Math.round(56 * c.getResources().getDisplayMetrics().density);
        addView(retry, lp);
        setClickable(true); // taps do not fall through to the page underneath
        setContentDescription("Loading Doravo Core");
    }

    /** Real page progress, 0 to 100 (WebChromeClient.onProgressChanged). */
    public void setProgress(int p) { if (p > pageProgress) pageProgress = p; }

    /** A fresh load started (Try again): progress and tips start over. */
    public void restart() { pageProgress = 0; anim.restart(); }

    public void stop() { running = false; }

    // ------------------------------------------------------------------ the drawing
    private class Anim extends View {
        final float d;
        final int bg, text, muted, ring, accent, accent2, glow, card;
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        final Paint glowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        final Paint markPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        final TextPaint title = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        final TextPaint line = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        final TextPaint small = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        final TextPaint smallBold = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        final RectF r = new RectF();
        Bitmap mark; Rect markSrc;
        // 1.4.0: our photo, faint, behind the Doravo mark and the spinner (res/drawable-nodpi/loading_photo.jpg: inside the app)
        Bitmap photo; final Rect photoSrc = new Rect(); final RectF photoDst = new RectF();
        final Paint photoPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG); int photoAlpha;
        float shownProgress = 6f, creep = 6f;
        long started = SystemClock.uptimeMillis(), lastFrame = 0;
        int msgIndex = 0; long msgAt = started; String msgShown = MSG[0], msgNext = null;
        int tipIndex = (int) (Math.random() * TIPS.length); long tipAt = 0; String tipNext = null;
        boolean slow = false; long slowAt = 0;
        boolean retryPosted = false;
        StaticLayout tipLayout; String tipLayoutFor; int tipLayoutWidth;

        Anim(Context c, boolean dark) {
            super(c);
            d = c.getResources().getDisplayMetrics().density;
            float sp = c.getResources().getDisplayMetrics().scaledDensity;
            bg = Color.parseColor(dark ? "#0F1115" : "#F8FAFC");
            text = Color.parseColor(dark ? "#FFFFFF" : "#0B0F19");
            muted = Color.parseColor(dark ? "#9198A6" : "#64748B");
            ring = Color.parseColor(dark ? "#323844" : "#E2E5EA");
            accent = Color.parseColor(dark ? "#E8A0A8" : "#8B1E2D");
            accent2 = Color.parseColor(dark ? "#B84C5C" : "#D98A95");
            glow = dark ? Color.argb(26, 232, 160, 168) : Color.argb(23, 139, 30, 45);
            card = Color.parseColor(dark ? "#171A21" : "#FFFFFF");
            title.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
            title.setTextSize(21 * sp);
            title.setTextAlign(Paint.Align.LEFT);
            line.setTextSize(13.5f * sp);
            line.setColor(muted);
            line.setTextAlign(Paint.Align.CENTER);
            small.setTextSize(12.5f * sp);
            small.setColor(muted);
            smallBold.setTextSize(13 * sp);
            smallBold.setColor(text);
            smallBold.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
            smallBold.setTextAlign(Paint.Align.CENTER);
            try {
                mark = BitmapFactory.decodeResource(c.getResources(), R.mipmap.ic_launcher_foreground);
                if (mark != null) {
                    // the mark sits inside the adaptive-icon padding: (114,100)-(334,332) of 432
                    int w = mark.getWidth(), h = mark.getHeight();
                    markSrc = new Rect(w * 114 / 432, h * 100 / 432, w * 334 / 432, h * 332 / 432);
                }
            } catch (Throwable e) { mark = null; }
            if (dark) markPaint.setColorFilter(new PorterDuffColorFilter(accent, PorterDuff.Mode.SRC_IN));
            try {
                BitmapFactory.Options o = new BitmapFactory.Options();
                o.inPreferredConfig = Bitmap.Config.RGB_565;   // half the memory; it is shown faint anyway
                int screen = Math.max(c.getResources().getDisplayMetrics().widthPixels, c.getResources().getDisplayMetrics().heightPixels);
                o.inSampleSize = screen < 900 ? 2 : 1;
                photo = BitmapFactory.decodeResource(c.getResources(), R.drawable.loading_photo, o);
            } catch (Throwable e) { photo = null; }
            photoAlpha = dark ? 22 : 30;   // about 9 % / 12 %
            setLayerType(View.LAYER_TYPE_HARDWARE, null);
        }

        void restart() {
            started = SystemClock.uptimeMillis();
            shownProgress = 6f; creep = 6f; msgIndex = 0; msgShown = MSG[0]; msgNext = null; msgAt = started;
            slow = false; tipNext = null; retryPosted = false;
            postInvalidateOnAnimation();
        }

        private float wave(float t, float period) { return (float) (0.5 - 0.5 * Math.cos(2 * Math.PI * (t % period) / period)); }

        /** Text fade: 1 -> 0 in the first 300 ms after a change, then the new text 0 -> 1. */
        private float fade(long since) {
            if (since < 300) return 1f - since / 300f;
            if (since < 600) return (since - 300) / 300f;
            return 1f;
        }

        @Override
        protected void onSizeChanged(int w, int h, int ow, int oh) {
            float cx = w / 2f, cy = h * 0.40f;
            glowPaint.setShader(new RadialGradient(cx, cy, Math.max(1f, Math.min(w, h) * 0.46f), glow, Color.TRANSPARENT, Shader.TileMode.CLAMP));
            if (photo != null && w > 0 && h > 0) {   // fill the screen, keep the face in view (crop from the top fifth)
                int pw = photo.getWidth(), ph = photo.getHeight();
                float scale = Math.max(w / (float) pw, h / (float) ph);
                int sw = Math.round(w / scale), sh = Math.round(h / scale);
                int sx = (pw - sw) / 2, sy = Math.round((ph - sh) * 0.22f);
                photoSrc.set(sx, sy, sx + sw, sy + sh);
                photoDst.set(0, 0, w, h);
            }
        }

        @Override
        protected void onDraw(Canvas c) {
            long now = SystemClock.uptimeMillis();
            float t = (now - t0) / 1000f;
            long since = now - started;
            int w = getWidth(), h = getHeight();
            float cx = w / 2f, cy = h * 0.40f;

            // state: progress, status line, slow-line tips
            float dt = lastFrame == 0 ? 0.016f : Math.min(0.1f, (now - lastFrame) / 1000f);
            lastFrame = now;
            creep += (94f - creep) * (since < 3000 ? 0.25f : 0.075f) * dt;
            float target = Math.max(creep, Math.min(97f, pageProgress * 0.97f));
            shownProgress += (target - shownProgress) * Math.min(1f, dt * 4f);
            if (!slow && since > SLOW_AFTER_MS) { slow = true; slowAt = now; msgNext = SLOW; msgAt = now; tipAt = now; }
            else if (!slow && now - msgAt > MSG_EVERY_MS && msgIndex < MSG.length - 1) { msgIndex++; msgNext = MSG[msgIndex]; msgAt = now; }
            if (msgNext != null && now - msgAt >= 300) { msgShown = msgNext; msgNext = null; }
            if (slow && now - tipAt > TIP_EVERY_MS) { tipAt = now; tipNext = TIPS[(tipIndex + 1) % TIPS.length]; }
            if (tipNext != null && now - tipAt >= 300) { tipIndex = (tipIndex + 1) % TIPS.length; tipNext = null; }
            if (since > RETRY_AFTER_MS && !retryPosted) { retryPosted = true; post(new Runnable() { public void run() {
                retry.setVisibility(View.VISIBLE); retry.setAlpha(0f); retry.setTranslationY(16 * d);
                retry.animate().alpha(1f).translationY(0f).setDuration(320).setInterpolator(Ui.ENTER).start();
            } }); }

            // background and glow
            c.drawColor(bg);
            if (photo != null && !photoSrc.isEmpty()) {
                photoPaint.setAlpha(Math.round(photoAlpha * Math.min(1f, (now - t0) / 900f)));   // fades in
                c.drawBitmap(photo, photoSrc, photoDst, photoPaint);
            }
            c.drawRect(0, 0, w, h, glowPaint);

            // halo
            p.setStyle(Paint.Style.FILL);
            p.setColor(glow);
            float halo = 44 * d * (0.86f + 0.24f * wave(t, 2.4f));
            c.drawCircle(cx, cy, halo, p);

            // track ring
            float R1 = 65 * d, R2 = 52 * d, RO = 71 * d;
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeWidth(3 * d);
            p.setColor(ring);
            c.drawCircle(cx, cy, R1, p);

            // main arc: spins and stretches
            float ph = (t % 2.8f) / 2.8f;
            float sweep = 22f + 190f * wave(t, 2.8f);
            float start = (t * 240f + ph * 360f) % 360f;
            p.setStrokeWidth(4.5f * d);
            p.setColor(accent);
            r.set(cx - R1, cy - R1, cx + R1, cy + R1);
            c.drawArc(r, start, sweep, false, p);

            // inner arc, the other way
            p.setStrokeWidth(3 * d);
            p.setColor(accent2);
            r.set(cx - R2, cy - R2, cx + R2, cy + R2);
            c.drawArc(r, (-t * 150f) % 360f, 70f, false, p);

            // orbiting comet
            p.setStyle(Paint.Style.FILL);
            float a0 = t * 112.5f;
            float[] lag = {0f, -14f, -27f}, rad = {4.5f, 3.2f, 2.2f}; int[] alpha = {255, 128, 64};
            for (int i = 0; i < 3; i++) {
                double a = Math.toRadians(a0 + lag[i] - 90);
                p.setColor(accent);
                p.setAlpha(alpha[i]);
                c.drawCircle(cx + (float) Math.cos(a) * RO, cy + (float) Math.sin(a) * RO, rad[i] * d, p);
            }
            p.setAlpha(255);

            // the Doravo mark, breathing
            if (mark != null) {
                float s = 0.95f + 0.10f * wave(t, 2.4f);
                float mw = 58 * d * s, mh = mw * 232f / 220f;
                r.set(cx - mw / 2, cy - mh / 2, cx + mw / 2, cy + mh / 2);
                c.drawBitmap(mark, markSrc, r, markPaint);
            }

            // "Doravo Core"
            float y = cy + 102 * d;
            String a = "Doravo ", b = "Core";
            float wa = title.measureText(a), wb = title.measureText(b);
            float x = cx - (wa + wb) / 2;
            title.setColor(text);
            c.drawText(a, x, y, title);
            title.setColor(accent);
            c.drawText(b, x + wa, y, title);

            // status line
            float ma = msgNext != null ? fade(now - msgAt) : (now - msgAt < 600 ? fade(now - msgAt) : 1f);
            line.setAlpha(Math.round(255 * ma));
            c.drawText(msgShown, cx, y + 28 * d + (1 - ma) * 6 * d, line);
            line.setAlpha(255);

            // progress bar with a moving shine
            float bw = 200 * d, bh = 4 * d, bx = cx - bw / 2, by = y + 50 * d;
            p.setColor(ring);
            r.set(bx, by, bx + bw, by + bh);
            c.drawRoundRect(r, bh / 2, bh / 2, p);
            float fw = Math.max(bh, bw * shownProgress / 100f);
            p.setShader(new LinearGradient(bx, 0, bx + fw, 0, accent, accent2, Shader.TileMode.CLAMP));
            r.set(bx, by, bx + fw, by + bh);
            c.drawRoundRect(r, bh / 2, bh / 2, p);
            float sh = ((t % 1.6f) / 1.6f) * (bw + 60 * d) - 60 * d;
            p.setShader(new LinearGradient(bx + sh, 0, bx + sh + 60 * d, 0, new int[]{Color.TRANSPARENT, Color.argb(140, 255, 255, 255), Color.TRANSPARENT}, null, Shader.TileMode.CLAMP));
            c.save();
            c.clipRect(bx, by, bx + fw, by + bh);
            c.drawRect(bx, by, bx + bw, by + bh, p);
            c.restore();
            p.setShader(null);

            // tips card on a slow line
            if (slow) {
                float ca = Math.min(1f, (now - slowAt) / 500f);
                float cw = Math.min(320 * d, w - 48 * d);
                int tw = Math.round(cw - 32 * d);
                String tip = TIPS[tipIndex];
                if (tipLayout == null || !tip.equals(tipLayoutFor) || tipLayoutWidth != tw) {
                    tipLayout = new StaticLayout(tip, small, tw, Layout.Alignment.ALIGN_CENTER, 1.15f, 0f, false);
                    tipLayoutFor = tip; tipLayoutWidth = tw;
                }
                float ch = 12 * d + 20 * d + tipLayout.getHeight() + 12 * d;
                float top = by + 26 * d + (1 - ca) * 8 * d;
                r.set(cx - cw / 2, top, cx + cw / 2, top + ch);
                p.setStyle(Paint.Style.FILL);
                p.setColor(card);
                p.setAlpha(Math.round(255 * ca));
                c.drawRoundRect(r, 12 * d, 12 * d, p);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(1 * d);
                p.setColor(ring);
                p.setAlpha(Math.round(255 * ca));
                c.drawRoundRect(r, 12 * d, 12 * d, p);
                p.setAlpha(255);
                smallBold.setAlpha(Math.round(255 * ca));
                c.drawText("While you wait", cx, top + 12 * d + 14 * d, smallBold);
                float ta = ca * (tipNext != null ? fade(now - tipAt) : (now - tipAt < 600 && tipAt != slowAt ? fade(now - tipAt) : 1f));
                small.setAlpha(Math.round(255 * ta));
                c.save();
                c.translate(cx - tw / 2f, top + 12 * d + 22 * d);
                tipLayout.draw(c);
                c.restore();
                small.setAlpha(255);
                smallBold.setAlpha(255);
            }

            if (running && isShown()) postInvalidateOnAnimation();
        }
    }
}
