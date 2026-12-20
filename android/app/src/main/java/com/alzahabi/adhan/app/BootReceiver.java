package com.alzahabi.adhan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Automatically recalculates (30 days offline) and reschedules all fixed-ID alarms
 * after device reboot, app update, time/timezone change, or exact alarm permission change,
 * without opening the app.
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
                AlarmScheduler.clearOldShownKeys(context, shouldClearShown);
                int count = AlarmScheduler.recalculateAndRescheduleAll(context, true);
                Log.i(TAG, "Rescheduled " + count + " alarms on action=" + action);
            } catch (Throwable t) {
                Log.e(TAG, "BootReceiver reschedule failed for action=" + action, t);
            } finally {
                try {
                    pendingResult.finish();
                } catch (Throwable ignored) {
                }
            }
        });
    }
}
