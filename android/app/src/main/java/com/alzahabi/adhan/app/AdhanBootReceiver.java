package com.alzahabi.adhan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AdhanBootReceiver extends BroadcastReceiver {

    public static final String ACTION_RESTART_PRAYER_SERVICE =
        "com.alzahabi.adhan.app.RESTART_PRAYER_SERVICE";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        try {
            String action = intent.getAction();
            boolean isBootOrTimeEvent =
                Intent.ACTION_BOOT_COMPLETED.equals(action)
                    || Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)
                    || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                    || "android.intent.action.QUICKBOOT_POWERON".equals(action)
                    || "com.htc.intent.action.QUICKBOOT_POWERON".equals(action)
                    || Intent.ACTION_TIME_CHANGED.equals(action)
                    || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                    || ACTION_RESTART_PRAYER_SERVICE.equals(action);

            if (isBootOrTimeEvent) {
                PrayerService.startSafely(context);
                boolean forceRecalc =
                    Intent.ACTION_BOOT_COMPLETED.equals(action)
                        || Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)
                        || Intent.ACTION_TIME_CHANGED.equals(action)
                        || Intent.ACTION_TIMEZONE_CHANGED.equals(action);
                NativeAdhanSchedulerPlugin.recalculateAndScheduleNative(context, forceRecalc);
                AdhanRescheduleWorker.ensurePeriodicWatchdog(context);
                AdhanRescheduleWorker.enqueueImmediateReschedule(context);
            }
        } catch (Exception ignored) {
            // Never crash on boot or time broadcast
        }
    }
}
