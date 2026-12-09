package com.alzahabi.adhan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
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
            context.stopService(new Intent(context, AdhanForegroundService.class));
            return;
        }

        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = null;
        if (pm != null) {
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AlZahabi::AdhanWakeLock");
            wl.acquire(20_000L);
        }

        try {
            Intent serviceIntent = new Intent(context, AdhanForegroundService.class);
            serviceIntent.setAction(AdhanForegroundService.ACTION_PLAY);
            serviceIntent.putExtras(intent);
            ContextCompat.startForegroundService(context, serviceIntent);

            String type = intent.getStringExtra("type");
            boolean isCritical =
                "adhan".equals(type)
                    || "iqamah".equals(type)
                    || "qiyam".equals(type)
                    || "test-adhan".equals(type);

            if (
                isCritical
                    && (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                        || Settings.canDrawOverlays(context))
            ) {
                try {
                    Intent fullScreenIntent = new Intent(context, MainActivity.class);
                    fullScreenIntent.setFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_SINGLE_TOP
                            | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    );
                    fullScreenIntent.putExtras(intent);
                    fullScreenIntent.putExtra("triggerFullScreenAdhan", true);
                    context.startActivity(fullScreenIntent);
                } catch (Exception ignored) {
                }
            }

            if ("adhan".equals(type) || "iqamah".equals(type) || "qiyam".equals(type)) {
                NativeAdhanSchedulerPlugin.scheduleAlertsFromStorage(context);
                AdhanRescheduleWorker.enqueueImmediateReschedule(context);
            }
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
