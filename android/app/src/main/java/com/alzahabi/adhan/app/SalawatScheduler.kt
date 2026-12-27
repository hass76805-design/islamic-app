package com.alzahabi.adhan.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

object SalawatScheduler {

    private const val TAG = "SalawatScheduler"
    const val ACTION_TRIGGER_SALAWAT = "com.alzahabi.adhan.app.TRIGGER_SALAWAT"
    const val REQ_CODE_SALAWAT = 9400
    private const val SHOW_INTENT_REQ_OFFSET = 500_000
    private const val KEY_NEXT_AT_MS = "salawat_next_at_ms"

    @JvmStatic
    fun syncFromSettings(context: Context): Long {
        val appCtx = context.applicationContext
        if (!NativeSettingsStore.isSalawatEnabled(appCtx)) {
            cancel(appCtx)
            return 0L
        }
        val nextAt = NativeSettingsStore.prefs(appCtx)
            .getLong(KEY_NEXT_AT_MS, 0L)
        if (nextAt > System.currentTimeMillis() + 5_000L && isBooked(appCtx)) {
            return nextAt
        }
        return scheduleNext(appCtx)
    }

    @JvmStatic
    fun scheduleNext(context: Context): Long {
        val appCtx = context.applicationContext
        if (!NativeSettingsStore.isSalawatEnabled(appCtx)) {
            cancel(appCtx)
            return 0L
        }

        val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return 0L
        val intervalMin = NativeSettingsStore.getSalawatIntervalMinutes(appCtx).coerceAtLeast(1)
        val voiceId = NativeSettingsStore.getSalawatVoiceId(appCtx)
        val audioUrl = NativeSettingsStore.getSalawatAudioUrl(appCtx)
        val triggerAtMs = System.currentTimeMillis() + intervalMin * 60_000L

        val pi = buildPendingIntent(appCtx, voiceId, audioUrl, PendingIntent.FLAG_UPDATE_CURRENT)
            ?: return 0L

        try {
            val canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
            if (canExact) {
                val showIntent = Intent(appCtx, MainActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
                val showPi = PendingIntent.getActivity(
                    appCtx,
                    SHOW_INTENT_REQ_OFFSET + REQ_CODE_SALAWAT,
                    showIntent,
                    flags
                )
                am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAtMs, showPi), pi)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            }
            NativeSettingsStore.prefs(appCtx).edit()
                .putLong(KEY_NEXT_AT_MS, triggerAtMs)
                .apply()
            Log.i(TAG, "Salawat alarm scheduled in $intervalMin min at $triggerAtMs ($voiceId)")
            return triggerAtMs
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to schedule Salawat alarm", t)
            AlarmEventLog.record(
                appCtx,
                "salawat",
                "الصلاة على النبي",
                AdhanVoiceCatalog.resolveVoiceName("salawat", voiceId),
                "FAILED",
                t.message ?: "تعذرت جدولة منبه الصلاة على النبي"
            )
            return 0L
        }
    }

    @JvmStatic
    fun cancel(context: Context) {
        val appCtx = context.applicationContext
        try {
            val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val existing = buildPendingIntent(appCtx, "", "", PendingIntent.FLAG_NO_CREATE)
            if (existing != null) {
                am.cancel(existing)
                existing.cancel()
            }
            NativeSettingsStore.prefs(appCtx).edit()
                .remove(KEY_NEXT_AT_MS)
                .apply()
        } catch (t: Throwable) {
            Log.w(TAG, "Cancel Salawat alarm warning", t)
        }
    }

    @JvmStatic
    fun isBooked(context: Context): Boolean {
        val appCtx = context.applicationContext
        return try {
            buildPendingIntent(appCtx, "", "", PendingIntent.FLAG_NO_CREATE) != null
        } catch (_: Throwable) {
            false
        }
    }

    private fun buildPendingIntent(
        context: Context,
        voiceId: String,
        audioUrl: String,
        baseFlags: Int
    ): PendingIntent? {
        val intent = Intent(context, AzanReceiver::class.java).apply {
            action = ACTION_TRIGGER_SALAWAT
            if (baseFlags != PendingIntent.FLAG_NO_CREATE) {
                putExtra("type", "salawat")
                putExtra("voiceId", voiceId)
                putExtra("audioUrl", audioUrl)
                putExtra("prayerName", "الصلاة على النبي ﷺ")
                putExtra("reqCode", REQ_CODE_SALAWAT)
            }
        }
        val flags = baseFlags or if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        return PendingIntent.getBroadcast(context, REQ_CODE_SALAWAT, intent, flags)
    }
}
