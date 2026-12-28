package com.alzahabi.adhan.app

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject
import kotlin.math.abs

/**
 * Native SharedPreferences storage for ALL Adhan, prayer, Qiyam, Dua, and Salawat settings.
 * Readable directly from Kotlin/BroadcastReceivers/Services even when WebView is killed or phone reboots.
 */
object NativeSettingsStore {

    const val PREFS_NAME = "alzahabi_native_alarms_v2"
    const val LOCATION_PREFS_NAME = "alzahabi_location_prefs_v1"

    const val KEY_PRAYER_CONFIG_JSON = "native_prayer_config_json"
    const val KEY_ALERTS_JSON = "scheduled_alerts_json"
    const val KEY_GENERATED_AT_MS = "scheduled_generated_at_ms"
    const val KEY_SALAWAT_ENABLED = "salawat_enabled"
    const val KEY_SALAWAT_INTERVAL_MIN = "salawat_interval_min"
    const val KEY_SALAWAT_AUDIO_URL = "salawat_audio_url"
    const val KEY_SALAWAT_VOICE_ID = "salawat_voice_id"

    const val KEY_LOC_SAVED_ONCE = "location_saved_once"
    const val KEY_LOC_LAT = "location_lat"
    const val KEY_LOC_LON = "location_lon"
    const val KEY_LOC_CITY = "location_city"
    const val KEY_LOC_COUNTRY = "location_country"
    const val KEY_LOC_IS_GPS = "location_is_gps"

    data class PrayerConfig(
        val latitude: Double,
        val longitude: Double,
        val city: String,
        val country: String,
        val calculationMethod: String,
        val madhab: String,
        val dstEnabled: Boolean,
        val customFajrAngle: Double,
        val customIshaAngle: Double,
        val offsetsMinutes: Map<String, Int>,
        val adhanEnabled: Boolean,
        val adhanVolume: Float,
        val defaultAdhanVoiceId: String,
        val defaultAdhanAudioUrl: String,
        val preAdhanEnabled: Boolean,
        val preAdhanMinutes: Int,
        val preAdhanVoiceId: String,
        val postAdhanDuaEnabled: Boolean,
        val postAdhanDuaDelaySeconds: Int,
        val postAdhanDuaVoiceId: String,
        val iqamahEnabled: Boolean,
        val iqamahVolume: Float,
        val defaultIqamahMinutes: Int,
        val defaultIqamahVoiceId: String,
        val qiyamEnabled: Boolean,
        val qiyamMode: String,
        val qiyamHour: Int,
        val qiyamMinute: Int,
        val qiyamVoiceId: String,
        val salawatEnabled: Boolean,
        val salawatIntervalMinutes: Int,
        val salawatVoiceId: String,
        val salawatAudioUrl: String,
        val enabledPrayers: Map<String, Boolean>,
        val perPrayerAdhanVoice: Map<String, String>,
        val perPrayerIqamahMinutes: Map<String, Int>,
        val perPrayerIqamahVoice: Map<String, String>,
        val perPrayerPreAdhanEnabled: Map<String, Boolean>,
        val perPrayerIqamahEnabled: Map<String, Boolean>
    )

    @JvmStatic
    fun prefs(context: Context): SharedPreferences {
        return context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    @JvmStatic
    fun locationPrefs(context: Context): SharedPreferences {
        return context.applicationContext.getSharedPreferences(LOCATION_PREFS_NAME, Context.MODE_PRIVATE)
    }

    private fun isValidCoordinate(lat: Double, lon: Double): Boolean {
        if (lat.isNaN() || lon.isNaN() || lat.isInfinite() || lon.isInfinite()) return false
        if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) return false
        return !(abs(lat) < 0.001 && abs(lon) < 0.001)
    }

    @JvmStatic
    fun savePrayerConfigJson(context: Context, configJson: String) {
        val appCtx = context.applicationContext
        val safeJson = configJson.ifBlank { "{}" }
        prefs(appCtx).edit().putString(KEY_PRAYER_CONFIG_JSON, safeJson).apply()
        try {
            val obj = JSONObject(safeJson)
            if (obj.has("salawatReminderEnabled") || obj.has("salawatIntervalMinutes") || obj.has("preferredSalawatTrack")) {
                val enabled = obj.optBoolean("salawatReminderEnabled", prefs(appCtx).getBoolean(KEY_SALAWAT_ENABLED, false))
                val interval = obj.optInt("salawatIntervalMinutes", prefs(appCtx).getInt(KEY_SALAWAT_INTERVAL_MIN, 10)).coerceIn(1, 180)
                val rawVoiceId = obj.optString("preferredSalawatTrack", prefs(appCtx).getString(KEY_SALAWAT_VOICE_ID, "salawat-alafasy") ?: "salawat-alafasy")
                val voiceId = if (rawVoiceId == "salawat-abdulbasit" || rawVoiceId.isBlank()) "salawat-alafasy" else rawVoiceId
                val audioUrl = obj.optString("salawatAudioUrl", AdhanVoiceCatalog.resolveAssetPath("salawat", voiceId, ""))
                saveSalawatConfig(appCtx, enabled, interval, voiceId, audioUrl)
            }
            val lat = obj.optDouble("latitude", Double.NaN)
            val lon = obj.optDouble("longitude", Double.NaN)
            if (isValidCoordinate(lat, lon)) {
                saveLocation(
                    appCtx,
                    lat,
                    lon,
                    obj.optString("city", ""),
                    obj.optString("country", ""),
                    obj.optBoolean("isGps", false)
                )
            }
        } catch (_: Throwable) {
        }
    }

    @JvmStatic
    fun saveLocation(context: Context, lat: Double, lon: Double, city: String, country: String, isGps: Boolean) {
        if (!isValidCoordinate(lat, lon)) return
        val appCtx = context.applicationContext
        locationPrefs(appCtx).edit()
            .putBoolean(KEY_LOC_SAVED_ONCE, true)
            .putLong(KEY_LOC_LAT, java.lang.Double.doubleToRawLongBits(lat))
            .putLong(KEY_LOC_LON, java.lang.Double.doubleToRawLongBits(lon))
            .putString(KEY_LOC_CITY, city)
            .putString(KEY_LOC_COUNTRY, country)
            .putBoolean(KEY_LOC_IS_GPS, isGps)
            .apply()
    }

    @JvmStatic
    fun saveSalawatConfig(context: Context, enabled: Boolean, intervalMinutes: Int, voiceId: String, audioUrl: String) {
        val appCtx = context.applicationContext
        val safeInterval = intervalMinutes.coerceIn(1, 180)
        val safeVoice = if (voiceId.isBlank() || voiceId == "salawat-abdulbasit") "salawat-alafasy" else voiceId
        val safeUrl = AdhanVoiceCatalog.resolveAssetPath("salawat", safeVoice, audioUrl)
        prefs(appCtx).edit()
            .putBoolean(KEY_SALAWAT_ENABLED, enabled)
            .putInt(KEY_SALAWAT_INTERVAL_MIN, safeInterval)
            .putString(KEY_SALAWAT_VOICE_ID, safeVoice)
            .putString(KEY_SALAWAT_AUDIO_URL, safeUrl)
            .apply()
    }

    @JvmStatic
    fun isSalawatEnabled(context: Context): Boolean {
        return prefs(context).getBoolean(KEY_SALAWAT_ENABLED, false)
    }

    @JvmStatic
    fun getSalawatIntervalMinutes(context: Context): Int {
        return prefs(context).getInt(KEY_SALAWAT_INTERVAL_MIN, 10).coerceIn(1, 180)
    }

    @JvmStatic
    fun getSalawatVoiceId(context: Context): String {
        val stored = prefs(context).getString(KEY_SALAWAT_VOICE_ID, "salawat-alafasy").orEmpty()
        return if (stored.isBlank() || stored == "salawat-abdulbasit") "salawat-alafasy" else stored
    }

    @JvmStatic
    fun getSalawatAudioUrl(context: Context): String {
        val stored = prefs(context).getString(KEY_SALAWAT_AUDIO_URL, "").orEmpty()
        return AdhanVoiceCatalog.resolveAssetPath("salawat", getSalawatVoiceId(context), stored)
    }

    @JvmStatic
    fun loadPrayerConfig(context: Context): PrayerConfig? {
        val raw = prefs(context).getString(KEY_PRAYER_CONFIG_JSON, "{}").orEmpty()
        val obj = try { JSONObject(raw) } catch (_: Throwable) { JSONObject() }

        val locPrefs = locationPrefs(context)
        var lat = obj.optDouble("latitude", Double.NaN)
        var lon = obj.optDouble("longitude", Double.NaN)
        if (!isValidCoordinate(lat, lon)) {
            if (locPrefs.getBoolean(KEY_LOC_SAVED_ONCE, false)) {
                lat = java.lang.Double.longBitsToDouble(locPrefs.getLong(KEY_LOC_LAT, java.lang.Double.doubleToRawLongBits(0.0)))
                lon = java.lang.Double.longBitsToDouble(locPrefs.getLong(KEY_LOC_LON, java.lang.Double.doubleToRawLongBits(0.0)))
            }
        }
        if (!isValidCoordinate(lat, lon)) {
            return null
        }

        val prayers = listOf("fajr", "dhuhr", "asr", "maghrib", "isha")
        val offsets = mutableMapOf<String, Int>()
        val offsetsObj = obj.optJSONObject("prayerOffsets") ?: obj.optJSONObject("offsets")
        for (p in prayers) {
            offsets[p] = (offsetsObj?.optInt(p, 0) ?: 0).coerceIn(-60, 60)
        }

        val enabledPrayers = mutableMapOf<String, Boolean>()
        val enabledObj = obj.optJSONObject("enabledPrayers")
        val adhanGlobal = obj.optBoolean("adhanEnabled", true)
        val perPrayerAdhanVoice = mutableMapOf<String, String>()
        val perPrayerIqamahMin = mutableMapOf<String, Int>()
        val perPrayerIqamahVoice = mutableMapOf<String, String>()
        val perPrayerPreEnabled = mutableMapOf<String, Boolean>()
        val perPrayerIqamahEnabled = mutableMapOf<String, Boolean>()

        val defaultAdhanVoice = obj.optString(
            "preferredAdhan",
            obj.optString("preferredMuezzin", obj.optString("voiceId", "muezzin-makkah"))
        ).ifBlank { "muezzin-makkah" }
        val defaultAdhanUrl = obj.optString("defaultAdhanAudioUrl", obj.optString("adhanAudioUrl", ""))
        val defaultIqamahMin = obj.optInt("iqamahMinutes", obj.optInt("defaultIqamahMinutes", 15)).coerceIn(1, 60)
        val defaultIqamahVoice = obj.optString(
            "preferredIqamah",
            obj.optString("preferredIqamahVoice", "iqamah-makkah")
        ).ifBlank { "iqamah-makkah" }
        val preEnabled = obj.optBoolean("preAdhanEnabled", obj.optBoolean("preAdhanAlertEnabled", true))
        val preMinutes = obj.optInt("preAdhanMinutes", obj.optInt("preAdhanAlertMinutes", 10)).coerceIn(1, 60)
        val preVoice = obj.optString(
            "preferredPreAdhanSound",
            obj.optString("preferredPreAdhanReciter", obj.optString("preAdhanVoiceId", "pre-sheikh-alafasy"))
        ).ifBlank { "pre-sheikh-alafasy" }
        val duaEnabled = obj.optBoolean("postAdhanDuaEnabled", true)
        val duaDelaySeconds = obj.optInt("postAdhanDuaDelaySeconds", 120).coerceIn(30, 600)
        val duaVoice = obj.optString("preferredPostAdhanDua", "dua-hisn").ifBlank { "dua-hisn" }
        val iqamahGlobal = obj.optBoolean("iqamahEnabled", obj.optBoolean("iqamahAlertEnabled", true))

        val perPrayerAdhanObj = obj.optJSONObject("perPrayerAdhan")
        val perPrayerIqamahObj = obj.optJSONObject("perPrayerIqamah")
        val iqamahMinutesByPrayerObj = obj.optJSONObject("iqamahMinutesByPrayer")
        val adhanSettingsObj = obj.optJSONObject("prayerAdhanSettings")
        for (p in prayers) {
            enabledPrayers[p] = enabledObj?.optBoolean(p, adhanGlobal) ?: adhanGlobal
            val pObj = adhanSettingsObj?.optJSONObject(p)
            perPrayerAdhanVoice[p] = perPrayerAdhanObj?.optString(p, "")?.takeIf { it.isNotBlank() }
                ?: pObj?.optString("voiceId", defaultAdhanVoice)?.takeIf { it.isNotBlank() }
                ?: defaultAdhanVoice
            perPrayerIqamahMin[p] = when {
                iqamahMinutesByPrayerObj != null && iqamahMinutesByPrayerObj.has(p) ->
                    iqamahMinutesByPrayerObj.optInt(p, defaultIqamahMin).coerceIn(1, 60)
                pObj != null && pObj.has("iqamahMinutes") ->
                    pObj.optInt("iqamahMinutes", defaultIqamahMin).coerceIn(1, 60)
                else -> defaultIqamahMin
            }
            perPrayerIqamahVoice[p] = perPrayerIqamahObj?.optString(p, "")?.takeIf { it.isNotBlank() }
                ?: pObj?.optString("iqamahVoiceId", defaultIqamahVoice)?.takeIf { it.isNotBlank() }
                ?: defaultIqamahVoice
            perPrayerPreEnabled[p] = pObj?.optBoolean("preAdhanEnabled", preEnabled) ?: preEnabled
            perPrayerIqamahEnabled[p] = pObj?.optBoolean("iqamahEnabled", iqamahGlobal) ?: iqamahGlobal
            if (pObj != null && pObj.has("enabled")) {
                enabledPrayers[p] = pObj.optBoolean("enabled", enabledPrayers[p] ?: adhanGlobal)
            }
        }

        val qiyamEnabled = obj.optBoolean("qiyamEnabled", obj.optBoolean("qiyamAlertEnabled", true))
        val rawQiyamMode = obj.optString("qiyamTimeMode", obj.optString("qiyamMode", "10pm")).ifBlank { "10pm" }
        val qiyamMode = if (rawQiyamMode.equals("last_third", ignoreCase = true) || rawQiyamMode.equals("lastThird", ignoreCase = true)) "last_third" else "fixed"
        val qiyamHour = obj.optInt("qiyamHour", 22).coerceIn(0, 23)
        val qiyamMinute = obj.optInt("qiyamMinute", 0).coerceIn(0, 59)
        val qiyamVoice = obj.optString(
            "preferredQiyamSound",
            obj.optString("qiyamVoiceId", obj.optString("preferredQiyamReciter", "qiyam-qunut-hisn"))
        ).ifBlank { "qiyam-qunut-hisn" }

        return PrayerConfig(
            latitude = lat,
            longitude = lon,
            city = obj.optString("city", locPrefs.getString(KEY_LOC_CITY, "") ?: ""),
            country = obj.optString("country", locPrefs.getString(KEY_LOC_COUNTRY, "") ?: ""),
            calculationMethod = obj.optString("calculationMethod", "Egyptian").ifBlank { "Egyptian" },
            madhab = obj.optString("madhab", "Shafi").ifBlank { "Shafi" },
            dstEnabled = obj.optBoolean("dstEnabled", obj.optBoolean("daylightSaving", false)),
            customFajrAngle = obj.optDouble("customFajrAngle", 18.0),
            customIshaAngle = obj.optDouble("customIshaAngle", 17.0),
            offsetsMinutes = offsets,
            adhanEnabled = adhanGlobal,
            adhanVolume = obj.optDouble("adhanVolume", 1.0).toFloat().coerceIn(0f, 1f),
            defaultAdhanVoiceId = defaultAdhanVoice,
            defaultAdhanAudioUrl = defaultAdhanUrl,
            preAdhanEnabled = preEnabled,
            preAdhanMinutes = preMinutes,
            preAdhanVoiceId = preVoice,
            postAdhanDuaEnabled = duaEnabled,
            postAdhanDuaDelaySeconds = duaDelaySeconds,
            postAdhanDuaVoiceId = duaVoice,
            iqamahEnabled = iqamahGlobal,
            iqamahVolume = obj.optDouble("iqamahVolume", obj.optDouble("adhanVolume", 1.0)).toFloat().coerceIn(0f, 1f),
            defaultIqamahMinutes = defaultIqamahMin,
            defaultIqamahVoiceId = defaultIqamahVoice,
            qiyamEnabled = qiyamEnabled,
            qiyamMode = qiyamMode,
            qiyamHour = qiyamHour,
            qiyamMinute = qiyamMinute,
            qiyamVoiceId = qiyamVoice,
            salawatEnabled = isSalawatEnabled(context),
            salawatIntervalMinutes = getSalawatIntervalMinutes(context),
            salawatVoiceId = getSalawatVoiceId(context),
            salawatAudioUrl = getSalawatAudioUrl(context),
            enabledPrayers = enabledPrayers,
            perPrayerAdhanVoice = perPrayerAdhanVoice,
            perPrayerIqamahMinutes = perPrayerIqamahMin,
            perPrayerIqamahVoice = perPrayerIqamahVoice,
            perPrayerPreAdhanEnabled = perPrayerPreEnabled,
            perPrayerIqamahEnabled = perPrayerIqamahEnabled
        )
    }
}
