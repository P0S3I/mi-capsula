package com.micapsula.app;

import android.app.Activity;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.lang.ref.WeakReference;

public class AlarmActivity extends Activity {
    private static WeakReference<AlarmActivity> live = new WeakReference<>(null);
    static final int INK = 0xFF2B1020, GEL = 0xFFF2541B;
    private String day;

    static void closeAll() { AlarmActivity a = live.get(); if (a != null) a.runOnUiThread(a::finishAndRemoveTask); }
    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        live = new WeakReference<>(this);
        day = getIntent().getStringExtra(Reminder.DAY);
        setShowWhenLockedCompat();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(GEL); getWindow().setNavigationBarColor(GEL);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL); root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setBackgroundColor(GEL); root.setPadding(dp(24), dp(40), dp(24), dp(28));
        TextClock clock = new TextClock(this);
        clock.setFormat12Hour("h:mm"); clock.setFormat24Hour("HH:mm");
        clock.setTextSize(80); clock.setTextColor(INK); clock.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        root.addView(clock, new LinearLayout.LayoutParams(-2, -2));
        TextView t = new TextView(this);
        t.setText(Reminder.title(this)); t.setTextSize(28); t.setTextColor(INK); t.setGravity(Gravity.CENTER); t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        root.addView(t, new LinearLayout.LayoutParams(-1, -2));
        root.addView(new Capsule(this), new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(button("Ya la tomé", true, Reminder.TAKEN), size(68, 12));
        root.addView(button("Recordar en 10 minutos", false, Reminder.SNOOZE), size(60, 0));
        setContentView(root);
    }
    private void setShowWhenLockedCompat() {
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); day = i.getStringExtra(Reminder.DAY); }
    @Override protected void onDestroy() { if (live.get() == this) live.clear(); super.onDestroy(); }

    private LinearLayout.LayoutParams size(int h, int bottom) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(h)); p.bottomMargin = dp(bottom); return p;
    }
    private Button button(String text, boolean solid, String action) {
        Button v = new Button(this);
        v.setText(text); v.setAllCaps(false); v.setTextSize(solid ? 20 : 18); v.setTextColor(solid ? Color.WHITE : INK); v.setStateListAnimator(null);
        GradientDrawable g = new GradientDrawable(); g.setCornerRadius(dp(34));
        if (solid) g.setColor(INK); else { g.setColor(Color.TRANSPARENT); g.setStroke(dp(2), INK); }
        v.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x40FFFFFF), g, null));
        v.setOnClickListener(x -> { sendBroadcast(new Intent(this, ReminderReceiver.class).setAction(action).putExtra(Reminder.DAY, day)); finishAndRemoveTask(); });
        return v;
    }

    private static class Capsule extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Capsule(Context c) { super(c); setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
        @Override protected void onDraw(Canvas c) {
            float h = Math.min(getHeight() * .72f, getWidth() * .8f), w = h * .455f, x = getWidth() / 2f, y = getHeight() / 2f, r = w / 2;
            RectF all = new RectF(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
            c.rotate(24, x, y);
            p.setColor(0xFFC93F0C); RectF sh = new RectF(all); sh.offset(w * .12f, w * .06f); c.drawRoundRect(sh, r, r, p);
            p.setColor(0xFFFFE1DA); c.drawRoundRect(all, r, r, p);
            c.save(); c.clipRect(all.left, y, all.right, all.bottom); p.setColor(INK); c.drawRoundRect(all, r, r, p); c.restore();
            p.setColor(0x80FFFFFF); c.drawRoundRect(new RectF(all.left + w * .15f, all.top + r * .65f, all.left + w * .24f, all.bottom - r * .65f), w, w, p);
        }
    }
}
