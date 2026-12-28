package com.alzahabi.adhan.app;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.InstallSourceInfo;
import android.database.Cursor;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String PREFS_UPDATER = "alzahabi_updater_prefs";
    private static final String KEY_CUSTOM_UPDATE_URL = "custom_update_url";
    private static final String KEY_DOWNLOAD_ID = "active_download_id";
    private static final String KEY_DOWNLOAD_URL = "active_download_url";
    private static final String KEY_DOWNLOAD_PATH = "active_download_path";
    private static final String KEY_DOWNLOAD_VERSION_CODE = "active_download_version_code";
    private static final String KEY_LAST_CHECK_TIME = "last_check_time";
    private static final String KEY_DISMISSED_VERSION = "dismissed_version_code";
    private static final String KEY_DISMISSED_DATE = "dismissed_date";
    private static final String KEY_LAST_UPDATED_VERSION_CODE = "last_updated_version_code";

    private static final ExecutorService NETWORK_EXECUTOR = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable progressPoller;
    private BroadcastReceiver downloadCompleteReceiver;
    private volatile boolean isPolling = false;
    private long lastAutoTriggeredInstallId = -1L;

    @Override public void load() {
        super.load();
        clearStaleDownloadStateIfUpdated();
        registerDownloadCompleteReceiver();
    }

    private void clearStaleDownloadStateIfUpdated() {
        try {
            Context appCtx = getContext().getApplicationContext();
            long currentCode = getCurrentVersionCode(appCtx);
            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
            long downloadedCode = prefs.getLong(KEY_DOWNLOAD_VERSION_CODE, 0L);
            if (downloadedCode > 0L && downloadedCode <= currentCode) {
                prefs.edit().remove(KEY_DOWNLOAD_ID).remove(KEY_DOWNLOAD_URL).remove(KEY_DOWNLOAD_PATH).remove(KEY_DOWNLOAD_VERSION_CODE).apply();
                lastAutoTriggeredInstallId = -1L; // FIX: reset guard after update
            }
        } catch (Exception ignored) {}
    }

    @Override protected void handleOnDestroy() {
        stopProgressPolling(); unregisterDownloadCompleteReceiver(); super.handleOnDestroy();
    }

    private long getCurrentVersionCode(Context ctx) {
        try {
            PackageInfo pInfo = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) return pInfo.getLongVersionCode();
            return pInfo.versionCode;
        } catch (Exception ignored) { return BuildConfig.VERSION_CODE; }
    }
    private String getCurrentVersionName(Context ctx) {
        try {
            PackageInfo pInfo = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            if (pInfo.versionName != null && !pInfo.versionName.isEmpty()) return pInfo.versionName;
        } catch (Exception ignored) {}
        return BuildConfig.VERSION_NAME != null ? BuildConfig.VERSION_NAME : "1.0";
    }
    private boolean canInstallPackages(Context ctx) {
        try { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) return ctx.getPackageManager().canRequestPackageInstalls(); } catch (Exception ignored) {}
        return true;
    }
    public static boolean isGooglePlayInstall(Context ctx) {
        if (!BuildConfig.ENABLE_IN_APP_UPDATER) return true;
        try {
            PackageManager pm = ctx.getPackageManager();
            String installer = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                InstallSourceInfo info = pm.getInstallSourceInfo(ctx.getPackageName());
                if (info != null) installer = info.getInstallingPackageName();
            } else {
                installer = pm.getInstallerPackageName(ctx.getPackageName());
            }
            return "com.android.vending".equals(installer);
        } catch (Exception ignored) {
            return false;
        }
    }
    private String resolveDefaultUpdateUrl(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
        String custom = prefs.getString(KEY_CUSTOM_UPDATE_URL, "");
        if (custom != null && !custom.trim().isEmpty()) return custom.trim();
        if (BuildConfig.UPDATE_JSON_URL != null && !BuildConfig.UPDATE_JSON_URL.trim().isEmpty()) return BuildConfig.UPDATE_JSON_URL.trim();
        if (BuildConfig.GITHUB_REPO_SLUG != null && !BuildConfig.GITHUB_REPO_SLUG.trim().isEmpty()) {
            return "https://raw.githubusercontent.com/" + BuildConfig.GITHUB_REPO_SLUG.trim() + "/main/version.json";
        }
        if (BuildConfig.UPDATE_FALLBACK_URL != null && !BuildConfig.UPDATE_FALLBACK_URL.trim().isEmpty()) return BuildConfig.UPDATE_FALLBACK_URL.trim();
        return "";
    }

    private String resolveNetworkTransport(Context ctx) {
        try {
            ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return "none";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network activeNet = cm.getActiveNetwork();
                if (activeNet == null) return "none";
                NetworkCapabilities caps = cm.getNetworkCapabilities(activeNet);
                if (caps == null) return "none";
                if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) {
                    return "wifi";
                }
                if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                    return "cellular";
                }
                return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) ? "wifi" : "none";
            } else {
                NetworkInfo info = cm.getActiveNetworkInfo();
                if (info == null || !info.isConnected()) return "none";
                int t = info.getType();
                if (t == ConnectivityManager.TYPE_WIFI || t == ConnectivityManager.TYPE_ETHERNET) return "wifi";
                if (t == ConnectivityManager.TYPE_MOBILE) return "cellular";
                return "wifi";
            }
        } catch (Exception ignored) {
            return "none";
        }
    }

    @PluginMethod public void getNetworkStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("networkTransport", resolveNetworkTransport(getContext().getApplicationContext()));
        call.resolve(ret);
    }

    @PluginMethod public void getAppVersionInfo(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        long currentCode = getCurrentVersionCode(ctx);
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
        long lastUpdatedCode = prefs.getLong(KEY_LAST_UPDATED_VERSION_CODE, 0L);
        boolean justUpdated = false;
        long previousCode = currentCode;
        if (lastUpdatedCode <= 0L) {
            prefs.edit().putLong(KEY_LAST_UPDATED_VERSION_CODE, currentCode).apply();
        } else if (currentCode > lastUpdatedCode) {
            justUpdated = true;
            previousCode = lastUpdatedCode;
            prefs.edit().putLong(KEY_LAST_UPDATED_VERSION_CODE, currentCode).apply();
        }
        JSObject ret = new JSObject();
        ret.put("versionCode", currentCode);
        ret.put("versionName", getCurrentVersionName(ctx));
        ret.put("packageName", ctx.getPackageName());
        ret.put("canInstallPackages", canInstallPackages(ctx));
        ret.put("defaultUpdateUrl", resolveDefaultUpdateUrl(ctx));
        ret.put("justUpdated", justUpdated);
        ret.put("previousVersionCode", previousCode);
        ret.put("networkTransport", resolveNetworkTransport(ctx));
        ret.put("isGooglePlay", isGooglePlayInstall(ctx));
        call.resolve(ret);
    }

    @PluginMethod public void setUpdateFeedUrl(PluginCall call) {
        String url = call.getString("updateUrl", "");
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
        if (url == null || url.trim().isEmpty()) prefs.edit().remove(KEY_CUSTOM_UPDATE_URL).apply();
        else prefs.edit().putString(KEY_CUSTOM_UPDATE_URL, url.trim()).apply();
        JSObject ret = new JSObject(); ret.put("saved", true); ret.put("defaultUpdateUrl", resolveDefaultUpdateUrl(ctx)); call.resolve(ret);
    }

    @PluginMethod public void dismissUpdate(PluginCall call) {
        long code = call.getInt("versionCode", 0);
        Context ctx = getContext().getApplicationContext();
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_DISMISSED_DATE, today).putLong(KEY_DISMISSED_VERSION, code).apply();
        JSObject ret = new JSObject();
        ret.put("dismissed", true);
        ret.put("dismissedDate", today);
        call.resolve(ret);
    }

    @PluginMethod public void checkForUpdate(PluginCall call) {
        Context appCtx = getContext().getApplicationContext();
        String requestedUrl = call.getString("updateUrl", "");
        boolean forceCheck = Boolean.TRUE.equals(call.getBoolean("force", false));
        long currentCode = getCurrentVersionCode(appCtx);
        String currentName = getCurrentVersionName(appCtx);
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);

        // Google Play policy compliance: self-updating from outside Google Play is prohibited in Play builds
        if (isGooglePlayInstall(appCtx)) {
            JSObject ret = new JSObject();
            ret.put("configured", true);
            ret.put("updateAvailable", false);
            ret.put("isGooglePlay", true);
            ret.put("currentVersionCode", currentCode);
            ret.put("currentVersionName", currentName);
            ret.put("latestVersionCode", currentCode);
            ret.put("latestVersionName", currentName);
            ret.put("apkUrl", "");
            ret.put("changelog", "يتم تحديث التطبيق تلقائيًا عبر متجر Google Play");
            ret.put("releaseNotes", "يتم تحديث التطبيق تلقائيًا عبر متجر Google Play");
            ret.put("canInstallPackages", false);
            ret.put("networkTransport", resolveNetworkTransport(appCtx));
            call.resolve(ret);
            return;
        }

        Set<String> candidateSet = new LinkedHashSet<>();
        if (requestedUrl != null && !requestedUrl.trim().isEmpty()) candidateSet.add(requestedUrl.trim());
        String customUrl = prefs.getString(KEY_CUSTOM_UPDATE_URL, "");
        if (customUrl != null && !customUrl.trim().isEmpty()) candidateSet.add(customUrl.trim());
        if (BuildConfig.UPDATE_JSON_URL != null && !BuildConfig.UPDATE_JSON_URL.trim().isEmpty()) candidateSet.add(BuildConfig.UPDATE_JSON_URL.trim());

        // Auto-check GitHub Raw URL for version.json and update.json if repository slug is set
        if (BuildConfig.GITHUB_REPO_SLUG != null && !BuildConfig.GITHUB_REPO_SLUG.trim().isEmpty()) {
            String slug = BuildConfig.GITHUB_REPO_SLUG.trim();
            candidateSet.add("https://raw.githubusercontent.com/" + slug + "/main/version.json");
            candidateSet.add("https://raw.githubusercontent.com/" + slug + "/main/update.json");
            candidateSet.add("https://raw.githubusercontent.com/" + slug + "/master/version.json");
        }

        if (BuildConfig.UPDATE_FALLBACK_URL != null && !BuildConfig.UPDATE_FALLBACK_URL.trim().isEmpty()) candidateSet.add(BuildConfig.UPDATE_FALLBACK_URL.trim());
        List<String> candidates = new ArrayList<>(candidateSet);
        if (candidates.isEmpty()) {
            JSObject ret = new JSObject(); ret.put("updateAvailable", false); ret.put("configured", false);
            ret.put("currentVersionCode", currentCode); ret.put("currentVersionName", currentName);
            ret.put("latestVersionCode", currentCode); ret.put("latestVersionName", currentName);
            ret.put("apkUrl", ""); ret.put("changelog", ""); ret.put("releaseNotes", ""); call.resolve(ret); return;
        }

        String todayDate = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        String lastDismissedDate = prefs.getString(KEY_DISMISSED_DATE, "");
        boolean wasDismissedToday = todayDate.equals(lastDismissedDate);

        NETWORK_EXECUTOR.execute(() -> {
            JSONObject parsed = null; String successUrl = ""; String lastError = "";
            for (String baseUrl : candidates) {
                if (!baseUrl.startsWith("https://") && !baseUrl.startsWith("http://")) continue;
                HttpURLConnection conn = null;
                try {
                    String cacheBuster = (baseUrl.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis();
                    URL url = new URL(baseUrl + cacheBuster);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(true);
                    conn.setConnectTimeout(6_000);
                    conn.setReadTimeout(8_000);
                    conn.setUseCaches(false);
                    conn.setRequestProperty("Cache-Control", "no-cache, no-store, max-age=0");
                    conn.setRequestProperty("Pragma", "no-cache");
                    conn.setRequestProperty("User-Agent", "AlZahabiAdhanUpdater/" + currentCode);
                    int code = conn.getResponseCode();
                    if (code >= 200 && code < 300) {
                        StringBuilder sb = new StringBuilder();
                        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                            String line; while ((line = reader.readLine()) != null) sb.append(line);
                        }
                        JSONObject candidateJson = new JSONObject(sb.toString().trim());
                        boolean hasCode = candidateJson.has("versionCode") || candidateJson.has("latestVersionCode");
                        boolean hasUrl = candidateJson.has("apkUrl") || candidateJson.has("downloadUrl");
                        if (hasCode && hasUrl) {
                            parsed = candidateJson;
                            successUrl = baseUrl;
                            break;
                        }
                    } else lastError = "HTTP " + code;
                } catch (Exception e) {
                    lastError = e.getMessage() != null ? e.getMessage() : "network_error";
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }

            if (parsed == null) {
                call.reject(lastError.isEmpty() ? "تعذر الوصول إلى ملف التحديثات" : lastError);
                return;
            }

            prefs.edit().putLong(KEY_LAST_CHECK_TIME, System.currentTimeMillis()).apply();

            long latestCode = -1L;
            if (parsed.has("versionCode")) latestCode = parsed.optLong("versionCode", -1L);
            else if (parsed.has("latestVersionCode")) latestCode = parsed.optLong("latestVersionCode", -1L);

            String latestName = "";
            if (parsed.has("versionName")) latestName = parsed.optString("versionName", "");
            else if (parsed.has("latestVersionName")) latestName = parsed.optString("latestVersionName", "");
            if (latestName.isEmpty() && latestCode > 0) latestName = String.valueOf(latestCode);

            String apkUrl = "";
            if (parsed.has("apkUrl")) apkUrl = parsed.optString("apkUrl", "").trim();
            else if (parsed.has("downloadUrl")) apkUrl = parsed.optString("downloadUrl", "").trim();

            if (apkUrl.contains("OWNER/REPO") && BuildConfig.GITHUB_REPO_SLUG != null && !BuildConfig.GITHUB_REPO_SLUG.isEmpty()) {
                apkUrl = apkUrl.replace("OWNER/REPO", BuildConfig.GITHUB_REPO_SLUG.trim());
            }

            String changelog = "";
            if (parsed.has("releaseNotes")) changelog = parsed.optString("releaseNotes", "");
            else if (parsed.has("changelog")) changelog = parsed.optString("changelog", "");

            boolean forceUpdate = parsed.has("forceUpdate")
                ? parsed.optBoolean("forceUpdate", false)
                : parsed.optBoolean("isForced", false);

            boolean hasNewerVersion = latestCode > 0L && latestCode > currentCode && !apkUrl.isEmpty();
            boolean throttled = wasDismissedToday && !forceCheck && !forceUpdate;
            boolean updateAvailable = hasNewerVersion && !throttled;

            JSObject ret = new JSObject();
            ret.put("configured", true);
            ret.put("updateAvailable", updateAvailable);
            ret.put("hasNewerVersion", hasNewerVersion);
            ret.put("throttled", throttled);
            ret.put("forceUpdate", forceUpdate);
            ret.put("isGooglePlay", false);
            ret.put("currentVersionCode", currentCode);
            ret.put("currentVersionName", currentName);
            ret.put("latestVersionCode", latestCode);
            ret.put("latestVersionName", latestName);
            ret.put("apkUrl", apkUrl);
            ret.put("changelog", changelog);
            ret.put("releaseNotes", changelog);
            ret.put("sourceUrl", successUrl);
            ret.put("canInstallPackages", canInstallPackages(appCtx));
            ret.put("networkTransport", resolveNetworkTransport(appCtx));
            call.resolve(ret);
        });
    }

    @PluginMethod public void downloadAndInstallApk(PluginCall call) {
        String apkUrl = call.getString("apkUrl", "");
        if (apkUrl == null || (!apkUrl.startsWith("https://") && !apkUrl.startsWith("http://"))) { call.reject("رابط ملف التحديث غير صالح"); return; }
        String versionName = call.getString("versionName", "new");
        long versionCode = call.getInt("versionCode", 0);
        Context appCtx = getContext().getApplicationContext();
        clearStaleDownloadStateIfUpdated(); // FIX: لو اتحدثت امسح القديم
        DownloadManager dm = (DownloadManager) appCtx.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) { call.reject("خدمة التحميل DownloadManager غير متاحة"); return; }
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
        long existingId = prefs.getLong(KEY_DOWNLOAD_ID, -1L);
        String existingUrl = prefs.getString(KEY_DOWNLOAD_URL, "");
        if (existingId > 0L && apkUrl.equals(existingUrl)) {
            JSObject snapshot = queryDownloadSnapshot(appCtx, dm, existingId);
            String st = snapshot.getString("status", "");
            if ("running".equals(st) || "pending".equals(st) || "paused".equals(st)) { startProgressPolling(appCtx, existingId); call.resolve(snapshot); return; }
            if ("successful".equals(st)) {
                String savedPath = prefs.getString(KEY_DOWNLOAD_PATH, "");
                File savedFile = savedPath != null && !savedPath.isEmpty() ? new File(savedPath) : null;
                if (savedFile != null && savedFile.exists() && savedFile.length() > 100_000L) {
                    // FIX: reset guard عشان لو لغيت التثبيت قبل كده يفتح تاني
                    lastAutoTriggeredInstallId = -1L;
                    boolean launched = launchApkInstaller(appCtx, existingId);
                    snapshot.put("needsInstallPermission", !launched && !canInstallPackages(appCtx)); call.resolve(snapshot); return;
                }
            }
        }
        // FIX: لو الملف موجود على الجهاز بنفس النسخة متحمّلوش تاني - وفّر نت
        String fileName = "alzahabi-adhan-v" + (versionCode > 0 ? versionCode : versionName.replaceAll("[^a-zA-Z0-9._-]", "")) + ".apk";
        File downloadsDir = appCtx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (downloadsDir != null) {
            File existingFile = new File(downloadsDir, fileName);
            long storedCode = prefs.getLong(KEY_DOWNLOAD_VERSION_CODE, 0L);
            if (existingFile.exists() && existingFile.length() > 100_000L && storedCode == versionCode && versionCode > 0) {
                // الملف موجود - ثبته على طول من غير تحميل
                lastAutoTriggeredInstallId = -1L;
                boolean launched = launchApkInstaller(appCtx, existingId);
                JSObject snap = queryDownloadSnapshot(appCtx, dm, existingId > 0 ? existingId : -1L);
                snap.put("status", "successful"); snap.put("progress", 100);
                snap.put("needsInstallPermission", !launched && !canInstallPackages(appCtx));
                call.resolve(snap); return;
            }
            if (existingFile.exists()) existingFile.delete();
        }
        try {
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(apkUrl));
            req.setTitle("تحديث الإسلامي الذهبي — v" + versionName);
            req.setDescription("جاري تحميل التحديث في الخلفية مع الحفاظ على بياناتك");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setAllowedOverMetered(true);
            req.setAllowedOverRoaming(false); // FIX: ممنوع التجوال - كان بيسحب نت كتير
            req.setMimeType("application/vnd.android.package-archive");
            req.setDestinationInExternalFilesDir(appCtx, Environment.DIRECTORY_DOWNLOADS, fileName);
            long downloadId = dm.enqueue(req);
            lastAutoTriggeredInstallId = -1L;
            String localPath = downloadsDir != null ? new File(downloadsDir, fileName).getAbsolutePath() : "";
            prefs.edit().putLong(KEY_DOWNLOAD_ID, downloadId).putString(KEY_DOWNLOAD_URL, apkUrl).putString(KEY_DOWNLOAD_PATH, localPath).putLong(KEY_DOWNLOAD_VERSION_CODE, versionCode).apply();
            startProgressPolling(appCtx, downloadId);
            JSObject snapshot = queryDownloadSnapshot(appCtx, dm, downloadId);
            call.resolve(snapshot);
        } catch (Exception e) { call.reject("تعذر بدء تحميل التحديث: " + e.getMessage()); }
    }

    @PluginMethod public void getDownloadStatus(PluginCall call) {
        clearStaleDownloadStateIfUpdated();
        Context appCtx = getContext().getApplicationContext();
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
        long downloadId = prefs.getLong(KEY_DOWNLOAD_ID, -1L);
        DownloadManager dm = (DownloadManager) appCtx.getSystemService(Context.DOWNLOAD_SERVICE);
        if (downloadId <= 0L || dm == null) {
            JSObject idle = new JSObject(); idle.put("downloadId", -1L); idle.put("status", "idle"); idle.put("progress", 0); idle.put("downloadedBytes", 0L); idle.put("totalBytes", 0L); idle.put("canInstallPackages", canInstallPackages(appCtx)); call.resolve(idle); return;
        }
        JSObject snap = queryDownloadSnapshot(appCtx, dm, downloadId);
        String st = snap.getString("status", "idle");
        if ("running".equals(st) || "pending".equals(st) || "paused".equals(st)) startProgressPolling(appCtx, downloadId);
        call.resolve(snap);
    }

    @PluginMethod public void installDownloadedApk(PluginCall call) {
        Context appCtx = getContext().getApplicationContext();
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
        long downloadId = prefs.getLong(KEY_DOWNLOAD_ID, -1L);
        if (downloadId <= 0L) { call.reject("لا يوجد ملف تحديث محمّل حاليًا"); return; }
        lastAutoTriggeredInstallId = -1L; // FIX: اسمح بإعادة فتح المثبت لو اتلغى
        boolean launched = launchApkInstaller(appCtx, downloadId);
        JSObject ret = new JSObject(); ret.put("launched", launched); ret.put("canInstallPackages", canInstallPackages(appCtx)); ret.put("needsInstallPermission", !launched && !canInstallPackages(appCtx)); call.resolve(ret);
    }

    @PluginMethod public void openInstallUnknownAppsSettings(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try { Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName())); intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); ctx.startActivity(intent); }
            catch (Exception e) { try { Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.getPackageName())); fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); ctx.startActivity(fallback); } catch (Exception ignored) {} }
        }
        JSObject ret = new JSObject(); ret.put("canInstallPackages", canInstallPackages(ctx)); call.resolve(ret);
    }

    private void registerDownloadCompleteReceiver() {
        if (downloadCompleteReceiver != null) return;
        Context appCtx = getContext().getApplicationContext();
        downloadCompleteReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                if (intent == null || !DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) return;
                long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                SharedPreferences prefs = context.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
                long trackedId = prefs.getLong(KEY_DOWNLOAD_ID, -1L);
                if (completedId > 0L && completedId == trackedId) {
                    DownloadManager dm = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        JSObject snap = queryDownloadSnapshot(context, dm, completedId);
                        if ("successful".equals(snap.getString("status", ""))) {
                            boolean launched = maybeLaunchInstallerOnce(context, completedId);
                            snap.put("needsInstallPermission", !launched && !canInstallPackages(context));
                        }
                        notifyListeners("updateDownloadProgress", snap, true);
                    }
                    stopProgressPolling();
                }
            }
        };
        try { IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE); ContextCompat.registerReceiver(appCtx, downloadCompleteReceiver, filter, ContextCompat.RECEIVER_EXPORTED); } catch (Exception ignored) {}
    }
    private void unregisterDownloadCompleteReceiver() {
        if (downloadCompleteReceiver == null) return;
        try { getContext().getApplicationContext().unregisterReceiver(downloadCompleteReceiver); } catch (Exception ignored) {}
        downloadCompleteReceiver = null;
    }
    private void startProgressPolling(Context appCtx, long downloadId) {
        stopProgressPolling(); isPolling = true;
        progressPoller = new Runnable() {
            @Override public void run() {
                if (!isPolling) return;
                DownloadManager dm = (DownloadManager) appCtx.getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm == null) { stopProgressPolling(); return; }
                JSObject snap = queryDownloadSnapshot(appCtx, dm, downloadId);
                String status = snap.getString("status", "idle");
                if ("successful".equals(status)) { boolean launched = maybeLaunchInstallerOnce(appCtx, downloadId); snap.put("needsInstallPermission", !launched && !canInstallPackages(appCtx)); notifyListeners("updateDownloadProgress", snap, true); stopProgressPolling(); return; }
                notifyListeners("updateDownloadProgress", snap, true);
                if ("failed".equals(status) || "idle".equals(status)) { stopProgressPolling(); return; }
                mainHandler.postDelayed(this, 600L);
            }
        };
        mainHandler.post(progressPoller);
    }
    private void stopProgressPolling() { isPolling = false; if (progressPoller != null) { mainHandler.removeCallbacks(progressPoller); progressPoller = null; } }
    private synchronized boolean maybeLaunchInstallerOnce(Context appCtx, long downloadId) {
        if (lastAutoTriggeredInstallId == downloadId) return canInstallPackages(appCtx);
        lastAutoTriggeredInstallId = downloadId; return launchApkInstaller(appCtx, downloadId);
    }
    private boolean launchApkInstaller(Context ctx, long downloadId) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !canInstallPackages(ctx)) {
            try { Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName())); permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); ctx.startActivity(permIntent); } catch (Exception ignored) {}
            return false;
        }
        Uri apkUri = null;
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_UPDATER, Context.MODE_PRIVATE);
        String savedPath = prefs.getString(KEY_DOWNLOAD_PATH, "");
        if (savedPath != null && !savedPath.isEmpty()) {
            File file = new File(savedPath);
            if (file.exists()) { try { apkUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", file); } catch (Exception ignored) {} }
        }
        if (apkUri == null) { try { DownloadManager dm = (DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE); if (dm != null) apkUri = dm.getUriForDownloadedFile(downloadId); } catch (Exception ignored) {} }
        if (apkUri == null) return false;
        try { Intent installIntent = new Intent(Intent.ACTION_VIEW); installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive"); installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION); ctx.startActivity(installIntent); return true; } catch (Exception ignored) { return false; }
    }
    private JSObject queryDownloadSnapshot(Context appCtx, DownloadManager dm, long downloadId) {
        JSObject out = new JSObject(); out.put("downloadId", downloadId); out.put("status", "idle"); out.put("progress", 0); out.put("downloadedBytes", 0L); out.put("totalBytes", 0L); out.put("reason", 0); out.put("canInstallPackages", canInstallPackages(appCtx)); out.put("needsInstallPermission", false);
        try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(downloadId))) {
            if (c != null && c.moveToFirst()) {
                int statusIdx = c.getColumnIndex(DownloadManager.COLUMN_STATUS); int downloadedIdx = c.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR); int totalIdx = c.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES); int reasonIdx = c.getColumnIndex(DownloadManager.COLUMN_REASON);
                int status = statusIdx >= 0 ? c.getInt(statusIdx) : DownloadManager.STATUS_PENDING; long downloaded = downloadedIdx >= 0 ? Math.max(0L, c.getLong(downloadedIdx)) : 0L; long total = totalIdx >= 0 ? c.getLong(totalIdx) : 0L; int reason = reasonIdx >= 0 ? c.getInt(reasonIdx) : 0;
                String statusStr = "pending"; if (status == DownloadManager.STATUS_RUNNING) statusStr = "running"; else if (status == DownloadManager.STATUS_PAUSED) statusStr = "paused"; else if (status == DownloadManager.STATUS_SUCCESSFUL) statusStr = "successful"; else if (status == DownloadManager.STATUS_FAILED) statusStr = "failed";
                int progress = 0; if ("successful".equals(statusStr)) progress = 100; else if (total > 0L) progress = (int) Math.min(99L, Math.round((downloaded * 100.0) / total));
                out.put("status", statusStr); out.put("progress", progress); out.put("downloadedBytes", downloaded); out.put("totalBytes", Math.max(0L, total)); out.put("reason", reason);
            }
        } catch (Exception ignored) {}
        return out;
    }
}
