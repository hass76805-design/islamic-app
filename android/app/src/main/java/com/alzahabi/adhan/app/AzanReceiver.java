package com.alzahabi.adhan.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import androidx.core.content.ContextCompat;

/**
 * Ultra-lightweight AlarmManager BroadcastReceiver.
 * Strictly NO MediaPlayer, NO ImageView, NO Activity launch, NO prayer math, NO heavy I/O.
 * Validates alarm type, deduplicates safely after handoff, logs to AlarmEventLog, hands off to AzanService.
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
                        AlarmEventLog.record(
                                context,
                                "midnight-reset",
                                "إعادة جدولة يومية",
                                "النظام",
                                "FIRED",
                                "تم تحديث جدول الأيام السبعة القادمة"
                        );
                    } catch (Throwable t) {
                        Log.e(TAG, "Midnight reset failed", t);
                        AlarmEventLog.record(
                                context,
                                "midnight-reset",
                                "إعادة جدولة يومية",
                                "النظام",
                                "FAILED",
                                safeString(t.getMessage(), "خطأ غير متوقع في إعادة الجدولة")
                        );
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
                        nm.cancel(AzanService.PRE_ADHAN_NOTIFICATION_ID);
                        nm.cancel(AzanService.IQAMAH_NOTIFICATION_ID);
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
                return;
            }

            if (SalawatScheduler.ACTION_TRIGGER_SALAWAT.equals(action)) {
                handleSalawatTrigger(context, intent);
                return;
            }

            if (!AlarmScheduler.ACTION_TRIGGER_AZAN.equals(action)) {
                return;
            }

            String rawType = intent.getStringExtra("type");
            String type = rawType != null ? rawType.trim() : "";
            if (!isAllowedType(type)) {
                Log.w(TAG, "Ignoring unknown alarm type: " + rawType);
                AlarmEventLog.record(
                        context,
                        safeString(rawType, "unknown"),
                        "نوع غير معروف",
                        "النظام",
                        "IGNORED",
                        "تم تجاهل نوع تنبيه غير مسموح"
                );
                return;
            }

            boolean isSnooze = intent.getBooleanExtra("isSnooze", false);
            boolean isRealTest = intent.getBooleanExtra("isRealTest", false);
            String dateKey = safeString(intent.getStringExtra("dateKey"), AlarmScheduler.todayDateKey());
            String prayerKey = safeString(intent.getStringExtra("prayerKey"), "");
            String prayerName = safeString(intent.getStringExtra("prayerName"), "الصلاة");
            String voiceId = safeString(intent.getStringExtra("voiceId"), "");
            String voiceName = AdhanVoiceCatalog.resolveVoiceName(type, voiceId);
            String shownKey = AlarmScheduler.buildShownKey(dateKey, type, prayerKey);

            // Never interrupt an active phone call; do not permanently block retry if needed
            if (AlarmScheduler.isPhoneCallActive(context)) {
                Log.i(TAG, "Skipping alarm because a phone call is active");
                AlarmEventLog.record(context, type, prayerName, voiceName, "SKIPPED_CALL", "تم التخطي لوجود مكالمة جارية");
                return;
            }

            boolean shouldDedupe = !isSnooze && !isRealTest && !dateKey.isEmpty();
            if (shouldDedupe && AlarmScheduler.wasAlertShown(context, shownKey)) {
                Log.i(TAG, "Duplicate alarm prevented for key: " + shownKey);
                AlarmEventLog.record(context, type, prayerName, voiceName, "SKIPPED_DUPLICATE", "تم منع التكرار لنفس الحدث");
                return;
            }

            Intent serviceIntent = new Intent(context, AzanService.class);
            serviceIntent.setAction(AzanService.ACTION_PLAY);
            serviceIntent.putExtra("reqCode", intent.getIntExtra("reqCode", 0));
            serviceIntent.putExtra("tag", safeString(intent.getStringExtra("tag"), "alert"));
            serviceIntent.putExtra("type", type);
            serviceIntent.putExtra("title", safeString(intent.getStringExtra("title"), "الإسلامي الذهبي"));
            serviceIntent.putExtra("body", safeString(intent.getStringExtra("body"), "حان وقت التنبيه"));
            serviceIntent.putExtra("prayerName", prayerName);
            serviceIntent.putExtra("voiceId", voiceId);
            serviceIntent.putExtra("audioUrl", safeString(intent.getStringExtra("audioUrl"), AdhanVoiceCatalog.resolveAssetPath(type, voiceId, "")));
            serviceIntent.putExtra("dateKey", dateKey);
            serviceIntent.putExtra("prayerKey", prayerKey);
            serviceIntent.putExtra("timestamp", intent.getLongExtra("timestamp", System.currentTimeMillis()));
            serviceIntent.putExtra("volume", intent.getFloatExtra("volume", 1.0f));
            serviceIntent.putExtra("isSnooze", isSnooze);
            serviceIntent.putExtra("isRealTest", isRealTest);

            ContextCompat.startForegroundService(context, serviceIntent);

            if (shouldDedupe) {
                AlarmScheduler.markAlertShown(context, shownKey);
            }

            AlarmEventLog.record(
                    context,
                    type,
                    prayerName,
                    voiceName,
                    "FIRED",
                    isRealTest ? "اختبار حقيقي عبر AlarmManager" : "تم تشغيل التنبيه بنجاح"
            );
        } catch (Throwable t) {
            Log.e(TAG, "onReceive crashed safely", t);
            AlarmEventLog.record(
                    context,
                    "unknown",
                    "خطأ نظام",
                    "النظام",
                    "FAILED",
                    safeString(t.getMessage(), "خطأ غير متوقع في المستقبل")
            );
        }
    }

    private void handleSalawatTrigger(Context context, Intent intent) {
        if (!NativeSettingsStore.isSalawatEnabled(context)) {
            SalawatScheduler.cancel(context);
            return;
        }
        String voiceId = safeString(intent.getStringExtra("voiceId"), NativeSettingsStore.getSalawatVoiceId(context));
        String audioUrl = safeString(intent.getStringExtra("audioUrl"), NativeSettingsStore.getSalawatAudioUrl(context));
        String voiceName = AdhanVoiceCatalog.resolveVoiceName("salawat", voiceId);

        // Always reschedule the next occurrence first so the chain never breaks even during a call
        SalawatScheduler.scheduleNext(context);

        if (AlarmScheduler.isPhoneCallActive(context)) {
            AlarmEventLog.record(context, "salawat", "الصلاة على النبي ﷺ", voiceName, "SKIPPED_CALL", "تم التخطي لوجود مكالمة جارية");
            return;
        }

        try {
            Intent serviceIntent = new Intent(context, AzanService.class);
            serviceIntent.setAction(AzanService.ACTION_PLAY);
            serviceIntent.putExtra("type", "salawat");
            serviceIntent.putExtra("prayerName", "الصلاة على النبي ﷺ");
            serviceIntent.putExtra("title", "صلِّ على النبي ﷺ");
            serviceIntent.putExtra("body", "اللهم صلِّ وسلِّم على نبينا محمد");
            serviceIntent.putExtra("voiceId", voiceId);
            serviceIntent.putExtra("audioUrl", audioUrl);
            serviceIntent.putExtra("volume", 1.0f);
            serviceIntent.putExtra("dateKey", AlarmScheduler.todayDateKey());
            ContextCompat.startForegroundService(context, serviceIntent);
            AlarmEventLog.record(context, "salawat", "الصلاة على النبي ﷺ", voiceName, "FIRED", "تذكير دوري عبر AlarmManager");
        } catch (Throwable t) {
            Log.e(TAG, "Failed starting AzanService for salawat", t);
            AlarmEventLog.record(context, "salawat", "الصلاة على النبي ﷺ", voiceName, "FAILED", safeString(t.getMessage(), "تعذر تشغيل صوت الصلاة على النبي"));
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
