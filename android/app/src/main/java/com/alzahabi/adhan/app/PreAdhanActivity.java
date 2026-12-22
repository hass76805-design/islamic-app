package com.alzahabi.adhan.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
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
 * Dedicated full-screen Activity strictly for Pre-Adhan alerts.
 * Completely separate from AzanActivity (own layout, own image, own audio, own alarm code 1001..1005).
 */
public class PreAdhanActivity extends Activity {

    private static final String TAG = "PreAdhanActivity";
    public static final String ACTION_CLOSE = "com.alzahabi.adhan.app.PRE_ADHAN_ACTIVITY_CLOSE";
    private static final int FALLBACK_BG_COLOR = Color.parseColor("#0B3D2E");

    private TextView tvPreClock;
    private TextView tvPreCountdown;
    private long countdownEndMs = 0L;
    private boolean isUiActive = false;
    private String prayerName = "الصلاة";
    private boolean isPreview = false;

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
                updateClockAndCountdown();
                View decor = getWindow() != null ? getWindow().getDecorView() : null;
                if (decor != null) {
                    decor.postDelayed(this, 1000L);
                }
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
            setContentView(R.layout.activity_pre_adhan);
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
        updateClockAndCountdown();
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
        isPreview = intent.getBooleanExtra("isPreview", false);
        int mins = Math.max(1, intent.getIntExtra("minutesBefore", 10));
        countdownEndMs = System.currentTimeMillis() + (mins * 60_000L);
    }

    private void setupViews() {
        ImageView ivBg = findViewById(R.id.ivPreAdhanBg);
        TextView tvBadge = findViewById(R.id.tvPreBadge);
        TextView tvCity = findViewById(R.id.tvPreCity);
        TextView tvTitle = findViewById(R.id.tvPreTitle);
        tvPreClock = findViewById(R.id.tvPreClock);
        tvPreCountdown = findViewById(R.id.tvPreCountdown);
        TextView btnCloseX = findViewById(R.id.btnPreCloseX);
        Button btnDismiss = findViewById(R.id.btnPreDismiss);

        try {
            if (ivBg != null) {
                ivBg.setBackgroundColor(FALLBACK_BG_COLOR);
                ivBg.setImageResource(R.drawable.bg_mosque_courtyard);
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed to load courtyard image", t);
        }

        if (tvBadge != null) {
            tvBadge.setText(isPreview ? "🔔 معاينة · تنبيه قبل الأذان" : "🔔 تنبيه قبل الأذان");
        }
        if (tvTitle != null) {
            tvTitle.setText("اقتربت صلاة " + prayerName);
        }
        if (tvCity != null) {
            try {
                SharedPreferences locPrefs = getSharedPreferences(AlarmScheduler.LOCATION_PREFS_NAME, Context.MODE_PRIVATE);
                String city = locPrefs.getString("location_city", "");
                tvCity.setText((city != null && !city.trim().isEmpty()) ? city.trim() : "موقعك الحالي");
            } catch (Throwable ignored) {
                tvCity.setText("موقعك الحالي");
            }
        }

        if (btnCloseX != null) btnCloseX.setOnClickListener(v -> stopAllAndClose());
        if (btnDismiss != null) btnDismiss.setOnClickListener(v -> stopAllAndClose());
        updateClockAndCountdown();
    }

    private void updateClockAndCountdown() {
        try {
            if (tvPreClock != null) {
                SimpleDateFormat fmt = new SimpleDateFormat("hh:mm:ss a", new Locale("ar"));
                tvPreClock.setText(fmt.format(new Date()));
            }
            if (tvPreCountdown != null) {
                long remSec = Math.max(0L, (countdownEndMs - System.currentTimeMillis()) / 1000L);
                long m = remSec / 60L;
                long s = remSec % 60L;
                tvPreCountdown.setText(String.format(Locale.US, "%02d:%02d", m, s));
            }
        } catch (Throwable t) {
            Log.e(TAG, "updateClockAndCountdown failed", t);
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
            if (nm != null) nm.cancel(AzanService.PRE_ADHAN_NOTIFICATION_ID);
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
