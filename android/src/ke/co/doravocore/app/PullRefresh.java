package ke.co.doravocore.app;

import android.content.Context;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.widget.FrameLayout;

/**
 * Pull down at the top of a page to reload it (1.3.0), like Chrome and most Android apps.
 * A round disc follows the finger with an arc that grows; past the line it ticks (haptic) and,
 * when let go, spins until the page has loaded again.
 *
 * Only starts when the page really is at the top: the WebView is not scrolled, nothing inside the
 * page under the finger is scrolled, no dialog is open and nothing typed would be lost
 * (doravo-bridge.js reports that on every touch, see {@link #setPageAllows}). Never on exam pages.
 */
final class PullRefresh extends FrameLayout {

    interface Host {
        /** The app's side of the check: page at the top, not an exam, nothing on top of the page. */
        boolean canPull();
        void onRefresh();
    }

    private final Host host;
    private final FrameLayout disc;
    private final Spinner spinner;
    private final int slop, size, line, rest, max;
    private float downX, downY;
    private boolean decided, pulling, refreshing, tickDone;
    private float distance;
    private volatile boolean pageAllows = false;
    private Ui.Palette p;

    PullRefresh(Context c, boolean dark, Host host) {
        super(c);
        this.host = host;
        slop = ViewConfiguration.get(c).getScaledTouchSlop();
        size = Ui.dp(c, 42);
        line = Ui.dp(c, 76);      // pull this far (after resistance) to refresh
        rest = Ui.dp(c, 58);      // where the disc sits while refreshing
        max = Ui.dp(c, 120);

        disc = new FrameLayout(c);
        disc.setElevation(Ui.dp(c, 6));
        spinner = new Spinner(c, 0);
        spinner.setStroke(Ui.dp(c, 2.6f));
        int pad = Ui.dp(c, 10);
        spinner.setPadding(pad, pad, pad, pad);
        disc.addView(spinner, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        disc.setVisibility(GONE);
        disc.setContentDescription("Refreshing");
        setDark(dark);
        addView(disc, new LayoutParams(size, size, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
    }

    void setDark(boolean dark) {
        p = Ui.palette(dark);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(p.surface);
        bg.setStroke(Ui.dp(getContext(), 1), p.line);
        disc.setBackground(bg);
        spinner.setColor(p.accent);
    }

    /** From the page (any thread): may a pull start from where the finger went down? */
    void setPageAllows(boolean ok) { pageAllows = ok; }

    boolean isRefreshing() { return refreshing; }

    /** The page has loaded again (or gave up): put the disc away. */
    void setRefreshing(boolean on) {
        if (on == refreshing) return;
        refreshing = on;
        if (on) { showAt(rest, true); spinner.spin(); return; }
        disc.animate().cancel();
        disc.animate().scaleX(0f).scaleY(0f).alpha(0f).setDuration(220).setInterpolator(Ui.EXIT)
            .withEndAction(new Runnable() { public void run() { hideNow(); } }).start();
    }

    private void hideNow() {
        disc.setVisibility(GONE);
        disc.setScaleX(1f); disc.setScaleY(1f); disc.setAlpha(1f);
        disc.setTranslationY(-size);
    }

    private void showAt(float y, boolean animate) {
        disc.animate().cancel();
        disc.setVisibility(VISIBLE);
        if (animate) disc.animate().translationY(y).alpha(1f).scaleX(1f).scaleY(1f).setDuration(220).setInterpolator(Ui.MOVE).start();
        else disc.setTranslationY(y);
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downX = e.getX(); downY = e.getY();
                decided = false; pulling = false; tickDone = false; distance = 0f;
                pageAllows = false;   // the page tells again for this touch
                break;
            case MotionEvent.ACTION_POINTER_DOWN:
                if (!pulling) decided = true;   // pinch zoom: not a pull
                break;
            case MotionEvent.ACTION_MOVE: {
                float dx = e.getX() - downX, dy = e.getY() - downY;
                if (!decided && (Math.abs(dy) > slop || Math.abs(dx) > slop)) {
                    decided = true;
                    if (!refreshing && dy > 0 && dy > Math.abs(dx) * 1.6f && pageAllows && host.canPull()) {
                        pulling = true;
                        downY = e.getY() - slop * 0.5f;
                        MotionEvent cancel = MotionEvent.obtain(e);
                        cancel.setAction(MotionEvent.ACTION_CANCEL);
                        super.dispatchTouchEvent(cancel);   // the page stops handling this touch
                        cancel.recycle();
                        disc.setScaleX(1f); disc.setScaleY(1f); disc.setAlpha(1f);
                        showAt(-size, false);
                    }
                }
                if (pulling) {
                    float raw = Math.max(0f, e.getY() - downY);
                    distance = Math.min(max, raw * 0.55f);   // resistance: the disc moves slower than the finger
                    disc.setTranslationY(distance - size * 0.6f);
                    float prog = distance / line;
                    spinner.setPull(prog);
                    disc.setRotation(prog * 140f);
                    if (prog >= 1f && !tickDone) { tickDone = true; Ui.haptic(this, Ui.THRESHOLD); }
                    else if (prog < 0.9f) tickDone = false;
                    return true;
                }
                break;
            }
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                if (pulling) {
                    pulling = false;
                    disc.setRotation(0f);
                    if (e.getActionMasked() == MotionEvent.ACTION_UP && distance >= line) {
                        refreshing = false;
                        setRefreshing(true);
                        Ui.haptic(this, Ui.CONFIRM);
                        host.onRefresh();
                    } else {
                        disc.animate().translationY(-size).alpha(0f).setDuration(200).setInterpolator(Ui.EXIT)
                            .withEndAction(new Runnable() { public void run() { hideNow(); } }).start();
                    }
                    return true;
                }
                break;
            default:
        }
        return super.dispatchTouchEvent(e);
    }

    /** The page goes under the disc. */
    void setContent(View v) {
        addView(v, 0, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
    }
}
