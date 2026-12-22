package com.micapsula.app;

import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.Build;
import org.json.*;
import java.time.*;

/** Programa el recordatorio, crea los avisos y guarda lo que se marca sin abrir la app. */
final class Reminder {
    static final String FIRE = "fire", TAKEN = "taken", SNOOZE = "snooze", DAY = "day";
    static final String CH_ALARM = "alarma", CH_NOTE = "aviso";
    static final int ID = 7;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("recordatorio", Context.MODE_PRIVATE); }
    static String today() { return LocalDate.now().toString(); }
    static boolean isAlarm(Context c) { return prefs(c).getBoolean("alarm", false); }
    static String title(Context c) { return prefs(c).getBoolean("discreet", true) ? "Es hora de tu cápsula" : "Toma tu isotretinoína"; }

    static void save(Context c, String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        boolean on = o.optBoolean("on");
        String done = o.optString("done");
        SharedPreferences.Editor e = prefs(c).edit().putBoolean("on", on);
        if (on) e.putBoolean("alarm", o.optBoolean("alarm")).putString("time", o.optString("time", "13:00")).putBoolean("discreet", o.optBoolean("discreet", true)).putString("done", done);
        e.apply();
        if (!on || today().equals(done)) { cancelSnooze(c); clear(c); }
        schedule(c);
    }

    static boolean canExact(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    private static PendingIntent fire(Context c, int code, String day) {
        Intent i = new Intent(c, ReminderReceiver.class).setAction(code == 1 ? FIRE : FIRE + ".snooze").putExtra(DAY, day);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private static void set(Context c, long at, PendingIntent p) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent open = PendingIntent.getActivity(c, 3, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        if (canExact(c)) am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, open), p);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
    }

    static void schedule(Context c) {
        SharedPreferences s = prefs(c);
        if (!s.getBoolean("on", false)) { c.getSystemService(AlarmManager.class).cancel(fire(c, 1, "")); return; }
        LocalTime t;
        try { t = LocalTime.parse(s.getString("time", "13:00")); } catch (Exception e) { t = LocalTime.of(13, 0); }
        ZonedDateTime now = ZonedDateTime.now(), at = now.toLocalDate().atTime(t).atZone(now.getZone());
        if (!at.isAfter(now)) at = now.toLocalDate().plusDays(1).atTime(t).atZone(now.getZone());
        set(c, at.toInstant().toEpochMilli(), fire(c, 1, at.toLocalDate().toString()));
    }
    static void snooze(Context c, String day) { set(c, System.currentTimeMillis() + 10 * 60_000L, fire(c, 2, day)); }
    static void cancelSnooze(Context c) { c.getSystemService(AlarmManager.class).cancel(fire(c, 2, "")); }
    static void clear(Context c) {
        c.stopService(new Intent(c, RingService.class));
        c.getSystemService(NotificationManager.class).cancel(ID);
        AlarmActivity.closeAll();
    }

    static synchronized void taken(Context c, String day) {
        try {
            JSONArray a = new JSONArray(prefs(c).getString("pending", "[]"));
            a.put(new JSONObject().put("day", day).put("t", System.currentTimeMillis()));
            prefs(c).edit().putString("pending", a.toString()).putString("done", day).commit();
        } catch (JSONException ignored) { }
        cancelSnooze(c);
    }
    static synchronized String takePending(Context c) {
        String p = prefs(c).getString("pending", "[]");
        prefs(c).edit().remove("pending").commit();
        return p;
    }

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel a = new NotificationChannel(CH_ALARM, "Alarma", NotificationManager.IMPORTANCE_HIGH);
        a.setSound(null, null); // el sonido lo pone RingService, en el volumen de alarma
        a.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(a);
        nm.createNotificationChannel(new NotificationChannel(CH_NOTE, "Recordatorio", NotificationManager.IMPORTANCE_HIGH));
    }

    private static PendingIntent act(Context c, String action, int code, String day) {
        return PendingIntent.getBroadcast(c, code, new Intent(c, ReminderReceiver.class).setAction(action).putExtra(DAY, day), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static Notification build(Context c, String day, boolean ringing) {
        channels(c);
        PendingIntent open = ringing
            ? PendingIntent.getActivity(c, 4, new Intent(c, AlarmActivity.class).putExtra(DAY, day).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
            : PendingIntent.getActivity(c, 3, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(c, ringing ? CH_ALARM : CH_NOTE)
            .setSmallIcon(R.drawable.ic_note).setColor(0xFFA8320A).setContentTitle(title(c)).setContentText("Márcala aquí, sin abrir la app.")
            .setContentIntent(open).setCategory(ringing ? Notification.CATEGORY_ALARM : Notification.CATEGORY_REMINDER)
            .addAction(new Notification.Action.Builder(null, "Ya la tomé", act(c, TAKEN, 5, day)).build())
            .addAction(new Notification.Action.Builder(null, "En 10 minutos", act(c, SNOOZE, 6, day)).build());
        if (ringing) b.setOngoing(true).setFullScreenIntent(open, true).setDeleteIntent(act(c, SNOOZE, 6, day)).setVisibility(Notification.VISIBILITY_PUBLIC);
        return b.build();
    }
    static void notify(Context c, String day) { c.getSystemService(NotificationManager.class).notify(ID, build(c, day, false)); }
}
