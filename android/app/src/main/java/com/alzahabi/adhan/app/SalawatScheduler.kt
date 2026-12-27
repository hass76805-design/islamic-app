package com.alzahabi.adhan.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/**
 * Dedicated native AlarmManager scheduler for the recurring Salawat reminder.
 * - Uses fixed REQ_CODE_SALAWAT (9400) so duplicates are impossible.
 * - Uses setExactAndAllowWhileIdle so it plays real audio even when the phone is locked.
 * - Automatically reschedules the next occurrence inside AzanReceiver after each firing.
 * - Cancels cleanly with zero leftovers when disabled in settings.
 */
object SalawatScheduler {

    private const val TAG = "SalawatScheduler"
    const val ACTION_TRIGGER_SALAWAT = "com.alzahabi.adhan.app.TRIGGER_SALAWAT"
    const val REQ_CODE_SALAWAT = 9400

    @JvmStatic
    fun syncFromSettings(context: Context): Long {
        return if (NativeSettingsStore.isSalawatEnabled(context)) {
            scheduleNext(context)
        } else {
            cancel(context)
            0L
        }
    }

    @JvmStatic
    fun scheduleNext(context: Context): Long {
        if (!NativeSettingsStore.isSalawatEnabled(context)) {
            cancel(context)
            return 0L
        }

        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return 0L
        val intervalMin = NativeSettingsStore.getSalawatIntervalMinutes(context)
        val voiceId = NativeSettingsStore.getSalawatVoiceId(context)
        val audioUrl = NativeSettingsStore.getSalawatAudioUrl(context)
        val triggerAtMs = System.currentTimeMillis() + intervalMin * 60_000L

        cancel(context)

        val pi = buildPendingIntent(context, voiceId, audioUrl, PendingIntent.FLAG_UPDATE_CURRENT)
            ?: return 0L

        try {
            val canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && canExact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            }
            Log.i(TAG, "Salawat exact alarm scheduled in $intervalMin min at $triggerAtMs ($voiceId)")
            return triggerAtMs
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to schedule Salawat alarm", t)
            AlarmEventLog.record(
                context,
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
        try {
            val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val existing = buildPendingIntent(context, "", "", PendingIntent.FLAG_NO_CREATE)
            if (existing != null) {
                am.cancel(existing)
                existing.cancel()
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Cancel Salawat alarm warning", t)
        }
    }

    @JvmStatic
    fun isBooked(context: Context): Boolean {
        return try {
            buildPendingIntent(context, "", "", PendingIntent.FLAG_NO_CREATE) != null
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
            putExtra("type", "salawat")
            putExtra("voiceId", voiceId)
            putExtra("audioUrl", audioUrl)
            putExtra("prayerName", "الصلاة على النبي ﷺ")
            putExtra("reqCode", REQ_CODE_SALAWAT)
        }
        val flags = baseFlags or if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        return PendingIntent.getBroadcast(context, REQ_CODE_SALAWAT, intent, flags)
    }
}
