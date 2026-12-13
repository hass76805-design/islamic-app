package com.alzahabi.adhan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.content.ContextCompat;

public class AdhanAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_TRIGGER_ADHAN = "com.alzahabi.adhan.app.TRIGGER_ADHAN";
    public static final String ACTION_MARK_PRAYED = "com.alzahabi.adhan.app.MARK_PRAYED";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;

        try {
            if (ACTION_MARK_PRAYED.equals(intent.getAction())) {
                String dateKey = intent.getStringExtra("dateKey");
                String prayerKey = intent.getStringExtra("prayerKey");
                NativeAdhanSchedulerPlugin.markPrayerDismissed(context, dateKey, prayerKey);
                AppAudioManager.getInstance().stopAndRelease();
                context.stopService(new Intent(context, AdhanForegroundService.class));
                return;
            }

            String type = intent.getStringExtra("type");
            if ("salawat".equals(type)) {
                playSalawatAudioOnlyWithoutNotification(context, intent.getStringExtra("audioUrl"));
                NativeAdhanSchedulerPlugin.scheduleNextSalawatAlarm(context);
                return;
            }

            PowerManager.WakeLock wl = null;
            try {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AlZahabi::AdhanWakeLock");
                    wl.acquire(20_000L);
                }
            } catch (Exception ignored) {
            }

            try {
                // Ensure Singleton stops any prior active sound before starting the new alert
                AppAudioManager.getInstance().stopAndRelease();

                try {
                    Intent serviceIntent = new Intent(context, AdhanForegroundService.class);
                    serviceIntent.setAction(AdhanForegroundService.ACTION_PLAY);
                    serviceIntent.putExtras(intent);
                    ContextCompat.startForegroundService(context, serviceIntent);
                } catch (Exception ignored) {
                }

                boolean isCritical =
                    "adhan".equals(type)
                        || "iqamah".equals(type)
                        || "qiyam".equals(type)
                        || "test-adhan".equals(type);

                if (
                    isCritical
                        && (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                            || Settings.canDrawOverlays(context))
                ) {
                    try {
                        Intent fullScreenIntent = new Intent(context, MainActivity.class);
                        fullScreenIntent.setFlags(
                            Intent.FLAG_ACTIVITY_NEW_TASK
                                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        );
                        fullScreenIntent.putExtras(intent);
                        fullScreenIntent.putExtra("triggerFullScreenAdhan", true);
                        context.startActivity(fullScreenIntent);
                    } catch (Exception ignored) {
                    }
                }

                if ("adhan".equals(type) || "iqamah".equals(type) || "pre-adhan".equals(type) || "qiyam".equals(type)) {
                    try {
                        AdhanRescheduleWorker.enqueueImmediateReschedule(context);
                    } catch (Exception ignored) {
                    }
                }
            } finally {
                if (wl != null && wl.isHeld()) {
                    try {
                        wl.release();
                    } catch (Exception ignored) {
                    }
                }
            }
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
}
