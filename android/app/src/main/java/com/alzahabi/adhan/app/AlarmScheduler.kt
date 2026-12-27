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

/**
 * Single source of truth for ALL native Android AlarmManager prayer scheduling.
 *
 * Guarantees:
 * - Zero chaining: schedules ALL 4 independent events per prayer (pre-adhan, adhan, post-adhan-dua, iqamah)
 *   + Qiyam (default 10 PM) upfront for 7 full days ahead (147 independent alarms).
 * - Deterministic requestCode from (dateKey, prayerKey, eventType) -> impossible to duplicate or leak old alarms.
 * - Uses setAlarmClock() for adhan, iqamah, and qiyam; setExactAndAllowWhileIdle() for pre-adhan, post-adhan-dua, midnight-reset.
 * - Persists a registry of booked PendingIntents so cancelAll() cleans every alarm and UI can query real OS booking state.
 */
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

    private const val REQ_MIDNIGHT_RESET = 9900
    private const val REQ_REAL_TEST_BASE = 9500
    private const val DAYS_AHEAD = 7

    private val PRAYERS = listOf("fajr", "dhuhr", "asr", "maghrib", "isha")
    private val PRAYER_AR = mapOf(
        "fajr" to "الفجر",
        "dhuhr" to "الظهر",
        "asr" to "العصر",
        "maghrib" to "المغرب",
        "isha" to "العشاء",
        "qiyam" to "قيام الليل"
    )

    private val SCHEDULER_EXECUTOR = Executors.newSingleThreadExecutor()

    private data class PlannedAlarm(
        val reqCode: Int,
        val tag: String,
        val type: String,
        val prayerKey: String,
        val prayerName: String,
        val dateKey: String,
        val triggerAtMs: Long,
        val title: String,
        val body: String,
        val voiceId: String,
        val audioUrl: String,
        val volume: Float,
        val useAlarmClock: Boolean
    )

    @JvmStatic
    fun runAsync(task: Runnable) {
        SCHEDULER_EXECUTOR.execute {
            try {
                task.run()
            } catch (t: Throwable) {
                Log.e(TAG, "Async scheduler task failed", t)
            }
        }
    }

    /**
     * Deterministic unique PendingIntent requestCode derived from (dateKey, prayerKey, eventType).
     * Range: 100000..899999 — zero collisions with test (9500+), salawat (9400), midnight (9900), or notif IDs (7000+).
     */
    @JvmStatic
    fun computeRequestCode(dateKey: String, prayerKey: String, type: String): Int {
        val compactDate = dateKey.replace("-", "").toIntOrNull() ?: 20260101
        val dayBucket = compactDate % 10000 // MMDD (unique across 7-day rolling window & year wrap)
        val prayerIdx = when (prayerKey) {
            "fajr" -> 0
            "dhuhr" -> 1
            "asr" -> 2
            "maghrib" -> 3
            "isha" -> 4
            "qiyam" -> 5
            else -> 6
        }
        val typeIdx = when (type) {
            "pre-adhan" -> 0
            "adhan" -> 1
            "post-adhan-dua" -> 2
            "iqamah" -> 3
            "qiyam" -> 4
            else -> 5
        }
        return 100_000 + dayBucket * 35 + prayerIdx * 5 + typeIdx
    }

    @JvmStatic
    fun recalculateAndRescheduleAll(context: Context, forceCancelOld: Boolean) {
        val appCtx = context.applicationContext
        synchronized(this) {
            val config = NativeSettingsStore.loadPrayerConfig(appCtx)
            if (config == null) {
                Log.w(TAG, "Skipping prayer recalculation: no saved location coordinates yet.")
                return
            }

            if (forceCancelOld) {
                cancelAll(appCtx)
            }

            val now = System.currentTimeMillis()
            val planned = mutableListOf<PlannedAlarm>()
            val dismissedSet = loadStringSet(appCtx, KEY_DISMISSED_KEYS_JSON)
            val shownSet = loadStringSet(appCtx, KEY_SHOWN_KEYS_JSON)

            for (dayOffset in 0 until DAYS_AHEAD) {
                val daily = PrayerTimeCalculator.calculateForDay(config, dayOffset)
                val dateKey = daily.dateKey

                for (pKey in PRAYERS) {
                    val prayerEnabled = config.enabledPrayers[pKey] ?: config.adhanEnabled
                    val prayerTimeMs = daily.timeForPrayer(pKey)
                    val pName = PRAYER_AR[pKey] ?: pKey
                    val dismissedKey = "$dateKey:$pKey"

                    // 1) PRE-ADHAN (independent alarm, setExactAndAllowWhileIdle)
                    val preEnabled = (config.perPrayerPreAdhanEnabled[pKey] ?: config.preAdhanEnabled) && prayerEnabled
                    if (preEnabled) {
                        val preTimeMs = prayerTimeMs - config.preAdhanMinutes * 60_000L
                        val preKey = buildShownKey(dateKey, "pre-adhan", pKey)
                        if (preTimeMs > now + 5_000L && !dismissedSet.contains(dismissedKey) && !shownSet.contains(preKey)) {
                            val preVoice = config.preAdhanVoiceId
                            planned.add(
                                PlannedAlarm(
                                    reqCode = computeRequestCode(dateKey, pKey, "pre-adhan"),
                                    tag = "pre-$dateKey-$pKey",
                                    type = "pre-adhan",
                                    prayerKey = pKey,
                                    prayerName = pName,
                                    dateKey = dateKey,
                                    triggerAtMs = preTimeMs,
                                    title = "اقترب موعد صلاة $pName",
                                    body = "متبقي ${config.preAdhanMinutes} دقائق على أذان $pName",
                                    voiceId = preVoice,
                                    audioUrl = AdhanVoiceCatalog.resolveAssetPath("pre-adhan", preVoice, ""),
                                    volume = config.adhanVolume,
                                    useAlarmClock = false
                                )
                            )
                        }
                    }

                    // 2) ADHAN (independent alarm, setAlarmClock)
                    if (prayerEnabled) {
                        val adhanKey = buildShownKey(dateKey, "adhan", pKey)
                        if (prayerTimeMs > now + 5_000L && !shownSet.contains(adhanKey)) {
                            val adhanVoice = config.perPrayerAdhanVoice[pKey] ?: config.defaultAdhanVoiceId
                            planned.add(
                                PlannedAlarm(
                                    reqCode = computeRequestCode(dateKey, pKey, "adhan"),
                                    tag = "adhan-$dateKey-$pKey",
                                    type = "adhan",
                                    prayerKey = pKey,
                                    prayerName = pName,
                                    dateKey = dateKey,
                                    triggerAtMs = prayerTimeMs,
                                    title = "أذان $pName",
                                    body = "الله أكبر الله أكبر — حيّ على الصلاة",
                                    voiceId = adhanVoice,
                                    audioUrl = AdhanVoiceCatalog.resolveAssetPath("adhan", adhanVoice, config.defaultAdhanAudioUrl),
                                    volume = config.adhanVolume,
                                    useAlarmClock = true
                                )
                            )
                        }
                    }

                    // 3) POST-ADHAN DUA (independent alarm, setExactAndAllowWhileIdle)
                    if (prayerEnabled && config.postAdhanDuaEnabled) {
                        val duaTimeMs = prayerTimeMs + config.postAdhanDuaDelaySeconds * 1000L
                        val duaKey = buildShownKey(dateKey, "post-adhan-dua", pKey)
                        if (duaTimeMs > now + 5_000L && !shownSet.contains(duaKey)) {
                            val duaVoice = config.postAdhanDuaVoiceId
                            planned.add(
                                PlannedAlarm(
                                    reqCode = computeRequestCode(dateKey, pKey, "post-adhan-dua"),
                                    tag = "dua-$dateKey-$pKey",
                                    type = "post-adhan-dua",
                                    prayerKey = pKey,
                                    prayerName = pName,
                                    dateKey = dateKey,
                                    triggerAtMs = duaTimeMs,
                                    title = "دعاء بعد أذان $pName — الشيخ الشعراوي",
                                    body = "اللهم رب هذه الدعوة التامة والصلاة القائمة",
                                    voiceId = duaVoice,
                                    audioUrl = AdhanVoiceCatalog.resolveAssetPath("post-adhan-dua", duaVoice, ""),
                                    volume = config.adhanVolume,
                                    useAlarmClock = false
                                )
                            )
                        }
                    }

                    // 4) IQAMAH (independent alarm, setAlarmClock)
                    val iqamahEnabled = (config.perPrayerIqamahEnabled[pKey] ?: config.iqamahEnabled) && prayerEnabled
                    if (iqamahEnabled) {
                        val iqMin = config.perPrayerIqamahMinutes[pKey] ?: config.defaultIqamahMinutes
                        val iqTimeMs = prayerTimeMs + iqMin * 60_000L
                        val iqKey = buildShownKey(dateKey, "iqamah", pKey)
                        if (iqTimeMs > now + 5_000L && !dismissedSet.contains(dismissedKey) && !shownSet.contains(iqKey)) {
                            val iqVoice = config.perPrayerIqamahVoice[pKey] ?: config.defaultIqamahVoiceId
                            planned.add(
                                PlannedAlarm(
                                    reqCode = computeRequestCode(dateKey, pKey, "iqamah"),
                                    tag = "iqamah-$dateKey-$pKey",
                                    type = "iqamah",
                                    prayerKey = pKey,
                                    prayerName = pName,
                                    dateKey = dateKey,
                                    triggerAtMs = iqTimeMs,
                                    title = "حان وقت إقامة $pName",
                                    body = "أقيموا الصلاة يرحمكم الله",
                                    voiceId = iqVoice,
                                    audioUrl = AdhanVoiceCatalog.resolveAssetPath("iqamah", iqVoice, ""),
                                    volume = config.iqamahVolume,
                                    useAlarmClock = true
                                )
                            )
                        }
                    }
                }

                // 5) QIYAM AL-LAYL (default 10 PM preserved, setAlarmClock)
                if (config.qiyamEnabled) {
                    val qiyamTimeMs = resolveQiyamTimeMs(config, daily, dayOffset)
                    val qiyamKey = buildShownKey(dateKey, "qiyam", "qiyam")
                    if (qiyamTimeMs > now + 5_000L && !shownSet.contains(qiyamKey)) {
                        val qVoice = config.qiyamVoiceId
                        planned.add(
                            PlannedAlarm(
                                reqCode = computeRequestCode(dateKey, "qiyam", "qiyam"),
                                tag = "qiyam-$dateKey",
                                type = "qiyam",
                                prayerKey = "qiyam",
                                prayerName = "قيام الليل",
                                dateKey = dateKey,
                                triggerAtMs = qiyamTimeMs,
                                title = "قيام الليل",
                                body = "أفضل الصلاة بعد الفريضة صلاة الليل",
                                voiceId = qVoice,
                                audioUrl = AdhanVoiceCatalog.resolveAssetPath("qiyam", qVoice, ""),
                                volume = config.adhanVolume,
                                useAlarmClock = true
                            )
                        )
                    }
                }
            }

            // Sort chronologically and register every single alarm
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
                        put("useAlarmClock", item.useAlarmClock)
                    })
                }
                scheduleMidnightReset(appCtx, am)
            }

            NativeSettingsStore.prefs(appCtx).edit()
                .putString(KEY_BOOKED_REGISTRY_JSON, registry.toString())
                .putLong(KEY_GENERATED_AT_MS, now)
                .apply()

            // Sync recurring Salawat native alarm independently
            SalawatScheduler.syncFromSettings(appCtx)

            Log.i(TAG, "Scheduled $bookedCount / ${planned.size} native alarms for $DAYS_AHEAD days ahead.")
        }
    }

    /**
     * Compatibility entry point called by existing plugins/receivers.
     * Always recalculates natively from SharedPreferences without ever relying on JS/WebView timers.
     */
    @JvmStatic
    fun rescheduleAll(context: Context) {
        recalculateAndRescheduleAll(context, false)
    }

    /**
     * Cancels EVERY registered PendingIntent in AlarmManager with zero leftovers.
     */
    @JvmStatic
    fun cancelAll(context: Context) {
        val appCtx = context.applicationContext
        val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val prefs = NativeSettingsStore.prefs(appCtx)
        val raw = prefs.getString(KEY_BOOKED_REGISTRY_JSON, "[]") ?: "[]"
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val reqCode = obj.optInt("reqCode", 0)
                if (reqCode != 0) {
                    cancelByReqCode(appCtx, am, reqCode)
                }
            }
        } catch (t: Throwable) {
            Log.w(TAG, "cancelAll registry iteration warning", t)
        }
        prefs.edit().remove(KEY_BOOKED_REGISTRY_JSON).apply()
    }

    /**
     * Schedules a single real AlarmManager alarm 60 seconds ahead.
     */
    @JvmStatic
    fun scheduleRealOneMinuteAlarm(
        context: Context,
        type: String,
        prayerName: String,
        audioUrl: String,
        voiceId: String
    ): Long {
        val appCtx = context.applicationContext
        val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return 0L
        val safeType = type.ifBlank { "adhan" }
        val safeName = prayerName.ifBlank { PRAYER_AR[safeType] ?: "العصر" }
        val resolvedUrl = AdhanVoiceCatalog.resolveAssetPath(safeType, voiceId, audioUrl)
        val triggerAt = System.currentTimeMillis() + 60_000L
        val useClock = safeType == "adhan" || safeType == "iqamah" || safeType == "qiyam"

        val item = PlannedAlarm(
            reqCode = REQ_REAL_TEST_BASE,
            tag = "real-test-$safeType",
            type = safeType,
            prayerKey = "test",
            prayerName = safeName,
            dateKey = todayDateKey(),
            triggerAtMs = triggerAt,
            title = "اختبار حقيقي: $safeName",
            body = "يعمل عبر AlarmManager والهاتف مقفول",
            voiceId = voiceId,
            audioUrl = resolvedUrl,
            volume = 1.0f,
            useAlarmClock = useClock
        )
        return if (scheduleExactAlarm(appCtx, am, item, true)) triggerAt else 0L
    }

    /**
     * Schedules a REAL 4-step full prayer cycle through AlarmManager starting 60 seconds ahead:
     * pre-adhan (+60s) -> adhan (+85s) -> post-adhan-dua (+125s) -> iqamah (+150s)
     * Works with app closed & screen locked!
     */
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
        val duaVoice = config?.postAdhanDuaVoiceId ?: "dua-makkah"
        val iqVoice = config?.defaultIqamahVoiceId ?: "iqamah-makkah"
        val now = System.currentTimeMillis()
        val today = todayDateKey()

        val seq = listOf(
            PlannedAlarm(
                reqCode = REQ_REAL_TEST_BASE + 1,
                tag = "seq-test-pre",
                type = "pre-adhan",
                prayerKey = "test",
                prayerName = "العصر (اختبار)",
                dateKey = today,
                triggerAtMs = now + 60_000L,
                title = "اختبار 1/4: تنبيه قبل الأذان",
                body = "سيبدأ الأذان الحقيقي بعد 25 ثانية",
                voiceId = preVoice,
                audioUrl = AdhanVoiceCatalog.resolveAssetPath("pre-adhan", preVoice, ""),
                volume = 1.0f,
                useAlarmClock = false
            ),
            PlannedAlarm(
                reqCode = REQ_REAL_TEST_BASE + 2,
                tag = "seq-test-adhan",
                type = "adhan",
                prayerKey = "test",
                prayerName = "العصر (اختبار)",
                dateKey = today,
                triggerAtMs = now + 85_000L,
                title = "اختبار 2/4: الأذان الحقيقي",
                body = "أذان كامل بشاشة الكعبة المشرفة",
                voiceId = adhanVoice,
                audioUrl = AdhanVoiceCatalog.resolveAssetPath("adhan", adhanVoice, ""),
                volume = 1.0f,
                useAlarmClock = true
            ),
            PlannedAlarm(
                reqCode = REQ_REAL_TEST_BASE + 3,
                tag = "seq-test-dua",
                type = "post-adhan-dua",
                prayerKey = "test",
                prayerName = "العصر (اختبار)",
                dateKey = today,
                triggerAtMs = now + 125_000L,
                title = "اختبار 3/4: دعاء بعد الأذان",
                body = "دعاء ما بعد الأذان",
                voiceId = duaVoice,
                audioUrl = AdhanVoiceCatalog.resolveAssetPath("post-adhan-dua", duaVoice, ""),
                volume = 1.0f,
                useAlarmClock = false
            ),
            PlannedAlarm(
                reqCode = REQ_REAL_TEST_BASE + 4,
                tag = "seq-test-iqamah",
                type = "iqamah",
                prayerKey = "test",
                prayerName = "العصر (اختبار)",
                dateKey = today,
                triggerAtMs = now + 150_000L,
                title = "اختبار 4/4: إقامة الصلاة",
                body = "أقيموا الصلاة يرحمكم الله",
                voiceId = iqVoice,
                audioUrl = AdhanVoiceCatalog.resolveAssetPath("iqamah", iqVoice, ""),
                volume = 1.0f,
                useAlarmClock = true
            )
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

    /**
     * Returns upcoming alarms with REAL Android OS PendingIntent booking status (FLAG_NO_CREATE).
     */
    @JvmStatic
    fun getUpcomingAlarmsJson(context: Context, limit: Int): JSONArray {
        val appCtx = context.applicationContext
        val raw = NativeSettingsStore.prefs(appCtx).getString(KEY_BOOKED_REGISTRY_JSON, "[]") ?: "[]"
        val out = JSONArray()
        val now = System.currentTimeMillis()
        val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)

        // Include active Salawat next reminder at top if enabled
        if (NativeSettingsStore.isSalawatEnabled(appCtx)) {
            out.put(JSONObject().apply {
                put("reqCode", SalawatScheduler.REQ_CODE_SALAWAT)
                put("type", "salawat")
                put("prayerName", "الصلاة على النبي ﷺ (كل ${NativeSettingsStore.getSalawatIntervalMinutes(appCtx)} د)")
                put("timeText", "دوري تلقائي")
                put("voiceName", AdhanVoiceCatalog.resolveVoiceName("salawat", NativeSettingsStore.getSalawatVoiceId(appCtx)))
                put("triggerAtMs", now)
                put("useAlarmClock", false)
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
                val isBooked = checkPendingIntentExists(appCtx, reqCode)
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
                    put("useAlarmClock", obj.optBoolean("useAlarmClock", false))
                    put("bookedInSystem", isBooked)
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
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        val pi = PendingIntent.getBroadcast(context, reqCode, intent, flags)
        return try {
            val canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && canExact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            }
            true
        } catch (t: Throwable) {
            Log.e(TAG, "Failed scheduling snooze alarm", t)
            false
        }
    }

    private fun scheduleExactAlarm(
        context: Context,
        am: AlarmManager,
        item: PlannedAlarm,
        isRealTest: Boolean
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

        val flags = PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        val pi = PendingIntent.getBroadcast(context, item.reqCode, intent, flags)

        return try {
            val canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
            if (item.useAlarmClock && canExact) {
                val showIntent = Intent(context, MainActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                }
                val showPi = PendingIntent.getActivity(context, item.reqCode, showIntent, flags)
                am.setAlarmClock(AlarmManager.AlarmClockInfo(item.triggerAtMs, showPi), pi)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && canExact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.triggerAtMs, pi)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.triggerAtMs, pi)
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, item.triggerAtMs, pi)
            }
            true
        } catch (t: Throwable) {
            Log.e(TAG, "Failed scheduling alarm ${item.tag}", t)
            AlarmEventLog.record(
                context,
                item.type,
                item.prayerName,
                AdhanVoiceCatalog.resolveVoiceName(item.type, item.voiceId),
                "FAILED",
                t.message ?: "خطأ في AlarmManager"
            )
            false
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
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        val pi = PendingIntent.getBroadcast(context, REQ_MIDNIGHT_RESET, intent, flags)
        try {
            val canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && canExact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Failed to schedule midnight reset", t)
        }
    }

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
            val trimmed = set.toList().takeLast(200).toSet()
            saveStringSet(context, KEY_SHOWN_KEYS_JSON, trimmed)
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
        val shown = loadStringSet(context, KEY_SHOWN_KEYS_JSON).filter { it.startsWith(today) }.toSet()
        val dismissed = loadStringSet(context, KEY_DISMISSED_KEYS_JSON).filter { it.startsWith(today) }.toSet()
        saveStringSet(context, KEY_SHOWN_KEYS_JSON, shown)
        saveStringSet(context, KEY_DISMISSED_KEYS_JSON, dismissed)
    }

    @JvmStatic
    @Suppress("DEPRECATION")
    fun isPhoneCallActive(context: Context?): Boolean {
        if (context == null) return false
        return try {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            if (am != null) {
                val mode = am.mode
                if (mode == AudioManager.MODE_IN_CALL
                    || mode == AudioManager.MODE_IN_COMMUNICATION
                    || mode == AudioManager.MODE_RINGTONE
                ) {
                    return true
                }
            }
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            if (tm != null && tm.callState != TelephonyManager.CALL_STATE_IDLE) {
                return true
            }
            false
        } catch (_: Throwable) {
            false
        }
    }

    @JvmStatic
    fun getLocalDownloadedVoiceFile(context: Context?, voiceId: String?): File? {
        if (context == null || voiceId.isNullOrBlank()) return null
        val safeName = voiceId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        if (safeName.isEmpty()) return null
        val dir = File(context.filesDir, "adhan_voices")
        return File(dir, "$safeName.mp3")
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
