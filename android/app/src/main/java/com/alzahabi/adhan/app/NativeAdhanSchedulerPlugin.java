package com.alzahabi.adhan.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.AlarmManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "NativeAdhanScheduler")
public class NativeAdhanSchedulerPlugin extends Plugin {

    public static final String PREFS_NAME = "alzahabi_native_alerts_prefs";
    public static final String KEY_ALERTS_JSON = "alerts_json";
    public static final String KEY_DISMISSED_JSON = "dismissed_prayers_json";
    public static final String KEY_SCHEDULED_IDS = "scheduled_request_codes";

    @PluginMethod
    public void scheduleAllAlerts(PluginCall call) {
        String alertsJson = call.getString("alertsJson", "[]");
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_ALERTS_JSON, alertsJson).apply();

        int scheduled = scheduleAlertsFromStorage(ctx);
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

        Intent stopIntent = new Intent(ctx, AdhanForegroundService.class);
        stopIntent.setAction(AdhanForegroundService.ACTION_STOP);
        ctx.startService(stopIntent);
        call.resolve();
    }

    @PluginMethod
    public void stopActiveAdhan(PluginCall call) {
        Context ctx = getContext();
        Intent stopIntent = new Intent(ctx, AdhanForegroundService.class);
        stopIntent.setAction(AdhanForegroundService.ACTION_STOP);
        ctx.startService(stopIntent);
        call.resolve();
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

    public static int stableRequestCode(String tag) {
        if (tag == null) return 1001;
        return (tag.hashCode() & 0x7fffffff);
    }

    public static void cancelExistingAlarms(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        try {
            JSONArray prevIds = new JSONArray(prefs.getString(KEY_SCHEDULED_IDS, "[]"));
            for (int i = 0; i < prevIds.length(); i++) {
                int reqCode = prevIds.optInt(i, -1);
                if (reqCode <= 0) continue;
                Intent intent = new Intent(ctx, AdhanAlarmReceiver.class);
                int flags = PendingIntent.FLAG_NO_CREATE |
                    (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
                PendingIntent pi = PendingIntent.getBroadcast(ctx, reqCode, intent, flags);
                if (pi != null) {
                    am.cancel(pi);
                    pi.cancel();
                }
            }
        } catch (Exception ignored) {
        }
        prefs.edit().putString(KEY_SCHEDULED_IDS, "[]").apply();
    }

    public static int scheduleAlertsFromStorage(Context ctx) {
        cancelExistingAlarms(ctx);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawAlerts = prefs.getString(KEY_ALERTS_JSON, "[]");
        String rawDismissed = prefs.getString(KEY_DISMISSED_JSON, "{}");

        int scheduledCount = 0;
        JSONArray scheduledIds = new JSONArray();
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
                String dateKey = item.optString("dateKey", "");
                String prayerKey = item.optString("prayerKey", "");
                if ("prayconfirm".equals(type) && !dateKey.isEmpty() && !prayerKey.isEmpty()) {
                    if (dismissed.has(dateKey + "-" + prayerKey)) {
                        continue;
                    }
                }

                String tag = item.optString("tag", "alert-" + ts);
                int reqCode = stableRequestCode(tag);

                Intent intent = new Intent(ctx, AdhanAlarmReceiver.class);
                intent.setAction(AdhanAlarmReceiver.ACTION_TRIGGER_ADHAN);
                intent.putExtra("tag", tag);
                intent.putExtra("title", item.optString("title", "الإسلامي الذهبي"));
                intent.putExtra("body", item.optString("body", "الإسلامي الذهبي"));
                intent.putExtra("audioUrl", item.optString("audioUrl", ""));
                intent.putExtra("type", type);
                intent.putExtra("prayerName", item.optString("prayerName", "الصلاة"));
                intent.putExtra("voiceId", item.optString("voiceId", ""));
                intent.putExtra("dateKey", dateKey);
                intent.putExtra("prayerKey", prayerKey);
                intent.putExtra("volume", (float) item.optDouble("volume", 1.0));

                int flags = PendingIntent.FLAG_UPDATE_CURRENT |
                    (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
                PendingIntent pi = PendingIntent.getBroadcast(ctx, reqCode, intent, flags);

                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                        AlarmManagerCompat.setAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, ts, pi);
                    } else {
                        AlarmManagerCompat.setExactAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, ts, pi);
                    }
                    scheduledIds.put(reqCode);
                    scheduledCount++;
                } catch (SecurityException se) {
                    AlarmManagerCompat.setAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, ts, pi);
                    scheduledIds.put(reqCode);
                    scheduledCount++;
                }
            }
        } catch (Exception ignored) {
        }

        prefs.edit().putString(KEY_SCHEDULED_IDS, scheduledIds.toString()).apply();
        return scheduledCount;
    }
}
