package com.alzahabi.adhan.app;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.AlarmManagerCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

public class AdhanAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_TRIGGER_ADHAN = "com.alzahabi.adhan.app.TRIGGER_ADHAN";
    public static final String ACTION_MARK_PRAYED = "com.alzahabi.adhan.app.MARK_PRAYED";
    public static final int FALLBACK_NOTIF_ID = 7009;
    private static final int REQ_CODE_CALL_RETRY_BASE = 97000;
    private static String lastFiredTag = "";
    private static long lastFiredAtMs = 0L;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;

        try {
            if (NativeAdhanSchedulerPlugin.ACTION_MIDNIGHT_RESET.equals(intent.getAction())) {
                NativeAdhanSchedulerPlugin.clearOldShownKeys(context, true);
                NativeAdhanSchedulerPlugin.recalculateAndScheduleNative(context, true);
                NativeAdhanSchedulerPlugin.scheduleMidnightResetAlarm(context);
                return;
            }

            if (ACTION_MARK_PRAYED.equals(intent.getAction())) {
                String dateKey = intent.getStringExtra("dateKey");
                String prayerKey = intent.getStringExtra("prayerKey");
                NativeAdhanSchedulerPlugin.markPrayerDismissed(context, dateKey, prayerKey);
                AppAudioManager.getInstance().stopAndRelease();
                context.stopService(new Intent(context, AdhanForegroundService.class));
                NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.cancel(AdhanForegroundService.FOREGROUND_ID);
                    nm.cancel(FALLBACK_NOTIF_ID);
                }
                Intent closeFs = new Intent(AdhanFullScreenActivity.ACTION_CLOSE_FULLSCREEN);
                closeFs.setPackage(context.getPackageName());
                context.sendBroadcast(closeFs);
                return;
            }

            String type = intent.getStringExtra("type");
            if (type == null || type.isEmpty()) type = "adhan";
            String tag = intent.getStringExtra("tag");
            if (tag == null) tag = "";
            String dateKey = intent.getStringExtra("dateKey");
            if (dateKey == null || dateKey.isEmpty()) dateKey = NativeAdhanSchedulerPlugin.todayDateKey();
            String prayerKey = intent.getStringExtra("prayerKey");
            if (prayerKey == null) prayerKey = "";

            if ("salawat".equals(type)) {
                if (!NativeAdhanSchedulerPlugin.isPhoneCallActive(context)) {
                    playSalawatAudioOnlyWithoutNotification(context, intent.getStringExtra("audioUrl"));
                }
                NativeAdhanSchedulerPlugin.scheduleNextSalawatAlarm(context);
                return;
            }

            // Never interrupt an active/ringing phone call — defer by 30 seconds
            if (NativeAdhanSchedulerPlugin.isPhoneCallActive(context)) {
                int retryCount = intent.getIntExtra("callRetryCount", 0);
                if (retryCount < 10) {
                    scheduleCallRetry(context, intent, tag, retryCount + 1);
                }
                return;
            }

            boolean isPreview = "test-adhan".equals(type) || intent.getBooleanExtra("isPreview", false);
            boolean isFourScreen =
                "pre-adhan".equals(type)
                    || "adhan".equals(type)
                    || "iqamah".equals(type)
                    || "qiyam".equals(type);

            // Prevent duplicate firing within 25 seconds (in-memory)
            long nowMs = System.currentTimeMillis();
            if (!tag.isEmpty() && tag.equals(lastFiredTag) && (nowMs - lastFiredAtMs) < 25_000L) {
                return;
            }

            // Prevent playing if any Adhan/alarm audio is already playing
            if ((isFourScreen || isPreview) && AppAudioManager.getInstance().isPlaying()) {
                return;
            }

            // Persistent SharedPreferences deduplication guard: "shown_YYYY-MM-DD_type(_prayer)"
            String shownKey = NativeAdhanSchedulerPlugin.buildShownKey(dateKey, type, prayerKey);
            if (!isPreview && isFourScreen) {
                if (NativeAdhanSchedulerPlugin.wasAlertShown(context, shownKey)) {
                    return;
                }
                NativeAdhanSchedulerPlugin.markAlertShown(context, shownKey);
            }

            if (!tag.isEmpty()) {
                lastFiredTag = tag;
                lastFiredAtMs = nowMs;
            }

            boolean isCritical = isFourScreen || isPreview;

            try {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AlZahabi::AdhanWakeLock");
                    wl.acquire(15_000L);
                    if (isCritical) {
                        @SuppressWarnings("deprecation")
                        int screenFlags = PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                            | PowerManager.ACQUIRE_CAUSES_WAKEUP
                            | PowerManager.ON_AFTER_RELEASE;
                        PowerManager.WakeLock screenWl = pm.newWakeLock(screenFlags, "AlZahabi::AdhanScreenWakeLock");
                        // Auto-timeout wake lock so screen wakes cleanly BEFORE Activity finishes rendering
                        screenWl.acquire(12_000L);
                    }
                }
            } catch (Exception ignored) {
            }

            // Ensure Singleton stops any prior active sound before starting the new alert
            AppAudioManager.getInstance().stopAndRelease();

            boolean fgsStarted = false;
            try {
                Intent serviceIntent = new Intent(context, AdhanForegroundService.class);
                serviceIntent.setAction(AdhanForegroundService.ACTION_PLAY);
                serviceIntent.putExtras(intent);
                serviceIntent.putExtra("dateKey", dateKey);
                serviceIntent.putExtra("prayerKey", prayerKey);
                serviceIntent.putExtra("isPreview", isPreview);
                ContextCompat.startForegroundService(context, serviceIntent);
                fgsStarted = true;
            } catch (Exception ignored) {
                fgsStarted = false;
            }

            // Guarantee high-priority FullScreenIntent notification + audio if foreground service start failed
            if (!fgsStarted && isCritical) {
                postDirectFullScreenNotificationAndAudio(context, intent);
            }

            // Direct Activity launch over lockscreen whenever permitted (instant wake without waiting for banner)
            if (isCritical) {
                try {
                    Intent fullScreenIntent = new Intent(context, AdhanFullScreenActivity.class);
                    fullScreenIntent.setFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_SINGLE_TOP
                            | Intent.FLAG_ACTIVITY_CLEAR_TOP
                            | Intent.FLAG_ACTIVITY_NO_USER_ACTION
                    );
                    fullScreenIntent.putExtras(intent);
                    fullScreenIntent.putExtra("dateKey", dateKey);
                    fullScreenIntent.putExtra("prayerKey", prayerKey);
                    fullScreenIntent.putExtra("isPreview", isPreview);
                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || Settings.canDrawOverlays(context)) {
                        context.startActivity(fullScreenIntent);
                    }
                } catch (Exception ignored) {
                }
            }

            // Keep Midnight reset alarm alive (no WorkManager!)
            if (isFourScreen) {
                NativeAdhanSchedulerPlugin.scheduleMidnightResetAlarm(context);
            }
        } catch (Exception ignored) {
        }
    }

    private void postDirectFullScreenNotificationAndAudio(Context context, Intent intent) {
        try {
            AdhanForegroundService.createBrandedChannels(context);
            String title = intent.getStringExtra("title");
            String body = intent.getStringExtra("body");
            if (title == null || title.isEmpty()) title = "الإسلامي الذهبي";
            if (body == null || body.isEmpty()) body = "حان موعد الصلاة الآن";
            int reqCode = intent.getIntExtra("reqCode", FALLBACK_NOTIF_ID);

            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
                (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
            Intent fullScreenIntent = new Intent(context, AdhanFullScreenActivity.class);
            fullScreenIntent.setFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_NO_USER_ACTION
            );
            fullScreenIntent.putExtras(intent);
            PendingIntent fullScreenPi = PendingIntent.getActivity(context, reqCode, fullScreenIntent, piFlags);

            int iconRes = context.getResources().getIdentifier("ic_stat_icon_config_sample", "drawable", context.getPackageName());
            if (iconRes == 0) iconRes = context.getApplicationInfo().icon;
            if (iconRes == 0) iconRes = android.R.drawable.ic_lock_idle_alarm;

            NotificationCompat.Builder builder = new NotificationCompat.Builder(
                context,
                AdhanForegroundService.CHANNEL_ADHAN_SERVICE
            )
                .setSmallIcon(iconRes)
                .setContentTitle(title)
                .setContentText(body)
                .setColor(Color.parseColor("#C9A227"))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setContentIntent(fullScreenPi)
                .setFullScreenIntent(fullScreenPi, true);

            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(FALLBACK_NOTIF_ID, builder.build());
            }

            String audioUrl = intent.getStringExtra("audioUrl");
            String voiceId = intent.getStringExtra("voiceId");
            float vol = intent.getFloatExtra("volume", 1.0f);
            AppAudioManager.getInstance().play(
                context,
                audioUrl != null && !audioUrl.isEmpty() ? audioUrl : "/adhan-sounds/makkah.mp3",
                voiceId,
                vol,
                AudioAttributes.USAGE_ALARM,
                AudioAttributes.CONTENT_TYPE_MUSIC,
                null
            );
        } catch (Exception ignored) {
        }
    }

    private void playSalawatAudioOnlyWithoutNotification(Context context, String audioUrl) {
        // Never interrupt an active Adhan / Pre-Adhan / Iqamah / Qiyam sound with Salawat
        if (AppAudioManager.getInstance().isPlaying()) {
            return;
        }
        final PendingResult pendingResult = goAsync();
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        final PowerManager.WakeLock wl = pm != null
            ? pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AlZahabi::SalawatAudioLock")
            : null;
        if (wl != null) {
            try {
                wl.acquire(10_000L);
            } catch (Exception ignored) {
            }
        }

        final boolean[] finished = new boolean[]{false};
        final Runnable cleanup = () -> {
            if (finished[0]) return;
            finished[0] = true;
            if (wl != null && wl.isHeld()) {
                try {
                    wl.release();
                } catch (Exception ignored) {
                }
            }
            try {
                pendingResult.finish();
            } catch (Exception ignored) {
            }
        };

        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            AppAudioManager.getInstance().stopAndRelease();
            cleanup.run();
        }, 9_000L);

        String assetPath = (audioUrl != null && !audioUrl.isEmpty() && !audioUrl.contains("salawat-short"))
            ? (audioUrl.startsWith("/") ? audioUrl : "/" + audioUrl)
            : "/audio/salawat-alafasy.mp3";

        AppAudioManager.getInstance().play(
            context,
            assetPath,
            "salawat-alafasy",
            1.0f,
            AudioAttributes.USAGE_MEDIA,
            AudioAttributes.CONTENT_TYPE_SPEECH,
            cleanup
        );
    }

    private void scheduleCallRetry(Context context, Intent sourceIntent, String tag, int nextRetryCount) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            long retryAt = System.currentTimeMillis() + 30_000L;
            int reqCode = REQ_CODE_CALL_RETRY_BASE + (Math.abs(tag.hashCode()) % 900);
            Intent retryIntent = new Intent(context, AdhanAlarmReceiver.class);
            retryIntent.setAction(ACTION_TRIGGER_ADHAN);
            retryIntent.setData(Uri.parse("alzahabi://alarm/" + reqCode));
            retryIntent.putExtras(sourceIntent);
            retryIntent.putExtra("callRetryCount", nextRetryCount);

            int flags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(context, reqCode, retryIntent, flags);
            boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
            if (canExact) {
                AlarmManagerCompat.setExactAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, retryAt, pi);
            } else {
                AlarmManagerCompat.setAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, retryAt, pi);
            }
        } catch (Exception ignored) {
        }
    }
}
