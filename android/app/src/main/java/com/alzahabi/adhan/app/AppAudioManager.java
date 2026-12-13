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
import java.io.File;

/**
 * Application-wide Singleton AudioManager.
 * Strictly guarantees ONLY ONE audio stream plays at a time:
 * before starting any sound (Adhan, Pre-Adhan, Iqamah, Qiyam, Salawat, Test),
 * stop() and release() are mandatorily invoked on any active MediaPlayer.
 */
public final class AppAudioManager {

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
        if (context == null) {
            if (onFinished != null) onFinished.run();
            return;
        }

        // MANDATORY: stop() and release() any previously playing sound before creating the next one
        stopAndRelease();

        Context appCtx = context.getApplicationContext();
        float clampedVol = Math.max(0.0f, Math.min(1.0f, volume));

        try {
            requestFocus(appCtx, audioUsage, contentType);

            MediaPlayer mp = new MediaPlayer();
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(audioUsage)
                .setContentType(contentType)
                .build();
            mp.setAudioAttributes(attrs);

            boolean sourceSet = bindAudioSource(appCtx, mp, audioUrl, voiceId);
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
            stopAndRelease();
            if (onFinished != null) onFinished.run();
        }
    }

    private boolean bindAudioSource(
        Context ctx,
        MediaPlayer mp,
        String audioUrl,
        String voiceId
    ) {
        try {
            File downloadedFile = NativeAdhanSchedulerPlugin.getLocalDownloadedVoiceFile(ctx, voiceId);
            if (downloadedFile != null && downloadedFile.exists() && downloadedFile.length() > 4096) {
                try {
                    mp.setDataSource(downloadedFile.getAbsolutePath());
                    return true;
                } catch (Exception ignored) {
                }
            }

            if (audioUrl != null && audioUrl.startsWith("/") && new File(audioUrl).exists()) {
                try {
                    mp.setDataSource(audioUrl);
                    return true;
                } catch (Exception ignored) {
                }
            }

            String effectiveLocal = (audioUrl != null && !audioUrl.isEmpty() && !audioUrl.startsWith("http"))
                ? audioUrl
                : "/adhan-sounds/makkah.mp3";
            String cleanPath = effectiveLocal.startsWith("/") ? effectiveLocal.substring(1) : effectiveLocal;

            try {
                AssetFileDescriptor afd = ctx.getAssets().openFd("public/" + cleanPath);
                mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                afd.close();
                return true;
            } catch (Exception ignored) {
            }

            if (!"adhan-sounds/makkah.mp3".equals(cleanPath)) {
                try {
                    AssetFileDescriptor afd = ctx.getAssets().openFd("public/adhan-sounds/makkah.mp3");
                    mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                    afd.close();
                    return true;
                } catch (Exception ignored) {
                }
            }

            int rawAdhanId = ctx.getResources().getIdentifier("adhan", "raw", ctx.getPackageName());
            if (rawAdhanId != 0) {
                Uri rawUri = Uri.parse("android.resource://" + ctx.getPackageName() + "/" + rawAdhanId);
                mp.setDataSource(ctx, rawUri);
                return true;
            }

            Uri fallbackUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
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
                        if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
                            stopAndRelease();
                        }
                    })
                    .build();
                systemAudioManager.requestAudioFocus(focusRequest);
            } else {
                systemAudioManager.requestAudioFocus(
                    focusChange -> {
                        if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
                            stopAndRelease();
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
