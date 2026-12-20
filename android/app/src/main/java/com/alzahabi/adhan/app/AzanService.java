package com.alzahabi.adhan.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/**
 * ForegroundService for Electronic Muezzin alarms.
 * Strictly follows this execution order:
 *  1) Immediately show foreground notification titled "الإسلامي الذهبي شغال"
 *  2) Acquire PARTIAL_WAKE_LOCK for strictly 30 seconds
 *  3) Start MediaPlayer via AppAudioManager inside try-catch (missing audio continues safely)
 *  4) Post FullScreenIntent notification opening AzanActivity (fallback to normal notification if permission denied)
 *  5) On finish or Close, stop MediaPlayer, release WakeLock, stopForeground, and call stopSelf()
 */
public class AzanService extends Service {

    private static final String TAG = "AzanService";

    public static final String ACTION_PLAY = "com.alzahabi.adhan.app.AZAN_SERVICE_PLAY";
    public static final String ACTION_STOP = "com.alzahabi.adhan.app.AZAN_SERVICE_STOP";

    public static final int FOREGROUND_NOTIFICATION_ID = 7001;
    public static final int ALERT_NOTIFICATION_ID = 7002;

    private static final String CHANNEL_SERVICE_ID = "alzahabi_service_channel_v1";
    private static final String CHANNEL_ALERT_ID = "alzahabi_alert_fullscreen_v1";
    private static final long WAKE_LOCK_TIMEOUT_MS = 30_000L;

    private PowerManager.WakeLock wakeLock;

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            ensureChannels();
            startForegroundSafe(buildServiceNotification());
        } catch (Throwable t) {
            Log.e(TAG, "startForeground failed", t);
        }

        if (intent == null) {
            stopAndCleanup();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopAndCleanup();
            return START_NOT_STICKY;
        }

        try {
            // 1) WakeLock for strictly 30 seconds
            acquireWakeLock30s();

            String type = safeString(intent.getStringExtra("type"), "adhan");
            String prayerName = safeString(intent.getStringExtra("prayerName"), "الصلاة");
            String title = safeString(intent.getStringExtra("title"), buildDefaultTitle(type, prayerName));
            String body = safeString(intent.getStringExtra("body"), buildDefaultBody(type, prayerName));
            String voiceId = safeString(intent.getStringExtra("voiceId"), "");
            String audioUrl = safeString(intent.getStringExtra("audioUrl"), "");
            float volume = intent.getFloatExtra("volume", 1.0f);

            // 2) Play audio inside try-catch (missing audio must NOT stop notification or screen)
            playAudioSafe(type, audioUrl, voiceId, volume);

            // 3) Open AzanActivity via FullScreenIntent (or fallback to normal notification)
            if (!"post-adhan-dua".equals(type)) {
                postFullScreenAlertNotification(intent, type, title, body, prayerName);
            } else {
                postNormalNotification(title, body);
            }
        } catch (Throwable t) {
            Log.e(TAG, "onStartCommand alarm execution error", t);
            stopAndCleanup();
        }

        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        try {
            releaseWakeLock();
        } catch (Throwable t) {
            Log.e(TAG, "onDestroy error", t);
        }
        super.onDestroy();
    }

    private void startForegroundSafe(Notification notification) {
        if (Build.VERSION.SDK_INT >= 34) {
            try {
                startForeground(
                    FOREGROUND_NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                );
                return;
            } catch (Throwable t) {
                Log.e(TAG, "startForeground with MEDIA_PLAYBACK failed, falling back", t);
            }
        }
        startForeground(FOREGROUND_NOTIFICATION_ID, notification);
    }

    private void acquireWakeLock30s() {
        try {
            releaseWakeLock();
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "AlZahabiAdhan::AzanServiceWakeLock"
                );
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
            }
        } catch (Throwable t) {
            Log.e(TAG, "acquireWakeLock30s failed", t);
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Throwable t) {
            Log.e(TAG, "releaseWakeLock failed", t);
        } finally {
            wakeLock = null;
        }
    }

    private void playAudioSafe(String type, String audioUrl, String voiceId, float volume) {
        try {
            if (AlarmScheduler.isPhoneCallActive(this)) {
                Log.i(TAG, "Skipping audio during active phone call");
                return;
            }

            String effectiveUrl = audioUrl;
            if (effectiveUrl == null || effectiveUrl.trim().isEmpty()) {
                if ("iqamah".equals(type)) effectiveUrl = "/audio/iqamah-makkah.mp3";
                else if ("qiyam".equals(type)) effectiveUrl = "/audio/qiyam-qunut-hisn.mp3";
                else if ("pre-adhan".equals(type)) effectiveUrl = "/audio/pre-adhan/alafasy-nisa-103.mp3";
                else if ("post-adhan-dua".equals(type)) effectiveUrl = "/audio/post-adhan-dua.mp3";
                else effectiveUrl = "/adhan-sounds/makkah.mp3";
            }

            int usage = ("adhan".equals(type) || "iqamah".equals(type))
                ? AudioAttributes.USAGE_ALARM
                : AudioAttributes.USAGE_NOTIFICATION_EVENT;

            AppAudioManager.getInstance().play(
                this,
                effectiveUrl,
                voiceId,
                volume,
                usage,
                AudioAttributes.CONTENT_TYPE_SPEECH,
                () -> {
                    try {
                        releaseWakeLock();
                        stopForegroundCompat();
                        stopSelf();
                    } catch (Throwable t) {
                        Log.e(TAG, "onAudioFinished cleanup failed", t);
                    }
                }
            );
        } catch (Throwable t) {
            Log.e(TAG, "playAudioSafe failed; continuing without audio", t);
        }
    }

    private void postFullScreenAlertNotification(
        Intent sourceIntent,
        String type,
        String title,
        String body,
        String prayerName
    ) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            Intent activityIntent = new Intent(this, AzanActivity.class);
            activityIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
                    | Intent.FLAG_ACTIVITY_NO_USER_ACTION
            );
            activityIntent.putExtra("type", type);
            activityIntent.putExtra("title", title);
            activityIntent.putExtra("body", body);
            activityIntent.putExtra("prayerName", prayerName);
            activityIntent.putExtra("voiceId", safeString(sourceIntent.getStringExtra("voiceId"), ""));
            activityIntent.putExtra("audioUrl", safeString(sourceIntent.getStringExtra("audioUrl"), ""));
            activityIntent.putExtra("dateKey", safeString(sourceIntent.getStringExtra("dateKey"), AlarmScheduler.todayDateKey()));
            activityIntent.putExtra("prayerKey", safeString(sourceIntent.getStringExtra("prayerKey"), ""));
            activityIntent.putExtra("timestamp", sourceIntent.getLongExtra("timestamp", System.currentTimeMillis()));
            activityIntent.putExtra("isPreview", false);

            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
                (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

            PendingIntent fullScreenPi = PendingIntent.getActivity(
                this,
                ALERT_NOTIFICATION_ID,
                activityIntent,
                piFlags
            );

            Intent stopIntent = new Intent(this, AzanService.class);
            stopIntent.setAction(ACTION_STOP);
            PendingIntent stopPi = PendingIntent.getService(this, ALERT_NOTIFICATION_ID + 10, stopIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ALERT_ID)
                .setSmallIcon(resolveSmallIcon())
                .setContentTitle(title)
                .setContentText(body)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setOngoing(true)
                .setContentIntent(fullScreenPi)
                .addAction(0, "إغلاق", stopPi);

            boolean canFullScreen = true;
            if (Build.VERSION.SDK_INT >= 34) {
                try {
                    canFullScreen = nm.canUseFullScreenIntent();
                } catch (Throwable t) {
                    Log.e(TAG, "canUseFullScreenIntent check failed", t);
                    canFullScreen = false;
                }
            }

            if (canFullScreen) {
                builder.setFullScreenIntent(fullScreenPi, true);
            } else {
                Log.w(TAG, "USE_FULL_SCREEN_INTENT not granted — posting normal high-priority notification");
            }

            nm.notify(ALERT_NOTIFICATION_ID, builder.build());
        } catch (Throwable t) {
            Log.e(TAG, "postFullScreenAlertNotification failed; trying normal notification", t);
            postNormalNotification(title, body);
        }
    }

    private void postNormalNotification(String title, String body) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
                (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent contentPi = PendingIntent.getActivity(this, ALERT_NOTIFICATION_ID + 20, openIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ALERT_ID)
                .setSmallIcon(resolveSmallIcon())
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(contentPi);

            nm.notify(ALERT_NOTIFICATION_ID, builder.build());
        } catch (Throwable t) {
            Log.e(TAG, "postNormalNotification failed", t);
        }
    }

    private Notification buildServiceNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent contentPi = PendingIntent.getActivity(this, FOREGROUND_NOTIFICATION_ID, openIntent, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_SERVICE_ID)
            .setSmallIcon(resolveSmallIcon())
            .setContentTitle("الإسلامي الذهبي شغال")
            .setContentText("تشغيل تنبيه الصلاة")
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setOngoing(true)
            .setContentIntent(contentPi)
            .build();
    }

    private void ensureChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            NotificationChannel serviceChannel = new NotificationChannel(
                CHANNEL_SERVICE_ID,
                "الإسلامي الذهبي شغال",
                NotificationManager.IMPORTANCE_LOW
            );
            serviceChannel.setSound(null, null);
            serviceChannel.enableVibration(false);
            nm.createNotificationChannel(serviceChannel);

            NotificationChannel alertChannel = new NotificationChannel(
                CHANNEL_ALERT_ID,
                "تنبيهات الأذان",
                NotificationManager.IMPORTANCE_HIGH
            );
            alertChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            alertChannel.setBypassDnd(true);
            alertChannel.setSound(null, null);
            alertChannel.enableVibration(true);
            nm.createNotificationChannel(alertChannel);
        } catch (Throwable t) {
            Log.e(TAG, "ensureChannels failed", t);
        }
    }

    private int resolveSmallIcon() {
        try {
            int statIcon = getResources().getIdentifier("ic_stat_icon_config_sample", "drawable", getPackageName());
            if (statIcon != 0) return statIcon;
            int mipmapIcon = getResources().getIdentifier("ic_launcher", "mipmap", getPackageName());
            if (mipmapIcon != 0) return mipmapIcon;
        } catch (Throwable t) {
            Log.e(TAG, "resolveSmallIcon failed", t);
        }
        return android.R.drawable.ic_lock_idle_alarm;
    }

    private void stopAndCleanup() {
        try {
            AppAudioManager.getInstance().stopAndRelease();
        } catch (Throwable t) {
            Log.e(TAG, "stop audio failed", t);
        }
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(ALERT_NOTIFICATION_ID);
            }
        } catch (Throwable t) {
            Log.e(TAG, "cancel alert notification failed", t);
        }
        try {
            sendBroadcast(new Intent(AzanActivity.ACTION_CLOSE).setPackage(getPackageName()));
        } catch (Throwable t) {
            Log.e(TAG, "broadcast close failed", t);
        }
        releaseWakeLock();
        stopForegroundCompat();
        stopSelf();
    }

    private void stopForegroundCompat() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Throwable t) {
            Log.e(TAG, "stopForegroundCompat failed", t);
        }
    }

    private static String buildDefaultTitle(String type, String prayerName) {
        if ("pre-adhan".equals(type)) return "اقترب موعد صلاة " + prayerName;
        if ("iqamah".equals(type)) return "حان وقت إقامة " + prayerName;
        if ("qiyam".equals(type)) return "قيام الليل";
        if ("post-adhan-dua".equals(type)) return "دعاء بعد الأذان";
        return "أذان " + prayerName;
    }

    private static String buildDefaultBody(String type, String prayerName) {
        if ("pre-adhan".equals(type)) return "متبقي 10 دقائق على أذان " + prayerName;
        if ("iqamah".equals(type)) return "أقيموا الصلاة يرحمكم الله";
        if ("qiyam".equals(type)) return "أفضل الصلاة بعد الفريضة صلاة الليل";
        return "الله أكبر الله أكبر — حيّ على الصلاة";
    }

    private static String safeString(String value, String fallback) {
        return value != null ? value : fallback;
    }
}
