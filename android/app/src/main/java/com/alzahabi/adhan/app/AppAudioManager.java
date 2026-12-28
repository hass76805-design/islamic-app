package com.alzahabi.adhan.app;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;
import java.io.File;

/**
 * Application-wide Singleton AudioManager.
 * Strictly guarantees ONLY ONE audio stream plays at a time:
 * before starting any sound (Adhan, Pre-Adhan, Iqamah, Qiyam, Salawat, Test),
 * stop() and release() are mandatorily invoked on any active MediaPlayer.
 */
public final class AppAudioManager {

    private static final String TAG = "AppAudioManager";
    private static volatile AppAudioManager instance;

    private MediaPlayer mediaPlayer;
    private volatile boolean isPlaying = false;
    private AudioManager systemAudioManager;
    private AudioFocusRequest focusRequest;

    private AppAudioManager() {}

    public static AppAudioManager getInstance() {
        if (instance == null) {
            synchronized (AppAudioManager.class) {
                if (instance == null) {
                    instance = new AppAudioManager();
                }
            }
        }
        return instance;
    }

    public synchronized boolean isPlaying() {
        if (mediaPlayer == null) {
            isPlaying = false;
            return false;
        }
        try {
            return isPlaying || mediaPlayer.isPlaying();
        } catch (Exception ignored) {
            return isPlaying;
        }
    }

    public synchronized void stopAndRelease() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (Exception ignored) {
            }
            try {
                mediaPlayer.reset();
            } catch (Exception ignored) {
            }
            try {
                mediaPlayer.release();
            } catch (Exception ignored) {
            }
            mediaPlayer = null;
        }
        isPlaying = false;
        abandonFocus();
    }

    public synchronized void play(
        Context context,
        String audioUrl,
        String voiceId,
        float volume,
        int audioUsage,
        int contentType,
        Runnable onFinished
    ) {
        play(context, "adhan", audioUrl, voiceId, volume, audioUsage, contentType, onFinished);
    }

    public synchronized void play(
        Context context,
        String alertType,
        String audioUrl,
        String voiceId,
        float volume,
        int audioUsage,
        int contentType,
        Runnable onFinished
    ) {
        if (context == null) {
            if (onFinished != null) onFinished.run();
            return;
        }

        // MANDATORY: stop() and release() any previously playing sound before creating the next one
        stopAndRelease();

        Context appCtx = context.getApplicationContext();
        float clampedVol = Math.max(0.0f, Math.min(1.0f, volume));
        String safeType = (alertType != null && !alertType.isEmpty()) ? alertType : "adhan";

        try {
            requestFocus(appCtx, audioUsage, contentType);

            MediaPlayer mp = new MediaPlayer();
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(audioUsage)
                .setContentType(contentType)
                .build();
            mp.setAudioAttributes(attrs);

            try {
                mp.setWakeMode(appCtx, PowerManager.PARTIAL_WAKE_LOCK);
            } catch (Exception ignored) {
            }

            boolean sourceSet = bindAudioSource(appCtx, mp, safeType, audioUrl, voiceId);
            if (!sourceSet) {
                try {
                    mp.release();
                } catch (Exception ignored) {
                }
                isPlaying = false;
                abandonFocus();
                if (onFinished != null) onFinished.run();
                return;
            }

            mediaPlayer = mp;
            mp.setVolume(clampedVol, clampedVol);

            mp.setOnPreparedListener(player -> {
                synchronized (AppAudioManager.this) {
                    if (mediaPlayer != player) {
                        try {
                            player.release();
                        } catch (Exception ignored) {
                        }
                        return;
                    }
                    try {
                        player.setVolume(clampedVol, clampedVol);
                        player.start();
                        isPlaying = true;
                    } catch (Exception e) {
                        Log.e(TAG, "Failed starting MediaPlayer", e);
                        stopAndRelease();
                        if (onFinished != null) onFinished.run();
                    }
                }
            });

            mp.setOnCompletionListener(player -> {
                synchronized (AppAudioManager.this) {
                    if (mediaPlayer == player) {
                        stopAndRelease();
                    } else {
                        try {
                            player.release();
                        } catch (Exception ignored) {
                        }
                    }
                }
                if (onFinished != null) onFinished.run();
            });

            mp.setOnErrorListener((player, what, extra) -> {
                Log.e(TAG, "MediaPlayer error what=" + what + " extra=" + extra);
                synchronized (AppAudioManager.this) {
                    if (mediaPlayer == player) {
                        stopAndRelease();
                    } else {
                        try {
                            player.release();
                        } catch (Exception ignored) {
                        }
                    }
                }
                if (onFinished != null) onFinished.run();
                return true;
            });

            mp.prepareAsync();
        } catch (Exception e) {
            Log.e(TAG, "play() failed", e);
            stopAndRelease();
            if (onFinished != null) onFinished.run();
        }
    }

    private boolean tryOpenAsset(Context ctx, MediaPlayer mp, String assetPath) {
        if (assetPath == null || assetPath.isEmpty()) return false;
        String clean = assetPath.startsWith("/") ? assetPath.substring(1) : assetPath;
        try {
            AssetFileDescriptor afd = ctx.getAssets().openFd("public/" + clean);
            mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean bindAudioSource(
        Context ctx,
        MediaPlayer mp,
        String alertType,
        String audioUrl,
        String voiceId
    ) {
        try {
            // Only use downloaded adhan voices when alertType is actually "adhan"
            if ("adhan".equals(alertType)) {
                File downloadedFile = NativeAdhanSchedulerPlugin.getLocalDownloadedVoiceFile(ctx, voiceId);
                if (downloadedFile != null && downloadedFile.exists() && downloadedFile.length() > 4096) {
                    try {
                        mp.setDataSource(downloadedFile.getAbsolutePath());
                        return true;
                    } catch (Exception ignored) {
                    }
                }
            }

            String catalogPath = AdhanVoiceCatalog.resolveAssetPath(alertType, voiceId, audioUrl);
            if (catalogPath != null && !catalogPath.isEmpty() && !catalogPath.startsWith("http")) {
                if (tryOpenAsset(ctx, mp, catalogPath)) {
                    return true;
                }
            }

            if (audioUrl != null && audioUrl.startsWith("/") && new File(audioUrl).exists()) {
                try {
                    mp.setDataSource(audioUrl);
                    return true;
                } catch (Exception ignored) {
                }
            }

            if (audioUrl != null && !audioUrl.isEmpty() && !audioUrl.startsWith("http")) {
                boolean isAdhanPath = audioUrl.contains("adhan-sounds/") || audioUrl.contains("/adhan-");
                if ("adhan".equals(alertType) || !isAdhanPath) {
                    if (tryOpenAsset(ctx, mp, audioUrl)) {
                        return true;
                    }
                }
            }

            // No silent impersonation of another Sheikh's voice when an explicit voiceId asset is missing.
            boolean hasExplicitVoice = voiceId != null && !voiceId.trim().isEmpty();
            boolean isKnown = hasExplicitVoice && AdhanVoiceCatalog.isKnownVoiceId(alertType, voiceId);
            if (hasExplicitVoice) {
                Log.e(
                    TAG,
                    "Missing or unverified audio asset for type=" + alertType
                        + " voiceId=" + voiceId
                        + " (known=" + isKnown + "). Refusing to substitute another sheikh's voice."
                );
            }

            // Adhan default reliability fallback ONLY when no specific other sheikh was requested
            if ("adhan".equals(alertType) && (!hasExplicitVoice || "muezzin-makkah".equals(voiceId) || "makkah".equals(voiceId))) {
                if (tryOpenAsset(ctx, mp, "adhan-sounds/makkah.mp3")) return true;
                int rawAdhanId = ctx.getResources().getIdentifier("adhan", "raw", ctx.getPackageName());
                if (rawAdhanId != 0) {
                    Uri rawUri = Uri.parse("android.resource://" + ctx.getPackageName() + "/" + rawAdhanId);
                    mp.setDataSource(ctx, rawUri);
                    return true;
                }
            }

            // Post-adhan dua has a single authentic Hisn Al-Muslim file
            if ("post-adhan-dua".equals(alertType) && (!hasExplicitVoice || "dua-hisn".equals(voiceId) || "dua-makkah".equals(voiceId))) {
                if (tryOpenAsset(ctx, mp, "audio/post-adhan-dua.mp3")) return true;
            }

            // Iftar uses the verified Takbeer file when no specific voiceId is requested
            if ("iftar".equals(alertType) && !hasExplicitVoice) {
                if (tryOpenAsset(ctx, mp, "audio/pre-takbeer.mp3")) return true;
            }

            // Never impersonate another sheikh: fall back to system alarm/notification tone only
            Uri fallbackUri = "adhan".equals(alertType)
                ? RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            if (fallbackUri == null) {
                fallbackUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }
            if (fallbackUri != null) {
                mp.setDataSource(ctx, fallbackUri);
                return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private void requestFocus(Context ctx, int usage, int contentType) {
        try {
            systemAudioManager = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (systemAudioManager == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(usage)
                            .setContentType(contentType)
                            .build()
                    )
                    .setOnAudioFocusChangeListener(focusChange -> {
                        if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
                            synchronized (AppAudioManager.this) {
                                if (mediaPlayer != null && isPlaying) {
                                    try {
                                        mediaPlayer.setVolume(0.25f, 0.25f);
                                    } catch (Exception ignored) {
                                    }
                                }
                            }
                        } else if (focusChange == AudioManager.AUDIOFOCUS_GAIN) {
                            synchronized (AppAudioManager.this) {
                                if (mediaPlayer != null && isPlaying) {
                                    try {
                                        mediaPlayer.setVolume(1.0f, 1.0f);
                                    } catch (Exception ignored) {
                                    }
                                }
                            }
                        }
                    })
                    .build();
                systemAudioManager.requestAudioFocus(focusRequest);
            } else {
                systemAudioManager.requestAudioFocus(
                    focusChange -> {
                        if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
                            synchronized (AppAudioManager.this) {
                                if (mediaPlayer != null && isPlaying) {
                                    try {
                                        mediaPlayer.setVolume(0.25f, 0.25f);
                                    } catch (Exception ignored) {
                                    }
                                }
                            }
                        } else if (focusChange == AudioManager.AUDIOFOCUS_GAIN) {
                            synchronized (AppAudioManager.this) {
                                if (mediaPlayer != null && isPlaying) {
                                    try {
                                        mediaPlayer.setVolume(1.0f, 1.0f);
                                    } catch (Exception ignored) {
                                    }
                                }
                            }
                        }
                    },
                    usage == AudioAttributes.USAGE_ALARM
                        ? AudioManager.STREAM_ALARM
                        : AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                );
            }
        } catch (Exception ignored) {
        }
    }

    private void abandonFocus() {
        try {
            if (systemAudioManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                systemAudioManager.abandonAudioFocusRequest(focusRequest);
            }
        } catch (Exception ignored) {
        }
        focusRequest = null;
    }
}
