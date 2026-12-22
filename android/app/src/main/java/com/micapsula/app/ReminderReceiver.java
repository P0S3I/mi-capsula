package com.micapsula.app;

import android.content.*;

public class ReminderReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        String a = String.valueOf(i.getAction()), day = i.getStringExtra(Reminder.DAY);
        if (day == null || day.isEmpty()) day = Reminder.today();
        if (a.equals(Reminder.TAKEN)) { Reminder.taken(c, day); Reminder.clear(c); return; }
        if (a.equals(Reminder.SNOOZE)) { Reminder.clear(c); Reminder.snooze(c, day); return; }
        if (a.equals(Reminder.FIRE)) Reminder.schedule(c); // deja listo el de mañana
        if (!Reminder.prefs(c).getBoolean("on", false) || day.equals(Reminder.prefs(c).getString("done", ""))) return;
        if (!Reminder.isAlarm(c)) { Reminder.notify(c, day); return; }
        try { c.startForegroundService(new Intent(c, RingService.class).putExtra(Reminder.DAY, day)); }
        catch (RuntimeException e) { Reminder.notify(c, day); } // si Android no deja sonar, al menos avisa
    }
}
