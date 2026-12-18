package com.alzahabi.adhan.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

public class AdhanForegroundService extends Service {

    public static final String CHANNEL_ADHAN = "alzahabi_adhan_channel";
    public static final String CHANNEL_ADHAN_SERVICE = "alzahabi_adhan_service_channel";
    public static final String CHANNEL_REMINDERS = "alzahabi_reminders_channel";
    public static final String ACTION_PLAY = "com.alzahabi.adhan.app.PLAY";
    public static final String ACTION_STOP = "com.alzahabi.adhan.app.STOP";
    public static final int FOREGROUND_ID = 7001;

    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createBrandedChannels(this);

        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopAudio();
            broadcastCloseFullScreen();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        String title = intent != null ? intent.getStringExtra("title") : null;
        String body = intent != null ? intent.getStringExtra("body") : null;
        String audioUrl = intent != null ? intent.getStringExtra("audioUrl") : "";
        String type = intent != null ? intent.getStringExtra("type") : "adhan";
        String prayerName = intent != null ? intent.getStringExtra("prayerName") : "الصلاة";
        String voiceId = intent != null ? intent.getStringExtra("voiceId") : "";
        String dateKey = intent != null ? intent.getStringExtra("dateKey") : "";
        String prayerKey = intent != null ? intent.getStringExtra("prayerKey") : "";
        String tag = intent != null ? intent.getStringExtra("tag") : "";
        float volume = intent != null ? intent.getFloatExtra("volume", 1.0f) : 1.0f;
        boolean isPreview = intent != null && (intent.getBooleanExtra("isPreview", false) || "test-adhan".equals(type));
        int reqCode = intent != null ? intent.getIntExtra("reqCode", 10) : 10;
        long timestampMs = intent != null ? intent.getLongExtra("timestamp", System.currentTimeMillis()) : System.currentTimeMillis();

        if (title == null || title.isEmpty()) title = "الإسلامي الذهبي";
        if (body == null || body.isEmpty()) body = "الإسلامي الذهبي — حان موعد التنبيه";

        boolean isPrayerCritical =
            "adhan".equals(type)
                || "iqamah".equals(type)
                || "pre-adhan".equals(type)
                || "qiyam".equals(type)
                || "test-adhan".equals(type);
        String channelId = isPrayerCritical ? CHANNEL_ADHAN_SERVICE : CHANNEL_REMINDERS;

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        Intent fullScreenTarget = new Intent(
            this,
            isPrayerCritical ? AdhanFullScreenActivity.class : MainActivity.class
        );
        fullScreenTarget.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_NO_USER_ACTION
        );
        fullScreenTarget.putExtra("triggerFullScreenAdhan", isPrayerCritical);
        fullScreenTarget.putExtra("prayerName", prayerName != null ? prayerName : "الصلاة");
        fullScreenTarget.putExtra("voiceId", voiceId != null ? voiceId : "");
        fullScreenTarget.putExtra("audioUrl", audioUrl != null ? audioUrl : "");
        fullScreenTarget.putExtra("type", type != null ? type : "adhan");
        fullScreenTarget.putExtra("dateKey", dateKey != null ? dateKey : "");
        fullScreenTarget.putExtra("prayerKey", prayerKey != null ? prayerKey : "");
        fullScreenTarget.putExtra("tag", tag != null ? tag : "");
        fullScreenTarget.putExtra("body", body);
        fullScreenTarget.putExtra("volume", volume);
        fullScreenTarget.putExtra("isPreview", isPreview);
        fullScreenTarget.putExtra("timestamp", timestampMs);
        PendingIntent contentPi = PendingIntent.getActivity(this, reqCode > 0 ? reqCode : 10, fullScreenTarget, piFlags);

        Intent stopIntent = new Intent(this, AdhanForegroundService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 11, stopIntent, piFlags);

        int smallIconRes = resolveSmallIconRes();
        Bitmap largeIcon = resolveAppLogoBitmap();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
            .setSmallIcon(smallIconRes)
            .setContentTitle(title)
            .setContentText(body)
            .setSubText("الإسلامي الذهبي")
            .setColor(Color.parseColor("#C9A227"))
            .setColorized(true)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(!isPrayerCritical)
            .setOngoing(isPrayerCritical)
            .setContentIntent(contentPi)
            .addAction(0, "إيقاف الصوت", stopPi);

        if (isPrayerCritical) {
            builder.setFullScreenIntent(contentPi, true);
        }

        if (largeIcon != null) {
            builder.setLargeIcon(largeIcon);
        }

        if (dateKey != null && !dateKey.isEmpty() && prayerKey != null && !prayerKey.isEmpty()) {
            Intent prayedIntent = new Intent(this, AdhanAlarmReceiver.class);
            prayedIntent.setAction(AdhanAlarmReceiver.ACTION_MARK_PRAYED);
            prayedIntent.putExtra("dateKey", dateKey);
            prayedIntent.putExtra("prayerKey", prayerKey);
            PendingIntent prayedPi = PendingIntent.getBroadcast(this, 12, prayedIntent, piFlags);
            builder.addAction(0, "صليت ✓", prayedPi);
        }

        Notification notif = builder.build();
        int fgType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            : 0;
        try {
            ServiceCompat.startForeground(this, FOREGROUND_ID, notif, fgType);
        } catch (Exception ignored) {
            stopSelf();
            return START_NOT_STICKY;
        }

        acquireAlarmWakeLock();
        if (isPrayerCritical) {
            startAlarmVibration();
        }

        float clampedVolume = Math.max(0.0f, Math.min(1.0f, volume));

        if ((audioUrl != null && !audioUrl.isEmpty()) || (voiceId != null && !voiceId.isEmpty())) {
            playAlarmAudio(audioUrl, voiceId, clampedVolume);
        } else if (isPrayerCritical) {
            playAlarmAudio("/adhan-sounds/makkah.mp3", voiceId, clampedVolume);
        } else {
            stopSelfLater(15_000L);
        }

        return START_NOT_STICKY;
    }

    private void broadcastCloseFullScreen() {
        try {
            Intent closeIntent = new Intent(AdhanFullScreenActivity.ACTION_CLOSE_FULLSCREEN);
            closeIntent.setPackage(getPackageName());
            sendBroadcast(closeIntent);
        } catch (Exception ignored) {
        }
    }

    private void acquireAlarmWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                return;
            }
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AlZahabi::ForegroundAdhanLock");
                wakeLock.acquire(360_000L);
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseAlarmWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
        }
        wakeLock = null;
    }

    private void startAlarmVibration() {
        stopAlarmVibration();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) {
                    vibrator = vm.getDefaultVibrator();
                }
            } else {
                vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return;
            long[] pattern = new long[]{0L, 650L, 400L, 850L, 450L};
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                VibrationEffect effect = VibrationEffect.createWaveform(pattern, 0);
                VibrationAttributes attrs = new VibrationAttributes.Builder()
                    .setUsage(VibrationAttributes.USAGE_ALARM)
                    .build();
                vibrator.vibrate(effect, attrs);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                VibrationEffect effect = VibrationEffect.createWaveform(pattern, 0);
                vibrator.vibrate(
                    effect,
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
            } else {
                vibrator.vibrate(pattern, 0);
            }
        } catch (Exception ignored) {
        }
    }

    private void stopAlarmVibration() {
        try {
            if (vibrator != null) {
                vibrator.cancel();
            }
        } catch (Exception ignored) {
        }
        vibrator = null;
    }

    private int resolveSmallIconRes() {
        Resources res = getResources();
        int statIcon = res.getIdentifier("ic_stat_icon_config_sample", "drawable", getPackageName());
        if (statIcon != 0) return statIcon;
        if (getApplicationInfo().icon != 0) return getApplicationInfo().icon;
        return android.R.drawable.ic_lock_idle_alarm;
    }

    private Bitmap resolveAppLogoBitmap() {
        try {
            int iconId = getApplicationInfo().icon;
            if (iconId != 0) {
                return BitmapFactory.decodeResource(getResources(), iconId);
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    public static void createBrandedChannels(Context ctx) {
        if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel serviceCh = new NotificationChannel(
            CHANNEL_ADHAN_SERVICE,
            "منبه الأذان الكامل (صوت المؤذن)",
            NotificationManager.IMPORTANCE_HIGH
        );
        serviceCh.setDescription("تشغيل صوت الأذان الكامل عند وقت الصلاة حتى مع قفل الهاتف");
        serviceCh.enableLights(true);
        serviceCh.setLightColor(Color.parseColor("#C9A227"));
        serviceCh.enableVibration(true);
        serviceCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        serviceCh.setBypassDnd(true);
        serviceCh.setSound(null, null);
        nm.createNotificationChannel(serviceCh);

        NotificationChannel adhanCh = new NotificationChannel(
            CHANNEL_ADHAN,
            "الإسلامي الذهبي — الأذان والصلاة",
            NotificationManager.IMPORTANCE_HIGH
        );
        adhanCh.setDescription("تنبيهات الأذان والإقامة بصوت المؤذن من تطبيق الإسلامي الذهبي");
        adhanCh.enableLights(true);
        adhanCh.setLightColor(Color.parseColor("#C9A227"));
        adhanCh.enableVibration(true);
        adhanCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        adhanCh.setBypassDnd(true);
        Uri alarmSoundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (alarmSoundUri != null) {
            adhanCh.setSound(
                alarmSoundUri,
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
        }
        nm.createNotificationChannel(adhanCh);

        NotificationChannel remCh = new NotificationChannel(
            CHANNEL_REMINDERS,
            "الإسلامي الذهبي — الأذكار والصلوات على النبي",
            NotificationManager.IMPORTANCE_HIGH
        );
        remCh.setDescription("أذكار الصباح والمساء وتذكير صلِّ على النبي ﷺ");
        remCh.enableLights(true);
        remCh.setLightColor(Color.parseColor("#C9A227"));
        remCh.enableVibration(true);
        remCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(remCh);
    }

    private void playAlarmAudio(String audioUrl, String voiceId, float volume) {
        stopAudio();
        acquireAlarmWakeLock();
        try {
            AppAudioManager.getInstance().play(
                this,
                audioUrl,
                voiceId,
                volume,
                AudioAttributes.USAGE_ALARM,
                AudioAttributes.CONTENT_TYPE_MUSIC,
                () -> {
                    stopAlarmVibration();
                    releaseAlarmWakeLock();
                    try {
                        stopForeground(STOP_FOREGROUND_REMOVE);
                        stopSelf();
                    } catch (Exception ignored) {
                    }
                }
            );
        } catch (Exception e) {
            stopAudio();
        }
    }

    private void stopSelfLater(long delayMs) {
        new android.os.Handler(getMainLooper()).postDelayed(() -> {
            stopAudio();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
        }, delayMs);
    }

    private void stopAudio() {
        stopAlarmVibration();
        releaseAlarmWakeLock();
        AppAudioManager.getInstance().stopAndRelease();
    }

    @Override
    public void onDestroy() {
        stopAudio();
        super.onDestroy();
    }
}
