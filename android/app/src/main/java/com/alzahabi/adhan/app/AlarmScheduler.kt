package com.alzahabi.adhan.app

import android.Manifest
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.telephony.TelephonyManager
import android.util.Log
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Collections
import java.util.Date
import java.util.HashSet
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Heart of the Electronic Muezzin system.
 * Uses ONLY AlarmManager.setExactAndAllowWhileIdle with RTC_WAKEUP.
 * Never uses Timer, Handler, WorkManager, or setRepeating.
 *
 * Fixed request codes (never change):
 *  - Pre-Adhan:      1000 + prayerId (1001..1005)
 *  - Adhan:          2000 + prayerId (2001..2005)
 *  - Iqamah:         3000 + prayerId (3001..3005)
 *  - Post-Adhan Dua: 4000 + prayerId (4001..4005)
 *  - Qiyam al-Layl:  9000
 *  - Midnight Reset: 9999
 */
object AlarmScheduler {

    private const val TAG = "AlarmScheduler"

    const val PREFS_NAME = "alzahabi_native_alerts_prefs"
    const val SHOWN_PREFS_NAME = "alzahabi_shown_alerts_prefs"
    const val LOCATION_PREFS_NAME = "alzahabi_location_prefs"

    const val KEY_ALERTS_JSON = "alerts_json"
    const val KEY_PRAYER_CONFIG_JSON = "prayer_config_json"
    const val KEY_DISMISSED_JSON = "dismissed_prayers_json"
    const val KEY_SCHEDULED_IDS = "scheduled_request_codes"
    const val KEY_GENERATED_AT_MS = "schedule_generated_at_ms"

    const val ACTION_TRIGGER_AZAN = "com.alzahabi.adhan.app.TRIGGER_ADHAN"
    const val ACTION_MARK_PRAYED = "com.alzahabi.adhan.app.MARK_PRAYED"
    const val ACTION_MIDNIGHT_RESET = "com.alzahabi.adhan.app.MIDNIGHT_RESET"

    const val REQ_CODE_QIYAM = 9000
    const val REQ_CODE_EID = 9100
    const val REQ_CODE_IFTAR = 9200
    const val REQ_CODE_TAWASIH = 9300
    const val REQ_CODE_REAL_TEST = 9950
    const val REQ_CODE_MIDNIGHT_RESET = 9999

    private const val THIRTY_DAYS_MS = 30L * 24L * 60L * 60L * 1000L
    private const val MIN_FUTURE_MS = 1500L

    private val executor = Executors.newSingleThreadExecutor()

    @JvmStatic
    fun runAsync(task: Runnable) {
        try {
            executor.execute {
                try {
                    task.run()
                } catch (t: Throwable) {
                    Log.e(TAG, "Async scheduler task failed", t)
                }
            }
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to submit scheduler task", t)
        }
    }

    /**
     * Maps prayerKey to prayerId (1..5):
     * fajr=1, dhuhr=2, asr=3, maghrib=4, isha=5
     */
    @JvmStatic
    fun prayerIdForKey(prayerKey: String?): Int {
        return when (prayerKey?.trim()?.lowercase(Locale.US)) {
            "fajr" -> 1
            "dhuhr" -> 2
            "asr" -> 3
            "maghrib" -> 4
            "isha" -> 5
            else -> 0
        }
    }

    @JvmStatic
    fun requestCodeForAlert(type: String?, prayerKey: String?): Int {
        val prayerId = prayerIdForKey(prayerKey)
        return when (type) {
            "pre-adhan" -> if (prayerId > 0) 1000 + prayerId else 1001
            "adhan" -> if (prayerId > 0) 2000 + prayerId else 2001
            "iqamah" -> if (prayerId > 0) 3000 + prayerId else 3001
            "post-adhan-dua" -> if (prayerId > 0) 4000 + prayerId else 4001
            "qiyam" -> REQ_CODE_QIYAM
            "eid" -> REQ_CODE_EID
            "iftar" -> REQ_CODE_IFTAR
            "tawasih" -> REQ_CODE_TAWASIH
            else -> 0
        }
    }

    @JvmStatic
    fun todayDateKey(): String {
        return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    }

    @JvmStatic
    fun buildShownKey(dateKey: String?, type: String?, prayerKey: String?): String {
        val safeDate = if (!dateKey.isNullOrBlank()) dateKey.trim() else todayDateKey()
        val safeType = if (!type.isNullOrBlank()) type.trim() else "adhan"
        return if (safeType == "qiyam" || prayerKey.isNullOrBlank()) {
            "shown_${safeDate}_${safeType}"
        } else {
            "shown_${safeDate}_${safeType}_${prayerKey.trim()}"
        }
    }

    @JvmStatic
    fun wasAlertShown(context: Context?, shownKey: String?): Boolean {
        if (context == null || shownKey.isNullOrEmpty()) return false
        return try {
            context.getSharedPreferences(SHOWN_PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(shownKey, false)
        } catch (t: Throwable) {
            Log.e(TAG, "wasAlertShown error", t)
            false
        }
    }

    @JvmStatic
    fun markAlertShown(context: Context?, shownKey: String?) {
        if (context == null || shownKey.isNullOrEmpty()) return
        try {
            context.getSharedPreferences(SHOWN_PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(shownKey, true)
                .apply()
        } catch (t: Throwable) {
            Log.e(TAG, "markAlertShown error", t)
        }
    }

    @JvmStatic
    fun clearOldShownKeys(context: Context?, clearAll: Boolean) {
        if (context == null) return
        try {
            val sp = context.getSharedPreferences(SHOWN_PREFS_NAME, Context.MODE_PRIVATE)
            val editor = sp.edit()
            if (clearAll) {
                editor.clear().apply()
                return
            }
            val todayPrefix = "shown_${todayDateKey()}_"
            for (key in sp.all.keys) {
                if (!key.startsWith(todayPrefix)) {
                    editor.remove(key)
                }
            }
            editor.apply()
        } catch (t: Throwable) {
            Log.e(TAG, "clearOldShownKeys error", t)
        }
    }

    @JvmStatic
    fun markPrayerDismissed(context: Context?, dateKey: String?, prayerKey: String?) {
        if (context == null || dateKey.isNullOrBlank() || prayerKey.isNullOrBlank()) return
        try {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val dismissed = JSONObject(prefs.getString(KEY_DISMISSED_JSON, "{}") ?: "{}")
            dismissed.put("${dateKey}-${prayerKey}", System.currentTimeMillis())
            prefs.edit().putString(KEY_DISMISSED_JSON, dismissed.toString()).apply()
        } catch (t: Throwable) {
            Log.e(TAG, "markPrayerDismissed error", t)
        }
    }

    @JvmStatic
    fun isPhoneCallActive(context: Context?): Boolean {
        if (context == null) return false
        try {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            if (am != null) {
                val mode = am.mode
                if (mode == AudioManager.MODE_IN_CALL ||
                    mode == AudioManager.MODE_IN_COMMUNICATION ||
                    mode == AudioManager.MODE_RINGTONE
                ) {
                    return true
                }
            }
        } catch (t: Throwable) {
            Log.e(TAG, "AudioManager call check error", t)
        }
        try {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.READ_PHONE_STATE)
                == PackageManager.PERMISSION_GRANTED
            ) {
                val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
                if (tm != null) {
                    @Suppress("DEPRECATION")
                    val state = tm.callState
                    if (state == TelephonyManager.CALL_STATE_OFFHOOK ||
                        state == TelephonyManager.CALL_STATE_RINGING
                    ) {
                        return true
                    }
                }
            }
        } catch (t: Throwable) {
            Log.e(TAG, "TelephonyManager call check error", t)
        }
        return false
    }

    @JvmStatic
    fun getLocalDownloadedVoiceFile(context: Context?, voiceId: String?): File? {
        if (context == null || voiceId.isNullOrBlank()) return null
        val safeId = voiceId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        if (safeId.isEmpty()) return null
        val dir = File(context.filesDir, "adhan_downloads")
        return File(dir, "$safeId.mp3")
    }

    private fun pendingIntentFlags(baseFlag: Int): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            baseFlag or PendingIntent.FLAG_IMMUTABLE
        } else {
            baseFlag
        }
    }

    private fun cancelByRequestCode(context: Context, am: AlarmManager, reqCode: Int) {
        if (reqCode <= 0) return
        try {
            val actions = arrayOf(ACTION_TRIGGER_AZAN, ACTION_MIDNIGHT_RESET)
            for (action in actions) {
                val intentWithData = Intent(context, AzanReceiver::class.java).apply {
                    this.action = action
                    data = Uri.parse("alzahabi://alarm/$reqCode")
                }
                val pi = PendingIntent.getBroadcast(
                    context,
                    reqCode,
                    intentWithData,
                    pendingIntentFlags(PendingIntent.FLAG_NO_CREATE)
                )
                if (pi != null) {
                    am.cancel(pi)
                    pi.cancel()
                }
            }
        } catch (t: Throwable) {
            Log.e(TAG, "cancelByRequestCode($reqCode) failed", t)
        }
    }

    /**
     * Cancels ALL fixed-ID alarms in AlarmManager cleanly.
     */
    @JvmStatic
    fun cancelAll(context: Context?) {
        if (context == null) return
        try {
            val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            for (prayerId in 1..5) {
                cancelByRequestCode(context, am, 1000 + prayerId) // pre-adhan
                cancelByRequestCode(context, am, 2000 + prayerId) // adhan
                cancelByRequestCode(context, am, 3000 + prayerId) // iqamah
                cancelByRequestCode(context, am, 4000 + prayerId) // post-adhan dua
            }
            cancelByRequestCode(context, am, REQ_CODE_QIYAM)
            cancelByRequestCode(context, am, REQ_CODE_EID)
            cancelByRequestCode(context, am, REQ_CODE_IFTAR)
            cancelByRequestCode(context, am, REQ_CODE_TAWASIH)
            cancelByRequestCode(context, am, REQ_CODE_MIDNIGHT_RESET)

            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_SCHEDULED_IDS, "[]")
                .apply()
        } catch (t: Throwable) {
            Log.e(TAG, "cancelAll failed", t)
        }
    }

    /**
     * Schedules a single exact alarm via AlarmManager.setExactAndAllowWhileIdle + RTC_WAKEUP.
     * Cancels any existing PendingIntent with the same requestCode first.
     */
    @JvmStatic
    fun scheduleExactAlarm(
        context: Context,
        reqCode: Int,
        triggerAtMs: Long,
        intent: Intent
    ): Boolean {
        return try {
            val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
            // Always cancel old alarm with the exact same requestCode first
            cancelByRequestCode(context, am, reqCode)

            intent.data = Uri.parse("alzahabi://alarm/$reqCode")
            val pi = PendingIntent.getBroadcast(
                context,
                reqCode,
                intent,
                pendingIntentFlags(PendingIntent.FLAG_UPDATE_CURRENT)
            )

            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
                true
            } catch (se: SecurityException) {
                Log.w(TAG, "Exact alarm permission missing for reqCode=$reqCode, falling back safely", se)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
                }
                true
            }
        } catch (t: Throwable) {
            Log.e(TAG, "scheduleExactAlarm failed for reqCode=$reqCode", t)
            false
        }
    }

    /**
     * Schedules a REAL AlarmManager exact alarm 60 seconds from now through the exact
     * same AzanReceiver -> AzanService -> Activity pipeline used by production alarms.
     */
    @JvmStatic
    fun scheduleRealOneMinuteAlarm(
        context: Context?,
        type: String?,
        prayerName: String?,
        audioUrl: String?,
        voiceId: String?
    ): Long {
        if (context == null) return 0L
        val safeType = if (!type.isNullOrBlank()) type.trim() else "adhan"
        val safePrayerName = if (!prayerName.isNullOrBlank()) prayerName.trim() else "العصر"
        val triggerAt = System.currentTimeMillis() + 60_000L

        val effectiveAudioUrl = if (!audioUrl.isNullOrBlank()) {
            audioUrl.trim()
        } else {
            when (safeType) {
                "pre-adhan" -> "/audio/pre-adhan/alafasy-nisa-103.mp3"
                "iqamah" -> "/audio/iqamah-makkah.mp3"
                "post-adhan-dua" -> "/audio/post-adhan-dua.mp3"
                "qiyam" -> "/audio/qiyam-qunut-hisn.mp3"
                "eid" -> "/audio/eid-makkah-1.mp3"
                "tawasih" -> "/audio/tawasih-naqshabandi-1.mp3"
                "iftar" -> "/audio/pre-takbeer.mp3"
                else -> "/adhan-sounds/makkah.mp3"
            }
        }

        val intent = Intent(context, AzanReceiver::class.java).apply {
            action = ACTION_TRIGGER_AZAN
            putExtra("reqCode", REQ_CODE_REAL_TEST)
            putExtra("tag", "real-test-$triggerAt")
            putExtra("type", safeType)
            putExtra("prayerName", safePrayerName)
            putExtra("voiceId", voiceId ?: "")
            putExtra("audioUrl", effectiveAudioUrl)
            putExtra("dateKey", todayDateKey())
            putExtra("prayerKey", "test")
            putExtra("timestamp", triggerAt)
            putExtra("volume", 1.0f)
            putExtra("isRealTest", true)
        }
        return if (scheduleExactAlarm(context, REQ_CODE_REAL_TEST, triggerAt, intent)) triggerAt else 0L
    }

    @JvmStatic
    fun scheduleMidnightReset(context: Context?) {
        if (context == null) return
        try {
            val cal = Calendar.getInstance().apply {
                add(Calendar.DAY_OF_MONTH, 1)
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 5)
                set(Calendar.MILLISECOND, 0)
            }
            val resetIntent = Intent(context, AzanReceiver::class.java).apply {
                action = ACTION_MIDNIGHT_RESET
            }
            scheduleExactAlarm(context, REQ_CODE_MIDNIGHT_RESET, cal.timeInMillis, resetIntent)
        } catch (t: Throwable) {
            Log.e(TAG, "scheduleMidnightReset failed", t)
        }
    }

    /**
     * Calculates 30 days of prayer times once offline, persists in SharedPreferences,
     * and reschedules all upcoming fixed-ID alarms in AlarmManager.
     */
    @JvmStatic
    fun recalculateAndRescheduleAll(context: Context?, forceRecalculate: Boolean): Int {
        if (context == null) return 0
        try {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val existingAlerts = prefs.getString(KEY_ALERTS_JSON, "") ?: ""
            val configJson = prefs.getString(KEY_PRAYER_CONFIG_JSON, "") ?: ""
            val generatedAtMs = prefs.getLong(KEY_GENERATED_AT_MS, 0L)
            val now = System.currentTimeMillis()

            var hasValidFutureSchedule = false
            if (!forceRecalculate && existingAlerts.isNotBlank() && (now - generatedAtMs) < THIRTY_DAYS_MS) {
                val arr = JSONArray(existingAlerts)
                for (i in 0 until arr.length()) {
                    val item = arr.optJSONObject(i)
                    if (item != null && item.optLong("timestamp", 0L) > now + MIN_FUTURE_MS) {
                        hasValidFutureSchedule = true
                        break
                    }
                }
            }

            if ((forceRecalculate || !hasValidFutureSchedule) && configJson.isNotBlank()) {
                val fresh30DaysJson = PrayerTimeNativeCalculator.generateNativeAlertsJson(configJson)
                if (!fresh30DaysJson.isNullOrBlank() && fresh30DaysJson != "[]") {
                    prefs.edit()
                        .putString(KEY_ALERTS_JSON, fresh30DaysJson)
                        .putLong(KEY_GENERATED_AT_MS, now)
                        .apply()
                }
            }
        } catch (t: Throwable) {
            Log.e(TAG, "recalculateAndRescheduleAll prep failed", t)
        }
        return rescheduleAll(context)
    }

    /**
     * Clears old alarms and registers strictly the NEXT upcoming occurrence
     * for each fixed requestCode (1001..1005, 2001..2005, 3001..3005, 4001..4005, 9000).
     */
    @JvmStatic
    fun rescheduleAll(context: Context?): Int {
        if (context == null) return 0
        var scheduledCount = 0
        try {
            cancelAll(context)
            clearOldShownKeys(context, false)

            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val rawAlerts = prefs.getString(KEY_ALERTS_JSON, "[]") ?: "[]"
            val rawDismissed = prefs.getString(KEY_DISMISSED_JSON, "{}") ?: "{}"

            val arr = JSONArray(rawAlerts)
            val dismissed = JSONObject(rawDismissed)
            val now = System.currentTimeMillis()

            val upcomingAlerts = ArrayList<JSONObject>()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                if (item.optLong("timestamp", 0L) > now + MIN_FUTURE_MS) {
                    upcomingAlerts.add(item)
                }
            }
            Collections.sort(upcomingAlerts) { a, b ->
                java.lang.Long.compare(a.optLong("timestamp", 0L), b.optLong("timestamp", 0L))
            }

            val scheduledIds = JSONArray()
            val usedCodes = HashSet<Int>()

            for (item in upcomingAlerts) {
                val ts = item.optLong("timestamp", 0L)
                if (ts <= now + MIN_FUTURE_MS) continue

                val type = item.optString("type", "adhan")
                if (type == "salawat" || type == "prayconfirm") continue

                val dateKey = item.optString("dateKey", "")
                val prayerKey = item.optString("prayerKey", "")
                if (dateKey.isNotEmpty() && prayerKey.isNotEmpty() &&
                    type == "iqamah" && dismissed.has("${dateKey}-${prayerKey}")
                ) {
                    continue
                }

                if (dateKey.isNotEmpty() && wasAlertShown(context, buildShownKey(dateKey, type, prayerKey))) {
                    continue
                }

                val reqCode = requestCodeForAlert(type, prayerKey)
                if (reqCode <= 0 || usedCodes.contains(reqCode)) continue
                usedCodes.add(reqCode)

                val voiceId = item.optString("voiceId", "")
                var audioUrl = item.optString("audioUrl", "")
                val localFile = getLocalDownloadedVoiceFile(context, voiceId)
                if (localFile != null && localFile.exists() && localFile.length() > 4096L) {
                    audioUrl = localFile.absolutePath
                } else if (audioUrl.isBlank() || audioUrl.startsWith("http")) {
                    audioUrl = when (type) {
                        "iqamah" -> "/audio/iqamah-makkah.mp3"
                        "qiyam" -> "/audio/qiyam-qunut-hisn.mp3"
                        "pre-adhan" -> "/audio/pre-adhan/alafasy-nisa-103.mp3"
                        "post-adhan-dua" -> "/audio/post-adhan-dua.mp3"
                        else -> "/adhan-sounds/makkah.mp3"
                    }
                }

                val tag = item.optString("tag", "alert-$ts")
                val intent = Intent(context, AzanReceiver::class.java).apply {
                    action = ACTION_TRIGGER_AZAN
                    putExtra("reqCode", reqCode)
                    putExtra("tag", tag)
                    putExtra("type", type)
                    putExtra("title", item.optString("title", "الإسلامي الذهبي"))
                    putExtra("body", item.optString("body", "الإسلامي الذهبي"))
                    putExtra("prayerName", item.optString("prayerName", "الصلاة"))
                    putExtra("voiceId", voiceId)
                    putExtra("audioUrl", audioUrl)
                    putExtra("dateKey", dateKey)
                    putExtra("prayerKey", prayerKey)
                    putExtra("timestamp", ts)
                    putExtra("volume", item.optDouble("volume", 1.0).toFloat())
                }

                if (scheduleExactAlarm(context, reqCode, ts, intent)) {
                    scheduledIds.put(reqCode)
                    scheduledCount++
                }
            }

            prefs.edit().putString(KEY_SCHEDULED_IDS, scheduledIds.toString()).apply()
            scheduleMidnightReset(context)
        } catch (t: Throwable) {
            Log.e(TAG, "rescheduleAll failed", t)
        }
        return scheduledCount
    }
}
