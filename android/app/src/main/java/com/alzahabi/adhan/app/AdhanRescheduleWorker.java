package com.alzahabi.adhan.app;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.concurrent.TimeUnit;

public class AdhanRescheduleWorker extends Worker {

    private static final String PERIODIC_WORK_NAME = "alzahabi_adhan_periodic_reschedule";
    private static final String IMMEDIATE_WORK_NAME = "alzahabi_adhan_immediate_reschedule";

    public AdhanRescheduleWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            PrayerService.startSafely(getApplicationContext());
            NativeAdhanSchedulerPlugin.recalculateAndScheduleNative(getApplicationContext(), false);
            return Result.success();
        } catch (Exception e) {
            return Result.retry();
        }
    }

    public static void ensurePeriodicWatchdog(Context context) {
        if (context == null) return;
        try {
            PeriodicWorkRequest periodic = new PeriodicWorkRequest.Builder(
                AdhanRescheduleWorker.class,
                15,
                TimeUnit.MINUTES
            ).build();
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                PERIODIC_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                periodic
            );
        } catch (Exception ignored) {
        }
    }

    public static void enqueueImmediateReschedule(Context context) {
        if (context == null) return;
        try {
            OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(AdhanRescheduleWorker.class).build();
            WorkManager.getInstance(context).enqueueUniqueWork(
                IMMEDIATE_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                req
            );
        } catch (Exception ignored) {
        }
    }
}
