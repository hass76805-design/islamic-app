package com.alzahabi.adhan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Automatically recalculates (7 days offline) and reschedules all independent alarms
 * + recurring Salawat reminder after device reboot, app update, time/timezone change,
 * or exact alarm permission change — without opening the app.
 */
public class BootReceiver extends BroadcastReceiver {

    private static final String TAG = "BootReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        final String action = intent.getAction();
        if (action == null) {
            return;
        }

        final PendingResult pendingResult = goAsync();
        AlarmScheduler.runAsync(() -> {
            try {
                boolean shouldClearShown =
                    Intent.ACTION_TIME_CHANGED.equals(action)
                        || Intent.ACTION_TIMEZONE_CHANGED.equals(action);
                if (shouldClearShown) {
                    AlarmScheduler.clearOldShownKeys(context, false);
                } else {
                    AlarmScheduler.clearOldShownKeys(context, true);
                }
                AlarmScheduler.recalculateAndRescheduleAll(context, true);
                SalawatScheduler.syncFromSettings(context);
                AlarmEventLog.record(
                    context,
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
                    context,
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
}
