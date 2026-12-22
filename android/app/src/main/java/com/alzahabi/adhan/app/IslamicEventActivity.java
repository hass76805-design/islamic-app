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
 * Unified lock-screen Activity used by BOTH preview and real AlarmManager events for:
 *  - qiyam   (قيام الليل)
 *  - eid     (تكبيرات العيد)
 *  - iftar   (مدفع الإفطار)
 *  - tawasih (تواشيح الفجر)
 */
public class IslamicEventActivity extends Activity {

    private static final String TAG = "IslamicEventActivity";
    public static final String ACTION_CLOSE = "com.alzahabi.adhan.app.ISLAMIC_EVENT_CLOSE";
    private static final int FALLBACK_BG_COLOR = Color.parseColor("#0B3D2E");

    private TextView tvClock;
    private String eventType = "qiyam";
    private String titleOverride = "";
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
            updateClock();
            View decor = getWindow() != null ? getWindow().getDecorView() : null;
            if (decor != null) decor.postDelayed(this, 1000L);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            configureLockScreenWindow();
            setContentView(R.layout.activity_islamic_event);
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
        String t = intent.getStringExtra("type");
        eventType = (t != null && !t.isEmpty()) ? t : "qiyam";
        String p = intent.getStringExtra("prayerName");
        titleOverride = (p != null) ? p.trim() : "";
        isPreview = intent.getBooleanExtra("isPreview", false);
    }

    private void setupViews() {
        ImageView ivBg = findViewById(R.id.ivEventBg);
        View vOverlay = findViewById(R.id.vEventOverlay);
        TextView tvBadge = findViewById(R.id.tvEventBadge);
        TextView tvTitle = findViewById(R.id.tvEventTitle);
        TextView tvSubtitle = findViewById(R.id.tvEventSubtitle);
        tvClock = findViewById(R.id.tvEventClock);
        TextView tvText = findViewById(R.id.tvEventText);
        TextView btnCloseX = findViewById(R.id.btnEventCloseX);
        Button btnClose = findViewById(R.id.btnEventClose);

        int bgRes = R.drawable.bg_nabawi_dome;
        int overlayRes = R.drawable.bg_qiyam_overlay;
        String badge;
        String title;
        String subtitle;
        String sacred;

        if ("eid".equals(eventType)) {
            bgRes = R.drawable.bg_haram_makkah;
            overlayRes = R.drawable.bg_haram_overlay;
            badge = isPreview ? "معاينة · تكبيرات العيد" : "تكبيرات العيد المبارك";
            title = !titleOverride.isEmpty() ? titleOverride : "تكبيرات العيد";
            subtitle = "الله أكبر الله أكبر لا إله إلا الله";
            sacred = "الله أكبر الله أكبر الله أكبر، لا إله إلا الله، الله أكبر الله أكبر ولله الحمد";
        } else if ("iftar".equals(eventType)) {
            bgRes = R.drawable.bg_mosque_courtyard;
            overlayRes = R.drawable.bg_pre_adhan_overlay;
            badge = isPreview ? "معاينة · مدفع الإفطار" : "مدفع الإفطار";
            title = !titleOverride.isEmpty() ? titleOverride : "موعد الإفطار";
            subtitle = "تقبّل الله صيامكم وقيامكم";
            sacred = "ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ";
        } else if ("tawasih".equals(eventType)) {
            bgRes = R.drawable.bg_nabawi_dome;
            overlayRes = R.drawable.bg_qiyam_overlay;
            badge = isPreview ? "معاينة · تواشيح الفجر" : "تواشيح الفجر";
            title = !titleOverride.isEmpty() ? titleOverride : "تواشيح الفجر";
            subtitle = "ابتهالات ما قبل أذان الفجر";
            sacred = "﴿ وَقُرْآنَ الْفَجْرِ إِنَّ قُرْآنَ الْفَجْرِ كَانَ مَشْهُودًا ﴾";
        } else {
            bgRes = R.drawable.bg_nabawi_dome;
            overlayRes = R.drawable.bg_qiyam_overlay;
            badge = isPreview ? "معاينة · قيام الليل" : "قيام الليل";
            title = !titleOverride.isEmpty() ? titleOverride : "قيام الليل";
            subtitle = "وقت السكينة والمناجاة";
            sacred = "﴿ تَتَجَافَىٰ جُنُوبُهُمْ عَنِ الْمَضَاجِعِ يَدْعُونَ رَبَّهُمْ خَوْفًا وَطَمَعًا ﴾";
        }

        try {
            if (ivBg != null) {
                ivBg.setBackgroundColor(FALLBACK_BG_COLOR);
                ivBg.setImageResource(bgRes);
            }
            if (vOverlay != null) vOverlay.setBackgroundResource(overlayRes);
        } catch (Throwable t) {
            Log.e(TAG, "Failed to load event drawable", t);
        }

        if (tvBadge != null) tvBadge.setText(badge);
        if (tvTitle != null) tvTitle.setText(title);
        if (tvSubtitle != null) tvSubtitle.setText(subtitle);
        if (tvText != null) tvText.setText(sacred);

        if (btnCloseX != null) btnCloseX.setOnClickListener(v -> stopAllAndClose());
        if (btnClose != null) btnClose.setOnClickListener(v -> stopAllAndClose());
        updateClock();
    }

    private void updateClock() {
        try {
            if (tvClock != null) {
                SimpleDateFormat fmt = new SimpleDateFormat("hh:mm:ss a", new Locale("ar"));
                tvClock.setText(fmt.format(new Date()));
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
            if (nm != null) nm.cancel(AzanService.EVENT_NOTIFICATION_ID);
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
