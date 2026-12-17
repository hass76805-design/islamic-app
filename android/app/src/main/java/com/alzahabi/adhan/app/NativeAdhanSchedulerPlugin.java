package com.alzahabi.adhan.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.telephony.TelephonyManager;
import androidx.core.app.AlarmManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "NativeAdhanScheduler")
public class NativeAdhanSchedulerPlugin extends Plugin {

    public static final String PREFS_NAME = "alzahabi_native_alerts_prefs";
    public static final String LOCATION_PREFS_NAME = "alzahabi_location_prefs";
    public static final String KEY_LOC_SAVED_ONCE = "location_saved_once";
    public static final String KEY_LOC_LAT = "location_lat";
    public static final String KEY_LOC_LON = "location_lon";
    public static final String KEY_LOC_CITY = "location_city";
    public static final String KEY_LOC_COUNTRY = "location_country";
    public static final String KEY_LOC_IS_GPS = "location_is_gps";
    public static final String KEY_ALERTS_JSON = "alerts_json";
    public static final String KEY_PRAYER_CONFIG_JSON = "prayer_config_json";
    public static final String KEY_DISMISSED_JSON = "dismissed_prayers_json";
    public static final String KEY_SCHEDULED_IDS = "scheduled_request_codes";
    public static final String KEY_SALAWAT_ENABLED = "salawat_enabled";
    public static final String KEY_SALAWAT_INTERVAL_MIN = "salawat_interval_min";
    public static final String KEY_SALAWAT_ANCHOR_MS = "salawat_anchor_ms";
    public static final String KEY_SALAWAT_AUDIO_URL = "salawat_audio_url";
    public static final String KEY_SALAWAT_VOICE_ID = "salawat_voice_id";
    private static final String DEFAULT_SALAWAT_AUDIO_URL = "/audio/salawat-alafasy.mp3";
    private static final String DEFAULT_SALAWAT_VOICE_ID = "salawat-alafasy";
    private static final int REQ_CODE_SALAWAT_ALARM = 771010;
    private static final ExecutorService DOWNLOAD_EXECUTOR = Executors.newSingleThreadExecutor();

    private static NativeAdhanSchedulerPlugin activeInstance;
    private static JSObject pendingFullScreenPayload;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    public static void dispatchFullScreenTrigger(Bridge bridge, Intent intent) {
        if (intent == null || !intent.getBooleanExtra("triggerFullScreenAdhan", false)) {
            return;
        }
        JSObject payload = new JSObject();
        payload.put("triggerFullScreenAdhan", true);
        payload.put("prayerName", intent.getStringExtra("prayerName") != null ? intent.getStringExtra("prayerName") : "الصلاة");
        payload.put("voiceId", intent.getStringExtra("voiceId") != null ? intent.getStringExtra("voiceId") : "");
        payload.put("audioUrl", intent.getStringExtra("audioUrl") != null ? intent.getStringExtra("audioUrl") : "");
        payload.put("type", intent.getStringExtra("type") != null ? intent.getStringExtra("type") : "adhan");
        payload.put("dateKey", intent.getStringExtra("dateKey") != null ? intent.getStringExtra("dateKey") : "");
        payload.put("prayerKey", intent.getStringExtra("prayerKey") != null ? intent.getStringExtra("prayerKey") : "");
        payload.put("tag", intent.getStringExtra("tag") != null ? intent.getStringExtra("tag") : "");

        intent.removeExtra("triggerFullScreenAdhan");
        pendingFullScreenPayload = payload;
        if (activeInstance != null) {
            activeInstance.notifyListeners("nativeFullScreenAdhan", payload, true);
        }
    }

    @PluginMethod
    public void consumePendingFullScreenAdhan(PluginCall call) {
        JSObject ret = pendingFullScreenPayload;
        pendingFullScreenPayload = null;
        if (ret == null) {
            ret = new JSObject();
            ret.put("triggerFullScreenAdhan", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleTestAdhan(PluginCall call) {
        Context ctx = getContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            call.reject("AlarmManager unavailable");
            return;
        }

        int delaySeconds = call.getInt("delaySeconds", 30);
        if (delaySeconds < 2) delaySeconds = 2;
        long ts = System.currentTimeMillis() + (delaySeconds * 1000L);

        String prayerName = call.getString("prayerName", "اختبار الأذان");
        String voiceId = call.getString("voiceId", "");
        String alertType = call.getString("type", "test-adhan");
        if (alertType == null || alertType.isEmpty()) alertType = "test-adhan";
        String audioUrl = call.getString("audioUrl", "/adhan-sounds/makkah.mp3");
        File localVoiceFile = getLocalDownloadedVoiceFile(ctx, voiceId);
        if (localVoiceFile != null && localVoiceFile.exists() && localVoiceFile.length() > 4096) {
            audioUrl = localVoiceFile.getAbsolutePath();
        } else if (audioUrl == null || audioUrl.isEmpty() || audioUrl.startsWith("http")) {
            if ("iqamah".equals(alertType)) audioUrl = "/audio/iqamah-makkah.mp3";
            else if ("qiyam".equals(alertType)) audioUrl = "/audio/qiyam-alafasy-muzzammil.mp3";
            else if ("pre-adhan".equals(alertType)) audioUrl = "/audio/pre-adhan/alafasy-general.mp3";
            else audioUrl = "/adhan-sounds/makkah.mp3";
        }
        double volumeVal = call.getDouble("volume", 1.0);
        String tag = "test-adhan-30s";
        int reqCode = 99000 + ("iqamah".equals(alertType) ? 300 : "pre-adhan".equals(alertType) ? 200 : 100);

        Intent intent = new Intent(ctx, AdhanAlarmReceiver.class);
        intent.setAction(AdhanAlarmReceiver.ACTION_TRIGGER_ADHAN);
        intent.setData(Uri.parse("alzahabi://alarm/" + reqCode));
        intent.putExtra("tag", tag);
        intent.putExtra("title", "🕌 تجربة التنبيه بملء الشاشة");
        intent.putExtra("body", "اختبار فوري — " + prayerName);
        intent.putExtra("audioUrl", audioUrl);
        intent.putExtra("type", alertType);
        intent.putExtra("prayerName", prayerName);
        intent.putExtra("voiceId", voiceId);
        intent.putExtra("volume", (float) volumeVal);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT |
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, reqCode, intent, flags);

        scheduleAlarmIntent(am, ctx, ts, reqCode, pi, alertType);

        JSObject ret = new JSObject();
        ret.put("scheduledAt", ts);
        call.resolve(ret);
    }

    public static File getLocalDownloadedVoiceFile(Context ctx, String voiceId) {
        if (ctx == null || voiceId == null || voiceId.isEmpty()) return null;
        String safeId = voiceId.replaceAll("[^a-zA-Z0-9_-]", "");
        if (safeId.isEmpty()) return null;
        File dir = new File(ctx.getFilesDir(), "adhan_downloads");
        return new File(dir, safeId + ".mp3");
    }

    @PluginMethod
    public void downloadVoiceToLocal(PluginCall call) {
        String voiceId = call.getString("voiceId", "");
        String urlStr = call.getString("url", "");
        if (voiceId == null || voiceId.isEmpty() || urlStr == null || !urlStr.startsWith("http")) {
            call.reject("Invalid voiceId or url");
            return;
        }
        Context ctx = getContext().getApplicationContext();
        DOWNLOAD_EXECUTOR.execute(() -> {
            File target = getLocalDownloadedVoiceFile(ctx, voiceId);
            if (target == null) {
                call.reject("Invalid voice target path");
                return;
            }
            File parent = target.getParentFile();
            if (parent != null && !parent.exists()) {
                parent.mkdirs();
            }
            File temp = new File(target.getAbsolutePath() + ".part");
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setRequestProperty("User-Agent", "AlZahabiAdhan/1.0");
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    call.reject("HTTP error: " + code);
                    return;
                }
                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(temp)) {
                    byte[] buf = new byte[8192];
                    int len;
                    while ((len = in.read(buf)) != -1) {
                        out.write(buf, 0, len);
                    }
                    out.flush();
                }
                if (temp.length() < 4096) {
                    temp.delete();
                    call.reject("Downloaded audio file is too small");
                    return;
                }
                if (target.exists()) target.delete();
                if (!temp.renameTo(target)) {
                    call.reject("Failed to save local voice file");
                    return;
                }
                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("path", target.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                if (temp.exists()) temp.delete();
                call.reject("Download failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void deleteLocalVoice(PluginCall call) {
        String voiceId = call.getString("voiceId", "");
        Context ctx = getContext();
        File target = getLocalDownloadedVoiceFile(ctx, voiceId);
        boolean deleted = target != null && target.exists() && target.delete();
        JSObject ret = new JSObject();
        ret.put("deleted", deleted);
        call.resolve(ret);
    }

    @PluginMethod
    public void savePrayerConfig(PluginCall call) {
        try {
            String configJson = call.getString("configJson", "{}");
            Context ctx = getContext();
            if (ctx != null) {
                SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit().putString(KEY_PRAYER_CONFIG_JSON, configJson).apply();
                PrayerService.startSafely(ctx);
            }
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("saved", true);
        call.resolve(ret);
    }

    public static boolean isPhoneCallActive(Context ctx) {
        if (ctx == null) return false;
        try {
            AudioManager audioManager = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (audioManager != null) {
                int mode = audioManager.getMode();
                if (mode == AudioManager.MODE_IN_CALL
                    || mode == AudioManager.MODE_IN_COMMUNICATION
                    || mode == AudioManager.MODE_RINGTONE) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        try {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_PHONE_STATE)
                == PackageManager.PERMISSION_GRANTED) {
                TelephonyManager tm = (TelephonyManager) ctx.getSystemService(Context.TELEPHONY_SERVICE);
                if (tm != null) {
                    int callState = tm.getCallState();
                    if (callState == TelephonyManager.CALL_STATE_OFFHOOK
                        || callState == TelephonyManager.CALL_STATE_RINGING) {
                        return true;
                    }
                }
            }
        } catch (SecurityException ignored) {
        } catch (Exception ignored) {
        }
        return false;
    }

    @PluginMethod
    public void isCallActive(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("isCallActive", isPhoneCallActive(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void getSavedLocationPrefs(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Context ctx = getContext();
            SharedPreferences locPrefs = ctx.getSharedPreferences(LOCATION_PREFS_NAME, Context.MODE_PRIVATE);
            boolean savedOnce = locPrefs.getBoolean(KEY_LOC_SAVED_ONCE, false);
            double lat = Double.longBitsToDouble(locPrefs.getLong(KEY_LOC_LAT, Double.doubleToRawLongBits(0.0)));
            double lon = Double.longBitsToDouble(locPrefs.getLong(KEY_LOC_LON, Double.doubleToRawLongBits(0.0)));
            boolean validCoords = !Double.isNaN(lat) && !Double.isNaN(lon)
                && !(Math.abs(lat) < 0.001 && Math.abs(lon) < 0.001);
            if (savedOnce && validCoords) {
                ret.put("savedOnce", true);
                ret.put("latitude", lat);
                ret.put("longitude", lon);
                ret.put("city", locPrefs.getString(KEY_LOC_CITY, ""));
                ret.put("country", locPrefs.getString(KEY_LOC_COUNTRY, ""));
                ret.put("isGps", locPrefs.getBoolean(KEY_LOC_IS_GPS, false));
            } else {
                ret.put("savedOnce", false);
            }
        } catch (Exception ignored) {
            ret.put("savedOnce", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void saveLocationPrefs(PluginCall call) {
        try {
            Context ctx = getContext();
            double lat = call.getDouble("latitude", 0.0);
            double lon = call.getDouble("longitude", 0.0);
            String city = call.getString("city", "");
            String country = call.getString("country", "");
            boolean isGps = Boolean.TRUE.equals(call.getBoolean("isGps", false));
            boolean validCoords = !Double.isNaN(lat) && !Double.isNaN(lon)
                && !(Math.abs(lat) < 0.001 && Math.abs(lon) < 0.001);
            boolean savedOnce = Boolean.TRUE.equals(call.getBoolean("savedOnce", true)) && validCoords;

            SharedPreferences locPrefs = ctx.getSharedPreferences(LOCATION_PREFS_NAME, Context.MODE_PRIVATE);
            locPrefs.edit()
                .putBoolean(KEY_LOC_SAVED_ONCE, savedOnce)
                .putLong(KEY_LOC_LAT, Double.doubleToRawLongBits(lat))
                .putLong(KEY_LOC_LON, Double.doubleToRawLongBits(lon))
                .putString(KEY_LOC_CITY, city != null ? city : "")
                .putString(KEY_LOC_COUNTRY, country != null ? country : "")
                .putBoolean(KEY_LOC_IS_GPS, isGps)
                .apply();
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("saved", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void isNativeAudioPlaying(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("isPlaying", AppAudioManager.getInstance().isPlaying());
        call.resolve(ret);
    }

    @PluginMethod
    public void ensurePrayerService(PluginCall call) {
        try {
            PrayerService.startSafely(getContext());
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleAllAlerts(PluginCall call) {
        String alertsJson = call.getString("alertsJson", "[]");
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_ALERTS_JSON, alertsJson).apply();

        int scheduled = scheduleAlertsFromStorage(ctx);
        PrayerService.startSafely(ctx);
        JSObject ret = new JSObject();
        ret.put("scheduled", scheduled);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAllAlerts(PluginCall call) {
        Context ctx = getContext();
        cancelExistingAlarms(ctx);
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_ALERTS_JSON)
            .apply();
        call.resolve();
    }

    @PluginMethod
    public void dismissPrayerReminder(PluginCall call) {
        String dateKey = call.getString("dateKey", "");
        String prayerKey = call.getString("prayerKey", "");
        Context ctx = getContext();
        markPrayerDismissed(ctx, dateKey, prayerKey);
        scheduleAlertsFromStorage(ctx);

        AppAudioManager.getInstance().stopAndRelease();
        ctx.stopService(new Intent(ctx, AdhanForegroundService.class));
        call.resolve();
    }

    @PluginMethod
    public void stopActiveAdhan(PluginCall call) {
        Context ctx = getContext();
        AppAudioManager.getInstance().stopAndRelease();
        ctx.stopService(new Intent(ctx, AdhanForegroundService.class));
        call.resolve();
    }

    @PluginMethod
    public void setSalawatConfig(PluginCall call) {
        Context ctx = getContext();
        boolean enabled = call.getBoolean("enabled", false);
        int intervalMinutes = call.getInt("intervalMinutes", 10);
        if (intervalMinutes < 1) intervalMinutes = 10;
        String audioUrl = call.getString("audioUrl", DEFAULT_SALAWAT_AUDIO_URL);
        if (audioUrl == null || audioUrl.isEmpty() || audioUrl.contains("salawat-short")) {
            audioUrl = DEFAULT_SALAWAT_AUDIO_URL;
        }
        String voiceId = call.getString("voiceId", DEFAULT_SALAWAT_VOICE_ID);
        if (voiceId == null || voiceId.isEmpty() || "salawat-short".equals(voiceId)) {
            voiceId = DEFAULT_SALAWAT_VOICE_ID;
        }

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit()
            .putBoolean(KEY_SALAWAT_ENABLED, enabled)
            .putInt(KEY_SALAWAT_INTERVAL_MIN, intervalMinutes)
            .putString(KEY_SALAWAT_AUDIO_URL, audioUrl)
            .putString(KEY_SALAWAT_VOICE_ID, voiceId);
        if (enabled && prefs.getLong(KEY_SALAWAT_ANCHOR_MS, 0L) <= 0L) {
            editor.putLong(KEY_SALAWAT_ANCHOR_MS, System.currentTimeMillis());
        } else if (!enabled) {
            editor.remove(KEY_SALAWAT_ANCHOR_MS);
        }
        editor.apply();

        long nextAt = 0L;
        if (enabled) {
            nextAt = scheduleNextSalawatAlarm(ctx);
        } else {
            cancelSalawatAlarm(ctx);
        }
        JSObject ret = new JSObject();
        ret.put("scheduled", enabled && nextAt > 0L);
        ret.put("nextAt", nextAt);
        call.resolve(ret);
    }

    public static void cancelSalawatAlarm(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(ctx, AdhanAlarmReceiver.class);
        intent.setAction(AdhanAlarmReceiver.ACTION_TRIGGER_ADHAN);
        int flags = PendingIntent.FLAG_NO_CREATE |
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, REQ_CODE_SALAWAT_ALARM, intent, flags);
        if (pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    public static long scheduleNextSalawatAlarm(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_SALAWAT_ENABLED, false)) {
            cancelSalawatAlarm(ctx);
            return 0L;
        }
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0L;

        int intervalMin = prefs.getInt(KEY_SALAWAT_INTERVAL_MIN, 10);
        if (intervalMin < 1) intervalMin = 10;
        long intervalMs = intervalMin * 60_000L;
        long now = System.currentTimeMillis();
        long anchor = prefs.getLong(KEY_SALAWAT_ANCHOR_MS, 0L);
        if (anchor <= 0L) {
            anchor = now;
            prefs.edit().putLong(KEY_SALAWAT_ANCHOR_MS, anchor).apply();
        }
        long elapsed = Math.max(0L, now - anchor);
        long slotIndex = (elapsed / intervalMs) + 1L;
        long nextTriggerAt = anchor + slotIndex * intervalMs;
        if (nextTriggerAt <= now + 3000L) {
            nextTriggerAt += intervalMs;
        }

        String audioUrl = prefs.getString(KEY_SALAWAT_AUDIO_URL, DEFAULT_SALAWAT_AUDIO_URL);
        if (audioUrl == null || audioUrl.isEmpty() || audioUrl.contains("salawat-short")) {
            audioUrl = DEFAULT_SALAWAT_AUDIO_URL;
        }
        String voiceId = prefs.getString(KEY_SALAWAT_VOICE_ID, DEFAULT_SALAWAT_VOICE_ID);
        if (voiceId == null || voiceId.isEmpty() || "salawat-short".equals(voiceId)) {
            voiceId = DEFAULT_SALAWAT_VOICE_ID;
        }

        Intent intent = new Intent(ctx, AdhanAlarmReceiver.class);
        intent.setAction(AdhanAlarmReceiver.ACTION_TRIGGER_ADHAN);
        intent.putExtra("tag", "salawat-recurring");
        intent.putExtra("type", "salawat");
        intent.putExtra("audioUrl", audioUrl);
        intent.putExtra("prayerName", "صلي على النبي");
        intent.putExtra("voiceId", voiceId);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT |
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, REQ_CODE_SALAWAT_ALARM, intent, flags);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                AlarmManagerCompat.setAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, nextTriggerAt, pi);
            } else {
                AlarmManagerCompat.setExactAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, nextTriggerAt, pi);
            }
        } catch (Exception se) {
            try {
                AlarmManagerCompat.setAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, nextTriggerAt, pi);
            } catch (Exception ignored) {
            }
        }
        return nextTriggerAt;
    }

    public static void markPrayerDismissed(Context ctx, String dateKey, String prayerKey) {
        if (dateKey == null || prayerKey == null || dateKey.isEmpty() || prayerKey.isEmpty()) {
            return;
        }
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONObject dismissed = new JSONObject(prefs.getString(KEY_DISMISSED_JSON, "{}"));
            dismissed.put(dateKey + "-" + prayerKey, System.currentTimeMillis());
            prefs.edit().putString(KEY_DISMISSED_JSON, dismissed.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public static int prayerIndex(String prayerKey) {
        if ("fajr".equals(prayerKey)) return 0;
        if ("dhuhr".equals(prayerKey)) return 1;
        if ("asr".equals(prayerKey)) return 2;
        if ("maghrib".equals(prayerKey)) return 3;
        if ("isha".equals(prayerKey)) return 4;
        return -1;
    }

    /**
     * Strictly distinct requestCodes per alert category (zero collisions & never overlapped):
     * - Adhan (first upcoming occurrence):    100 + p  (100..104)
     * - Pre-Adhan (first upcoming occurrence):200 + p  (200..204)
     * - Iqamah (first upcoming occurrence):   300 + p  (300..304)
     * - Qiyam (first upcoming occurrence):    400
     * - Future days (slotOffset >= 1):        slotOffset * 1000 + (100/200/300/400) + p
     * - Auxiliary reminders:                  50000 + positive hash
     */
    public static int computeDistinctRequestCode(String type, String prayerKey, int slotOffset, String tag) {
        int pIdx = prayerIndex(prayerKey);
        int clampedSlot = Math.max(0, Math.min(30, slotOffset));
        if ("adhan".equals(type) && pIdx >= 0) {
            return clampedSlot * 1000 + 100 + pIdx;
        }
        if ("pre-adhan".equals(type) && pIdx >= 0) {
            return clampedSlot * 1000 + 200 + pIdx;
        }
        if ("iqamah".equals(type) && pIdx >= 0) {
            return clampedSlot * 1000 + 300 + pIdx;
        }
        if ("qiyam".equals(type)) {
            return clampedSlot * 1000 + 400;
        }
        if ("post-adhan-dua".equals(type) && pIdx >= 0) {
            return clampedSlot * 1000 + 500 + pIdx;
        }
        if (tag == null) return 50001;
        return 50000 + (tag.hashCode() & 0x0fffffff);
    }

    public static int stableRequestCode(String tag) {
        if (tag == null) return 50001;
        return 50000 + (tag.hashCode() & 0x0fffffff);
    }

    public static void scheduleAlarmIntent(
        AlarmManager am,
        Context ctx,
        long ts,
        int reqCode,
        PendingIntent broadcastPi,
        String type
    ) {
        if (am == null || ctx == null || broadcastPi == null) return;
        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
        try {
            if (canExact) {
                AlarmManagerCompat.setExactAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, ts, broadcastPi);
            } else {
                AlarmManagerCompat.setAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, ts, broadcastPi);
            }
        } catch (Exception se) {
            try {
                AlarmManagerCompat.setAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, ts, broadcastPi);
            } catch (Exception ignored) {
            }
        }
    }

    public static int recalculateAndScheduleNative(Context ctx) {
        return recalculateAndScheduleNative(ctx, false);
    }

    public static int recalculateAndScheduleNative(Context ctx, boolean forceRecalculate) {
        if (ctx == null) return 0;
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String existingAlerts = prefs.getString(KEY_ALERTS_JSON, "");
            String configJson = prefs.getString(KEY_PRAYER_CONFIG_JSON, "");

            boolean hasFutureAlerts = false;
            if (!forceRecalculate && existingAlerts != null && !existingAlerts.isEmpty()) {
                long now = System.currentTimeMillis();
                JSONArray arr = new JSONArray(existingAlerts);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject item = arr.optJSONObject(i);
                    if (item != null && item.optLong("timestamp", 0L) > now + 1500L) {
                        hasFutureAlerts = true;
                        break;
                    }
                }
            }

            if (forceRecalculate || !hasFutureAlerts) {
                if (configJson != null && !configJson.trim().isEmpty()) {
                    String freshJson = PrayerTimeNativeCalculator.generateNativeAlertsJson(configJson);
                    if (freshJson != null && !freshJson.equals("[]")) {
                        prefs.edit().putString(KEY_ALERTS_JSON, freshJson).apply();
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return scheduleAlertsFromStorage(ctx);
    }

    private static void cancelSingleAlarmByReqCode(Context ctx, AlarmManager am, int reqCode) {
        if (ctx == null || am == null || reqCode <= 0) return;
        int flags = PendingIntent.FLAG_NO_CREATE |
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        Intent intentWithData = new Intent(ctx, AdhanAlarmReceiver.class);
        intentWithData.setAction(AdhanAlarmReceiver.ACTION_TRIGGER_ADHAN);
        intentWithData.setData(Uri.parse("alzahabi://alarm/" + reqCode));
        PendingIntent piData = PendingIntent.getBroadcast(ctx, reqCode, intentWithData, flags);
        if (piData != null) {
            am.cancel(piData);
            piData.cancel();
        }

        // Clean up any legacy PendingIntent without Uri data too
        Intent legacyIntent = new Intent(ctx, AdhanAlarmReceiver.class);
        legacyIntent.setAction(AdhanAlarmReceiver.ACTION_TRIGGER_ADHAN);
        PendingIntent piLegacy = PendingIntent.getBroadcast(ctx, reqCode, legacyIntent, flags);
        if (piLegacy != null) {
            am.cancel(piLegacy);
            piLegacy.cancel();
        }
    }

    /**
     * Cancels ONLY the alarms belonging to a specific alert category (e.g. "pre-adhan" 200+p,
     * "iqamah" 300+p, "adhan" 100+p, "qiyam" 400) without touching sibling alert categories.
     */
    public static void cancelCategoryAlarms(Context ctx, String type) {
        if (ctx == null || type == null) return;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        int base = "adhan".equals(type) ? 100
            : "pre-adhan".equals(type) ? 200
            : "iqamah".equals(type) ? 300
            : "qiyam".equals(type) ? 400
            : "post-adhan-dua".equals(type) ? 500 : -1;
        if (base < 0) return;
        int count = "qiyam".equals(type) ? 1 : 5;
        for (int daySlot = 0; daySlot < 31; daySlot++) {
            for (int p = 0; p < count; p++) {
                cancelSingleAlarmByReqCode(ctx, am, daySlot * 1000 + base + p);
            }
        }
    }

    public static void cancelExistingAlarms(Context ctx) {
        if (ctx == null) return;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        try {
            JSONArray prevIds = new JSONArray(prefs.getString(KEY_SCHEDULED_IDS, "[]"));
            for (int i = 0; i < prevIds.length(); i++) {
                int reqCode = prevIds.optInt(i, -1);
                if (reqCode > 0) {
                    cancelSingleAlarmByReqCode(ctx, am, reqCode);
                }
            }
        } catch (Exception ignored) {
        }
        cancelCategoryAlarms(ctx, "adhan");
        cancelCategoryAlarms(ctx, "pre-adhan");
        cancelCategoryAlarms(ctx, "iqamah");
        cancelCategoryAlarms(ctx, "qiyam");
        cancelCategoryAlarms(ctx, "post-adhan-dua");
        prefs.edit().putString(KEY_SCHEDULED_IDS, "[]").apply();
    }

    public static int scheduleAlertsFromStorage(Context ctx) {
        if (ctx == null) return 0;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawAlerts = prefs.getString(KEY_ALERTS_JSON, "[]");
        String rawDismissed = prefs.getString(KEY_DISMISSED_JSON, "{}");

        // Cancel all previous native alarms cleanly before rescheduling to eliminate duplicates
        cancelExistingAlarms(ctx);

        int scheduledCount = 0;
        JSONArray scheduledIds = new JSONArray();
        Map<String, Integer> typePrayerOccurrenceCounter = new HashMap<>();
        long now = System.currentTimeMillis();

        try {
            JSONArray arr = new JSONArray(rawAlerts);
            JSONObject dismissed = new JSONObject(rawDismissed);

            for (int i = 0; i < arr.length() && scheduledCount < 180; i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;

                long ts = item.optLong("timestamp", 0L);
                if (ts <= now + 1500L) continue;

                String type = item.optString("type", "adhan");
                if ("salawat".equals(type)) {
                    continue;
                }
                String dateKey = item.optString("dateKey", "");
                String prayerKey = item.optString("prayerKey", "");
                if ("prayconfirm".equals(type) && !dateKey.isEmpty() && !prayerKey.isEmpty()) {
                    if (dismissed.has(dateKey + "-" + prayerKey)) {
                        continue;
                    }
                }

                String voiceId = item.optString("voiceId", "");
                String audioUrl = item.optString("audioUrl", "");
                File localVoiceFile = getLocalDownloadedVoiceFile(ctx, voiceId);
                if (localVoiceFile != null && localVoiceFile.exists() && localVoiceFile.length() > 4096) {
                    audioUrl = localVoiceFile.getAbsolutePath();
                } else if (audioUrl == null || audioUrl.isEmpty() || audioUrl.startsWith("http")) {
                    if ("iqamah".equals(type)) {
                        audioUrl = "/audio/iqamah-makkah.mp3";
                    } else if ("qiyam".equals(type)) {
                        audioUrl = "/audio/qiyam-alafasy-muzzammil.mp3";
                    } else if ("pre-adhan".equals(type)) {
                        audioUrl = "/audio/pre-adhan/alafasy-general.mp3";
                    } else if ("post-adhan-dua".equals(type)) {
                        audioUrl = "/audio/post-adhan-dua.mp3";
                    } else if ("adhan".equals(type)) {
                        audioUrl = "/adhan-sounds/makkah.mp3";
                    }
                }

                String occKey = type + ":" + prayerKey;
                int occIdx = typePrayerOccurrenceCounter.containsKey(occKey)
                    ? typePrayerOccurrenceCounter.get(occKey)
                    : 0;
                typePrayerOccurrenceCounter.put(occKey, occIdx + 1);

                String tag = item.optString("tag", "alert-" + ts);
                int reqCode = computeDistinctRequestCode(type, prayerKey, occIdx, tag);

                Intent intent = new Intent(ctx, AdhanAlarmReceiver.class);
                intent.setAction(AdhanAlarmReceiver.ACTION_TRIGGER_ADHAN);
                intent.setData(Uri.parse("alzahabi://alarm/" + reqCode));
                intent.putExtra("tag", tag);
                intent.putExtra("title", item.optString("title", "الإسلامي الذهبي"));
                intent.putExtra("body", item.optString("body", "الإسلامي الذهبي"));
                intent.putExtra("audioUrl", audioUrl);
                intent.putExtra("type", type);
                intent.putExtra("prayerName", item.optString("prayerName", "الصلاة"));
                intent.putExtra("voiceId", voiceId);
                intent.putExtra("dateKey", dateKey);
                intent.putExtra("prayerKey", prayerKey);
                intent.putExtra("volume", (float) item.optDouble("volume", 1.0));

                int flags = PendingIntent.FLAG_UPDATE_CURRENT |
                    (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
                PendingIntent pi = PendingIntent.getBroadcast(ctx, reqCode, intent, flags);

                scheduleAlarmIntent(am, ctx, ts, reqCode, pi, type);
                scheduledIds.put(reqCode);
                scheduledCount++;
            }
        } catch (Exception ignored) {
        }

        prefs.edit().putString(KEY_SCHEDULED_IDS, scheduledIds.toString()).apply();
        scheduleNextSalawatAlarm(ctx);
        AdhanRescheduleWorker.ensurePeriodicWatchdog(ctx);
        return scheduledCount;
    }
}
