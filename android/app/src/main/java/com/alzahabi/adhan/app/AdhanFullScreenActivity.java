package com.alzahabi.adhan.app;

import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.AlarmManagerCompat;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Dedicated full-screen native lockscreen alarm Activity (like Electronic Muezzin).
 * Opens instantaneously even when app is closed/swiped from Recent Apps and when screen is locked/off.
 */
public class AdhanFullScreenActivity extends AppCompatActivity {

    public static final String ACTION_CLOSE_FULLSCREEN = "com.alzahabi.adhan.app.CLOSE_FULLSCREEN_ADHAN";
    private static final int REQ_CODE_SNOOZE_5MIN = 98505;

    private TextView tvAlertBadge;
    private TextView tvPrayerTitle;
    private TextView tvPrayerSubtitle;
    private TextView tvCurrentTime;
    private TextView tvLocationCity;
    private Button btnStopAdhan;
    private Button btnSnooze5Min;
    private Button btnMarkPrayed;

    private final Handler clockHandler = new Handler(Looper.getMainLooper());
    private final Runnable clockTicker = new Runnable() {
        @Override
        public void run() {
            updateLiveClock();
            clockHandler.postDelayed(this, 1000L);
        }
    };

    private PowerManager.WakeLock screenWakeLock;
    private BroadcastReceiver closeReceiver;

    private String currentPrayerName = "الصلاة";
    private String currentType = "adhan";
    private String currentAudioUrl = "/adhan-sounds/makkah.mp3";
    private String currentVoiceId = "";
    private String currentDateKey = "";
    private String currentPrayerKey = "";
    private float currentVolume = 1.0f;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        wakeUpAndShowOverLockscreen();
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_adhan_full_screen);

        tvAlertBadge = findViewById(R.id.tvAlertBadge);
        tvPrayerTitle = findViewById(R.id.tvPrayerTitle);
        tvPrayerSubtitle = findViewById(R.id.tvPrayerSubtitle);
        tvCurrentTime = findViewById(R.id.tvCurrentTime);
        tvLocationCity = findViewById(R.id.tvLocationCity);
        btnStopAdhan = findViewById(R.id.btnStopAdhan);
        btnSnooze5Min = findViewById(R.id.btnSnooze5Min);
        btnMarkPrayed = findViewById(R.id.btnMarkPrayed);

        bindFromIntent(getIntent());
        registerCloseBroadcastReceiver();

        btnStopAdhan.setOnClickListener(v -> stopAlarmAndClose());
        btnSnooze5Min.setOnClickListener(v -> snoozeFiveMinutesAndClose());
        btnMarkPrayed.setOnClickListener(v -> markPrayedAndClose());

        clockHandler.post(clockTicker);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        wakeUpAndShowOverLockscreen();
        bindFromIntent(intent);
    }

    private void wakeUpAndShowOverLockscreen() {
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
                    | WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
            );

            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && (screenWakeLock == null || !screenWakeLock.isHeld())) {
                @SuppressWarnings("deprecation")
                int flags = PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                    | PowerManager.ACQUIRE_CAUSES_WAKEUP
                    | PowerManager.ON_AFTER_RELEASE;
                screenWakeLock = pm.newWakeLock(flags, "AlZahabi::FullScreenWakeLock");
                screenWakeLock.acquire(15_000L);
            }
        } catch (Exception ignored) {
        }
    }

    private void bindFromIntent(Intent intent) {
        if (intent == null) return;
        currentPrayerName = safeStr(intent.getStringExtra("prayerName"), "الصلاة");
        currentType = safeStr(intent.getStringExtra("type"), "adhan");
        currentAudioUrl = safeStr(intent.getStringExtra("audioUrl"), "/adhan-sounds/makkah.mp3");
        currentVoiceId = safeStr(intent.getStringExtra("voiceId"), "");
        currentDateKey = safeStr(intent.getStringExtra("dateKey"), "");
        currentPrayerKey = safeStr(intent.getStringExtra("prayerKey"), "");
        currentVolume = intent.getFloatExtra("volume", 1.0f);
        String bodyExtra = safeStr(intent.getStringExtra("body"), "");

        String cleanName = currentPrayerName
            .replace("أذان ", "")
            .replace("صلاة ", "")
            .trim();
        if (cleanName.isEmpty()) cleanName = "الصلاة";

        if ("iqamah".equals(currentType)) {
            tvAlertBadge.setText("🕌 إقامة الصلاة · المؤذن الإلكتروني");
            tvPrayerTitle.setText("إقامة صلاة " + cleanName);
            tvPrayerSubtitle.setText(bodyExtra.isEmpty() ? "قد قامت الصلاة — حيّ على الفلاح" : bodyExtra);
            btnStopAdhan.setText("إيقاف الإقامة");
        } else if ("pre-adhan".equals(currentType)) {
            tvAlertBadge.setText("⏳ تنبيه ما قبل الصلاة · المؤذن الإلكتروني");
            tvPrayerTitle.setText("اقتربت صلاة " + cleanName);
            tvPrayerSubtitle.setText(bodyExtra.isEmpty() ? "استعد للوضوء والصلاة" : bodyExtra);
            btnStopAdhan.setText("إيقاف التنبيه");
        } else if ("qiyam".equals(currentType)) {
            tvAlertBadge.setText("🌙 قيام الليل · وقت السحر المبارك");
            tvPrayerTitle.setText("قيام الليل");
            tvPrayerSubtitle.setText(bodyExtra.isEmpty() ? "قم وصلِّ ركعتين في جوف الليل" : bodyExtra);
            btnStopAdhan.setText("إيقاف التنبيه");
        } else {
            tvAlertBadge.setText("🕌 المؤذن الإلكتروني · حان وقت الصلاة");
            tvPrayerTitle.setText("أذان " + cleanName);
            tvPrayerSubtitle.setText(bodyExtra.isEmpty() ? "الله أكبر الله أكبر — حيّ على الصلاة" : bodyExtra);
            btnStopAdhan.setText("إيقاف الأذان");
        }

        if (!currentDateKey.isEmpty() && !currentPrayerKey.isEmpty() && "adhan".equals(currentType)) {
            btnMarkPrayed.setVisibility(View.VISIBLE);
        } else {
            btnMarkPrayed.setVisibility(View.GONE);
        }

        updateLocationSubtitle();
        updateLiveClock();
    }

    private void updateLocationSubtitle() {
        try {
            SharedPreferences locPrefs = getSharedPreferences(
                NativeAdhanSchedulerPlugin.LOCATION_PREFS_NAME,
                Context.MODE_PRIVATE
            );
            String city = locPrefs.getString(NativeAdhanSchedulerPlugin.KEY_LOC_CITY, "");
            String country = locPrefs.getString(NativeAdhanSchedulerPlugin.KEY_LOC_COUNTRY, "");
            if (!city.trim().isEmpty() && !country.trim().isEmpty()) {
                tvLocationCity.setText(city + "، " + country);
            } else if (!city.trim().isEmpty()) {
                tvLocationCity.setText(city);
            } else {
                tvLocationCity.setText("موقعك الحالي");
            }
        } catch (Exception ignored) {
            tvLocationCity.setText("موقعك الحالي");
        }
    }

    private void updateLiveClock() {
        try {
            SimpleDateFormat fmt = new SimpleDateFormat("hh:mm a", new Locale("ar"));
            String formatted = fmt.format(new Date())
                .replace("AM", "ص")
                .replace("PM", "م");
            tvCurrentTime.setText(formatted);
        } catch (Exception ignored) {
        }
    }

    private void stopServiceAndNotifications() {
        try {
            AppAudioManager.getInstance().stopAndRelease();
        } catch (Exception ignored) {
        }
        try {
            stopService(new Intent(this, AdhanForegroundService.class));
        } catch (Exception ignored) {
        }
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(AdhanForegroundService.FOREGROUND_ID);
                nm.cancel(AdhanAlarmReceiver.FALLBACK_NOTIF_ID);
            }
        } catch (Exception ignored) {
        }
    }

    private void stopAlarmAndClose() {
        stopServiceAndNotifications();
        finishSafely();
    }

    private void markPrayedAndClose() {
        try {
            NativeAdhanSchedulerPlugin.markPrayerDismissed(this, currentDateKey, currentPrayerKey);
            NativeAdhanSchedulerPlugin.scheduleAlertsFromStorage(this);
        } catch (Exception ignored) {
        }
        stopServiceAndNotifications();
        finishSafely();
    }

    private void snoozeFiveMinutesAndClose() {
        stopServiceAndNotifications();
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am != null) {
                long triggerAt = System.currentTimeMillis() + (5L * 60_000L);
                Intent snoozeIntent = new Intent(this, AdhanAlarmReceiver.class);
                snoozeIntent.setAction(AdhanAlarmReceiver.ACTION_TRIGGER_ADHAN);
                snoozeIntent.setData(Uri.parse("alzahabi://alarm/" + REQ_CODE_SNOOZE_5MIN));
                snoozeIntent.putExtra("tag", "snooze-5min-" + currentPrayerKey);
                snoozeIntent.putExtra("type", currentType);
                snoozeIntent.putExtra("prayerName", currentPrayerName);
                snoozeIntent.putExtra("voiceId", currentVoiceId);
                snoozeIntent.putExtra("audioUrl", currentAudioUrl);
                snoozeIntent.putExtra("dateKey", currentDateKey);
                snoozeIntent.putExtra("prayerKey", currentPrayerKey);
                snoozeIntent.putExtra("volume", currentVolume);
                snoozeIntent.putExtra("title", "تذكير بعد التأجيل — " + currentPrayerName);
                snoozeIntent.putExtra("body", "انتهت 5 دقائق التأجيل — حان وقت الصلاة");

                int flags = PendingIntent.FLAG_UPDATE_CURRENT |
                    (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
                PendingIntent pi = PendingIntent.getBroadcast(
                    this,
                    REQ_CODE_SNOOZE_5MIN,
                    snoozeIntent,
                    flags
                );
                boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
                if (canExact) {
                    AlarmManagerCompat.setExactAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, triggerAt, pi);
                } else {
                    AlarmManagerCompat.setAndAllowWhileIdle(am, AlarmManager.RTC_WAKEUP, triggerAt, pi);
                }
                Toast.makeText(this, "تم تأجيل التنبيه 5 دقائق", Toast.LENGTH_SHORT).show();
            }
        } catch (Exception ignored) {
        }
        finishSafely();
    }

    private void registerCloseBroadcastReceiver() {
        if (closeReceiver != null) return;
        closeReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                finishSafely();
            }
        };
        try {
            ContextCompat.registerReceiver(
                this,
                closeReceiver,
                new IntentFilter(ACTION_CLOSE_FULLSCREEN),
                ContextCompat.RECEIVER_NOT_EXPORTED
            );
        } catch (Exception ignored) {
        }
    }

    private void finishSafely() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                finishAndRemoveTask();
            } else {
                finish();
            }
        } catch (Exception ignored) {
            finish();
        }
    }

    private static String safeStr(String val, String def) {
        return (val != null && !val.trim().isEmpty()) ? val : def;
    }

    @Override
    protected void onDestroy() {
        clockHandler.removeCallbacks(clockTicker);
        if (closeReceiver != null) {
            try {
                unregisterReceiver(closeReceiver);
            } catch (Exception ignored) {
            }
            closeReceiver = null;
        }
        if (screenWakeLock != null && screenWakeLock.isHeld()) {
            try {
                screenWakeLock.release();
            } catch (Exception ignored) {
            }
        }
        super.onDestroy();
    }
    }
