package com.alzahabi.adhan.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.TextView;
import androidx.core.content.ContextCompat;

/**
 * Dedicated full-screen Activity strictly for Post-Adhan Dua (Hisn Al-Muslim — Hamad Al-Duraihim).
 * Tapping "فتح صفحة جميع الأدعية بعد الصلاة" opens MainActivity directly on the Post-Prayer Duas screen.
 */
public class PostAdhanDuaActivity extends Activity {

    private static final String TAG = "PostAdhanDuaActivity";
    public static final String ACTION_CLOSE = "com.alzahabi.adhan.app.POST_DUA_ACTIVITY_CLOSE";
    private static final int FALLBACK_BG_COLOR = Color.parseColor("#0B3D2E");

    private String prayerName = "الصلاة";
    private boolean isPreview = false;
    private boolean closeReceiverRegistered = false;

    private final BroadcastReceiver closeReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent != null && ACTION_CLOSE.equals(intent.getAction())) {
                closeActivityOnly();
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            configureLockScreenWindow();
            setContentView(R.layout.activity_post_adhan_dua);
            ContextCompat.registerReceiver(
                this,
                closeReceiver,
                new IntentFilter(ACTION_CLOSE),
                ContextCompat.RECEIVER_NOT_EXPORTED
            );
            closeReceiverRegistered = true;
            bindIntent(getIntent());
            setupViews();
        } catch (Throwable t) {
            Log.e(TAG, "onCreate failed", t);
            try {
                if (getWindow() != null && getWindow().getDecorView() != null) {
                    getWindow().getDecorView().setBackgroundColor(FALLBACK_BG_COLOR);
                }
            } catch (Throwable ignored) {}
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        configureLockScreenWindow();
        bindIntent(intent);
        setupViews();
    }

    @Override
    protected void onDestroy() {
        if (closeReceiverRegistered) {
            try {
                unregisterReceiver(closeReceiver);
            } catch (Throwable ignored) {}
            closeReceiverRegistered = false;
        }
        try {
            if (getWindow() != null) {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        } catch (Throwable ignored) {}
        super.onDestroy();
    }

    private void configureLockScreenWindow() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
                KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                if (km != null) {
                    km.requestDismissKeyguard(this, null);
                }
            }
            if (getWindow() != null) {
                getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                        | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                        | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                );
            }
        } catch (Throwable t) {
            Log.e(TAG, "configureLockScreenWindow failed", t);
        }
    }

    private void bindIntent(Intent intent) {
        if (intent == null) return;
        String p = intent.getStringExtra("prayerName");
        prayerName = (p != null && !p.isEmpty()) ? p : "الصلاة";
        isPreview = intent.getBooleanExtra("isPreview", false);
    }

    private void setupViews() {
        ImageView ivBg = findViewById(R.id.ivDuaBg);
        TextView tvBadge = findViewById(R.id.tvDuaBadge);
        TextView tvTitle = findViewById(R.id.tvDuaTitle);
        TextView btnCloseX = findViewById(R.id.btnDuaCloseX);
        Button btnOpenAll = findViewById(R.id.btnOpenAllDuas);
        Button btnClose = findViewById(R.id.btnDuaClose);

        try {
            if (ivBg != null) {
                ivBg.setBackgroundColor(FALLBACK_BG_COLOR);
                ivBg.setImageResource(R.drawable.bg_nabawi_dome);
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed to load Nabawi dome image", t);
        }

        if (tvBadge != null) {
            tvBadge.setText(isPreview
                ? "🤲 معاينة · دعاء بعد الأذان والإقامة — حصن المسلم (حمد الدريهم)"
                : "🤲 دعاء بعد الأذان والإقامة — حصن المسلم (حمد الدريهم)");
        }
        if (tvTitle != null) {
            tvTitle.setText("دعاء ما بعد أذان " + prayerName);
        }
        if (btnCloseX != null) btnCloseX.setOnClickListener(v -> stopAllAndClose());
        if (btnClose != null) btnClose.setOnClickListener(v -> stopAllAndClose());
        if (btnOpenAll != null) {
            btnOpenAll.setOnClickListener(v -> {
                try {
                    Intent mainIntent = new Intent(this, MainActivity.class);
                    mainIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    mainIntent.putExtra("openPostPrayerDua", true);
                    mainIntent.putExtra("prayerName", prayerName);
                    startActivity(mainIntent);
                } catch (Throwable t) {
                    Log.e(TAG, "Failed to open all post-prayer duas page", t);
                }
                stopAllAndClose();
            });
        }
    }

    private void stopAllAndClose() {
        try { AppAudioManager.getInstance().stopAndRelease(); } catch (Throwable ignored) {}
        try {
            Intent stopIntent = new Intent(this, AzanService.class);
            stopIntent.setAction(AzanService.ACTION_STOP);
            stopService(stopIntent);
        } catch (Throwable ignored) {}
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(AzanService.DUA_NOTIFICATION_ID);
        } catch (Throwable ignored) {}
        closeActivityOnly();
    }

    private void closeActivityOnly() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) finishAndRemoveTask();
            else finish();
        } catch (Throwable ignored) {
            finish();
        }
    }
}
