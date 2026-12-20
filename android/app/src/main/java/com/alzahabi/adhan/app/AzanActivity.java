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
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Single full-screen Activity for all 4 Electronic Muezzin alarm types:
 *  - pre-adhan (10m countdown)
 *  - adhan (Haram image)
 *  - iqamah (Iqamah countdown)
 *  - qiyam (Night prayer)
 * Safe ImageView loading falls back to dark green #0B3D2E (never black / crash).
 * Countdown strictly uses % 60 (seconds 00..59).
 */
public class AzanActivity extends Activity {

    private static final String TAG = "AzanActivity";
    public static final String ACTION_CLOSE = "com.alzahabi.adhan.app.AZAN_ACTIVITY_CLOSE";
    private static final int FALLBACK_BG_COLOR = Color.parseColor("#0B3D2E");
    private static final int REQ_CODE_SNOOZE = 98505;

    private TextView tvCurrentTime;
    private TextView tvCountdownTimer;
    private LinearLayout layoutCountdown;

    private String alertType = "adhan";
    private String prayerName = "الصلاة";
    private String prayerKey = "";
    private String dateKey = "";
    private String voiceId = "";
    private String audioUrl = "";
    private boolean isPreview = false;
    private long countdownEndMs = 0L;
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
            setContentView(R.layout.activity_adhan_full_screen);

            registerCloseReceiver();
            bindIntent(getIntent());
            setupViews();
        } catch (Throwable t) {
            Log.e(TAG, "onCreate failed safely", t);
            try {
                if (getWindow() != null && getWindow().getDecorView() != null) {
                    getWindow().getDecorView().setBackgroundColor(FALLBACK_BG_COLOR);
                }
            } catch (Throwable ignored) {
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        try {
            setIntent(intent);
            bindIntent(intent);
            setupViews();
        } catch (Throwable t) {
            Log.e(TAG, "onNewIntent failed", t);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        isUiActive = true;
        try {
            updateClockAndCountdown();
            View decor = getWindow() != null ? getWindow().getDecorView() : null;
            if (decor != null) {
                decor.removeCallbacks(uiTickRunnable);
                decor.postDelayed(uiTickRunnable, 1000L);
            }
        } catch (Throwable t) {
            Log.e(TAG, "onResume tick failed", t);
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
        try {
            unregisterReceiver(closeReceiver);
        } catch (Throwable ignored) {
        }
        try {
            if (getWindow() != null) {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        } catch (Throwable ignored) {
        }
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

    private void registerCloseReceiver() {
        try {
            IntentFilter filter = new IntentFilter(ACTION_CLOSE);
            ContextCompat.registerReceiver(this, closeReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
        } catch (Throwable t) {
            Log.e(TAG, "registerCloseReceiver failed", t);
        }
    }

    private void bindIntent(Intent intent) {
        if (intent == null) return;
        alertType = safeString(intent.getStringExtra("type"), "adhan");
        prayerName = safeString(intent.getStringExtra("prayerName"), "الصلاة");
        prayerKey = safeString(intent.getStringExtra("prayerKey"), "");
        dateKey = safeString(intent.getStringExtra("dateKey"), AlarmScheduler.todayDateKey());
        voiceId = safeString(intent.getStringExtra("voiceId"), "");
        audioUrl = safeString(intent.getStringExtra("audioUrl"), "");
        isPreview = intent.getBooleanExtra("isPreview", false);

        long now = System.currentTimeMillis();
        if ("pre-adhan".equals(alertType)) {
            countdownEndMs = now + 10L * 60L * 1000L;
        } else if ("iqamah".equals(alertType)) {
            countdownEndMs = now + 5L * 60L * 1000L;
        } else {
            countdownEndMs = 0L;
        }
    }

    private void setupViews() {
        ImageView ivMosqueBg = findViewById(R.id.ivMosqueBg);
        View vGradientScrim = findViewById(R.id.vGradientScrim);
        TextView tvAlertBadge = findViewById(R.id.tvAlertBadge);
        TextView tvLocationCity = findViewById(R.id.tvLocationCity);
        TextView tvPrayerTitle = findViewById(R.id.tvPrayerTitle);
        TextView tvPrayerSubtitle = findViewById(R.id.tvPrayerSubtitle);
        tvCurrentTime = findViewById(R.id.tvCurrentTime);
        layoutCountdown = findViewById(R.id.layoutCountdown);
        TextView tvCountdownLabel = findViewById(R.id.tvCountdownLabel);
        tvCountdownTimer = findViewById(R.id.tvCountdownTimer);
        TextView tvSacredText = findViewById(R.id.tvSacredText);
        TextView btnCloseX = findViewById(R.id.btnCloseX);
        Button btnStopAdhan = findViewById(R.id.btnStopAdhan);
        Button btnSnooze5Min = findViewById(R.id.btnSnooze5Min);
        Button btnMarkPrayed = findViewById(R.id.btnMarkPrayed);

        // Safe mosque image loading with dark green fallback (#0B3D2E)
        applySafeBackground(ivMosqueBg, vGradientScrim);

        // Location label from saved SharedPreferences (never hardcoded city)
        if (tvLocationCity != null) {
            try {
                SharedPreferences locPrefs = getSharedPreferences(AlarmScheduler.LOCATION_PREFS_NAME, Context.MODE_PRIVATE);
                String city = locPrefs.getString("location_city", "");
                if (city != null && !city.trim().isEmpty()) {
                    tvLocationCity.setText(city.trim());
                } else {
                    tvLocationCity.setText("موقعك الحالي");
                }
            } catch (Throwable t) {
                tvLocationCity.setText("موقعك الحالي");
            }
        }

        if ("pre-adhan".equals(alertType)) {
            setTextSafe(tvAlertBadge, isPreview ? "معاينة · تنبيه قبل الأذان" : "تنبيه قبل الأذان");
            setTextSafe(tvPrayerTitle, "اقتربت صلاة " + prayerName);
            setTextSafe(tvPrayerSubtitle, "استعد للصلاة — الوضوء والتوجه للمسجد");
            setTextSafe(tvCountdownLabel, "الوقت المتبقي على الأذان");
            setTextSafe(tvSacredText, "﴿ إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا ﴾");
            setTextSafe(btnStopAdhan, "إغلاق");
            if (layoutCountdown != null) layoutCountdown.setVisibility(View.VISIBLE);
            if (btnMarkPrayed != null) btnMarkPrayed.setVisibility(View.GONE);
        } else if ("iqamah".equals(alertType)) {
            setTextSafe(tvAlertBadge, isPreview ? "معاينة · وقت الإقامة" : "إقامة الصلاة");
            setTextSafe(tvPrayerTitle, "إقامة صلاة " + prayerName);
            setTextSafe(tvPrayerSubtitle, "قد قامت الصلاة — استووا واعتدلوا");
            setTextSafe(tvCountdownLabel, "العد التنازلي للإقامة");
            setTextSafe(tvSacredText, "«أقيموا صفوفكم وتراصوا»");
            setTextSafe(btnStopAdhan, "إغلاق");
            if (layoutCountdown != null) layoutCountdown.setVisibility(View.VISIBLE);
            if (btnMarkPrayed != null) btnMarkPrayed.setVisibility(isPreview ? View.GONE : View.VISIBLE);
        } else if ("qiyam".equals(alertType)) {
            setTextSafe(tvAlertBadge, isPreview ? "معاينة · قيام الليل" : "قيام الليل");
            setTextSafe(tvPrayerTitle, "قيام الليل");
            setTextSafe(tvPrayerSubtitle, "وقت السكينة والمناجاة");
            setTextSafe(tvSacredText, "﴿ تَتَجَافَىٰ جُنُوبُهُمْ عَنِ الْمَضَاجِعِ يَدْعُونَ رَبَّهُمْ خَوْفًا وَطَمَعًا ﴾");
            setTextSafe(btnStopAdhan, "إغلاق");
            if (layoutCountdown != null) layoutCountdown.setVisibility(View.GONE);
            if (btnMarkPrayed != null) btnMarkPrayed.setVisibility(View.GONE);
        } else {
            setTextSafe(tvAlertBadge, isPreview ? "معاينة · الأذان" : "المؤذن الإلكتروني · حان وقت الصلاة");
            setTextSafe(tvPrayerTitle, "أذان " + prayerName);
            setTextSafe(tvPrayerSubtitle, "الله أكبر الله أكبر — حيّ على الصلاة");
            setTextSafe(tvSacredText, "﴿ حَافِظُوا عَلَى الصَّلَوَاتِ وَالصَّلَاةِ الْوُسْطَىٰ ﴾");
            setTextSafe(btnStopAdhan, "إيقاف الأذان");
            if (layoutCountdown != null) layoutCountdown.setVisibility(View.GONE);
            if (btnMarkPrayed != null) btnMarkPrayed.setVisibility(View.GONE);
        }

        if (btnCloseX != null) {
            btnCloseX.setOnClickListener(v -> stopAllAndClose());
        }
        if (btnStopAdhan != null) {
            btnStopAdhan.setOnClickListener(v -> stopAllAndClose());
        }
        if (btnSnooze5Min != null) {
            if (isPreview) {
                btnSnooze5Min.setVisibility(View.GONE);
            } else {
                btnSnooze5Min.setVisibility(View.VISIBLE);
                btnSnooze5Min.setOnClickListener(v -> snooze5MinutesAndClose());
            }
        }
        if (btnMarkPrayed != null && !isPreview) {
            btnMarkPrayed.setOnClickListener(v -> markPrayedAndClose());
        }

        updateClockAndCountdown();
    }

    private void applySafeBackground(ImageView ivMosqueBg, View vGradientScrim) {
        int bgDrawableRes = R.drawable.bg_haram_makkah;
        int overlayDrawableRes = R.drawable.bg_haram_overlay;

        if ("pre-adhan".equals(alertType)) {
            bgDrawableRes = R.drawable.bg_mosque_courtyard;
            overlayDrawableRes = R.drawable.bg_pre_adhan_overlay;
        } else if ("iqamah".equals(alertType)) {
            bgDrawableRes = R.drawable.bg_mosque_mihrab;
            overlayDrawableRes = R.drawable.bg_iqamah_overlay;
        } else if ("qiyam".equals(alertType)) {
            bgDrawableRes = R.drawable.bg_nabawi_dome;
            overlayDrawableRes = R.drawable.bg_qiyam_overlay;
        }

        try {
            if (ivMosqueBg != null) {
                ivMosqueBg.setBackgroundColor(FALLBACK_BG_COLOR);
                ivMosqueBg.setImageResource(bgDrawableRes);
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed to load mosque drawable, using #0B3D2E fallback", t);
            try {
                if (ivMosqueBg != null) {
                    ivMosqueBg.setImageDrawable(null);
                    ivMosqueBg.setBackgroundColor(FALLBACK_BG_COLOR);
                }
            } catch (Throwable ignored) {
            }
        }

        try {
            if (vGradientScrim != null) {
                vGradientScrim.setBackgroundResource(overlayDrawableRes);
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed to load overlay drawable", t);
        }
    }

    private void updateClockAndCountdown() {
        try {
            if (tvCurrentTime != null) {
                SimpleDateFormat fmt = new SimpleDateFormat("hh:mm:ss a", new Locale("ar"));
                tvCurrentTime.setText(fmt.format(new Date()));
            }
            if (layoutCountdown != null && layoutCountdown.getVisibility() == View.VISIBLE && tvCountdownTimer != null) {
                long remainingSec = Math.max(0L, (countdownEndMs - System.currentTimeMillis()) / 1000L);
                long minutes = remainingSec / 60L;
                long seconds = remainingSec % 60L; // Strictly 00..59
                tvCountdownTimer.setText(String.format(Locale.US, "%02d:%02d", minutes, seconds));
            }
        } catch (Throwable t) {
            Log.e(TAG, "updateClockAndCountdown failed", t);
        }
    }

    private void snooze5MinutesAndClose() {
        try {
            if (!isPreview) {
                long triggerAt = System.currentTimeMillis() + 5L * 60L * 1000L;
                Intent snoozeIntent = new Intent(this, AzanReceiver.class);
                snoozeIntent.setAction(AlarmScheduler.ACTION_TRIGGER_AZAN);
                snoozeIntent.putExtra("reqCode", REQ_CODE_SNOOZE);
                snoozeIntent.putExtra("type", alertType);
                snoozeIntent.putExtra("prayerName", prayerName);
                snoozeIntent.putExtra("prayerKey", prayerKey);
                snoozeIntent.putExtra("dateKey", dateKey);
                snoozeIntent.putExtra("voiceId", voiceId);
                snoozeIntent.putExtra("audioUrl", audioUrl);
                snoozeIntent.putExtra("isSnooze", true);
                snoozeIntent.putExtra("timestamp", triggerAt);
                AlarmScheduler.scheduleExactAlarm(this, REQ_CODE_SNOOZE, triggerAt, snoozeIntent);
            }
        } catch (Throwable t) {
            Log.e(TAG, "snooze5MinutesAndClose failed", t);
        }
        stopAllAndClose();
    }

    private void markPrayedAndClose() {
        try {
            AlarmScheduler.markPrayerDismissed(this, dateKey, prayerKey);
            AlarmScheduler.runAsync(() -> AlarmScheduler.rescheduleAll(getApplicationContext()));
        } catch (Throwable t) {
            Log.e(TAG, "markPrayedAndClose failed", t);
        }
        stopAllAndClose();
    }

    private void stopAllAndClose() {
        try {
            AppAudioManager.getInstance().stopAndRelease();
        } catch (Throwable t) {
            Log.e(TAG, "stop audio error", t);
        }
        try {
            Intent stopServiceIntent = new Intent(this, AzanService.class);
            stopServiceIntent.setAction(AzanService.ACTION_STOP);
            stopService(stopServiceIntent);
        } catch (Throwable t) {
            Log.e(TAG, "stopService error", t);
        }
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(AzanService.ALERT_NOTIFICATION_ID);
            }
        } catch (Throwable t) {
            Log.e(TAG, "cancel notification error", t);
        }
        closeActivityOnly();
    }

    private void closeActivityOnly() {
        stopUiTick();
        try {
            if (getWindow() != null) {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        } catch (Throwable ignored) {
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                finishAndRemoveTask();
            } else {
                finish();
            }
        } catch (Throwable t) {
            try {
                finish();
            } catch (Throwable ignored) {
            }
        }
    }

    private void stopUiTick() {
        try {
            View decor = getWindow() != null ? getWindow().getDecorView() : null;
            if (decor != null) {
                decor.removeCallbacks(uiTickRunnable);
            }
        } catch (Throwable ignored) {
        }
    }

    private static void setTextSafe(TextView tv, String text) {
        if (tv != null && text != null) {
            tv.setText(text);
        }
    }

    private static String safeString(String value, String fallback) {
        return value != null ? value : fallback;
    }
}
