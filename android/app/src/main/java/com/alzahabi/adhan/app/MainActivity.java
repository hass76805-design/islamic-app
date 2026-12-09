package com.alzahabi.adhan.app;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SystemPermissionsPlugin.class);
        registerPlugin(NativeAdhanSchedulerPlugin.class);
        registerPlugin(com.islami.MainActivity.IslamiSettingsPlugin.class);
        super.onCreate(savedInstanceState);
        handleFullScreenAdhanIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleFullScreenAdhanIntent(intent);
    }

    private void handleFullScreenAdhanIntent(Intent intent) {
        if (intent == null || !intent.getBooleanExtra("triggerFullScreenAdhan", false)) {
            return;
        }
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
    }
}
