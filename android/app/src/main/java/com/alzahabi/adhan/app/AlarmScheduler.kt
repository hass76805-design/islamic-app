package com.alzahabi.adhan.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import android.telephony.TelephonyManager
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

object AlarmScheduler {

    private const val TAG = "AlarmScheduler"

    const val PREFS_NAME = NativeSettingsStore.PREFS_NAME
    const val LOCATION_PREFS_NAME = NativeSettingsStore.LOCATION_PREFS_NAME
    const val KEY_ALERTS_JSON = NativeSettingsStore.KEY_ALERTS_JSON
    const val KEY_PRAYER_CONFIG_JSON = NativeSettingsStore.KEY_PRAYER_CONFIG_JSON
    const val KEY_GENERATED_AT_MS = NativeSettingsStore.KEY_GENERATED_AT_MS

    const val ACTION_TRIGGER_AZAN = "com.alzahabi.adhan.app.TRIGGER_AZAN"
    const val ACTION_MIDNIGHT_RESET = "com.alzahabi.adhan.app.MIDNIGHT_RESET"
    const val ACTION_MARK_PRAYED = "com.alzahabi.adhan.app.MARK_PRAYED"

    private const val KEY_BOOKED_REGISTRY_JSON = "booked_alarm_registry_v3"
    private const val KEY_SHOWN_KEYS_JSON = "shown_alarm_keys_v3"
    private const val KEY_DISMISSED_KEYS_JSON = "dismissed_prayer_keys_v3"
    private const val KEY_SALAWAT_NEXT_AT_MS = "salawat_next_at_ms"

    private const val REQ_MIDNIGHT_RESET = 9900
    private const val REQ_REAL_TEST_BASE = 9500
    private const val SHOW_INTENT_REQ_OFFSET = 500_000
    private const val DAYS_AHEAD = 7

    private val PRAYERS = listOf("fajr", "dhuhr", "asr", "maghrib", "isha")
    private val PRAYER_AR = mapOf(
        "fajr" to "الفجر", "dhuhr" to "الظهر", "asr" to "العصر",
        "maghrib" to "المغرب", "isha" to "العشاء", "qiyam" to "قيام الليل"
    )

    private val SCHEDULER_EXECUTOR = Executors.newSingleThreadExecutor()

    private data class PlannedAlarm(
        val reqCode: Int, val tag: String, val type: String,
        val prayerKey: String, val prayerName: String, val dateKey: String,
        val triggerAtMs: Long, val title: String, val body: String,
        val voiceId: String, val audioUrl: String, val volume: Float
    )

    @JvmStatic
    fun runAsync(task: Runnable) {
        SCHEDULER_EXECUTOR.execute {
            try { task.run() } catch (t: Throwable) {
                Log.e(TAG, "Async scheduler task failed", t)
            }
        }
    }

    @JvmStatic
    fun computeRequestCode(dateKey: String, prayerKey: String, type: String): Int {
        val compactDate = dateKey.replace("-", "").toIntOrNull() ?: 20260101
        val dayBucket = compactDate % 10000
        val prayerIdx = when (prayerKey) {
            "fajr" -> 0; "dhuhr" -> 1; "asr" -> 2
            "maghrib" -> 3; "isha" -> 4; "qiyam" -> 5; else -> 6
        }
        val typeIdx = when (type) {
            "pre-adhan" -> 0; "adhan" -> 1; "post-adhan-dua" -> 2
            "iqamah" -> 3; "qiyam" -> 4; else -> 5
        }
        return 100_000 + dayBucket * 35 + prayerIdx * 5 + typeIdx
    }

    @JvmStatic
    fun recalculateAndRescheduleAll(context: Context, forceCancelOld: Boolean) {
        val appCtx = context.applicationContext
        synchronized(this) {
            val config = NativeSettingsStore.loadPrayerConfig(appCtx)
            if (config == null) {
                Log.w(TAG, "Skipping: no saved location yet.")
                return
            }
            if (forceCancelOld) cancelAllLocked(appCtx)

            val now = System.currentTimeMillis()
            val planned = mutableListOf<PlannedAlarm>()
            val dismissedSet = loadStringSet(appCtx, KEY_DISMISSED_KEYS_JSON)
            val shownSet = loadStringSet(appCtx, KEY_SHOWN_KEYS_JSON)

            for (dayOffset in 0 until DAYS_AHEAD) {
                val daily = PrayerTimeCalculator.calculateForDay(config, dayOffset)
                val dateKey = daily.dateKey

                for (pKey in PRAYERS) {
                    val prayerEnabled = config.enabledPrayers[pKey] ?: config.adhanEnabled
                    if (!prayerEnabled) continue
                    val prayerTimeMs = daily.timeForPrayer(pKey)
                    val pName = PRAYER_AR[pKey] ?: pKey
                    val dismissedKey = "$dateKey:$pKey"

                    val preEnabled = config.perPrayerPreAdhanEnabled[pKey] ?: config.preAdhanEnabled
                    if (preEnabled) {
                        val preTimeMs = prayerTimeMs - config.preAdhanMinutes * 60_000L
                        val preKey = buildShownKey(dateKey, "pre-adhan", pKey)
                        if (preTimeMs > now + 5_000L && !dismissedSet.contains(dismissedKey) && !shownSet.contains(preKey)) {
                            planned.add(PlannedAlarm(
                                computeRequestCode(dateKey, pKey, "pre-adhan"),
                                "pre-$dateKey-$pKey", "pre-adhan", pKey, pName, dateKey,
                                preTimeMs, "اقترب موعد صلاة $pName",
                                "متبقي ${config.preAdhanMinutes} دقائق على أذان $pName",
                                config.preAdhanVoiceId,
                                AdhanVoiceCatalog.resolveAssetPath("pre-adhan", config.preAdhanVoiceId, ""),
                                config.adhanVolume
                            ))
                        }
                    }

                    val adhanKey = buildShownKey(dateKey, "adhan", pKey)
                    if (prayerTimeMs > now + 5_000L && !shownSet.contains(adhanKey)) {
                        val adhanVoice = config.perPrayerAdhanVoice[pKey] ?: config.defaultAdhanVoiceId
                        planned.add(PlannedAlarm(
                            computeRequestCode(dateKey, pKey, "adhan"),
                            "adhan-$dateKey-$pKey", "adhan", pKey, pName, dateKey,
                            prayerTimeMs, "أذان $pName",
                            "الله أكبر الله أكبر — حيّ على الصلاة",
                            adhanVoice,
                            AdhanVoiceCatalog.resolveAssetPath("adhan", adhanVoice, config.defaultAdhanAudioUrl),
                            config.adhanVolume
                        ))
                    }

                    if (config.postAdhanDuaEnabled) {
                        val duaTimeMs = prayerTimeMs + config.postAdhanDuaDelaySeconds * 1000L
                        val duaKey = buildShownKey(dateKey, "post-adhan-dua", pKey)
                        if (duaTimeMs > now + 5_000L && !shownSet.contains(duaKey)) {
                            planned.add(PlannedAlarm(
                                computeRequestCode(dateKey, pKey, "post-adhan-dua"),
                                "dua-$dateKey-$pKey", "post-adhan-dua", pKey, pName, dateKey,
                                duaTimeMs, "دعاء بعد أذان $pName — الشيخ الشعراوي",
                                "اللهم رب هذه الدعوة التامة والصلاة القائمة",
                                config.postAdhanDuaVoiceId,
                                AdhanVoiceCatalog.resolveAssetPath("post-adhan-dua", config.postAdhanDuaVoiceId, ""),
                                config.adhanVolume
                            ))
                        }
                    }

                    val iqamahEnabled = config.perPrayerIqamahEnabled[pKey] ?: config.iqamahEnabled
                    if (iqamahEnabled) {
                        val iqMin = config.perPrayerIqamahMinutes[pKey] ?: config.defaultIqamahMinutes
                        val iqTimeMs = prayerTimeMs + iqMin * 60_000L
                        val iqKey = buildShownKey(dateKey, "iqamah", pKey)
                        if (iqTimeMs > now + 5_000L && !dismissedSet.contains(dismissedKey) && !shownSet.contains(iqKey)) {
                            val iqVoice = config.perPrayerIqamahVoice[pKey] ?: config.defaultIqamahVoiceId
                            planned.add(PlannedAlarm(
                                computeRequestCode(dateKey, pKey, "iqamah"),
                                "iqamah-$dateKey-$pKey", "iqamah", pKey, pName, dateKey,
                                iqTimeMs, "حان وقت إقامة $pName",
                                "أقيموا الصلاة يرحمكم الله",
                                iqVoice,
                                AdhanVoiceCatalog.resolveAssetPath("iqamah", iqVoice, ""),
                                config.iqamahVolume
                            ))
                        }
                    }
                }

                if (config.qiyamEnabled) {
                    val qiyamTimeMs = resolveQiyamTimeMs(config, daily, dayOffset)
                    val qiyamKey = buildShownKey(dateKey, "qiyam", "qiyam")
                    if (qiyamTimeMs > now + 5_000L && !shownSet.contains(qiyamKey)) {
                        planned.add(PlannedAlarm(
                            computeRequestCode(dateKey, "qiyam", "qiyam"),
                            "qiyam-$dateKey", "qiyam", "qiyam", "قيام الليل", dateKey,
                            qiyamTimeMs, "قيام الليل",
                            "أفضل الصلاة بعد الفريضة صلاة الليل",
                            config.qiyamVoiceId,
                            AdhanVoiceCatalog.resolveAssetPath("qiyam", config.qiyamVoiceId, ""),
                            config.adhanVolume
                        ))
                    }
                }
            }

            planned.sortBy { it.triggerAtMs }
            val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
            val registry = JSONArray()
            var bookedCount = 0

            if (am != null) {
                for (item in planned) {
                    val booked = scheduleExactAlarm(appCtx, am, item, false)
                    if (booked) bookedCount++
                    registry.put(JSONObject().apply {
                        put("reqCode", item.reqCode)
                        put("tag", item.tag)
                        put("type", item.type)
                        put("prayerKey", item.prayerKey)
                        put("prayerName", item.prayerName)
                        put("dateKey", item.dateKey)
                        put("triggerAtMs", item.triggerAtMs)
                        put("title", item.title)
                        put("voiceId", item.voiceId)
                        put("voiceName", AdhanVoiceCatalog.resolveVoiceName(item.type, item.voiceId))
                        put("audioUrl", item.audioUrl)
                        put("useAlarmClock", true)
                        put("bookedInSystem", booked)
                    })
                }
                scheduleMidnightReset(appCtx, am)
            }

            NativeSettingsStore.prefs(appCtx).edit()
                .putString(KEY_BOOKED_REGISTRY_JSON, registry.toString())
                .putLong(KEY_GENERATED_AT_MS, now)
                .apply()

            SalawatScheduler.syncFromSettings(appCtx)
            Log.i(TAG, "Scheduled $bookedCount / ${planned.size} alarms.")
        }
    }

    @JvmStatic
    fun rescheduleAll(context: Context) {
        recalculateAndRescheduleAll(context, false)
    }

    @JvmStatic
    fun cancelAll(context: Context) {
        synchronized(this) {
            cancelAllLocked(context.applicationContext)
        }
    }

    private fun cancelAllLocked(appCtx: Context) {
        val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val prefs = NativeSettingsStore.prefs(appCtx)
        val raw = prefs.getString(KEY_BOOKED_REGISTRY_JSON, "[]") ?: "[]"
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val reqCode = arr.optJSONObject(i)?.optInt("reqCode", 0) ?: 0
                if (reqCode != 0) cancelByReqCode(appCtx, am, reqCode)
            }
        } catch (t: Throwable) {
            Log.w(TAG, "cancelAll warning", t)
        }
        prefs.edit().remove(KEY_BOOKED_REGISTRY_JSON).apply()
    }

    @JvmStatic
    fun scheduleRealOneMinuteAlarm(
        context: Context, type: String, prayerName: String,
        audioUrl: String, voiceId: String
    ): Long {
        val appCtx = context.applicationContext
        val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return 0L
        val safeType = type.ifBlank { "adhan" }
        val safeName = prayerName.ifBlank { PRAYER_AR[safeType] ?: "العصر" }
        val triggerAt = System.currentTimeMillis() + 60_000L
        val item = PlannedAlarm(
            REQ_REAL_TEST_BASE, "real-test-$safeType", safeType, "test",
            safeName, todayDateKey(), triggerAt,
            "اختبار حقيقي: $safeName", "يعمل والهاتف مقفول",
            voiceId, AdhanVoiceCatalog.resolveAssetPath(safeType, voiceId, audioUrl), 1.0f
        )
        return if (scheduleExactAlarm(appCtx, am, item, true)) triggerAt else 0L
    }

    @JvmStatic
    fun scheduleFullSequenceTestInOneMinute(context: Context): JSONObject {
        val appCtx = context.applicationContext
        val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        val result = JSONObject()
        val steps = JSONArray()
        if (am == null) {
            result.put("scheduled", false)
            result.put("steps", steps)
            return result
        }
        val config = NativeSettingsStore.loadPrayerConfig(appCtx)
        val preVoice = config?.preAdhanVoiceId ?: "pre-sheikh-alafasy"
        val adhanVoice = config?.defaultAdhanVoiceId ?: "muezzin-makkah"
        val duaVoice = config?.postAdhanDuaVoiceId ?: "dua-hisn"
        val iqVoice = config?.defaultIqamahVoiceId ?: "iqamah-makkah"
        val now = System.currentTimeMillis()
        val today = todayDateKey()

        val seq = listOf(
            PlannedAlarm(REQ_REAL_TEST_BASE + 1, "seq-test-pre", "pre-adhan", "test",
                "العصر (اختبار)", today, now + 60_000L,
                "اختبار 1/4: تنبيه قبل الأذان", "سيبدأ الأذان بعد 25 ثانية",
                preVoice, AdhanVoiceCatalog.resolveAssetPath("pre-adhan", preVoice, ""), 1.0f),
            PlannedAlarm(REQ_REAL_TEST_BASE + 2, "seq-test-adhan", "adhan", "test",
                "العصر (اختبار)", today, now + 85_000L,
                "اختبار 2/4: الأذان الحقيقي", "أذان كامل",
                adhanVoice, AdhanVoiceCatalog.resolveAssetPath("adhan", adhanVoice, ""), 1.0f),
            PlannedAlarm(REQ_REAL_TEST_BASE + 3, "seq-test-dua", "post-adhan-dua", "test",
                "العصر (اختبار)", today, now + 125_000L,
                "اختبار 3/4: دعاء بعد الأذان", "دعاء ما بعد الأذان",
                duaVoice, AdhanVoiceCatalog.resolveAssetPath("post-adhan-dua", duaVoice, ""), 1.0f),
            PlannedAlarm(REQ_REAL_TEST_BASE + 4, "seq-test-iqamah", "iqamah", "test",
                "العصر (اختبار)", today, now + 150_000L,
                "اختبار 4/4: إقامة الصلاة", "أقيموا الصلاة يرحمكم الله",
                iqVoice, AdhanVoiceCatalog.resolveAssetPath("iqamah", iqVoice, ""), 1.0f)
        )

        var okCount = 0
        for (item in seq) {
            val ok = scheduleExactAlarm(appCtx, am, item, true)
            if (ok) okCount++
            steps.put(JSONObject().apply {
                put("type", item.type)
                put("title", item.title)
                put("triggerAtMs", item.triggerAtMs)
                put("booked", ok)
            })
        }
        result.put("scheduled", okCount == seq.size)
        result.put("bookedCount", okCount)
        result.put("steps", steps)
        return result
    }

    @JvmStatic
    fun getUpcomingAlarmsJson(context: Context, limit: Int): JSONArray {
        val appCtx = context.applicationContext
        val prefs = NativeSettingsStore.prefs(appCtx)
        val raw = prefs.getString(KEY_BOOKED_REGISTRY_JSON, "[]") ?: "[]"
        val out = JSONArray()
        val now = System.currentTimeMillis()
        val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)

        if (NativeSettingsStore.isSalawatEnabled(appCtx)) {
            val nextSalawatAt = prefs.getLong(KEY_SALAWAT_NEXT_AT_MS, now)
            out.put(JSONObject().apply {
                put("reqCode", SalawatScheduler.REQ_CODE_SALAWAT)
                put("type", "salawat")
                put("prayerName", "الصلاة على النبي ﷺ (كل ${NativeSettingsStore.getSalawatIntervalMinutes(appCtx)} د)")
                put("timeText", fmt.format(Date(nextSalawatAt)))
                put("voiceName", AdhanVoiceCatalog.resolveVoiceName("salawat", NativeSettingsStore.getSalawatVoiceId(appCtx)))
                put("triggerAtMs", nextSalawatAt)
                put("useAlarmClock", true)
                put("bookedInSystem", SalawatScheduler.isBooked(appCtx))
            })
        }

        try {
            val arr = JSONArray(raw)
            var count = 0
            for (i in 0 until arr.length()) {
                if (count >= limit) break
                val obj = arr.optJSONObject(i) ?: continue
                val triggerAtMs = obj.optLong("triggerAtMs", 0L)
                if (triggerAtMs <= now - 60_000L) continue
                val reqCode = obj.optInt("reqCode", 0)
                out.put(JSONObject().apply {
                    put("reqCode", reqCode)
                    put("type", obj.optString("type", "adhan"))
                    put("prayerKey", obj.optString("prayerKey", ""))
                    put("prayerName", obj.optString("prayerName", ""))
                    put("dateKey", obj.optString("dateKey", ""))
                    put("title", obj.optString("title", ""))
                    put("timeText", fmt.format(Date(triggerAtMs)))
                    put("triggerAtMs", triggerAtMs)
                    put("voiceName", obj.optString("voiceName", ""))
                    put("useAlarmClock", true)
                    put("bookedInSystem", obj.optBoolean("bookedInSystem", true) && checkPendingIntentExists(appCtx, reqCode))
                })
                count++
            }
        } catch (t: Throwable) {
            Log.e(TAG, "getUpcomingAlarmsJson failed", t)
        }
        return out
    }

    private fun resolveQiyamTimeMs(
        config: NativeSettingsStore.PrayerConfig,
        daily: PrayerTimeCalculator.DailyPrayers,
        dayOffset: Int
    ): Long {
        if (config.qiyamMode.equals("last_third", ignoreCase = true)) {
            val nightDuration = (daily.nextFajrMs - daily.maghribMs).coerceAtLeast(3_600_000L)
            return daily.nextFajrMs - nightDuration / 3L
        }
        val cal = Calendar.getInstance().apply {
            add(Calendar.DAY_OF_YEAR, dayOffset)
            set(Calendar.HOUR_OF_DAY, config.qiyamHour)
            set(Calendar.MINUTE, config.qiyamMinute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return cal.timeInMillis
    }

    @JvmStatic
    fun scheduleExactAlarm(context: Context, reqCode: Int, triggerAtMs: Long, intent: Intent): Boolean {
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
        val pi = PendingIntent.getBroadcast(context, reqCode, intent, pendingFlags())
        return try {
            bookAlarmClock(context, am, reqCode, triggerAtMs, pi)
            true
        } catch (t: Throwable) {
            Log.e(TAG, "Failed scheduling snooze alarm", t)
            false
        }
    }

    private fun scheduleExactAlarm(
        context: Context, am: AlarmManager,
        item: PlannedAlarm, isRealTest: Boolean
    ): Boolean {
        val intent = Intent(context, AzanReceiver::class.java).apply {
            action = ACTION_TRIGGER_AZAN
            putExtra("reqCode", item.reqCode)
            putExtra("tag", item.tag)
            putExtra("type", item.type)
            putExtra("title", item.title)
            putExtra("body", item.body)
            putExtra("prayerName", item.prayerName)
            putExtra("voiceId", item.voiceId)
            putExtra("audioUrl", item.audioUrl)
            putExtra("dateKey", item.dateKey)
            putExtra("prayerKey", item.prayerKey)
            putExtra("timestamp", item.triggerAtMs)
            putExtra("volume", item.volume)
            putExtra("isRealTest", isRealTest)
        }
        val pi = PendingIntent.getBroadcast(context, item.reqCode, intent, pendingFlags())
        return try {
            bookAlarmClock(context, am, item.reqCode, item.triggerAtMs, pi)
            true
        } catch (t: Throwable) {
            Log.e(TAG, "Failed scheduling alarm ${item.tag}", t)
            AlarmEventLog.record(
                context, item.type, item.prayerName,
                AdhanVoiceCatalog.resolveVoiceName(item.type, item.voiceId),
                "FAILED", t.message ?: "خطأ في AlarmManager"
            )
            false
        }
    }

    private fun bookAlarmClock(
        context: Context, am: AlarmManager,
        reqCode: Int, triggerAtMs: Long, pi: PendingIntent
    ) {
        val canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
        if (canExact) {
            val showIntent = Intent(context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            val showPi = PendingIntent.getActivity(context, SHOW_INTENT_REQ_OFFSET + reqCode, showIntent, pendingFlags())
            am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAtMs, showPi), pi)
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
        } else {
            am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
        }
    }

    private fun scheduleMidnightReset(context: Context, am: AlarmManager) {
        val cal = Calendar.getInstance().apply {
            add(Calendar.DAY_OF_YEAR, 1)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 5)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val intent = Intent(context, AzanReceiver::class.java).apply {
            action = ACTION_MIDNIGHT_RESET
        }
        val pi = PendingIntent.getBroadcast(context, REQ_MIDNIGHT_RESET, intent, pendingFlags())
        try {
            bookAlarmClock(context, am, REQ_MIDNIGHT_RESET, cal.timeInMillis, pi)
        } catch (t: Throwable) {
            Log.w(TAG, "Failed to schedule midnight reset", t)
        }
    }

    private fun pendingFlags(): Int =
        PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0

    private fun cancelByReqCode(context: Context, am: AlarmManager, reqCode: Int) {
        try {
            val intent = Intent(context, AzanReceiver::class.java).apply {
                action = ACTION_TRIGGER_AZAN
            }
            val flags = PendingIntent.FLAG_NO_CREATE or
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
            val existing = PendingIntent.getBroadcast(context, reqCode, intent, flags)
            if (existing != null) {
                am.cancel(existing)
                existing.cancel()
            }
        } catch (_: Throwable) {
        }
    }

    private fun checkPendingIntentExists(context: Context, reqCode: Int): Boolean {
        return try {
            val intent = Intent(context, AzanReceiver::class.java).apply {
                action = ACTION_TRIGGER_AZAN
            }
            val flags = PendingIntent.FLAG_NO_CREATE or
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
            PendingIntent.getBroadcast(context, reqCode, intent, flags) != null
        } catch (_: Throwable) {
            false
        }
    }

    @JvmStatic
    fun buildShownKey(dateKey: String?, type: String?, prayerKey: String?): String {
        return "${dateKey.orEmpty()}:${type.orEmpty()}:${prayerKey.orEmpty()}"
    }

    @JvmStatic
    fun todayDateKey(): String {
        return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    }

    @JvmStatic
    fun wasAlertShown(context: Context, shownKey: String): Boolean {
        return loadStringSet(context, KEY_SHOWN_KEYS_JSON).contains(shownKey)
    }

    @JvmStatic
    fun markAlertShown(context: Context, shownKey: String) {
        val set = loadStringSet(context, KEY_SHOWN_KEYS_JSON).toMutableSet()
        set.add(shownKey)
        if (set.size > 300) {
            saveStringSet(context, KEY_SHOWN_KEYS_JSON, set.toList().takeLast(200).toSet())
        } else {
            saveStringSet(context, KEY_SHOWN_KEYS_JSON, set)
        }
    }

    @JvmStatic
    fun markPrayerDismissed(context: Context, dateKey: String?, prayerKey: String?) {
        if (dateKey.isNullOrBlank() || prayerKey.isNullOrBlank()) return
        val set = loadStringSet(context, KEY_DISMISSED_KEYS_JSON).toMutableSet()
        set.add("$dateKey:$prayerKey")
        saveStringSet(context, KEY_DISMISSED_KEYS_JSON, set)
    }

    @JvmStatic
    fun clearOldShownKeys(context: Context, keepToday: Boolean) {
        val today = todayDateKey()
        if (!keepToday) {
            saveStringSet(context, KEY_SHOWN_KEYS_JSON, emptySet())
            saveStringSet(context, KEY_DISMISSED_KEYS_JSON, emptySet())
            return
        }
        saveStringSet(context, KEY_SHOWN_KEYS_JSON,
            loadStringSet(context, KEY_SHOWN_KEYS_JSON).filter { it.startsWith(today) }.toSet())
        saveStringSet(context, KEY_DISMISSED_KEYS_JSON,
            loadStringSet(context, KEY_DISMISSED_KEYS_JSON).filter { it.startsWith(today) }.toSet())
    }

    @JvmStatic
    @Suppress("DEPRECATION")
    fun isPhoneCallActive(context: Context?): Boolean {
        if (context == null) return false
        return try {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            if (am != null) {
                val mode = am.mode
                if (mode == AudioManager.MODE_IN_CALL ||
                    mode == AudioManager.MODE_IN_COMMUNICATION ||
                    mode == AudioManager.MODE_RINGTONE
                ) return true
            }
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            tm != null && tm.callState != TelephonyManager.CALL_STATE_IDLE
        } catch (_: Throwable) {
            false
        }
    }

    @JvmStatic
    fun getLocalDownloadedVoiceFile(context: Context?, voiceId: String?): File? {
        if (context == null || voiceId.isNullOrBlank()) return null
        val safeName = voiceId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        if (safeName.isEmpty()) return null
        return File(File(context.filesDir, "adhan_voices"), "$safeName.mp3")
    }

    private fun loadStringSet(context: Context, key: String): Set<String> {
        val raw = NativeSettingsStore.prefs(context).getString(key, "[]") ?: "[]"
        val out = linkedSetOf<String>()
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val s = arr.optString(i, "")
                if (s.isNotEmpty()) out.add(s)
            }
        } catch (_: Throwable) {
        }
        return out
    }

    private fun saveStringSet(context: Context, key: String, values: Set<String>) {
        val arr = JSONArray()
        for (v in values) arr.put(v)
        NativeSettingsStore.prefs(context).edit().putString(key, arr.toString()).apply()
    }
}
