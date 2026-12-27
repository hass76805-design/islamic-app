package com.alzahabi.adhan.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Persists the last 20 native alarm events (fired / skipped / failed + exact reason)
 * in SharedPreferences so users and diagnostics can inspect real OS behavior.
 */
object AlarmEventLog {

    private const val KEY_EVENTS_JSON = "alarm_event_log_v1"
    private const val MAX_EVENTS = 20

    @JvmStatic
    @Synchronized
    fun record(
        context: Context,
        type: String,
        prayerName: String,
        voiceName: String,
        status: String,
        reason: String
    ) {
        try {
            val prefs = NativeSettingsStore.prefs(context)
            val existing = try {
                JSONArray(prefs.getString(KEY_EVENTS_JSON, "[]") ?: "[]")
            } catch (_: Throwable) {
                JSONArray()
            }

            val now = System.currentTimeMillis()
            val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US)

            val entry = JSONObject().apply {
                put("timestamp", now)
                put("timeText", fmt.format(Date(now)))
                put("type", type)
                put("prayerName", prayerName)
                put("voiceName", voiceName)
                put("status", status)
                put("reason", reason)
            }

            val updated = JSONArray()
            updated.put(entry)
            val limit = minOf(existing.length(), MAX_EVENTS - 1)
            for (i in 0 until limit) {
                updated.put(existing.optJSONObject(i) ?: continue)
            }

            prefs.edit().putString(KEY_EVENTS_JSON, updated.toString()).apply()
        } catch (_: Throwable) {
        }
    }

    @JvmStatic
    fun getEventsJson(context: Context): JSONArray {
        return try {
            val raw = NativeSettingsStore.prefs(context).getString(KEY_EVENTS_JSON, "[]") ?: "[]"
            JSONArray(raw)
        } catch (_: Throwable) {
            JSONArray()
        }
    }

    @JvmStatic
    @Synchronized
    fun clear(context: Context) {
        NativeSettingsStore.prefs(context).edit().remove(KEY_EVENTS_JSON).apply()
    }
}
