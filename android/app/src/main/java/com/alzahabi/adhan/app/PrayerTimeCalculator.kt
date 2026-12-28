package com.alzahabi.adhan.app

import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.sin
import kotlin.math.tan

/**
 * Pure offline Kotlin astronomical prayer time calculator.
 * Matches calculation method, madhab (Shafi/Hanafi), custom angles, offsets, DST, and coordinates.
 */
object PrayerTimeCalculator {

    data class DailyPrayers(
        val dateKey: String,
        val fajrMs: Long,
        val sunriseMs: Long,
        val dhuhrMs: Long,
        val asrMs: Long,
        val maghribMs: Long,
        val ishaMs: Long,
        val nextFajrMs: Long
    ) {
        fun timeForPrayer(prayerKey: String): Long = when (prayerKey) {
            "fajr" -> fajrMs
            "dhuhr" -> dhuhrMs
            "asr" -> asrMs
            "maghrib" -> maghribMs
            "isha" -> ishaMs
            else -> 0L
        }
    }

    private data class MethodParams(
        val fajrAngle: Double,
        val ishaAngle: Double,
        val ishaFixedMinutes: Int = 0
    )

    @JvmStatic
    fun calculateForDay(config: NativeSettingsStore.PrayerConfig, dayOffset: Int): DailyPrayers {
        val tz = TimeZone.getDefault()
        val cal = Calendar.getInstance(tz).apply {
            add(Calendar.DAY_OF_YEAR, dayOffset)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val today = computeDay(config, cal, tz)

        val tomorrowCal = (cal.clone() as Calendar).apply {
            add(Calendar.DAY_OF_YEAR, 1)
        }
        val tomorrow = computeDay(config, tomorrowCal, tz)

        return today.copy(nextFajrMs = tomorrow.fajrMs)
    }

    private fun computeDay(
        config: NativeSettingsStore.PrayerConfig,
        dayCal: Calendar,
        tz: TimeZone
    ): DailyPrayers {
        val year = dayCal.get(Calendar.YEAR)
        val month = dayCal.get(Calendar.MONTH) + 1
        val day = dayCal.get(Calendar.DAY_OF_MONTH)
        val dateKey = String.format(Locale.US, "%04d-%02d-%02d", year, month, day)

        val params = resolveMethodParams(config)
        val tzOffsetHours = tz.getOffset(dayCal.timeInMillis) / 3_600_000.0
        val lat = config.latitude
        val lon = config.longitude

        val jd = julianDate(year, month, day) - lon / (15.0 * 24.0)

        var fajr = 5.0 / 24.0
        var sunrise = 6.0 / 24.0
        var dhuhr = 12.0 / 24.0
        var asr = 15.0 / 24.0
        var sunset = 18.0 / 24.0
        var isha = 19.5 / 24.0

        val asrShadowFactor = if (config.madhab.equals("Hanafi", ignoreCase = true)) 2.0 else 1.0

        // Single clean astronomical refinement pass
        val midday = computeMidDay(jd, dhuhr)
        fajr = computeTime(jd, lat, 180.0 - params.fajrAngle, fajr, midday, true)
        sunrise = computeTime(jd, lat, 180.0 - 0.833, sunrise, midday, true)
        dhuhr = midday
        asr = computeAsr(jd, lat, asrShadowFactor, asr, midday)
        sunset = computeTime(jd, lat, 0.833, sunset, midday, false)
        isha = computeTime(jd, lat, params.ishaAngle, isha, midday, false)

        // Convert solar day fractions to local hours
        val shift = tzOffsetHours - lon / 15.0
        var fajrH = fixHour(fajr * 24.0 + shift)
        var sunriseH = fixHour(sunrise * 24.0 + shift)
        var dhuhrH = fixHour(dhuhr * 24.0 + shift)
        var asrH = fixHour(asr * 24.0 + shift)
        var maghribH = fixHour(sunset * 24.0 + shift)
        var ishaH = if (params.ishaFixedMinutes > 0) {
            fixHour(maghribH + params.ishaFixedMinutes / 60.0)
        } else {
            fixHour(isha * 24.0 + shift)
        }

        // Apply optional manual DST shift only if user explicitly enabled it and OS isn't already in DST
        val dstAddHours = if (config.dstEnabled && !tz.inDaylightTime(dayCal.time)) 1.0 else 0.0
        fajrH += dstAddHours
        sunriseH += dstAddHours
        dhuhrH += dstAddHours
        asrH += dstAddHours
        maghribH += dstAddHours
        ishaH += dstAddHours

        // Apply user per-prayer offsets (negative values advance prayer earlier than TV)
        fajrH += (config.offsetsMinutes["fajr"] ?: 0) / 60.0
        dhuhrH += (config.offsetsMinutes["dhuhr"] ?: 0) / 60.0
        asrH += (config.offsetsMinutes["asr"] ?: 0) / 60.0
        maghribH += (config.offsetsMinutes["maghrib"] ?: 0) / 60.0
        ishaH += (config.offsetsMinutes["isha"] ?: 0) / 60.0

        val baseMs = dayCal.timeInMillis
        return DailyPrayers(
            dateKey = dateKey,
            fajrMs = baseMs + (fajrH * 3_600_000.0).toLong(),
            sunriseMs = baseMs + (sunriseH * 3_600_000.0).toLong(),
            dhuhrMs = baseMs + (dhuhrH * 3_600_000.0).toLong(),
            asrMs = baseMs + (asrH * 3_600_000.0).toLong(),
            maghribMs = baseMs + (maghribH * 3_600_000.0).toLong(),
            ishaMs = baseMs + (ishaH * 3_600_000.0).toLong(),
            nextFajrMs = baseMs + 86_400_000L + (fajrH * 3_600_000.0).toLong()
        )
    }

    private fun resolveMethodParams(config: NativeSettingsStore.PrayerConfig): MethodParams {
        return when (config.calculationMethod.lowercase(Locale.US)) {
            "ummalqura", "makkah" -> MethodParams(18.5, 0.0, ishaFixedMinutes = 90)
            "egyptian", "egypt" -> MethodParams(19.5, 17.5)
            "muslimworldleague", "mwl" -> MethodParams(18.0, 17.0)
            "northamerica", "isna" -> MethodParams(15.0, 15.0)
            "karachi" -> MethodParams(18.0, 18.0)
            "dubai" -> MethodParams(18.2, 18.2)
            "kuwait" -> MethodParams(18.0, 17.5)
            "qatar" -> MethodParams(18.0, 0.0, ishaFixedMinutes = 90)
            "custom" -> MethodParams(
                config.customFajrAngle.coerceIn(10.0, 24.0),
                config.customIshaAngle.coerceIn(10.0, 24.0)
            )
            else -> MethodParams(19.5, 17.5)
        }
    }

    private fun julianDate(year: Int, month: Int, day: Int): Double {
        var y = year
        var m = month
        if (m <= 2) {
            y -= 1
            m += 12
        }
        val a = floor(y / 100.0)
        val b = 2 - a + floor(a / 4.0)
        return floor(365.25 * (y + 4716)) + floor(30.6001 * (m + 1)) + day + b - 1524.5
    }

    private fun sunPosition(jd: Double): Pair<Double, Double> {
        val d = jd - 2451545.0
        val g = fixAngle(357.529 + 0.98560028 * d)
        val q = fixAngle(280.459 + 0.98564736 * d)
        val l = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g))
        val e = 23.439 - 0.00000036 * d
        val ra = datan2(dcos(e) * dsin(l), dcos(l)) / 15.0
        val eqt = q / 15.0 - fixHour(ra)
        val decl = dasin(dsin(e) * dsin(l))
        return Pair(decl, eqt)
    }

    private fun computeMidDay(jd: Double, t: Double): Double {
        val (_, eqt) = sunPosition(jd + t)
        return fixHour(12.0 - eqt) / 24.0
    }

    private fun computeTime(jd: Double, lat: Double, angle: Double, t: Double, midday: Double, ccw: Boolean): Double {
        val (decl, _) = sunPosition(jd + t)
        val z = midday * 24.0
        val cosVal = ((-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat))).coerceIn(-1.0, 1.0)
        val v = dacos(cosVal) / 15.0
        return (z + if (ccw) -v else v) / 24.0
    }

    private fun computeAsr(jd: Double, lat: Double, shadowFactor: Double, t: Double, midday: Double): Double {
        val (decl, _) = sunPosition(jd + t)
        val angle = -darccot(shadowFactor + dtan(abs(lat - decl)))
        val cosVal = ((-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat))).coerceIn(-1.0, 1.0)
        val v = dacos(cosVal) / 15.0
        return (midday * 24.0 + v) / 24.0
    }

    private fun fixAngle(a: Double): Double {
        var res = a - 360.0 * floor(a / 360.0)
        if (res < 0) res += 360.0
        return res
    }

    private fun fixHour(h: Double): Double {
        var res = h - 24.0 * floor(h / 24.0)
        if (res < 0) res += 24.0
        return res
    }

    private fun dsin(d: Double) = sin(d * PI / 180.0)
    private fun dcos(d: Double) = cos(d * PI / 180.0)
    private fun dtan(d: Double) = tan(d * PI / 180.0)
    private fun dasin(x: Double) = asin(x.coerceIn(-1.0, 1.0)) * 180.0 / PI
    private fun dacos(x: Double) = acos(x.coerceIn(-1.0, 1.0)) * 180.0 / PI
    private fun datan2(y: Double, x: Double) = atan2(y, x) * 180.0 / PI
    private fun darccot(x: Double) = atan(1.0 / x) * 180.0 / PI
}
