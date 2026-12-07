package ke.co.doravocore.app;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.animation.Interpolator;
import android.view.animation.PathInterpolator;
import android.widget.TextView;

/**
 * Shared look of the app's own screens (1.3.0): colours for the light and dark Doravo themes, rounded
 * buttons with a ripple, the standard Material motion curves and haptic feedback. The website itself
 * draws everything else.
 */
final class Ui {
    private Ui() { }

    /** Material 3 "emphasized decelerate": things that arrive. */
    static final Interpolator ENTER = new PathInterpolator(0.05f, 0.7f, 0.1f, 1f);
    /** Material 3 "emphasized accelerate": things that leave. */
    static final Interpolator EXIT = new PathInterpolator(0.3f, 0f, 0.8f, 0.15f);
    /** Material 3 "standard": things that move on screen. */
    static final Interpolator MOVE = new PathInterpolator(0.2f, 0f, 0f, 1f);

    /** The colours of one theme. */
    static final class Palette {
        final boolean dark;
        final int bg, surface, surface2, text, muted, line, accent, accentSoft, button, onButton,
                  snackBg, snackText, snackAction, success, danger, scrim;
        Palette(boolean dark) {
            this.dark = dark;
            bg = Color.parseColor(dark ? "#0F1115" : "#F8FAFC");
            surface = Color.parseColor(dark ? "#171A21" : "#FFFFFF");
            surface2 = Color.parseColor(dark ? "#1F232C" : "#F1F5F9");
            text = Color.parseColor(dark ? "#F1F5F9" : "#0F172A");
            muted = Color.parseColor(dark ? "#9198A6" : "#64748B");
            line = Color.parseColor(dark ? "#2A2F3A" : "#E2E8F0");
            accent = Color.parseColor(dark ? "#E8A0A8" : "#8B1E2D");
            accentSoft = dark ? Color.argb(40, 232, 160, 168) : Color.argb(26, 139, 30, 45);
            button = Color.parseColor(dark ? "#B84C5C" : "#8B1E2D");
            onButton = Color.WHITE;
            snackBg = Color.parseColor(dark ? "#E9ECF2" : "#1E222B");
            snackText = Color.parseColor(dark ? "#0F172A" : "#F8FAFC");
            snackAction = Color.parseColor(dark ? "#8B1E2D" : "#F4B4BC");
            success = Color.parseColor(dark ? "#4ADE80" : "#16A34A");
            danger = Color.parseColor(dark ? "#F87171" : "#DC2626");
            scrim = Color.argb(dark ? 150 : 110, 0, 0, 0);
        }
    }

    static Palette palette(boolean dark) { return new Palette(dark); }

    static int dp(Context c, float v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }

    static GradientDrawable rounded(int color, float radiusPx) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(radiusPx);
        return g;
    }

    /** A filled, rounded background with a ripple on press. */
    static Drawable pressable(int fill, int rippleColor, float radiusPx) {
        GradientDrawable mask = rounded(Color.WHITE, radiusPx);
        return new RippleDrawable(ColorStateList.valueOf(rippleColor), fill == Color.TRANSPARENT ? null : rounded(fill, radiusPx), mask);
    }

    /** A round ripple for icon buttons. */
    static Drawable roundRipple(int rippleColor) {
        GradientDrawable mask = new GradientDrawable();
        mask.setShape(GradientDrawable.OVAL);
        mask.setColor(Color.WHITE);
        return new RippleDrawable(ColorStateList.valueOf(rippleColor), null, mask);
    }

    /** A pill button: filled (primary) or outlined (secondary). */
    static void styleButton(TextView b, Palette p, boolean primary) {
        Context c = b.getContext();
        b.setAllCaps(false);
        b.setTextSize(15);
        b.setTypeface(android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL));
        b.setGravity(android.view.Gravity.CENTER);
        b.setMinHeight(dp(c, 48));
        b.setMinimumHeight(dp(c, 48));
        b.setPadding(dp(c, 24), 0, dp(c, 24), 0);
        b.setStateListAnimator(null);
        float r = dp(c, 24);
        if (primary) {
            b.setTextColor(p.onButton);
            b.setBackground(pressable(p.button, Color.argb(70, 255, 255, 255), r));
            if (Build.VERSION.SDK_INT >= 21) b.setElevation(dp(c, 2));
        } else {
            GradientDrawable g = rounded(Color.TRANSPARENT, r);
            g.setStroke(dp(c, 1), p.accent);
            b.setTextColor(p.accent);
            b.setBackground(new RippleDrawable(ColorStateList.valueOf(p.accentSoft), g, rounded(Color.WHITE, r)));
        }
        pressScale(b);
    }

    /** Buttons shrink a little while pressed, like the native Android buttons. */
    static void pressScale(final View v) {
        v.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View view, android.view.MotionEvent e) {
                switch (e.getActionMasked()) {
                    case android.view.MotionEvent.ACTION_DOWN:
                        view.animate().scaleX(0.97f).scaleY(0.97f).setDuration(90).setInterpolator(MOVE).start();
                        break;
                    case android.view.MotionEvent.ACTION_UP:
                    case android.view.MotionEvent.ACTION_CANCEL:
                        view.animate().scaleX(1f).scaleY(1f).setDuration(160).setInterpolator(MOVE).start();
                        break;
                    default:
                }
                return false;   // the click still happens
            }
        });
    }

    static boolean isLight(int color) {
        double r = Color.red(color) / 255.0, g = Color.green(color) / 255.0, b = Color.blue(color) / 255.0;
        return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6;
    }

    // ------------------------------------------------------------------ haptics (no permission needed)

    static final int TICK = 0, CONFIRM = 1, REJECT = 2, LONG_PRESS = 3, THRESHOLD = 4;

    static void haptic(View v, int kind) {
        if (v == null) return;
        int c;
        switch (kind) {
            case CONFIRM: c = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.VIRTUAL_KEY; break;
            case REJECT: c = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.LONG_PRESS; break;
            case LONG_PRESS: c = HapticFeedbackConstants.LONG_PRESS; break;
            case THRESHOLD: c = Build.VERSION.SDK_INT >= 34 ? HapticFeedbackConstants.GESTURE_THRESHOLD_ACTIVATE : HapticFeedbackConstants.CONTEXT_CLICK; break;
            default: c = Build.VERSION.SDK_INT >= 27 ? HapticFeedbackConstants.KEYBOARD_PRESS : HapticFeedbackConstants.KEYBOARD_TAP;
        }
        try { v.performHapticFeedback(c); } catch (Exception ignored) { }
    }

    /** "#8B1E2D" -> colour, or the fallback for anything else. */
    static int parseColor(String s, int fallback) {
        if (s == null) return fallback;
        String t = s.trim();
        if (!t.matches("#[0-9a-fA-F]{6}")) return fallback;
        try { return Color.parseColor(t); } catch (Exception e) { return fallback; }
    }
}
