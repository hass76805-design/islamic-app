package com.alzahabi.adhan.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import androidx.core.content.ContextCompat;

/**
 * Ultra-lightweight AlarmManager BroadcastReceiver.
 * Strictly NO MediaPlayer, NO ImageView, NO Activity launch, NO prayer math, NO heavy file I/O.
 * Validates the alarm type, deduplicates, hands off to AzanService, and exits immediately.
 */
public class AzanReceiver extends BroadcastReceiver {

    private static final String TAG = "AzanReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        try {
            String action = intent.getAction();
            if (action == null) {
                return;
            }

            if (AlarmScheduler.ACTION_MIDNIGHT_RESET.equals(action)) {
                final PendingResult pendingResult = goAsync();
                AlarmScheduler.runAsync(() -> {
                    try {
                        AlarmScheduler.clearOldShownKeys(context, true);
                        AlarmScheduler.recalculateAndRescheduleAll(context, true);
                    } catch (Throwable t) {
                        Log.e(TAG, "Midnight reset failed", t);
                    } finally {
                        try {
                            pendingResult.finish();
                        } catch (Throwable ignored) {
                        }
                    }
                });
                return;
            }

            if (AlarmScheduler.ACTION_MARK_PRAYED.equals(action)) {
                String dateKey = intent.getStringExtra("dateKey");
                String prayerKey = intent.getStringExtra("prayerKey");
                AlarmScheduler.markPrayerDismissed(context, dateKey, prayerKey);

                try {
                    NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        nm.cancel(AzanService.ALERT_NOTIFICATION_ID);
                    }
                } catch (Throwable t) {
                    Log.e(TAG, "Cancel notification error", t);
                }

                try {
                    Intent stopIntent = new Intent(context, AzanService.class);
                    stopIntent.setAction(AzanService.ACTION_STOP);
                    context.startService(stopIntent);
                } catch (Throwable t) {
                    Log.e(TAG, "Stop service error", t);
                }

                final PendingResult pendingResult = goAsync();
                AlarmScheduler.runAsync(() -> {
                    try {
                        AlarmScheduler.rescheduleAll(context);
                    } catch (Throwable t) {
                        Log.e(TAG, "Reschedule after mark prayed failed", t);
                    } finally {
                        try {
                            pendingResult.finish();
                        } catch (Throwable ignored) {
                        }
                    }
                });
                return;
            }

            if (!AlarmScheduler.ACTION_TRIGGER_AZAN.equals(action)) {
                return;
            }

            String type = intent.getStringExtra("type");
            if (!isAllowedType(type)) {
                Log.w(TAG, "Ignoring unknown alarm type: " + type);
                return;
            }

            boolean isSnooze = intent.getBooleanExtra("isSnooze", false);
            boolean isRealTest = intent.getBooleanExtra("isRealTest", false);
            String dateKey = intent.getStringExtra("dateKey");
            String prayerKey = intent.getStringExtra("prayerKey");
            String shownKey = AlarmScheduler.buildShownKey(dateKey, type, prayerKey);

            // Never interrupt an active phone call — and mark shown so it does NOT replay after call ends
            if (AlarmScheduler.isPhoneCallActive(context)) {
                Log.i(TAG, "Skipping alarm because a phone call is active (no replay after call)");
                if (!isSnooze && !isRealTest && dateKey != null && !dateKey.isEmpty()) {
                    AlarmScheduler.markAlertShown(context, shownKey);
                }
                if (!isRealTest) {
                    scheduleNextOccurrenceAsync(context);
                }
                return;
            }

            if (!isSnooze && !isRealTest && dateKey != null && !dateKey.isEmpty()) {
                if (AlarmScheduler.wasAlertShown(context, shownKey)) {
                    Log.i(TAG, "Duplicate alarm prevented for key: " + shownKey);
                    return;
                }
                AlarmScheduler.markAlertShown(context, shownKey);
            }

            // Start ForegroundService immediately with all alarm extras
            Intent serviceIntent = new Intent(context, AzanService.class);
            serviceIntent.setAction(AzanService.ACTION_PLAY);
            serviceIntent.putExtra("reqCode", intent.getIntExtra("reqCode", 0));
            serviceIntent.putExtra("tag", safeString(intent.getStringExtra("tag"), "alert"));
            serviceIntent.putExtra("type", type);
            serviceIntent.putExtra("title", safeString(intent.getStringExtra("title"), "الإسلامي الذهبي"));
            serviceIntent.putExtra("body", safeString(intent.getStringExtra("body"), "حان وقت التنبيه"));
            serviceIntent.putExtra("prayerName", safeString(intent.getStringExtra("prayerName"), "الصلاة"));
            serviceIntent.putExtra("voiceId", safeString(intent.getStringExtra("voiceId"), ""));
            serviceIntent.putExtra("audioUrl", safeString(intent.getStringExtra("audioUrl"), ""));
            serviceIntent.putExtra("dateKey", safeString(dateKey, AlarmScheduler.todayDateKey()));
            serviceIntent.putExtra("prayerKey", safeString(prayerKey, ""));
            serviceIntent.putExtra("timestamp", intent.getLongExtra("timestamp", System.currentTimeMillis()));
            serviceIntent.putExtra("volume", intent.getFloatExtra("volume", 1.0f));
            serviceIntent.putExtra("isSnooze", isSnooze);
            serviceIntent.putExtra("isRealTest", isRealTest);

            ContextCompat.startForegroundService(context, serviceIntent);

            // Auto-schedule tomorrow's occurrence for this fixed ID without needing to open the app
            if (!isRealTest) {
                scheduleNextOccurrenceAsync(context);
            }
        } catch (Throwable t) {
            Log.e(TAG, "onReceive crashed safely", t);
        }
    }

    private void scheduleNextOccurrenceAsync(Context context) {
        try {
            final PendingResult pr = goAsync();
            final Context appCtx = context.getApplicationContext();
            AlarmScheduler.runAsync(() -> {
                try {
                    AlarmScheduler.recalculateAndRescheduleAll(appCtx, false);
                } catch (Throwable t) {
                    Log.e(TAG, "Auto-reschedule next day failed", t);
                } finally {
                    try { pr.finish(); } catch (Throwable ignored) {}
                }
            });
        } catch (Throwable t) {
            Log.e(TAG, "scheduleNextOccurrenceAsync failed", t);
        }
    }

    private static boolean isAllowedType(String type) {
        return "pre-adhan".equals(type)
            || "adhan".equals(type)
            || "iqamah".equals(type)
            || "qiyam".equals(type)
            || "post-adhan-dua".equals(type)
            || "eid".equals(type)
            || "iftar".equals(type)
            || "tawasih".equals(type);
    }

    private static String safeString(String value, String fallback) {
        return value != null ? value : fallback;
    }
}
