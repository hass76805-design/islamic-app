package com.alzahabi.adhan.app

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * Detects device OEM (Xiaomi, Oppo, Realme, Vivo, Samsung, Huawei) and provides
 * tailored Arabic instructions + direct OS settings screen intents to prevent background killing.
 */
object OemBatteryGuide {

    data class GuideInfo(
        val vendorKey: String,
        val vendorNameAr: String,
        val summaryAr: String,
        val stepsAr: List<String>,
        val intents: List<Intent>
    )

    @JvmStatic
    fun detect(context: Context): GuideInfo {
        val brand = "${Build.MANUFACTURER} ${Build.BRAND}".lowercase(Locale.US)
        val pkg = context.packageName

        return when {
            brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco") -> GuideInfo(
                vendorKey = "xiaomi",
                vendorNameAr = "شاومي / ريدمي / بوكو (MIUI / HyperOS)",
                summaryAr = "أجهزة شاومي توقف منبهات الخلفية تلقائياً ما لم يُفعّل التشغيل التلقائي ويُلغى توفير البطارية.",
                stepsAr = listOf(
                    "فعّل خيار «التشغيل التلقائي / Autostart» لتطبيق الإسلامي الذهبي.",
                    "افتح «توفير البطارية / Battery saver» واختر «بلا قيود / No restrictions».",
                    "في أذونات التطبيق الأخرى، فعّل «العرض على شاشة القفل» و«فتح النوافذ المنبثقة في الخلفية»."
                ),
                intents = listOf(
                    Intent().setComponent(ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
                    Intent("miui.intent.action.APP_PERM_EDITOR").apply {
                        setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity")
                        putExtra("extra_pkgname", pkg)
                    },
                    appDetailsIntent(pkg)
                )
            )

            brand.contains("oppo") || brand.contains("realme") || brand.contains("oneplus") -> GuideInfo(
                vendorKey = "oppo",
                vendorNameAr = "أوبو / ريلمي / ون بلس (ColorOS)",
                summaryAr = "نظام ColorOS يمنع تشغيل الأذان بعد قفل الشاشة إذا لم يُسمح بالنشاط في الخلفية.",
                stepsAr = listOf(
                    "افتح إعدادات البطارية للتطبيق وفعّل «السماح بالنشاط في الخلفية».",
                    "فعّل خيار «السماح بالتشغيل التلقائي / Auto-launch».",
                    "أوقف خيار «إيقاف التطبيق عند عدم الاستخدام»."
                ),
                intents = listOf(
                    Intent().setComponent(ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")),
                    Intent().setComponent(ComponentName("com.oplus.battery", "com.oplus.powermanager.fuelgaue.PowerUsageModelActivity")),
                    appDetailsIntent(pkg)
                )
            )

            brand.contains("vivo") || brand.contains("iqoo") -> GuideInfo(
                vendorKey = "vivo",
                vendorNameAr = "فيفو / iQOO (Funtouch / OriginOS)",
                summaryAr = "أجهزة فيفو تحتاج للسماح بالتشغيل التلقائي والاستهلاك العالي للطاقة في الخلفية.",
                stepsAr = listOf(
                    "من مدير الهاتف، اسمح لـ «الإسلامي الذهبي» بـ «التشغيل التلقائي / Autostart».",
                    "في إعدادات البطارية، فعّل «السماح باستهلاك الطاقة العالي في الخلفية».",
                    "فعّل «العرض على شاشة القفل» من أذونات النظام."
                ),
                intents = listOf(
                    Intent().setComponent(ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity")),
                    Intent().setComponent(ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")),
                    appDetailsIntent(pkg)
                )
            )

            brand.contains("samsung") -> GuideInfo(
                vendorKey = "samsung",
                vendorNameAr = "سامسونج (One UI)",
                summaryAr = "نظام سامسونج يضع التطبيقات غير المفتوحة في وضع السكون العميق ما لم تُستثنَ.",
                stepsAr = listOf(
                    "افتح معلومات التطبيق ← البطارية ← اختر «غير مقيد / Unrestricted».",
                    "من العناية بالجهاز ← البطارية ← حدود استخدام الخلفية ← أضف «الإسلامي الذهبي» لقائمة «تطبيقات لا تنام أبداً».",
                    "تأكد من تفعيل «التنبيهات والتذكيرات / Alarms & reminders»."
                ),
                intents = listOf(
                    Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
                    appDetailsIntent(pkg)
                )
            )

            brand.contains("huawei") || brand.contains("honor") -> GuideInfo(
                vendorKey = "huawei",
                vendorNameAr = "هواوي / هونر (EMUI / MagicOS)",
                summaryAr = "نظام هواوي يتطلب تحويل إدارة تشغيل التطبيق إلى «إدارة يدوياً».",
                stepsAr = listOf(
                    "افتح البطارية ← تشغيل التطبيق ← أوقف «الإدارة تلقائياً» لـ «الإسلامي الذهبي».",
                    "فعّل الخيارات الثلاثة: التشغيل التلقائي، التشغيل الثانوي، والتشغيل في الخلفية.",
                    "اسمح للتطبيق بالظهور فوق شاشة القفل."
                ),
                intents = listOf(
                    Intent().setComponent(ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity")),
                    Intent().setComponent(ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity")),
                    appDetailsIntent(pkg)
                )
            )

            else -> GuideInfo(
                vendorKey = "generic",
                vendorNameAr = Build.MANUFACTURER.ifBlank { "أندرويد" },
                summaryAr = "لضمان عمل الأذان والإقامة في موعدهما والهاتف مقفول، استثنِ التطبيق من تحسين البطارية.",
                stepsAr = listOf(
                    "افتح معلومات التطبيق ← البطارية ← اختر «غير مقيد / Unrestricted».",
                    "تأكد من منح إذن «المنبهات الدقيقة» و«الإشعارات» و«ملء الشاشة»."
                ),
                intents = listOf(
                    Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$pkg")),
                    appDetailsIntent(pkg)
                )
            )
        }
    }

    @JvmStatic
    fun toJson(context: Context): JSONObject {
        val info = detect(context)
        return JSONObject().apply {
            put("vendorKey", info.vendorKey)
            put("vendorName", info.vendorNameAr)
            put("manufacturer", Build.MANUFACTURER ?: "")
            put("model", Build.MODEL ?: "")
            put("summary", info.summaryAr)
            put("steps", JSONArray(info.stepsAr))
        }
    }

    @JvmStatic
    fun openVendorSettings(context: Context): Boolean {
        val info = detect(context)
        for (intent in info.intents) {
            try {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                if (intent.resolveActivity(context.packageManager) != null) {
                    context.startActivity(intent)
                    return true
                }
            } catch (_: Throwable) {
            }
        }
        return try {
            val fallback = appDetailsIntent(context.packageName)
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(fallback)
            true
        } catch (_: Throwable) {
            false
        }
    }

    private fun appDetailsIntent(pkg: String): Intent {
        return Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:$pkg")
        }
    }
}
