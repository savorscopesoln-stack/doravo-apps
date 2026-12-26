package ke.co.doravocore.app;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Messages at the bottom of the screen (1.3.0), in place of Android toasts: a rounded card that slides
 * up, can carry one action ("Open", "Try again"), goes away by itself, and can be swiped away.
 * A new message replaces the one on screen. Screen readers announce it.
 */
final class Snack {
    static final int INFO = 0, SUCCESS = 1, ERROR = 2, OFFLINE = 3;

    private final FrameLayout host;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private Ui.Palette p;
    private View current;
    private Runnable hideCurrent;

    Snack(FrameLayout host, boolean dark) { this.host = host; this.p = Ui.palette(dark); }

    void setDark(boolean dark) { p = Ui.palette(dark); }

    void show(String text, int kind) { show(text, kind, null, null); }

    void show(String text, int kind, String actionLabel, final Runnable action) {
        if (text == null || text.trim().isEmpty()) return;
        dismiss(true);
        final Context c = host.getContext();

        final LinearLayout card = new LinearLayout(c);
        card.setOrientation(LinearLayout.HORIZONTAL);
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setMinimumHeight(Ui.dp(c, 52));
        card.setPadding(Ui.dp(c, 14), Ui.dp(c, 8), Ui.dp(c, actionLabel == null ? 18 : 6), Ui.dp(c, 8));
        card.setBackground(Ui.rounded(p.snackBg, Ui.dp(c, 14)));
        card.setElevation(Ui.dp(c, 6));
        card.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);

        // a small round badge: tick, exclamation mark, cloud or "i"
        TextView badge = new TextView(c);
        int tone = kind == SUCCESS ? p.success : kind == ERROR ? p.danger : kind == OFFLINE ? Color.parseColor("#F59E0B") : (p.dark ? p.button : Color.parseColor("#F4B4BC"));
        badge.setText(kind == SUCCESS ? "\u2713" : kind == ERROR ? "!" : kind == OFFLINE ? "\u2601" : "i");
        badge.setTextColor(kind == INFO && !p.dark ? p.snackBg : Color.WHITE);
        badge.setTextSize(kind == OFFLINE ? 12 : 13);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setGravity(Gravity.CENTER);
        GradientDrawable dot = new GradientDrawable();
        dot.setShape(GradientDrawable.OVAL);
        dot.setColor(tone);
        badge.setBackground(dot);
        badge.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(Ui.dp(c, 22), Ui.dp(c, 22));
        blp.rightMargin = Ui.dp(c, 12);
        card.addView(badge, blp);

        TextView msg = new TextView(c);
        msg.setText(text);
        msg.setTextColor(p.snackText);
        msg.setTextSize(14);
        msg.setLineSpacing(0, 1.15f);
        msg.setMaxLines(4);
        msg.setEllipsize(TextUtils.TruncateAt.END);
        card.addView(msg, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        if (actionLabel != null && action != null) {
            TextView act = new TextView(c);
            act.setText(actionLabel);
            act.setTextColor(p.snackAction);
            act.setTextSize(14);
            act.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
            act.setGravity(Gravity.CENTER);
            act.setPadding(Ui.dp(c, 14), 0, Ui.dp(c, 14), 0);
            act.setMinHeight(Ui.dp(c, 40));
            act.setBackground(Ui.pressable(Color.TRANSPARENT, Color.argb(60, 255, 255, 255), Ui.dp(c, 10)));
            act.setOnClickListener(new View.OnClickListener() { public void onClick(View v) {
                Ui.haptic(v, Ui.TICK);
                dismiss(false);
                action.run();
            }});
            LinearLayout.LayoutParams alp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, Ui.dp(c, 40));
            alp.leftMargin = Ui.dp(c, 4);
            card.addView(act, alp);
            card.setClickable(true);   // so the card itself can be swiped away
        } else {
            card.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { dismiss(false); } });
        }
        swipeAway(card);

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        int m = Ui.dp(c, 12);
        lp.setMargins(m, m, m, Ui.dp(c, 16));
        // tablets and landscape: not wider than 560 dp
        int maxW = Ui.dp(c, 560);
        if (host.getWidth() > maxW + 2 * m) lp.width = maxW;
        host.addView(card, lp);
        current = card;

        card.setAlpha(0f);
        card.setTranslationY(Ui.dp(c, 40));
        card.setScaleX(0.96f);
        card.animate().alpha(1f).translationY(0f).scaleX(1f).setDuration(260).setInterpolator(Ui.ENTER).start();

        hideCurrent = new Runnable() { public void run() { dismiss(false); } };
        ui.postDelayed(hideCurrent, actionLabel != null ? 6500 : Math.min(7000, 2800 + text.length() * 30));
    }

    void dismiss(boolean quick) {
        if (hideCurrent != null) ui.removeCallbacks(hideCurrent);
        hideCurrent = null;
        final View v = current;
        current = null;
        if (v == null) return;
        v.animate().cancel();
        v.animate().alpha(0f).translationY(quick ? 0f : Ui.dp(v.getContext(), 24)).setDuration(quick ? 120 : 200)
            .setInterpolator(Ui.EXIT).withEndAction(new Runnable() { public void run() { host.removeView(v); } }).start();
    }

    /** Sideways swipe: the card follows the finger and flies off if pushed far or fast enough. */
    private void swipeAway(final View card) {
        final int slop = ViewConfiguration.get(card.getContext()).getScaledTouchSlop();
        card.setOnTouchListener(new View.OnTouchListener() {
            float downX; boolean dragging; VelocityTracker vt;
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        downX = e.getRawX(); dragging = false;
                        vt = VelocityTracker.obtain(); vt.addMovement(e);
                        if (hideCurrent != null) ui.removeCallbacks(hideCurrent);   // stays while touched
                        return false;
                    case MotionEvent.ACTION_MOVE: {
                        if (vt != null) vt.addMovement(e);
                        float dx = e.getRawX() - downX;
                        if (!dragging && Math.abs(dx) > slop) { dragging = true; v.getParent().requestDisallowInterceptTouchEvent(true); }
                        if (dragging) {
                            v.setTranslationX(dx);
                            v.setAlpha(Math.max(0.2f, 1f - Math.abs(dx) / v.getWidth()));
                            return true;
                        }
                        return false;
                    }
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL: {
                        float vx = 0f;
                        if (vt != null) { vt.addMovement(e); vt.computeCurrentVelocity(1000); vx = vt.getXVelocity(); vt.recycle(); vt = null; }
                        if (!dragging) {
                            if (hideCurrent != null) ui.postDelayed(hideCurrent, 2500);
                            return false;
                        }
                        float dx = v.getTranslationX();
                        boolean away = Math.abs(dx) > v.getWidth() * 0.35f || Math.abs(vx) > Ui.dp(v.getContext(), 900);
                        if (away) {
                            final View gone = v;
                            if (current == v) { current = null; if (hideCurrent != null) ui.removeCallbacks(hideCurrent); hideCurrent = null; }
                            float dir = (Math.abs(vx) > 1 ? Math.signum(vx) : Math.signum(dx));
                            v.animate().translationX(dir * v.getWidth()).alpha(0f).setDuration(180).setInterpolator(Ui.EXIT)
                                .withEndAction(new Runnable() { public void run() { host.removeView(gone); } }).start();
                        } else {
                            v.animate().translationX(0f).alpha(1f).setDuration(200).setInterpolator(Ui.MOVE).start();
                            if (hideCurrent != null) ui.postDelayed(hideCurrent, 2500);
                        }
                        return true;
                    }
                    default:
                        return false;
                }
            }
        });
    }
}
