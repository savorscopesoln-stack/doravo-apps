package ke.co.doravocore.app;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * A small bottom sheet (1.3.0): slides up over a dimmed page with a few choices, for example
 * when a link is held down. Tap outside, press Back or pick a choice to close it.
 */
final class Sheet {
    private final FrameLayout host;
    private FrameLayout shown;
    private LinearLayout panel;
    private final Runnable onChange;   // the app updates its Back handling

    Sheet(FrameLayout host, Runnable onChange) { this.host = host; this.onChange = onChange; }

    boolean isShowing() { return shown != null; }

    void show(Ui.Palette p, String title, String subtitle, String[] labels, String[] icons, final Runnable[] actions) {
        dismiss();
        Context c = host.getContext();
        final FrameLayout scrim = new FrameLayout(c);
        scrim.setBackgroundColor(p.scrim);
        scrim.setClickable(true);
        scrim.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { dismiss(); } });

        panel = new LinearLayout(c);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setClickable(true);
        float r = Ui.dp(c, 22);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(p.surface);
        bg.setCornerRadii(new float[]{r, r, r, r, 0, 0, 0, 0});
        panel.setBackground(bg);
        panel.setElevation(Ui.dp(c, 12));
        panel.setPadding(0, Ui.dp(c, 10), 0, Ui.dp(c, 14));

        View handle = new View(c);
        handle.setBackground(Ui.rounded(p.line, Ui.dp(c, 2)));
        LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(Ui.dp(c, 36), Ui.dp(c, 4));
        hlp.gravity = Gravity.CENTER_HORIZONTAL;
        hlp.bottomMargin = Ui.dp(c, 12);
        panel.addView(handle, hlp);

        if (title != null) {
            TextView t = new TextView(c);
            t.setText(title);
            t.setTextColor(p.text);
            t.setTextSize(16);
            t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
            t.setPadding(Ui.dp(c, 24), 0, Ui.dp(c, 24), 0);
            t.setSingleLine(true);
            t.setEllipsize(TextUtils.TruncateAt.END);
            panel.addView(t);
        }
        if (subtitle != null) {
            TextView s = new TextView(c);
            s.setText(subtitle);
            s.setTextColor(p.muted);
            s.setTextSize(13);
            s.setPadding(Ui.dp(c, 24), Ui.dp(c, 2), Ui.dp(c, 24), Ui.dp(c, 10));
            s.setMaxLines(2);
            s.setEllipsize(TextUtils.TruncateAt.MIDDLE);
            panel.addView(s);
        }
        for (int i = 0; i < labels.length; i++) {
            final Runnable a = actions[i];
            LinearLayout row = new LinearLayout(c);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(Ui.dp(c, 24), 0, Ui.dp(c, 24), 0);
            row.setBackground(Ui.pressable(Color.TRANSPARENT, p.accentSoft, 0));
            TextView ic = new TextView(c);
            ic.setText(icons != null && i < icons.length ? icons[i] : "\u2022");
            ic.setTextColor(p.accent);
            ic.setTextSize(18);
            ic.setGravity(Gravity.CENTER);
            ic.setBackground(Ui.rounded(p.accentSoft, Ui.dp(c, 10)));
            row.addView(ic, new LinearLayout.LayoutParams(Ui.dp(c, 36), Ui.dp(c, 36)));
            TextView l = new TextView(c);
            l.setText(labels[i]);
            l.setTextColor(p.text);
            l.setTextSize(15);
            l.setPadding(Ui.dp(c, 16), 0, 0, 0);
            row.addView(l, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            row.setOnClickListener(new View.OnClickListener() { public void onClick(View v) {
                Ui.haptic(v, Ui.TICK);
                dismiss();
                if (a != null) a.run();
            }});
            panel.addView(row, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(c, 56)));
        }

        FrameLayout.LayoutParams plp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        int maxW = Ui.dp(c, 600);
        if (host.getWidth() > maxW) plp.width = maxW;
        scrim.addView(panel, plp);
        host.addView(scrim, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        shown = scrim;

        scrim.setAlpha(0f);
        scrim.animate().alpha(1f).setDuration(200).start();
        panel.setTranslationY(Ui.dp(c, 320));
        panel.animate().translationY(0f).setDuration(320).setInterpolator(Ui.ENTER).start();
        if (onChange != null) onChange.run();
    }

    void dismiss() {
        final FrameLayout s = shown;
        if (s == null) return;
        shown = null;
        if (panel != null) panel.animate().translationY(panel.getHeight()).setDuration(200).setInterpolator(Ui.EXIT).start();
        s.animate().alpha(0f).setDuration(220).withEndAction(new Runnable() { public void run() { host.removeView(s); } }).start();
        if (onChange != null) onChange.run();
    }
}
