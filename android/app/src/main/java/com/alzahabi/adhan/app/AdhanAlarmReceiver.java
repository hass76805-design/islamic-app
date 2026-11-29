package com.alzahabi.adhan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import androidx.core.content.ContextCompat;

public class AdhanAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_TRIGGER_ADHAN = "com.alzahabi.adhan.app.TRIGGER_ADHAN";
    public static final String ACTION_MARK_PRAYED = "com.alzahabi.adhan.app.MARK_PRAYED";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;

        if (ACTION_MARK_PRAYED.equals(intent.getAction())) {
            String dateKey = intent.getStringExtra("dateKey");
            String prayerKey = intent.getStringExtra("prayerKey");
            NativeAdhanSchedulerPlugin.markPrayerDismissed(context, dateKey, prayerKey);
            NativeAdhanSchedulerPlugin.scheduleAlertsFromStorage(context);
            Intent stopIntent = new Intent(context, AdhanForegroundService.class);
            stopIntent.setAction(AdhanForegroundService.ACTION_STOP);
            context.startService(stopIntent);
            return;
        }

        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = null;
        if (pm != null) {
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AlZahabi::AdhanWakeLock");
            wl.acquire(15_000L);
        }

        try {
            Intent serviceIntent = new Intent(context, AdhanForegroundService.class);
            serviceIntent.setAction(AdhanForegroundService.ACTION_PLAY);
            serviceIntent.putExtras(intent);
            ContextCompat.startForegroundService(context, serviceIntent);
        } finally {
            if (wl != null && wl.isHeld()) {
                try {
                    wl.release();
                } catch (Exception ignored) {
                }
            }
        }
    }
}
