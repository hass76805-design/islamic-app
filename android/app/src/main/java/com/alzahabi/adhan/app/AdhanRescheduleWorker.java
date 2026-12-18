package com.alzahabi.adhan.app;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/**
 * Legacy stub kept only for source compatibility.
 * Alarm scheduling strictly uses AlarmManager (setAlarmClock + setExactAndAllowWhileIdle)
 * and BootReceiver + Midnight reset alarm — never WorkManager or setRepeating.
 */
public class AdhanRescheduleWorker extends Worker {

    public AdhanRescheduleWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            NativeAdhanSchedulerPlugin.recalculateAndScheduleNative(getApplicationContext(), false);
            return Result.success();
        } catch (Exception e) {
            return Result.failure();
        }
    }

    public static void ensurePeriodicWatchdog(Context context) {
        if (context == null) return;
        NativeAdhanSchedulerPlugin.scheduleMidnightResetAlarm(context);
    }

    public static void enqueueImmediateReschedule(Context context) {
        if (context == null) return;
        NativeAdhanSchedulerPlugin.scheduleMidnightResetAlarm(context);
    }
}
