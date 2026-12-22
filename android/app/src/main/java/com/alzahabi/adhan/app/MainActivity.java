package com.alzahabi.adhan.app;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "MainActivity";
    private static final String APP_PREFS = "alzahabi_app_prefs";
    private static final String KEY_IS_FIRST_RUN = "isFirstRun";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        try {
            registerPlugin(SystemPermissionsPlugin.class);
            registerPlugin(NativeAdhanSchedulerPlugin.class);
            registerPlugin(AppUpdaterPlugin.class);
            registerPlugin(com.islami.MainActivity.IslamiSettingsPlugin.class);
        } catch (Throwable t) {
            Log.e(TAG, "Plugin registration failed", t);
        }

        super.onCreate(savedInstanceState);

        try {
            SharedPreferences prefs = getSharedPreferences(APP_PREFS, Context.MODE_PRIVATE);
            if (prefs.getBoolean(KEY_IS_FIRST_RUN, true)) {
                prefs.edit().putBoolean(KEY_IS_FIRST_RUN, false).apply();
            }
        } catch (Throwable t) {
            Log.e(TAG, "First run flag update failed", t);
        }

        scheduleAlarmsAsync();

        try {
            handleFullScreenAdhanIntent(getIntent());
        } catch (Throwable t) {
            Log.e(TAG, "handleFullScreenAdhanIntent failed", t);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        scheduleAlarmsAsync();
    }

    private void scheduleAlarmsAsync() {
        try {
            final Context appCtx = getApplicationContext();
            AlarmScheduler.runAsync(() -> {
                try {
                    AlarmScheduler.recalculateAndRescheduleAll(appCtx, false);
                } catch (Throwable t) {
                    Log.e(TAG, "Async alarm reschedule failed", t);
                }
            });
        } catch (Throwable t) {
            Log.e(TAG, "scheduleAlarmsAsync failed", t);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        try {
            super.onNewIntent(intent);
            setIntent(intent);
            handleFullScreenAdhanIntent(intent);
        } catch (Throwable t) {
            Log.e(TAG, "onNewIntent failed", t);
        }
    }

    private void handleFullScreenAdhanIntent(Intent intent) {
        if (intent == null) {
            return;
        }
        if (intent.getBooleanExtra("openPostPrayerDua", false)) {
            try {
                NativeAdhanSchedulerPlugin.dispatchOpenPostPrayerDua(intent);
                intent.removeExtra("openPostPrayerDua");
            } catch (Throwable t) {
                Log.e(TAG, "dispatchOpenPostPrayerDua failed", t);
            }
            return;
        }
        if (!intent.getBooleanExtra("triggerFullScreenAdhan", false)) {
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
                KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                if (km != null) {
                    km.requestDismissKeyguard(this, null);
                }
            }
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                    | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
            NativeAdhanSchedulerPlugin.dispatchFullScreenTrigger(getBridge(), intent);
        } catch (Throwable t) {
            Log.e(TAG, "handleFullScreenAdhanIntent window error", t);
        }
    }
}
