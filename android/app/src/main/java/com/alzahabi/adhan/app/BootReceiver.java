package com.alzahabi.adhan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Automatically recalculates (7 days offline) and reschedules all independent alarms
 * + recurring Salawat reminder after device reboot, app update, time/timezone change,
 * or exact alarm permission change.
 */
public class BootReceiver extends BroadcastReceiver {

    private static final String TAG = "BootReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        final String action = intent.getAction();
        if (action == null || !isSupportedAction(action)) {
            return;
        }

        final Context appCtx = context.getApplicationContext();
        final PendingResult pendingResult = goAsync();

        AlarmScheduler.runAsync(() -> {
            try {
                boolean timeChanged =
                    Intent.ACTION_TIME_CHANGED.equals(action)
                        || Intent.ACTION_TIMEZONE_CHANGED.equals(action);

                AlarmScheduler.clearOldShownKeys(appCtx, !timeChanged);
                AlarmScheduler.recalculateAndRescheduleAll(appCtx, true);
                SalawatScheduler.syncFromSettings(appCtx);

                AlarmEventLog.record(
                    appCtx,
                    "system-reschedule",
                    "إعادة جدولة تلقائية",
                    "النظام",
                    "FIRED",
                    "السبب: " + action
                );
                Log.i(TAG, "Rescheduled 7-day alarms and Salawat on action=" + action);
            } catch (Throwable t) {
                Log.e(TAG, "BootReceiver reschedule failed for action=" + action, t);
                AlarmEventLog.record(
                    appCtx,
                    "system-reschedule",
                    "إعادة جدولة تلقائية",
                    "النظام",
                    "FAILED",
                    t.getMessage() != null ? t.getMessage() : action
                );
            } finally {
                try {
                    pendingResult.finish();
                } catch (Throwable ignored) {
                }
            }
        });
    }

    private static boolean isSupportedAction(String action) {
        return Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action)
            || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
            || "android.intent.action.QUICKBOOT_POWERON".equals(action)
            || "com.htc.intent.action.QUICKBOOT_POWERON".equals(action)
            || "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(action);
    }
}
