package com.micapsula.app;

import android.app.Service;
import android.content.Intent;
import android.media.*;
import android.os.*;
import android.provider.Settings;

/** Hace sonar y vibrar la alarma hasta que se responde, o 5 minutos. */
public class RingService extends Service {
    private MediaPlayer player;
    private Vibrator vib;
    private String day;
    private final Handler h = new Handler(Looper.getMainLooper());

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        day = i != null && i.getStringExtra(Reminder.DAY) != null ? i.getStringExtra(Reminder.DAY) : Reminder.today();
        try { startForeground(Reminder.ID, Reminder.build(this, day, true)); }
        catch (RuntimeException e) { Reminder.notify(this, day); stopSelf(); return START_NOT_STICKY; }
        if (player != null) return START_NOT_STICKY;
        AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        for (android.net.Uri u : new android.net.Uri[]{RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM), Settings.System.DEFAULT_ALARM_ALERT_URI, Settings.System.DEFAULT_RINGTONE_URI}) {
            if (u == null) continue;
            MediaPlayer p = new MediaPlayer();
            try {
                p.setAudioAttributes(aa); p.setDataSource(this, u); p.setLooping(true);
                p.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK); p.prepare(); p.start(); player = p; break;
            } catch (Exception e) { p.release(); }
        }
        vib = getSystemService(Vibrator.class);
        if (vib != null) vib.vibrate(VibrationEffect.createWaveform(new long[]{0, 600, 700}, 0), aa);
        h.postDelayed(() -> { String d = day; Reminder.clear(this); Reminder.notify(this, d); }, 5 * 60_000L);
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (player != null) { player.release(); player = null; }
        if (vib != null) vib.cancel();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
