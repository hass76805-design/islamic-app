package com.alzahabi.adhan.app;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-Java astronomical prayer time calculator so Android BootReceiver,
 * Time/Timezone receivers, and reschedule workers can recalculate fresh prayer
 * times natively offline using saved device coordinates.
 */
public final class PrayerTimeNativeCalculator {

    private PrayerTimeNativeCalculator() {}

    private static int defaultIqamahForPrayer(String pKey, int fallbackMin) {
        if ("fajr".equals(pKey)) return 20;
        if ("dhuhr".equals(pKey)) return 15;
        if ("asr".equals(pKey)) return 15;
        if ("maghrib".equals(pKey)) return 10;
        if ("isha".equals(pKey)) return 15;
        return fallbackMin > 0 ? fallbackMin : 15;
    }

    private static String capitalizePrayer(String pKey) {
        if ("fajr".equals(pKey)) return "Fajr";
        if ("dhuhr".equals(pKey)) return "Dhuhr";
        if ("asr".equals(pKey)) return "Asr";
        if ("maghrib".equals(pKey)) return "Maghrib";
        if ("isha".equals(pKey)) return "Isha";
        return pKey;
    }

    public static String generateNativeAlertsJson(String configJson) {
        try {
            JSONObject cfg = (configJson != null && !configJson.trim().isEmpty())
                ? new JSONObject(configJson)
                : new JSONObject();

            boolean adhanEnabled = cfg.optBoolean("adhanEnabled", true);
            if (!adhanEnabled) {
                return "[]";
            }

            if (!cfg.has("latitude") || !cfg.has("longitude")) {
                return "[]";
            }
            double lat = cfg.optDouble("latitude", Double.NaN);
            double lon = cfg.optDouble("longitude", Double.NaN);
            if (Double.isNaN(lat) || Double.isNaN(lon) || (Math.abs(lat) < 0.001 && Math.abs(lon) < 0.001)) {
                return "[]";
            }

            String method = cfg.optString("calculationMethod", "UmmAlQura");
            String madhab = cfg.optString("madhab", "Shafi");
            boolean dstEnabled = cfg.optBoolean("dstEnabled", false);
            boolean preAdhanEnabled = cfg.optBoolean("preAdhanEnabled", true);
            int preAdhanMin = Math.max(0, cfg.optInt("preAdhanMinutes", 10));
            boolean iqamahEnabled = cfg.optBoolean("iqamahEnabled", true);
            int iqamahMin = Math.max(1, cfg.optInt("iqamahMinutes", 15));
            JSONObject iqamahByPrayer = cfg.optJSONObject("iqamahMinutesByPrayer");
            boolean postDuaEnabled = cfg.optBoolean("postAdhanDuaEnabled", true);
            int postDuaDelaySec = Math.max(5, cfg.optInt("postAdhanDuaDelaySeconds", 135));
            boolean qiyamEnabled = cfg.optBoolean("qiyamEnabled", true);
            String qiyamMode = cfg.optString("qiyamTimeMode", "10pm");
            double adhanVol = cfg.optDouble("adhanVolume", 1.0);
            double iqamahVol = cfg.optDouble("iqamahVolume", 1.0);

            JSONObject offsets = cfg.optJSONObject("prayerOffsets");
            JSONObject enabledPrayers = cfg.optJSONObject("enabledPrayers");
            JSONObject perPrayerAdhan = cfg.optJSONObject("perPrayerAdhan");
            JSONObject perPrayerIqamah = cfg.optJSONObject("perPrayerIqamah");
            String preferredAdhan = cfg.optString("preferredAdhan", "muezzin-makkah");
            String preferredIqamah = cfg.optString("preferredIqamah", "iqamah-makkah");
            String preferredPreAdhan = cfg.optString("preferredPreAdhanSound", "pre-sheikh-alafasy");
            String preferredPostDua = cfg.optString("preferredPostAdhanDua", "dua-makkah");
            String preferredQiyam = cfg.optString("preferredQiyamSound", "qiyam-muzzammil-alafasy");

            JSONArray out = new JSONArray();
            long nowMs = System.currentTimeMillis();
            Calendar baseCal = Calendar.getInstance();
            SimpleDateFormat keyFmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);

            String[] prayerKeys = {"fajr", "dhuhr", "asr", "maghrib", "isha"};
            String[] prayerNamesAr = {"الفجر", "الظهر", "العصر", "المغرب", "العشاء"};

            for (int dayOffset = 0; dayOffset < 30; dayOffset++) {
                Calendar dayCal = (Calendar) baseCal.clone();
                dayCal.add(Calendar.DAY_OF_MONTH, dayOffset);
                String dayKey = keyFmt.format(dayCal.getTime());

                long[] timesMs = computeDayPrayersMs(dayCal, lat, lon, method, madhab, dstEnabled, offsets);
                // timesMs: [0]=fajr, [1]=dhuhr, [2]=asr, [3]=maghrib, [4]=isha

                for (int p = 0; p < prayerKeys.length; p++) {
                    String pKey = prayerKeys[p];
                    String pNameAr = prayerNamesAr[p];
                    boolean pEnabled = enabledPrayers == null || enabledPrayers.optBoolean(pKey, true);
                    if (!pEnabled) continue;

                    long ts = timesMs[p];
                    if (ts <= 0L) continue;

                    String voiceId = perPrayerAdhan != null
                        ? perPrayerAdhan.optString(pKey, preferredAdhan)
                        : preferredAdhan;
                    String iqamahVoiceId = perPrayerIqamah != null
                        ? perPrayerIqamah.optString(pKey, preferredIqamah)
                        : preferredIqamah;

                    String capKey = capitalizePrayer(pKey);
                    int pIqamahMin = iqamahByPrayer != null && iqamahByPrayer.has(pKey)
                        ? Math.max(1, iqamahByPrayer.optInt(pKey, defaultIqamahForPrayer(pKey, iqamahMin)))
                        : defaultIqamahForPrayer(pKey, iqamahMin);

                    if (ts > nowMs + 1500L) {
                        JSONObject a = new JSONObject();
                        a.put("tag", "adhan-" + dayKey + "-" + capKey);
                        a.put("title", "حان الآن وقت صلاة " + pNameAr);
                        a.put("body", "الإسلامي الذهبي — حان وقت الأذان");
                        a.put("prayerName", pNameAr);
                        a.put("voiceId", voiceId);
                        a.put("timestamp", ts);
                        a.put("audioUrl", "/adhan-sounds/makkah.mp3");
                        a.put("type", "adhan");
                        a.put("dateKey", dayKey);
                        a.put("prayerKey", pKey);
                        a.put("dayOffset", dayOffset);
                        a.put("volume", adhanVol);
                        out.put(a);
                    }

                    if (preAdhanEnabled && preAdhanMin >= 1) {
                        long preTs = ts - (preAdhanMin * 60_000L);
                        if (preTs > nowMs + 1500L) {
                            JSONObject pre = new JSONObject();
                            pre.put("tag", "pre-" + dayKey + "-" + capKey);
                            pre.put("title", "اقتربت صلاة " + pNameAr);
                            pre.put("body", "متبقي " + preAdhanMin + " دقيقة على صلاة " + pNameAr);
                            pre.put("prayerName", pNameAr);
                            pre.put("voiceId", preferredPreAdhan);
                            pre.put("timestamp", preTs);
                            pre.put("audioUrl", "/audio/pre-adhan/alafasy-nisa-103.mp3");
                            pre.put("type", "pre-adhan");
                            pre.put("dateKey", dayKey);
                            pre.put("prayerKey", pKey);
                            pre.put("dayOffset", dayOffset);
                            out.put(pre);
                        }
                    }

                    if (postDuaEnabled) {
                        long duaTs = ts + (postDuaDelaySec * 1000L);
                        if (duaTs > nowMs + 1500L) {
                            JSONObject dua = new JSONObject();
                            dua.put("tag", "dua-" + dayKey + "-" + capKey);
                            dua.put("title", "دعاء بعد أذان " + pNameAr + " — الشيخ الشعراوي");
                            dua.put("body", "اللهم رب هذه الدعوة التامة والصلاة القائمة — اضغط لعرض جميع الأدعية بعد الصلاة");
                            dua.put("prayerName", pNameAr);
                            dua.put("voiceId", preferredPostDua);
                            dua.put("timestamp", duaTs);
                            dua.put("audioUrl", "/audio/post-adhan-dua.mp3");
                            dua.put("type", "post-adhan-dua");
                            dua.put("dateKey", dayKey);
                            dua.put("prayerKey", pKey);
                            dua.put("dayOffset", dayOffset);
                            out.put(dua);
                        }
                    }

                    if (iqamahEnabled && pIqamahMin >= 1) {
                        long iqTs = ts + (pIqamahMin * 60_000L);
                        if (iqTs > nowMs + 1500L) {
                            JSONObject iq = new JSONObject();
                            iq.put("tag", "iqamah-" + dayKey + "-" + capKey);
                            iq.put("title", "إقامة صلاة " + pNameAr + " — بعد " + pIqamahMin + " دقيقة");
                            iq.put("body", "حان وقت إقامة صلاة " + pNameAr);
                            iq.put("prayerName", pNameAr);
                            iq.put("voiceId", iqamahVoiceId);
                            iq.put("timestamp", iqTs);
                            iq.put("audioUrl", "/audio/iqamah-makkah.mp3");
                            iq.put("type", "iqamah");
                            iq.put("dateKey", dayKey);
                            iq.put("prayerKey", pKey);
                            iq.put("dayOffset", dayOffset);
                            iq.put("volume", iqamahVol);
                            out.put(iq);
                        }
                    }
                }

                if (qiyamEnabled) {
                    long qiyamTs;
                    String qiyamBody;
                    if ("before_fajr".equals(qiyamMode)) {
                        qiyamTs = timesMs[0] - (30L * 60_000L);
                        qiyamBody = "تنبيه قيام الليل قبل أذان الفجر بـ 30 دقيقة";
                    } else if ("2am".equals(qiyamMode)) {
                        Calendar qCal = (Calendar) dayCal.clone();
                        qCal.set(Calendar.HOUR_OF_DAY, 2);
                        qCal.set(Calendar.MINUTE, 0);
                        qCal.set(Calendar.SECOND, 0);
                        qCal.set(Calendar.MILLISECOND, 0);
                        qiyamTs = qCal.getTimeInMillis();
                        qiyamBody = "الساعة 2:00 ليلاً — وقت قيام الليل";
                    } else {
                        Calendar qCal = (Calendar) dayCal.clone();
                        qCal.set(Calendar.HOUR_OF_DAY, 22);
                        qCal.set(Calendar.MINUTE, 0);
                        qCal.set(Calendar.SECOND, 0);
                        qCal.set(Calendar.MILLISECOND, 0);
                        qiyamTs = qCal.getTimeInMillis();
                        qiyamBody = "الساعة ١٠:٠٠ مساءً — وقت قيام الليل";
                    }
                    if (qiyamTs > nowMs + 1500L) {
                        JSONObject qiyam = new JSONObject();
                        qiyam.put("tag", "qiyam-" + dayKey);
                        qiyam.put("title", "قيام الليل — وقت السحر المبارك");
                        qiyam.put("body", qiyamBody);
                        qiyam.put("prayerName", "قيام الليل");
                        qiyam.put("voiceId", preferredQiyam);
                        qiyam.put("timestamp", qiyamTs);
                        qiyam.put("audioUrl", "/audio/qiyam-alafasy-muzzammil.mp3");
                        qiyam.put("type", "qiyam");
                        qiyam.put("dayOffset", dayOffset);
                        qiyam.put("volume", adhanVol);
                        out.put(qiyam);
                    }
                }
            }
            return out.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    private static long[] computeDayPrayersMs(
        Calendar cal,
        double lat,
        double lon,
        String method,
        String madhab,
        boolean dstEnabled,
        JSONObject offsets
    ) {
        int year = cal.get(Calendar.YEAR);
        int month = cal.get(Calendar.MONTH) + 1;
        int day = cal.get(Calendar.DAY_OF_MONTH);

        TimeZone tz = TimeZone.getDefault();
        double tzHours = tz.getOffset(cal.getTimeInMillis()) / 3600000.0;

        double jd = julianDate(year, month, day) - lon / (15.0 * 24.0);
        double d = jd - 2451545.0;
        double g = fixAngle(357.529 + 0.98560028 * d);
        double q = fixAngle(280.459 + 0.98564736 * d);
        double L = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
        double e = 23.439 - 0.00000036 * d;
        double ra = darctan2(dcos(e) * dsin(L), dcos(L)) / 15.0;
        double eqTime = q / 15.0 - fixHour(ra);
        double decl = darcsin(dsin(e) * dsin(L));

        double fajrAngle = 18.5;
        double ishaAngle = 17.5;
        boolean ummAlQura = false;
        if ("Egyptian".equals(method)) {
            fajrAngle = 19.5;
            ishaAngle = 17.5;
        } else if ("MuslimWorldLeague".equals(method)) {
            fajrAngle = 18.0;
            ishaAngle = 17.0;
        } else if ("NorthAmerica".equals(method)) {
            fajrAngle = 15.0;
            ishaAngle = 15.0;
        } else if ("Karachi".equals(method)) {
            fajrAngle = 18.0;
            ishaAngle = 18.0;
        } else if ("Dubai".equals(method) || "Kuwait".equals(method)) {
            fajrAngle = 18.2;
            ishaAngle = 18.2;
        } else {
            fajrAngle = 18.5;
            ummAlQura = "UmmAlQura".equals(method) || "Qatar".equals(method);
        }

        double midDay = fixHour(12.0 - eqTime);
        double dhuhrHours = midDay + tzHours - (lon / 15.0);
        double fajrHours = dhuhrHours - sunAngleTime(fajrAngle, lat, decl);
        double maghribHours = dhuhrHours + sunAngleTime(0.833, lat, decl);
        double ishaHours = ummAlQura
            ? (maghribHours + 1.5)
            : (dhuhrHours + sunAngleTime(ishaAngle, lat, decl));

        double asrFactor = "Hanafi".equals(madhab) ? 2.0 : 1.0;
        double asrAngle = -darccot(asrFactor + dtan(Math.abs(lat - decl)));
        double asrHours = dhuhrHours + sunAngleTime(asrAngle, lat, decl);

        int dstMin = dstEnabled ? 60 : 0;
        int oFajr = (offsets != null ? offsets.optInt("fajr", 0) : 0) + dstMin;
        int oDhuhr = (offsets != null ? offsets.optInt("dhuhr", 0) : 0) + dstMin;
        int oAsr = (offsets != null ? offsets.optInt("asr", 0) : 0) + dstMin;
        int oMaghrib = (offsets != null ? offsets.optInt("maghrib", 0) : 0) + dstMin;
        int oIsha = (offsets != null ? offsets.optInt("isha", 0) : 0) + dstMin;

        return new long[] {
            hoursToTodayMs(cal, fajrHours, oFajr),
            hoursToTodayMs(cal, dhuhrHours, oDhuhr),
            hoursToTodayMs(cal, asrHours, oAsr),
            hoursToTodayMs(cal, maghribHours, oMaghrib),
            hoursToTodayMs(cal, ishaHours, oIsha)
        };
    }

    private static long hoursToTodayMs(Calendar dayCal, double hours, int extraMinutes) {
        if (Double.isNaN(hours) || Double.isInfinite(hours)) return 0L;
        int totalMinutes = (int) Math.round(hours * 60.0) + extraMinutes;
        Calendar c = (Calendar) dayCal.clone();
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        c.add(Calendar.MINUTE, totalMinutes);
        return c.getTimeInMillis();
    }

    private static double julianDate(int year, int month, int day) {
        if (month <= 2) {
            year -= 1;
            month += 12;
        }
        int A = year / 100;
        int B = 2 - A + A / 4;
        return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
    }

    private static double sunAngleTime(double angle, double lat, double decl) {
        double term = (-dsin(angle) - dsin(lat) * dsin(decl)) / (dcos(lat) * dcos(decl));
        if (term < -1.0) term = -1.0;
        if (term > 1.0) term = 1.0;
        return darccos(term) / 15.0;
    }

    private static double fixAngle(double a) {
        a = a - 360.0 * Math.floor(a / 360.0);
        return a < 0 ? a + 360.0 : a;
    }

    private static double fixHour(double a) {
        a = a - 24.0 * Math.floor(a / 24.0);
        return a < 0 ? a + 24.0 : a;
    }

    private static double dsin(double d) { return Math.sin(Math.toRadians(d)); }
    private static double dcos(double d) { return Math.cos(Math.toRadians(d)); }
    private static double dtan(double d) { return Math.tan(Math.toRadians(d)); }
    private static double darcsin(double x) { return Math.toDegrees(Math.asin(x)); }
    private static double darccos(double x) { return Math.toDegrees(Math.acos(x)); }
    private static double darccot(double x) { return Math.toDegrees(Math.atan(1.0 / x)); }
    private static double darctan2(double y, double x) { return Math.toDegrees(Math.atan2(y, x)); }
}
