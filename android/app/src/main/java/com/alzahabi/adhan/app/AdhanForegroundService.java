package com.alzahabi.adhan.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

public class AdhanForegroundService extends Service {

    public static final String CHANNEL_ADHAN = "alzahabi_adhan_channel";
    public static final String CHANNEL_REMINDERS = "alzahabi_reminders_channel";
    public static final String ACTION_PLAY = "com.alzahabi.adhan.app.PLAY";
    public static final String ACTION_STOP = "com.alzahabi.adhan.app.STOP";
    private static final int FOREGROUND_ID = 7001;

    private MediaPlayer mediaPlayer;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createBrandedChannels();

        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopAudio();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        String title = intent != null ? intent.getStringExtra("title") : null;
        String body = intent != null ? intent.getStringExtra("body") : null;
        String audioUrl = intent != null ? intent.getStringExtra("audioUrl") : "";
        String type = intent != null ? intent.getStringExtra("type") : "adhan";
        String dateKey = intent != null ? intent.getStringExtra("dateKey") : "";
        String prayerKey = intent != null ? intent.getStringExtra("prayerKey") : "";

        if (title == null || title.isEmpty()) title = "الإسلامي الذهبي";
        if (body == null || body.isEmpty()) body = "الإسلامي الذهبي — حان موعد التنبيه";

        boolean isPrayerCritical = "adhan".equals(type) || "iqamah".equals(type);
        String channelId = isPrayerCritical ? CHANNEL_ADHAN : CHANNEL_REMINDERS;

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        Intent openAppIntent = new Intent(this, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(this, 10, openAppIntent, piFlags);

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
            .setAutoCancel(true)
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
        startForeground(FOREGROUND_ID, notif);

        float volume = intent != null ? intent.getFloatExtra("volume", 1.0f) : 1.0f;
        float clampedVolume = Math.max(0.0f, Math.min(1.0f, volume));

        if (audioUrl != null && !audioUrl.isEmpty()) {
            playAlarmAudio(audioUrl, clampedVolume);
        } else {
            stopSelfLater(15_000L);
        }

        return START_NOT_STICKY;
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

    private void createBrandedChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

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

    private void playAlarmAudio(String audioUrl, float volume) {
        stopAudio();
        try {
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            );

            boolean sourceSet = false;
            if (audioUrl != null && audioUrl.startsWith("http")) {
                mediaPlayer.setDataSource(audioUrl);
                sourceSet = true;
            } else if (audioUrl != null && !audioUrl.isEmpty()) {
                String cleanPath = audioUrl.startsWith("/") ? audioUrl.substring(1) : audioUrl;
                try {
                    AssetFileDescriptor afd = getAssets().openFd("public/" + cleanPath);
                    mediaPlayer.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                    afd.close();
                    sourceSet = true;
                } catch (Exception ignored) {
                }
            }

            if (!sourceSet) {
                int rawAdhanId = getResources().getIdentifier("adhan", "raw", getPackageName());
                if (rawAdhanId != 0) {
                    Uri rawUri = Uri.parse("android.resource://" + getPackageName() + "/" + rawAdhanId);
                    mediaPlayer.setDataSource(this, rawUri);
                } else {
                    Uri fallbackUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                    if (fallbackUri == null) {
                        fallbackUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                    }
                    mediaPlayer.setDataSource(this, fallbackUri);
                }
            }

            mediaPlayer.setVolume(volume, volume);
            mediaPlayer.setOnPreparedListener(mp -> {
                mp.setVolume(volume, volume);
                mp.start();
            });
            mediaPlayer.setOnCompletionListener(mp -> {
                stopAudio();
                stopForeground(STOP_FOREGROUND_REMOVE);
                stopSelf();
            });
            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                stopAudio();
                stopForeground(STOP_FOREGROUND_REMOVE);
                stopSelf();
                return true;
            });
            mediaPlayer.prepareAsync();
        } catch (Exception e) {
            stopAudio();
        }
    }

    private void stopSelfLater(long delayMs) {
        new android.os.Handler(getMainLooper()).postDelayed(() -> {
            stopForeground(STOP_FOREGROUND_DETACH);
            stopSelf();
        }, delayMs);
    }

    private void stopAudio() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
                mediaPlayer.release();
            } catch (Exception ignored) {
            }
            mediaPlayer = null;
        }
    }

    @Override
    public void onDestroy() {
        stopAudio();
        super.onDestroy();
    }
}
