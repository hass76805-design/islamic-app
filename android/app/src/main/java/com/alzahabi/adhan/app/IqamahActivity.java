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
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.TextView;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Dedicated full-screen Activity strictly for Iqamah alerts.
 * Completely separate from AzanActivity (own layout, own mihrab image, own audio, own alarm code 3001..3005).
 */
public class IqamahActivity extends Activity {

    private static final String TAG = "IqamahActivity";
    public static final String ACTION_CLOSE = "com.alzahabi.adhan.app.IQAMAH_ACTIVITY_CLOSE";
    private static final int FALLBACK_BG_COLOR = Color.parseColor("#0B3D2E");

    private TextView tvIqamahClock;
    private String prayerName = "الصلاة";
    private String prayerKey = "";
    private String dateKey = "";
    private boolean isPreview = false;
    private boolean isUiActive = false;

    private final BroadcastReceiver closeReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent != null && ACTION_CLOSE.equals(intent.getAction())) {
                closeActivityOnly();
            }
        }
    };

    private final Runnable uiTickRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isUiActive || isFinishing()) return;
            try {
                updateClock();
                View decor = getWindow() != null ? getWindow().getDecorView() : null;
                if (decor != null) decor.postDelayed(this, 1000L);
            } catch (Throwable t) {
                Log.e(TAG, "uiTickRunnable error", t);
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            configureLockScreenWindow();
            setContentView(R.layout.activity_iqamah);
            ContextCompat.registerReceiver(
                this,
                closeReceiver,
                new IntentFilter(ACTION_CLOSE),
                ContextCompat.RECEIVER_NOT_EXPORTED
            );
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
        bindIntent(intent);
        setupViews();
    }

    @Override
    protected void onResume() {
        super.onResume();
        isUiActive = true;
        updateClock();
        View decor = getWindow() != null ? getWindow().getDecorView() : null;
        if (decor != null) {
            decor.removeCallbacks(uiTickRunnable);
            decor.postDelayed(uiTickRunnable, 1000L);
        }
    }

    @Override
    protected void onPause() {
        isUiActive = false;
        stopUiTick();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        isUiActive = false;
        stopUiTick();
        try { unregisterReceiver(closeReceiver); } catch (Throwable ignored) {}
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
                if (km != null) km.requestDismissKeyguard(this, null);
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
        String pk = intent.getStringExtra("prayerKey");
        prayerKey = pk != null ? pk : "";
        String dk = intent.getStringExtra("dateKey");
        dateKey = (dk != null && !dk.isEmpty()) ? dk : AlarmScheduler.todayDateKey();
        isPreview = intent.getBooleanExtra("isPreview", false);
    }

    private void setupViews() {
        ImageView ivBg = findViewById(R.id.ivIqamahBg);
        TextView tvBadge = findViewById(R.id.tvIqamahBadge);
        TextView tvTitle = findViewById(R.id.tvIqamahTitle);
        tvIqamahClock = findViewById(R.id.tvIqamahClock);
        TextView btnCloseX = findViewById(R.id.btnIqamahCloseX);
        Button btnPrayed = findViewById(R.id.btnIqamahPrayed);
        Button btnClose = findViewById(R.id.btnIqamahClose);

        try {
            if (ivBg != null) {
                ivBg.setBackgroundColor(FALLBACK_BG_COLOR);
                ivBg.setImageResource(R.drawable.bg_mosque_mihrab);
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed to load mihrab image", t);
        }

        if (tvBadge != null) {
            tvBadge.setText(isPreview ? "🕌 معاينة · إقامة الصلاة" : "🕌 إقامة الصلاة");
        }
        if (tvTitle != null) {
            tvTitle.setText("إقامة صلاة " + prayerName);
        }
        if (btnCloseX != null) btnCloseX.setOnClickListener(v -> stopAllAndClose());
        if (btnClose != null) btnClose.setOnClickListener(v -> stopAllAndClose());
        if (btnPrayed != null) {
            if (isPreview) {
                btnPrayed.setVisibility(View.GONE);
            } else {
                btnPrayed.setVisibility(View.VISIBLE);
                btnPrayed.setOnClickListener(v -> {
                    AlarmScheduler.markPrayerDismissed(this, dateKey, prayerKey);
                    AlarmScheduler.runAsync(() -> AlarmScheduler.rescheduleAll(getApplicationContext()));
                    stopAllAndClose();
                });
            }
        }
        updateClock();
    }

    private void updateClock() {
        try {
            if (tvIqamahClock != null) {
                SimpleDateFormat fmt = new SimpleDateFormat("hh:mm:ss a", new Locale("ar"));
                tvIqamahClock.setText(fmt.format(new Date()));
            }
        } catch (Throwable ignored) {}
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
            if (nm != null) nm.cancel(AzanService.IQAMAH_NOTIFICATION_ID);
        } catch (Throwable ignored) {}
        closeActivityOnly();
    }

    private void closeActivityOnly() {
        stopUiTick();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) finishAndRemoveTask();
            else finish();
        } catch (Throwable ignored) {
            finish();
        }
    }

    private void stopUiTick() {
        try {
            View decor = getWindow() != null ? getWindow().getDecorView() : null;
            if (decor != null) decor.removeCallbacks(uiTickRunnable);
        } catch (Throwable ignored) {}
    }
}
