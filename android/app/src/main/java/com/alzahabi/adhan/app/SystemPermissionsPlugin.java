package com.alzahabi.adhan.app;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "SystemPermissions",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "phoneState", strings = { Manifest.permission.READ_PHONE_STATE })
    }
)
public class SystemPermissionsPlugin extends Plugin {

    private static final String PREFS_PERM = "alzahabi_perm_state_prefs";
    private static final String KEY_ASKED_NOTIF = "asked_notifications";
    private static final String KEY_ASKED_LOC = "asked_fine_location";
    private static final String KEY_ASKED_PHONE = "asked_phone_state";
    private static final String LEGACY_KEY_WIZARD_DONE = "first_run_wizard_done_v2";
    private static final String LEGACY_KEY_PERMISSIONS_DONE = "permissions_done";

    @Override
    public void load() {
        super.load();
        clearLegacyPermissionDoneFlags();
    }

    private void clearLegacyPermissionDoneFlags() {
        try {
            Context ctx = getContext();
            ctx.getSharedPreferences(PREFS_PERM, Context.MODE_PRIVATE).edit().remove(LEGACY_KEY_WIZARD_DONE).remove(LEGACY_KEY_PERMISSIONS_DONE).apply();
            ctx.getSharedPreferences("alzahabi_app_prefs", Context.MODE_PRIVATE).edit().remove(LEGACY_KEY_PERMISSIONS_DONE).remove("isFirstRun").apply();
        } catch (Exception ignored) {}
    }

    @PluginMethod
    public void clearLegacyFlagsAndCheck(PluginCall call) {
        clearLegacyPermissionDoneFlags();
        call.resolve(buildSnapshot());
    }

    @PluginMethod
    public void getFirstRunWizardCompleted(PluginCall call) {
        clearLegacyPermissionDoneFlags();
        JSObject snap = buildSnapshot();
        boolean allFourGranted =
            "granted".equals(snap.getString("notifications", ""))
                && "granted".equals(snap.getString("exactAlarm", ""))
                && "granted".equals(snap.getString("fullScreenIntent", ""))
                && "granted".equals(snap.getString("battery", ""));
        JSObject ret = new JSObject();
        ret.put("completed", allFourGranted);
        call.resolve(ret);
    }

    @PluginMethod
    public void setFirstRunWizardCompleted(PluginCall call) {
        clearLegacyPermissionDoneFlags();
        try {
            final Context appCtx = getContext().getApplicationContext();
            AlarmScheduler.runAsync(() -> AlarmScheduler.recalculateAndRescheduleAll(appCtx, false));
        } catch (Exception ignored) {}
        JSObject snap = buildSnapshot();
        boolean allFourGranted =
            "granted".equals(snap.getString("notifications", ""))
                && "granted".equals(snap.getString("exactAlarm", ""))
                && "granted".equals(snap.getString("fullScreenIntent", ""))
                && "granted".equals(snap.getString("battery", ""));
        JSObject ret = new JSObject();
        ret.put("completed", allFourGranted);
        call.resolve(ret);
    }

    private boolean wasAskedBefore(Context ctx, String key) {
        return ctx.getSharedPreferences(PREFS_PERM, Context.MODE_PRIVATE).getBoolean(key, false);
    }
    private void markAsked(Context ctx, String key) {
        ctx.getSharedPreferences(PREFS_PERM, Context.MODE_PRIVATE).edit().putBoolean(key, true).apply();
    }
    private String resolveRuntimePermStatus(Context ctx, String permission, String askedKey, boolean granted) {
        if (granted) return "granted";
        if (!wasAskedBefore(ctx, askedKey)) return "prompt";
        Activity act = getActivity();
        if (act != null && !ActivityCompat.shouldShowRequestPermissionRationale(act, permission)) return "denied";
        return "denied";
    }
    private boolean isIntentSupported(Context ctx, Intent intent) {
        try { return intent != null && intent.resolveActivity(ctx.getPackageManager()) != null; } catch (Exception ignored) { return false; }
    }

    private JSObject buildSnapshot() {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();

        // 1. Notifications
        boolean notifGranted = false;
        String notifStatus = "prompt";
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                boolean postPerm = ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
                boolean sysEnabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
                notifGranted = postPerm && sysEnabled;
                notifStatus = notifGranted ? "granted" : resolveRuntimePermStatus(ctx, Manifest.permission.POST_NOTIFICATIONS, KEY_ASKED_NOTIF, false);
            } else {
                notifGranted = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
                notifStatus = notifGranted ? "granted" : "denied";
            }
        } catch (Exception ignored) { notifGranted = false; notifStatus = "denied"; }

        // 2. Location
        boolean fineLocationGranted = false;
        boolean coarseLocationGranted = false;
        String locStatus = "prompt";
        try {
            fineLocationGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            coarseLocationGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            boolean anyLocationGranted = fineLocationGranted || coarseLocationGranted;
            locStatus = anyLocationGranted ? "granted" : resolveRuntimePermStatus(ctx, Manifest.permission.ACCESS_FINE_LOCATION, KEY_ASKED_LOC, false);
        } catch (Exception ignored) { locStatus = "denied"; }

        // 3. Exact Alarm
        boolean exactAlarmGranted = false;
        boolean exactAlarmSettingsSupported = true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
                exactAlarmGranted = am != null && am.canScheduleExactAlarms();
                Intent exactIntent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + pkg));
                exactAlarmSettingsSupported = isIntentSupported(ctx, exactIntent);
            } else {
                exactAlarmGranted = true;
            }
        } catch (Exception ignored) { exactAlarmGranted = false; exactAlarmSettingsSupported = false; }

        // 4. Background Activity
        boolean backgroundRestricted = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
                if (am != null) backgroundRestricted = am.isBackgroundRestricted();
            }
        } catch (Exception ignored) { backgroundRestricted = true; }
        boolean backgroundActivityGranted = !backgroundRestricted;

        // 5. Battery
        boolean batteryGranted = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                batteryGranted = pm != null && pm.isIgnoringBatteryOptimizations(pkg);
            } else {
                batteryGranted = true;
            }
        } catch (Exception ignored) { batteryGranted = false; }

        // 6. Boot
        boolean bootPermGranted = true;
        boolean bootReceiverEnabled = true;
        try {
            bootPermGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECEIVE_BOOT_COMPLETED) == PackageManager.PERMISSION_GRANTED;
            ComponentName receiver = new ComponentName(ctx, BootReceiver.class);
            int componentState = ctx.getPackageManager().getComponentEnabledSetting(receiver);
            bootReceiverEnabled = componentState != PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
        } catch (Exception ignored) { bootReceiverEnabled = false; }
        boolean bootCompletedGranted = bootPermGranted && bootReceiverEnabled && !backgroundRestricted;

        // 7. Overlay
        boolean overlayGranted = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) overlayGranted = Settings.canDrawOverlays(ctx);
            else overlayGranted = true;
        } catch (Exception ignored) { overlayGranted = false; }

        // 8. DND
        boolean dndGranted = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                dndGranted = nm != null && nm.isNotificationPolicyAccessGranted();
            } else dndGranted = true;
        } catch (Exception ignored) { dndGranted = false; }

        // 9. Full-Screen Intent
        boolean canUseFullScreenIntent = false;
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                canUseFullScreenIntent = nm == null || nm.canUseFullScreenIntent();
            } else canUseFullScreenIntent = true;
        } catch (Exception ignored) { canUseFullScreenIntent = false; }

        // 10. Phone State (prevent Adhan interrupting active calls)
        boolean phoneStateGranted = false;
        String phoneStatus = "prompt";
        try {
            phoneStateGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED;
            phoneStatus = phoneStateGranted ? "granted" : resolveRuntimePermStatus(ctx, Manifest.permission.READ_PHONE_STATE, KEY_ASKED_PHONE, false);
        } catch (Exception ignored) { phoneStateGranted = false; phoneStatus = "denied"; }

        JSObject ret = new JSObject();
        ret.put("notifications", notifStatus);
        ret.put("location", locStatus);
        ret.put("fineLocation", locStatus);
        ret.put("coarseLocation", coarseLocationGranted ? "granted" : "prompt");
        ret.put("exactAlarm", exactAlarmGranted ? "granted" : "denied");
        ret.put("backgroundActivity", backgroundActivityGranted ? "granted" : "denied");
        ret.put("battery", batteryGranted ? "granted" : "denied");
        ret.put("bootCompleted", bootCompletedGranted ? "granted" : "denied");
        ret.put("overlay", overlayGranted ? "granted" : "denied");
        ret.put("doNotDisturb", dndGranted ? "granted" : "denied");
        ret.put("fullScreenIntent", canUseFullScreenIntent ? "granted" : "denied");
        ret.put("phoneState", phoneStatus);
        ret.put("phoneStateGranted", phoneStateGranted);
        ret.put("canScheduleExactAlarms", exactAlarmGranted);
        ret.put("exactAlarmSupported", exactAlarmSettingsSupported);
        ret.put("isIgnoringBatteryOptimizations", batteryGranted);
        ret.put("isBackgroundRestricted", backgroundRestricted);
        ret.put("isBootReceiverEnabled", bootReceiverEnabled);
        ret.put("fineLocationGranted", fineLocationGranted);
        // Persist the 4 core permission states in SharedPreferences
        try {
            ctx.getSharedPreferences(PREFS_PERM, Context.MODE_PRIVATE)
                .edit()
                .putString("perm_notifications", notifStatus)
                .putString("perm_exactAlarm", exactAlarmGranted ? "granted" : "denied")
                .putString("perm_fullScreenIntent", canUseFullScreenIntent ? "granted" : "denied")
                .putString("perm_battery", batteryGranted ? "granted" : "denied")
                .apply();
        } catch (Exception ignored) {}

        ret.put("canDrawOverlays", overlayGranted);
        ret.put("canUseFullScreenIntent", canUseFullScreenIntent);
        return ret;
    }

    private void launchSettingsIntentSafe(PluginCall call, Intent primaryIntent, Intent fallbackIntent) {
        Context ctx = getContext();
        if (primaryIntent != null && isIntentSupported(ctx, primaryIntent)) {
            try { startActivityForResult(call, primaryIntent, "onSystemSettingsResult"); return; } catch (Exception ignored) {}
        }
        if (fallbackIntent != null && isIntentSupported(ctx, fallbackIntent)) {
            try { startActivityForResult(call, fallbackIntent, "onSystemSettingsResult"); return; } catch (Exception ignored) {}
        }
        openAppSettings(call);
    }

    @PluginMethod public void checkSpecialPermissions(PluginCall call) { call.resolve(buildSnapshot()); }

    @PluginMethod public void requestOverlayPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) { call.resolve(buildSnapshot()); return; }
        String pkg = getContext().getPackageName();
        Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + pkg));
        Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        launchSettingsIntentSafe(call, intent, fallback);
    }

    @PluginMethod public void requestBatteryOptimization(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) { call.resolve(buildSnapshot()); return; }
        String pkg = getContext().getPackageName();
        Intent directIntent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + pkg));
        Intent appDetailsIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        launchSettingsIntentSafe(call, directIntent, appDetailsIntent);
    }

    @PluginMethod public void requestExactAlarmPermission(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) { call.resolve(buildSnapshot()); return; }
        Intent exactIntent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + pkg));
        Intent appDetailsIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        if (!isIntentSupported(ctx, exactIntent)) { launchSettingsIntentSafe(call, appDetailsIntent, null); return; }
        launchSettingsIntentSafe(call, exactIntent, appDetailsIntent);
    }

    @PluginMethod public void requestFullScreenIntentPermission(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        if (Build.VERSION.SDK_INT < 34) { call.resolve(buildSnapshot()); return; }
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.canUseFullScreenIntent()) { call.resolve(buildSnapshot()); return; }
            Intent intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + pkg));
            Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
            launchSettingsIntentSafe(call, intent, fallback);
        } catch (Exception e) { call.resolve(buildSnapshot()); }
    }

    @PluginMethod public void requestPhoneStatePermission(PluginCall call) {
        Context ctx = getContext();
        boolean granted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED;
        if (granted) { call.resolve(buildSnapshot()); return; }
        Activity act = getActivity();
        if (wasAskedBefore(ctx, KEY_ASKED_PHONE) && act != null && !ActivityCompat.shouldShowRequestPermissionRationale(act, Manifest.permission.READ_PHONE_STATE)) {
            openPhoneSettings(call);
            return;
        }
        markAsked(ctx, KEY_ASKED_PHONE);
        requestPermissionForAlias("phoneState", call, "onPhoneStatePermissionResult");
    }

    @PermissionCallback private void onPhoneStatePermissionResult(PluginCall call) { if (call != null) call.resolve(buildSnapshot()); }

    @PluginMethod public void openPhoneSettings(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        Intent appDetailsIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        launchSettingsIntentSafe(call, appDetailsIntent, null);
    }

    @PluginMethod public void openBackgroundSettings(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        try { AlarmScheduler.runAsync(() -> AlarmScheduler.recalculateAndRescheduleAll(ctx, false)); } catch (Exception ignored) {}
        openOemBackgroundOrAppDetails(call);
    }

    @PluginMethod public void openBootAutostartSettings(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        try { AlarmScheduler.runAsync(() -> AlarmScheduler.recalculateAndRescheduleAll(ctx, false)); } catch (Exception ignored) {}
        openOemBackgroundOrAppDetails(call);
    }

    private void openOemBackgroundOrAppDetails(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        Intent[] oemIntents = new Intent[] {
            new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
            new Intent().setComponent(new ComponentName("com.letv.android.letvsafe", "com.letv.android.letvsafe.AutobootManageActivity")),
            new Intent().setComponent(new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity")),
            new Intent().setComponent(new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity")),
            new Intent().setComponent(new ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")),
            new Intent().setComponent(new ComponentName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity")),
            new Intent().setComponent(new ComponentName("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity")),
            new Intent().setComponent(new ComponentName("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity")),
            new Intent().setComponent(new ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity")),
            new Intent().setComponent(new ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager")),
            new Intent().setComponent(new ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")),
            new Intent().setComponent(new ComponentName("com.samsung.android.lool", "com.samsung.android.sm.ui.battery.BatteryActivity")),
            new Intent().setComponent(new ComponentName("com.asus.mobilemanager", "com.asus.mobilemanager.MainActivity"))
        };
        for (Intent candidate : oemIntents) {
            try { if (isIntentSupported(ctx, candidate)) { startActivityForResult(call, candidate, "onSystemSettingsResult"); return; } } catch (Exception ignored) {}
        }
        Intent appDetailsIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        launchSettingsIntentSafe(call, appDetailsIntent, null);
    }

    @PluginMethod public void requestFineLocationPermission(PluginCall call) {
        Context ctx = getContext();
        boolean fineGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarseGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (fineGranted || coarseGranted) { call.resolve(buildSnapshot()); return; }
        Activity act = getActivity();
        if (wasAskedBefore(ctx, KEY_ASKED_LOC) && act != null && !ActivityCompat.shouldShowRequestPermissionRationale(act, Manifest.permission.ACCESS_FINE_LOCATION)) { openLocationSettings(call); return; }
        markAsked(ctx, KEY_ASKED_LOC);
        requestPermissionForAlias("location", call, "onLocationPermissionResult");
    }

    @PermissionCallback private void onLocationPermissionResult(PluginCall call) { if (call != null) call.resolve(buildSnapshot()); }

    @PluginMethod public void openLocationSettings(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        Intent appDetailsIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        launchSettingsIntentSafe(call, appDetailsIntent, null);
    }

    @PluginMethod public void requestDoNotDisturbPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) { call.resolve(buildSnapshot()); return; }
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && nm.isNotificationPolicyAccessGranted()) { call.resolve(buildSnapshot()); return; }
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
        launchSettingsIntentSafe(call, intent, null);
    }

    @PluginMethod public void requestPostNotifications(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            if (NotificationManagerCompat.from(ctx).areNotificationsEnabled()) call.resolve(buildSnapshot()); else openNotificationSettings(call);
            return;
        }
        if (getPermissionState("notifications") == com.getcapacitor.PermissionState.GRANTED && NotificationManagerCompat.from(ctx).areNotificationsEnabled()) { call.resolve(buildSnapshot()); return; }
        Activity act = getActivity();
        if (wasAskedBefore(ctx, KEY_ASKED_NOTIF) && act != null && !ActivityCompat.shouldShowRequestPermissionRationale(act, Manifest.permission.POST_NOTIFICATIONS)) { openNotificationSettings(call); return; }
        markAsked(ctx, KEY_ASKED_NOTIF);
        requestPermissionForAlias("notifications", call, "onNotificationsPermissionResult");
    }

    @PermissionCallback private void onNotificationsPermissionResult(PluginCall call) { if (call != null) call.resolve(buildSnapshot()); }

    @PluginMethod public void openNotificationSettings(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        Intent primary;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) { primary = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS); primary.putExtra(Settings.EXTRA_APP_PACKAGE, pkg); }
        else primary = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        launchSettingsIntentSafe(call, primary, fallback);
    }

    @PluginMethod public void openAppSettings(PluginCall call) {
        try { Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())); startActivityForResult(call, intent, "onSystemSettingsResult"); } catch (Exception e) { call.resolve(buildSnapshot()); }
    }

    @ActivityCallback private void onSystemSettingsResult(PluginCall call, ActivityResult result) { if (call != null) call.resolve(buildSnapshot()); }
}
