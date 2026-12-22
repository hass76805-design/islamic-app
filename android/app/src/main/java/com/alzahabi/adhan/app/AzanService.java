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
import android.provider.Settings;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/**
 * ForegroundService for completely separated Electronic Muezzin alarms:
 *  - pre-adhan      -> PreAdhanActivity + pre-adhan audio (NEVER Adhan audio/screen!)
 *  - adhan          -> AzanActivity + adhan audio -> triggers Post-Adhan Dua notification immediately on finish
 *  - iqamah         -> IqamahActivity + iqamah audio
 *  - post-adhan-dua -> PostAdhanDuaActivity + Sheikh Al-Shaarawi dua notification -> opens all post-prayer duas page
 *  - qiyam          -> AzanActivity (qiyam mode) + qiyam audio
 */
public class AzanService extends Service {

    private static final String TAG = "AzanService";

    public static final String ACTION_PLAY = "com.alzahabi.adhan.app.AZAN_SERVICE_PLAY";
    public static final String ACTION_STOP = "com.alzahabi.adhan.app.AZAN_SERVICE_STOP";

    public static final int FOREGROUND_NOTIFICATION_ID = 7001;
    public static final int ALERT_NOTIFICATION_ID = 7002;
    public static final int PRE_ADHAN_NOTIFICATION_ID = 7003;
    public static final int IQAMAH_NOTIFICATION_ID = 7004;
    public static final int DUA_NOTIFICATION_ID = 7005;
    public static final int EVENT_NOTIFICATION_ID = 7006;

    private static final String CHANNEL_SERVICE_ID = "alzahabi_service_channel_v1";
    private static final String CHANNEL_ADHAN_ID = "alzahabi_adhan_channel_v1";
    private static final String CHANNEL_PRE_ADHAN_ID = "alzahabi_pre_adhan_channel_v1";
    private static final String CHANNEL_IQAMAH_ID = "alzahabi_iqamah_channel_v1";
    private static final String CHANNEL_DUA_ID = "alzahabi_dua_channel_v1";
    private static final String CHANNEL_EVENT_ID = "alzahabi_event_channel_v1";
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
            acquireWakeLock30s();

            String type = safeString(intent.getStringExtra("type"), "adhan");
            String prayerName = safeString(intent.getStringExtra("prayerName"), "الصلاة");
            String title = safeString(intent.getStringExtra("title"), buildDefaultTitle(type, prayerName));
            String body = safeString(intent.getStringExtra("body"), buildDefaultBody(type, prayerName));
            String voiceId = safeString(intent.getStringExtra("voiceId"), "");
            String audioUrl = safeString(intent.getStringExtra("audioUrl"), "");
            float volume = intent.getFloatExtra("volume", 1.0f);

            // Play strictly separated audio by alertType
            playAudioSafe(type, prayerName, audioUrl, voiceId, volume);

            // Launch strictly separated full-screen Activity for EVERY event type (including post-adhan-dua, qiyam, eid, iftar, tawasih)
            postFullScreenAlertNotification(intent, type, title, body, prayerName);
        } catch (Throwable t) {
            Log.e(TAG, "onStartCommand alarm execution error", t);
            stopAndCleanup();
        }

        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        releaseWakeLock();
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

    @SuppressWarnings("deprecation")
    private void acquireWakeLock30s() {
        try {
            releaseWakeLock();
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                try {
                    wakeLock = pm.newWakeLock(
                        PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                            | PowerManager.ACQUIRE_CAUSES_WAKEUP
                            | PowerManager.ON_AFTER_RELEASE,
                        "AlZahabiAdhan::AzanServiceWakeLock"
                    );
                } catch (Throwable ignored) {
                    wakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "AlZahabiAdhan::AzanServiceWakeLock"
                    );
                }
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
            }
        } catch (Throwable t) {
            Log.e(TAG, "acquireWakeLock30s failed", t);
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Throwable t) {
            Log.e(TAG, "releaseWakeLock failed", t);
        } finally {
            wakeLock = null;
        }
    }

    private void playAudioSafe(String type, String prayerName, String audioUrl, String voiceId, float volume) {
        try {
            if (AlarmScheduler.isPhoneCallActive(this)) {
                Log.i(TAG, "Skipping audio during active phone call (no replay after call)");
                return;
            }

            String effectiveUrl = audioUrl;
            if (effectiveUrl == null || effectiveUrl.trim().isEmpty()) {
                if ("pre-adhan".equals(type)) effectiveUrl = "/audio/pre-adhan/alafasy-nisa-103.mp3";
                else if ("iqamah".equals(type)) effectiveUrl = "/audio/iqamah-makkah.mp3";
                else if ("post-adhan-dua".equals(type)) effectiveUrl = "/audio/post-adhan-dua.mp3";
                else if ("qiyam".equals(type)) effectiveUrl = "/audio/qiyam-qunut-hisn.mp3";
                else if ("eid".equals(type)) effectiveUrl = "/audio/eid-makkah-1.mp3";
                else if ("tawasih".equals(type)) effectiveUrl = "/audio/tawasih-naqshabandi-1.mp3";
                else if ("iftar".equals(type)) effectiveUrl = "/audio/pre-takbeer.mp3";
                else effectiveUrl = "/adhan-sounds/makkah.mp3";
            }

            int usage = ("adhan".equals(type) || "iqamah".equals(type))
                ? AudioAttributes.USAGE_ALARM
                : AudioAttributes.USAGE_NOTIFICATION_EVENT;

            AppAudioManager.getInstance().play(
                this,
                type,
                effectiveUrl,
                voiceId,
                volume,
                usage,
                AudioAttributes.CONTENT_TYPE_SPEECH,
                () -> {
                    try {
                        // Immediately show Sheikh Al-Shaarawi post-adhan dua notification right after Adhan finishes
                        if ("adhan".equals(type)) {
                            postPostAdhanDuaNotification(prayerName);
                        }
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

            Class<?> targetActivity;
            String channelId;
            int notifId;

            if ("pre-adhan".equals(type)) {
                targetActivity = PreAdhanActivity.class;
                channelId = CHANNEL_PRE_ADHAN_ID;
                notifId = PRE_ADHAN_NOTIFICATION_ID;
            } else if ("iqamah".equals(type)) {
                targetActivity = IqamahActivity.class;
                channelId = CHANNEL_IQAMAH_ID;
                notifId = IQAMAH_NOTIFICATION_ID;
            } else if ("post-adhan-dua".equals(type)) {
                targetActivity = PostAdhanDuaActivity.class;
                channelId = CHANNEL_DUA_ID;
                notifId = DUA_NOTIFICATION_ID;
            } else if ("qiyam".equals(type) || "eid".equals(type) || "iftar".equals(type) || "tawasih".equals(type)) {
                targetActivity = IslamicEventActivity.class;
                channelId = CHANNEL_EVENT_ID;
                notifId = EVENT_NOTIFICATION_ID;
            } else {
                targetActivity = AzanActivity.class;
                channelId = CHANNEL_ADHAN_ID;
                notifId = ALERT_NOTIFICATION_ID;
            }

            Intent activityIntent = new Intent(this, targetActivity);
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

            PendingIntent fullScreenPi = PendingIntent.getActivity(this, notifId, activityIntent, piFlags);

            Intent stopIntent = new Intent(this, AzanService.class);
            stopIntent.setAction(ACTION_STOP);
            PendingIntent stopPi = PendingIntent.getService(this, notifId + 100, stopIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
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
                    canFullScreen = false;
                }
            }

            if (canFullScreen) {
                builder.setFullScreenIntent(fullScreenPi, true);
            }

            nm.notify(notifId, builder.build());

            // Directly launch the exact event Activity so it opens immediately over lock screen and other apps
            // even when Android 10-15 / OEMs demote fullScreenIntent to a banner notification.
            try {
                boolean canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this);
                if (canOverlay || canFullScreen) {
                    startActivity(activityIntent);
                }
            } catch (Throwable launchErr) {
                Log.w(TAG, "Direct startActivity blocked by OS; relying on FullScreenIntent", launchErr);
            }
        } catch (Throwable t) {
            Log.e(TAG, "postFullScreenAlertNotification failed", t);
        }
    }

    /**
     * Posts the Post-Adhan Dua notification (Sheikh Al-Shaarawi — after Adhan).
     * Tapping it opens PostAdhanDuaActivity (never MainActivity).
     */
    private void postPostAdhanDuaNotification(String prayerName) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            Intent openDuaIntent = new Intent(this, PostAdhanDuaActivity.class);
            openDuaIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            openDuaIntent.putExtra("type", "post-adhan-dua");
            openDuaIntent.putExtra("prayerName", prayerName);
            openDuaIntent.putExtra("isPreview", false);

            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
                (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent contentPi = PendingIntent.getActivity(this, DUA_NOTIFICATION_ID, openDuaIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_DUA_ID)
                .setSmallIcon(resolveSmallIcon())
                .setContentTitle("دعاء بعد أذان " + prayerName + " — الشيخ الشعراوي")
                .setContentText("اللهم رب هذه الدعوة التامة والصلاة القائمة — اضغط لفتح شاشة الدعاء")
                .setStyle(new NotificationCompat.BigTextStyle()
                    .bigText("اللهم رب هذه الدعوة التامة والصلاة القائمة آت محمدًا الوسيلة والفضيلة وابعثه مقامًا محمودًا الذي وعدته — اضغط لفتح شاشة دعاء ما بعد الأذان."))
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(contentPi);

            boolean canFullScreen = true;
            if (Build.VERSION.SDK_INT >= 34) {
                try {
                    canFullScreen = nm.canUseFullScreenIntent();
                } catch (Throwable t) {
                    canFullScreen = false;
                }
            }
            if (canFullScreen) {
                builder.setFullScreenIntent(contentPi, true);
            }

            nm.notify(DUA_NOTIFICATION_ID, builder.build());
        } catch (Throwable t) {
            Log.e(TAG, "postPostAdhanDuaNotification failed", t);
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

            NotificationChannel serviceChannel = new NotificationChannel(CHANNEL_SERVICE_ID, "الإسلامي الذهبي شغال", NotificationManager.IMPORTANCE_LOW);
            serviceChannel.setSound(null, null);
            serviceChannel.enableVibration(false);
            nm.createNotificationChannel(serviceChannel);

            String[][] channels = new String[][] {
                {CHANNEL_ADHAN_ID, "الأذان"},
                {CHANNEL_PRE_ADHAN_ID, "التنبيه قبل الصلاة"},
                {CHANNEL_IQAMAH_ID, "إقامة الصلاة"},
                {CHANNEL_DUA_ID, "دعاء بعد الصلاة (الشيخ الشعراوي)"},
                {CHANNEL_EVENT_ID, "قيام الليل والمناسبات الإسلامية"}
            };
            for (String[] ch : channels) {
                NotificationChannel nc = new NotificationChannel(ch[0], ch[1], NotificationManager.IMPORTANCE_HIGH);
                nc.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                nc.setBypassDnd(true);
                nc.setSound(null, null);
                nc.enableVibration(true);
                nm.createNotificationChannel(nc);
            }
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
        } catch (Throwable ignored) {}
        return android.R.drawable.ic_lock_idle_alarm;
    }

    private void stopAndCleanup() {
        try { AppAudioManager.getInstance().stopAndRelease(); } catch (Throwable ignored) {}
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(ALERT_NOTIFICATION_ID);
                nm.cancel(PRE_ADHAN_NOTIFICATION_ID);
                nm.cancel(IQAMAH_NOTIFICATION_ID);
                nm.cancel(DUA_NOTIFICATION_ID);
                nm.cancel(EVENT_NOTIFICATION_ID);
            }
        } catch (Throwable ignored) {}
        try {
            String pkg = getPackageName();
            sendBroadcast(new Intent(AzanActivity.ACTION_CLOSE).setPackage(pkg));
            sendBroadcast(new Intent(PreAdhanActivity.ACTION_CLOSE).setPackage(pkg));
            sendBroadcast(new Intent(IqamahActivity.ACTION_CLOSE).setPackage(pkg));
            sendBroadcast(new Intent(PostAdhanDuaActivity.ACTION_CLOSE).setPackage(pkg));
            sendBroadcast(new Intent(IslamicEventActivity.ACTION_CLOSE).setPackage(pkg));
        } catch (Throwable ignored) {}
        releaseWakeLock();
        stopForegroundCompat();
        stopSelf();
    }

    private void stopForegroundCompat() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE);
            else stopForeground(true);
        } catch (Throwable ignored) {}
    }

    private static String buildDefaultTitle(String type, String prayerName) {
        if ("pre-adhan".equals(type)) return "اقترب موعد صلاة " + prayerName;
        if ("iqamah".equals(type)) return "حان وقت إقامة " + prayerName;
        if ("qiyam".equals(type)) return "قيام الليل";
        if ("eid".equals(type)) return "تكبيرات العيد المبارك";
        if ("iftar".equals(type)) return "مدفع الإفطار";
        if ("tawasih".equals(type)) return "تواشيح الفجر";
        if ("post-adhan-dua".equals(type)) return "دعاء بعد أذان " + prayerName + " — الشيخ الشعراوي";
        return "أذان " + prayerName;
    }

    private static String buildDefaultBody(String type, String prayerName) {
        if ("pre-adhan".equals(type)) return "متبقي 10 دقائق على أذان " + prayerName;
        if ("iqamah".equals(type)) return "أقيموا الصلاة يرحمكم الله";
        if ("qiyam".equals(type)) return "أفضل الصلاة بعد الفريضة صلاة الليل";
        if ("eid".equals(type)) return "الله أكبر الله أكبر لا إله إلا الله";
        if ("iftar".equals(type)) return "ذهب الظمأ وابتلت العروق وثبت الأجر إن شاء الله";
        if ("tawasih".equals(type)) return "ابتهالات وتواشيح ما قبل أذان الفجر";
        if ("post-adhan-dua".equals(type)) return "اللهم رب هذه الدعوة التامة — اضغط لفتح شاشة الدعاء";
        return "الله أكبر الله أكبر — حيّ على الصلاة";
    }

    private static String safeString(String value, String fallback) {
        return value != null ? value : fallback;
    }
}
