package com.islami;

import android.app.AlarmManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // تسجيل بلاجن إعدادات أندرويد الحقيقية في كاباسيتور
        registerPlugin(IslamiSettingsPlugin.class);
        super.onCreate(savedInstanceState);
    }

    // =========================================================================
    // 1. فتح إعدادات تجاهل تحسين البطارية (ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
    // =========================================================================
    public static void openBatterySettings(Context context) {
        if (context == null) return;
        String pkg = context.getPackageName();
        if (pkg == null || pkg.isEmpty()) {
            pkg = "com.islami";
        }

        // المحاولة الأولى: فتح قائمة تجاهل تحسين البطارية المباشرة
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                intent.setData(Uri.parse("package:" + pkg));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                return;
            }
        } catch (Exception ignored) {
        }

        // المحاولة الثانية: طلب تجاهل تحسين البطارية للتطبيق مباشرة
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + pkg));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                return;
            }
        } catch (Exception ignored) {
        }

        // المحاولة الثالثة: فتح صفحة إعدادات التطبيق العامة
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + pkg));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    // =========================================================================
    // 2. فتح إعدادات المنبه الدقيق (ACTION_REQUEST_SCHEDULE_EXACT_ALARM)
    // =========================================================================
    public static void openExactAlarmSettings(Context context) {
        if (context == null) return;
        String pkg = context.getPackageName();
        if (pkg == null || pkg.isEmpty()) {
            pkg = "com.islami";
        }

        // المحاولة الأولى: صفحة المنبه الدقيق الخاصة بالتطبيق (Android 12+)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + pkg));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                return;
            }
        } catch (Exception ignored) {
        }

        // المحاولة الثانية: صفحة إعدادات التطبيق العامة كبديل آمن
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + pkg));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    // =========================================================================
    // 3. فتح إعدادات الظهور فوق التطبيقات (ACTION_MANAGE_OVERLAY_PERMISSION)
    // =========================================================================
    public static void openOverlaySettings(Context context) {
        if (context == null) return;
        String pkg = context.getPackageName();
        if (pkg == null || pkg.isEmpty()) {
            pkg = "com.islami";
        }

        // المحاولة الأولى: صفحة الظهور فوق التطبيقات الخاصة بالتطبيق
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION);
                intent.setData(Uri.parse("package:" + pkg));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                return;
            }
        } catch (Exception ignored) {
        }

        // المحاولة الثانية: صفحة إعدادات التطبيق العامة كبديل آمن
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + pkg));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    // دوال مساعدة للاستدعاء من كائن الـ Activity
    public void openBatterySettings() {
        openBatterySettings(this);
    }

    public void openExactAlarmSettings() {
        openExactAlarmSettings(this);
    }

    public void openOverlaySettings() {
        openOverlaySettings(this);
    }

    // =========================================================================
    // بلاجن كاباسيتور (Capacitor Plugin) للربط المباشر مع الواجهة و permissions.ts
    // =========================================================================
    @CapacitorPlugin(name = "IslamiSettings")
    public static class IslamiSettingsPlugin extends Plugin {

        @PluginMethod
        public void openBatterySettings(PluginCall call) {
            Context ctx = getContext();
            MainActivity.openBatterySettings(ctx);
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        }

        @PluginMethod
        public void openExactAlarmSettings(PluginCall call) {
            Context ctx = getContext();
            MainActivity.openExactAlarmSettings(ctx);
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        }

        @PluginMethod
        public void openOverlaySettings(PluginCall call) {
            Context ctx = getContext();
            MainActivity.openOverlaySettings(ctx);
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        }

        @PluginMethod
        public void checkPermissionsStatus(PluginCall call) {
            Context ctx = getContext();
            String pkg = ctx.getPackageName();
            if (pkg == null || pkg.isEmpty()) {
                pkg = "com.islami";
            }

            boolean batteryGranted = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                batteryGranted = pm != null && pm.isIgnoringBatteryOptimizations(pkg);
            }

            boolean exactAlarmGranted = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
                exactAlarmGranted = am != null && am.canScheduleExactAlarms();
            }

            boolean overlayGranted = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                overlayGranted = Settings.canDrawOverlays(ctx);
            }

            boolean notifGranted = NotificationManagerCompat.from(ctx).areNotificationsEnabled();

            JSObject ret = new JSObject();
            ret.put("battery", batteryGranted ? "granted" : "prompt");
            ret.put("exactAlarm", exactAlarmGranted ? "granted" : "prompt");
            ret.put("overlay", overlayGranted ? "granted" : "prompt");
            ret.put("notifications", notifGranted ? "granted" : "prompt");
            call.resolve(ret);
        }
    }
}
