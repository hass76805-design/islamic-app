package com.alzahabi.adhan.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;
import androidx.core.app.AlarmManagerCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * 24/7 Persistent Foreground Service keeping prayer & Adhan alarms alive
 * even when the app is closed or swiped from Recent Apps.
 */
public class PrayerService extends Service {

    public static final String CHANNEL_PRAYER_SERVICE = "alzahabi_prayer_service_247";
    public static final int FOREGROUND_NOTIFICATION_ID = 7002;
    public static final String ACTION_ENSURE_RUNNING = "com.alzahabi.adhan.app.ENSURE_PRAYER_SERVICE";

    public static void startSafely(Context context) {
        if (context == null) return;
        try {
            final Context appCtx = context.getApplicationContext();
            NativeAdhanSchedulerPlugin.runAsyncOnScheduler(() -> {
                try {
                    NotificationManager nm = (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        nm.cancel(FOREGROUND_NOTIFICATION_ID);
                    }
                    appCtx.stopService(new Intent(appCtx, PrayerService.class));
                    NativeAdhanSchedulerPlugin.recalculateAndScheduleNative(appCtx);
                    NativeAdhanSchedulerPlugin.scheduleMidnightResetAlarm(appCtx);
                } catch (Throwable ignored) {
                    // Never crash on background restrictions
                }
            });
        } catch (Throwable ignored) {
            // Never crash on background restrictions
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(FOREGROUND_NOTIFICATION_ID);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(FOREGROUND_NOTIFICATION_ID);
            }
            stopForeground(STOP_FOREGROUND_REMOVE);
        } catch (Exception ignored) {
        }

        try {
            NativeAdhanSchedulerPlugin.recalculateAndScheduleNative(getApplicationContext());
        } catch (Exception ignored) {
            try {
                NativeAdhanSchedulerPlugin.scheduleAlertsFromStorage(getApplicationContext());
            } catch (Exception ignored2) {
            }
        }

        try {
            NativeAdhanSchedulerPlugin.scheduleMidnightResetAlarm(getApplicationContext());
        } catch (Exception ignored) {
        }

        stopSelf();
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
    }

    private static void scheduleSelfRestartAlarm(Context appCtx) {
        if (appCtx == null) return;
        try {
            NativeAdhanSchedulerPlugin.recalculateAndScheduleNative(appCtx);

            AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
            if (am != null) {
                Intent restartIntent = new Intent(appCtx, AdhanBootReceiver.class);
                restartIntent.setAction(AdhanBootReceiver.ACTION_RESTART_PRAYER_SERVICE);
                int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
                    (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
                PendingIntent pi = PendingIntent.getBroadcast(appCtx, 779901, restartIntent, piFlags);
                long triggerAt = SystemClock.elapsedRealtime() + 1500L;
                boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
                if (canExact) {
                    AlarmManagerCompat.setExactAndAllowWhileIdle(
                        am,
                        AlarmManager.ELAPSED_REALTIME_WAKEUP,
                        triggerAt,
                        pi
                    );
                } else {
                    AlarmManagerCompat.setAndAllowWhileIdle(
                        am,
                        AlarmManager.ELAPSED_REALTIME_WAKEUP,
                        triggerAt,
                        pi
                    );
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void promoteToForeground() {
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(this, 7002, openIntent, piFlags);

        int iconRes = getResources().getIdentifier("ic_stat_icon_config_sample", "drawable", getPackageName());
        if (iconRes == 0) {
            iconRes = getApplicationInfo().icon;
        }
        if (iconRes == 0) {
            iconRes = android.R.drawable.ic_lock_idle_alarm;
        }

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_PRAYER_SERVICE)
            .setSmallIcon(iconRes)
            .setContentTitle("البرنامج الإسلامي شغال")
            .setContentText("تنبيهات الأذان وقيام الليل نشطة")
            .setColor(Color.parseColor("#C9A227"))
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(contentPi)
            .build();

        int fgType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            : 0;
        try {
            ServiceCompat.startForeground(this, FOREGROUND_NOTIFICATION_ID, notification, fgType);
        } catch (Exception fallback) {
            try {
                startForeground(FOREGROUND_NOTIFICATION_ID, notification);
            } catch (Exception ignored) {
            }
        }
    }

    private void createPersistentChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_PRAYER_SERVICE,
                "خدمة الأذان والصلوات الدائمة",
                NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("يحافظ على تشغيل الأذان وقيام الليل في الخلفية 24 ساعة");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        } catch (Exception ignored) {
        }
    }
}
