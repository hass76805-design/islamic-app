package com.alzahabi.adhan.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.util.Log;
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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Clean Capacitor bridge plugin delegating all alarm scheduling exclusively to AlarmScheduler.kt.
 * Previews NEVER schedule a real AlarmManager alarm.
 */
@CapacitorPlugin(name = "NativeAdhanScheduler")
public class NativeAdhanSchedulerPlugin extends Plugin {

    private static final String TAG = "NativeAdhanPlugin";

    public static final String PREFS_NAME = AlarmScheduler.PREFS_NAME;
    public static final String LOCATION_PREFS_NAME = AlarmScheduler.LOCATION_PREFS_NAME;
    public static final String KEY_LOC_SAVED_ONCE = "location_saved_once";
    public static final String KEY_LOC_LAT = "location_lat";
    public static final String KEY_LOC_LON = "location_lon";
    public static final String KEY_LOC_CITY = "location_city";
    public static final String KEY_LOC_COUNTRY = "location_country";
    public static final String KEY_LOC_IS_GPS = "location_is_gps";
    public static final String KEY_ALERTS_JSON = AlarmScheduler.KEY_ALERTS_JSON;
    public static final String KEY_PRAYER_CONFIG_JSON = AlarmScheduler.KEY_PRAYER_CONFIG_JSON;
    public static final String KEY_SALAWAT_ENABLED = "salawat_enabled";
    public static final String KEY_SALAWAT_INTERVAL_MIN = "salawat_interval_min";
    public static final String KEY_SALAWAT_AUDIO_URL = "salawat_audio_url";
    public static final String KEY_SALAWAT_VOICE_ID = "salawat_voice_id";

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
        try {
            JSObject payload = new JSObject();
            payload.put("triggerFullScreenAdhan", true);
            payload.put("prayerName", safeStr(intent.getStringExtra("prayerName"), "الصلاة"));
            payload.put("voiceId", safeStr(intent.getStringExtra("voiceId"), ""));
            payload.put("audioUrl", safeStr(intent.getStringExtra("audioUrl"), ""));
            payload.put("type", safeStr(intent.getStringExtra("type"), "adhan"));
            payload.put("dateKey", safeStr(intent.getStringExtra("dateKey"), ""));
            payload.put("prayerKey", safeStr(intent.getStringExtra("prayerKey"), ""));
            payload.put("tag", safeStr(intent.getStringExtra("tag"), ""));

            intent.removeExtra("triggerFullScreenAdhan");
            pendingFullScreenPayload = payload;
            if (activeInstance != null) {
                activeInstance.notifyListeners("nativeFullScreenAdhan", payload, true);
            }
        } catch (Throwable t) {
            Log.e(TAG, "dispatchFullScreenTrigger failed", t);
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

    private static JSObject pendingOpenDuaPayload;

    public static void dispatchOpenPostPrayerDua(Intent intent) {
        try {
            JSObject payload = new JSObject();
            payload.put("openPostPrayerDua", true);
            payload.put("prayerName", safeStr(intent != null ? intent.getStringExtra("prayerName") : "", "الصلاة"));
            pendingOpenDuaPayload = payload;
            if (activeInstance != null) {
                activeInstance.notifyListeners("openPostPrayerDua", payload, true);
            }
        } catch (Throwable t) {
            Log.e(TAG, "dispatchOpenPostPrayerDua failed", t);
        }
    }

    @PluginMethod
    public void consumePendingPostPrayerDua(PluginCall call) {
        JSObject ret = pendingOpenDuaPayload;
        pendingOpenDuaPayload = null;
        if (ret == null) {
            ret = new JSObject();
            ret.put("openPostPrayerDua", false);
        }
        call.resolve(ret);
    }

    /**
     * Preview isolation: opens each alert type in the EXACT same Activity used by real alarms
     * (with isPreview=true and matching audio via AppAudioManager), without touching scheduled alarms.
     */
    @PluginMethod
    public void scheduleTestAdhan(PluginCall call) {
        try {
            String type = safeStr(call.getString("type", "adhan"), "adhan");
            String prayerName = safeStr(call.getString("prayerName", "العصر"), "العصر");
            String voiceId = safeStr(call.getString("voiceId", ""), "");
            String audioUrl = safeStr(call.getString("audioUrl", ""), "");
            boolean launchNativePreview = Boolean.TRUE.equals(call.getBoolean("launchNativePreview", false));
            if (launchNativePreview) {
                Context ctx = getContext();
                if (ctx != null) {
                    Class<?> targetActivity;
                    if ("pre-adhan".equals(type)) {
                        targetActivity = PreAdhanActivity.class;
                    } else if ("iqamah".equals(type)) {
                        targetActivity = IqamahActivity.class;
                    } else if ("post-adhan-dua".equals(type) || "dua".equals(type)) {
                        targetActivity = PostAdhanDuaActivity.class;
                    } else if ("qiyam".equals(type) || "eid".equals(type) || "iftar".equals(type) || "tawasih".equals(type)) {
                        targetActivity = IslamicEventActivity.class;
                    } else {
                        targetActivity = AzanActivity.class;
                    }

                    String normalizedType = "dua".equals(type) ? "post-adhan-dua" : type;
                    int usage = ("adhan".equals(normalizedType) || "iqamah".equals(normalizedType))
                        ? AudioAttributes.USAGE_ALARM
                        : AudioAttributes.USAGE_NOTIFICATION_EVENT;
                    AppAudioManager.getInstance().play(
                        ctx.getApplicationContext(),
                        normalizedType,
                        audioUrl,
                        voiceId,
                        1.0f,
                        usage,
                        AudioAttributes.CONTENT_TYPE_SPEECH,
                        null
                    );

                    Intent previewIntent = new Intent(ctx, targetActivity);
                    previewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    previewIntent.putExtra("type", normalizedType);
                    previewIntent.putExtra("prayerName", prayerName);
                    previewIntent.putExtra("voiceId", voiceId);
                    previewIntent.putExtra("audioUrl", audioUrl);
                    previewIntent.putExtra("isPreview", true);
                    ctx.startActivity(previewIntent);
                }
            }
            JSObject ret = new JSObject();
            ret.put("previewOnly", true);
            ret.put("scheduledAt", 0);
            call.resolve(ret);
        } catch (Throwable t) {
            Log.e(TAG, "scheduleTestAdhan preview failed", t);
            JSObject ret = new JSObject();
            ret.put("previewOnly", true);
            ret.put("scheduledAt", 0);
            call.resolve(ret);
        }
    }

    /**
     * Schedules a real AlarmManager exact alarm 60 seconds ahead through the full
     * AzanReceiver -> AzanService -> Activity pipeline so the user can close the app and lock the phone.
     */
    @PluginMethod
    public void scheduleRealTestInOneMinute(PluginCall call) {
        try {
            Context ctx = getContext();
            String type = safeStr(call.getString("type", "adhan"), "adhan");
            String prayerName = safeStr(call.getString("prayerName", "العصر"), "العصر");
            String audioUrl = safeStr(call.getString("audioUrl", ""), "");
            String voiceId = safeStr(call.getString("voiceId", ""), "");
            long scheduledAt = AlarmScheduler.scheduleRealOneMinuteAlarm(ctx, type, prayerName, audioUrl, voiceId);
            JSObject ret = new JSObject();
            ret.put("scheduledAt", scheduledAt);
            ret.put("type", type);
            ret.put("prayerName", prayerName);
            call.resolve(ret);
        } catch (Throwable t) {
            Log.e(TAG, "scheduleRealTestInOneMinute failed", t);
            JSObject ret = new JSObject();
            ret.put("scheduledAt", 0);
            call.resolve(ret);
        }
    }

    public static File getLocalDownloadedVoiceFile(Context ctx, String voiceId) {
        return AlarmScheduler.getLocalDownloadedVoiceFile(ctx, voiceId);
    }

    public static boolean isPhoneCallActive(Context ctx) {
        return AlarmScheduler.isPhoneCallActive(ctx);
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
            } catch (Throwable e) {
                Log.e(TAG, "downloadVoiceToLocal failed", e);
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
                NativeSettingsStore.savePrayerConfigJson(ctx, configJson);
                final Context appCtx = ctx.getApplicationContext();
                AlarmScheduler.runAsync(() -> AlarmScheduler.recalculateAndRescheduleAll(appCtx, true));
            }
        } catch (Throwable t) {
            Log.e(TAG, "savePrayerConfig failed", t);
        }
        JSObject ret = new JSObject();
        ret.put("saved", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void isCallActive(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("isCallActive", AlarmScheduler.isPhoneCallActive(getContext()));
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
        } catch (Throwable t) {
            Log.e(TAG, "getSavedLocationPrefs failed", t);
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

            ctx.getSharedPreferences(LOCATION_PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_LOC_SAVED_ONCE, savedOnce)
                .putLong(KEY_LOC_LAT, Double.doubleToRawLongBits(lat))
                .putLong(KEY_LOC_LON, Double.doubleToRawLongBits(lon))
                .putString(KEY_LOC_CITY, city != null ? city : "")
                .putString(KEY_LOC_COUNTRY, country != null ? country : "")
                .putBoolean(KEY_LOC_IS_GPS, isGps)
                .apply();
        } catch (Throwable t) {
            Log.e(TAG, "saveLocationPrefs failed", t);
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
            final Context appCtx = getContext().getApplicationContext();
            AlarmScheduler.runAsync(() -> AlarmScheduler.recalculateAndRescheduleAll(appCtx, false));
        } catch (Throwable t) {
            Log.e(TAG, "ensurePrayerService failed", t);
        }
        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleAllAlerts(PluginCall call) {
        try {
            String alertsJson = call.getString("alertsJson", "[]");
            Context ctx = getContext();
            if (ctx != null) {
                ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_ALERTS_JSON, alertsJson)
                    .putLong(AlarmScheduler.KEY_GENERATED_AT_MS, System.currentTimeMillis())
                    .apply();
                final Context appCtx = ctx.getApplicationContext();
                AlarmScheduler.runAsync(() -> AlarmScheduler.rescheduleAll(appCtx));
            }
        } catch (Throwable t) {
            Log.e(TAG, "scheduleAllAlerts failed", t);
        }
        JSObject ret = new JSObject();
        ret.put("scheduled", 1);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAllAlerts(PluginCall call) {
        try {
            Context ctx = getContext();
            if (ctx != null) {
                AlarmScheduler.cancelAll(ctx);
                ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .remove(KEY_ALERTS_JSON)
                    .apply();
            }
        } catch (Throwable t) {
            Log.e(TAG, "cancelAllAlerts failed", t);
        }
        call.resolve();
    }

    @PluginMethod
    public void dismissPrayerReminder(PluginCall call) {
        try {
            String dateKey = call.getString("dateKey", "");
            String prayerKey = call.getString("prayerKey", "");
            Context ctx = getContext();
            if (ctx != null) {
                AlarmScheduler.markPrayerDismissed(ctx, dateKey, prayerKey);
                stopServiceAndAudio(ctx);
                final Context appCtx = ctx.getApplicationContext();
                AlarmScheduler.runAsync(() -> AlarmScheduler.rescheduleAll(appCtx));
            }
        } catch (Throwable t) {
            Log.e(TAG, "dismissPrayerReminder failed", t);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopActiveAdhan(PluginCall call) {
        try {
            Context ctx = getContext();
            if (ctx != null) {
                stopServiceAndAudio(ctx);
            }
        } catch (Throwable t) {
            Log.e(TAG, "stopActiveAdhan failed", t);
        }
        call.resolve();
    }

    @PluginMethod
    public void setSalawatConfig(PluginCall call) {
        long nextAt = 0L;
        boolean scheduled = false;
        try {
            Context ctx = getContext();
            if (ctx != null) {
                boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
                int intervalMinutes = call.getInt("intervalMinutes", 10);
                String audioUrl = safeStr(call.getString("audioUrl", ""), "");
                String voiceId = safeStr(call.getString("voiceId", ""), "salawat-alafasy");
                NativeSettingsStore.saveSalawatConfig(ctx, enabled, intervalMinutes, voiceId, audioUrl);
                if (enabled) {
                    nextAt = SalawatScheduler.scheduleNext(ctx);
                    scheduled = nextAt > 0L;
                } else {
                    SalawatScheduler.cancel(ctx);
                    scheduled = false;
                }
            }
        } catch (Throwable t) {
            Log.e(TAG, "setSalawatConfig failed", t);
        }
        JSObject ret = new JSObject();
        ret.put("scheduled", scheduled);
        ret.put("nextAt", nextAt);
        call.resolve(ret);
    }

    @PluginMethod
    public void getUpcomingAlarms(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Context ctx = getContext();
            int limit = call.getInt("limit", 25);
            JSONArray arr = ctx != null ? AlarmScheduler.getUpcomingAlarmsJson(ctx, limit) : new JSONArray();
            ret.put("alarmsJson", arr.toString());
        } catch (Throwable t) {
            Log.e(TAG, "getUpcomingAlarms failed", t);
            ret.put("alarmsJson", "[]");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getAlarmEventLog(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Context ctx = getContext();
            JSONArray arr = ctx != null ? AlarmEventLog.getEventsJson(ctx) : new JSONArray();
            ret.put("eventsJson", arr.toString());
        } catch (Throwable t) {
            Log.e(TAG, "getAlarmEventLog failed", t);
            ret.put("eventsJson", "[]");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void clearAlarmEventLog(PluginCall call) {
        try {
            Context ctx = getContext();
            if (ctx != null) {
                AlarmEventLog.clear(ctx);
            }
        } catch (Throwable t) {
            Log.e(TAG, "clearAlarmEventLog failed", t);
        }
        call.resolve();
    }

    @PluginMethod
    public void getOemBatteryGuide(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Context ctx = getContext();
            JSONObject obj = ctx != null ? OemBatteryGuide.toJson(ctx) : new JSONObject();
            ret.put("guideJson", obj.toString());
        } catch (Throwable t) {
            Log.e(TAG, "getOemBatteryGuide failed", t);
            ret.put("guideJson", "{}");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openOemBatterySettings(PluginCall call) {
        boolean opened = false;
        try {
            Context ctx = getContext();
            if (ctx != null) {
                opened = OemBatteryGuide.openVendorSettings(ctx);
            }
        } catch (Throwable t) {
            Log.e(TAG, "openOemBatterySettings failed", t);
        }
        JSObject ret = new JSObject();
        ret.put("opened", opened);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleSequenceTestInOneMinute(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Context ctx = getContext();
            JSONObject res = ctx != null ? AlarmScheduler.scheduleFullSequenceTestInOneMinute(ctx) : new JSONObject();
            ret.put("resultJson", res.toString());
            ret.put("scheduled", res.optBoolean("scheduled", false));
        } catch (Throwable t) {
            Log.e(TAG, "scheduleSequenceTestInOneMinute failed", t);
            ret.put("resultJson", "{}");
            ret.put("scheduled", false);
        }
        call.resolve(ret);
    }

    private static void stopServiceAndAudio(Context ctx) {
        try {
            AppAudioManager.getInstance().stopAndRelease();
        } catch (Throwable t) {
            Log.e(TAG, "stopAndRelease failed", t);
        }
        try {
            Intent stopIntent = new Intent(ctx, AzanService.class);
            stopIntent.setAction(AzanService.ACTION_STOP);
            ctx.stopService(stopIntent);
        } catch (Throwable t) {
            Log.e(TAG, "stopService failed", t);
        }
        try {
            String pkg = ctx.getPackageName();
            ctx.sendBroadcast(new Intent(AzanActivity.ACTION_CLOSE).setPackage(pkg));
            ctx.sendBroadcast(new Intent(PreAdhanActivity.ACTION_CLOSE).setPackage(pkg));
            ctx.sendBroadcast(new Intent(IqamahActivity.ACTION_CLOSE).setPackage(pkg));
            ctx.sendBroadcast(new Intent(PostAdhanDuaActivity.ACTION_CLOSE).setPackage(pkg));
            ctx.sendBroadcast(new Intent(IslamicEventActivity.ACTION_CLOSE).setPackage(pkg));
        } catch (Throwable t) {
            Log.e(TAG, "broadcast close failed", t);
        }
    }

    private static String safeStr(String value, String fallback) {
        return value != null ? value : fallback;
    }
}
