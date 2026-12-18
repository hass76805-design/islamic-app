package com.alzahabi.adhan.app;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final String APP_PREFS = "alzahabi_app_prefs";
    private static final String KEY_IS_FIRST_RUN = "isFirstRun";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        try {
            registerPlugin(SystemPermissionsPlugin.class);
            registerPlugin(NativeAdhanSchedulerPlugin.class);
            registerPlugin(AppUpdaterPlugin.class);
            registerPlugin(com.islami.MainActivity.IslamiSettingsPlugin.class);
        } catch (Throwable ignored) {
        }

        super.onCreate(savedInstanceState);

        try {
            SharedPreferences prefs = getSharedPreferences(APP_PREFS, Context.MODE_PRIVATE);
            if (prefs.getBoolean(KEY_IS_FIRST_RUN, true)) {
                prefs.edit().putBoolean(KEY_IS_FIRST_RUN, false).apply();
            }
        } catch (Throwable ignored) {
        }

        try {
            PrayerService.startSafely(this);
        } catch (Throwable ignored) {
        }

        try {
            handleFullScreenAdhanIntent(getIntent());
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        try {
            PrayerService.startSafely(this);
        } catch (Throwable ignored) {
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        try {
            super.onNewIntent(intent);
            setIntent(intent);
            handleFullScreenAdhanIntent(intent);
        } catch (Exception ignored) {
        }
    }

    private void handleFullScreenAdhanIntent(Intent intent) {
        if (intent == null || !intent.getBooleanExtra("triggerFullScreenAdhan", false)) {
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
        } catch (Exception ignored) {
        }
    }
}
