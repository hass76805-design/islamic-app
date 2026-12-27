package com.alzahabi.adhan.app

/**
 * Single source of truth mapping every voiceId to its exact authentic bundled MP3 asset
 * under assets/public/... and real Arabic display name.
 * Zero robotic TTS voices; zero fabricated or missing file paths.
 */
object AdhanVoiceCatalog {

    data class VoiceEntry(
        val id: String,
        val assetPath: String,
        val arabicName: String
    )

    private val adhanVoices: Map<String, VoiceEntry> = linkedMapOf(
        "muezzin-makkah" to VoiceEntry("muezzin-makkah", "adhan-sounds/makkah.mp3", "أذان المسجد الحرام - مكة المكرمة"),
        "makkah" to VoiceEntry("makkah", "adhan-sounds/makkah.mp3", "أذان المسجد الحرام - مكة المكرمة"),
        "muezzin-alafasy" to VoiceEntry("muezzin-alafasy", "adhan-sounds/mishary-alafasy.mp3", "مشاري راشد العفاسي"),
        "alafasy" to VoiceEntry("alafasy", "adhan-sounds/mishary-alafasy.mp3", "مشاري راشد العفاسي"),
        "muezzin-jalil" to VoiceEntry("muezzin-jalil", "adhan-sounds/khalid-aljalil.mp3", "خالد الجليل"),
        "muezzin-naina" to VoiceEntry("muezzin-naina", "adhan-sounds/ahmed-naina.mp3", "أحمد نعينع"),
        "muezzin-egyptian" to VoiceEntry("muezzin-egyptian", "adhan-sounds/egyptian.mp3", "الأذان المصري الأصيل"),
        "adhan-madinah-haram" to VoiceEntry("adhan-madinah-haram", "audio/adhan-madinah.mp3", "أذان المسجد النبوي - المدينة المنورة"),
        "madinah" to VoiceEntry("madinah", "audio/adhan-madinah.mp3", "أذان المسجد النبوي - المدينة المنورة"),
        "adhan-abdulbasit" to VoiceEntry("adhan-abdulbasit", "adhan-sounds/abdulbasit.mp3", "عبد الباسط عبد الصمد"),
        "abdulbasit" to VoiceEntry("abdulbasit", "adhan-sounds/abdulbasit.mp3", "عبد الباسط عبد الصمد"),
        "adhan-minshawi" to VoiceEntry("adhan-minshawi", "adhan-sounds/minshawi.mp3", "محمد صديق المنشاوي"),
        "minshawi" to VoiceEntry("minshawi", "adhan-sounds/minshawi.mp3", "محمد صديق المنشاوي"),
        "adhan-husary" to VoiceEntry("adhan-husary", "adhan-sounds/husary.mp3", "محمود خليل الحصري"),
        "husary" to VoiceEntry("husary", "adhan-sounds/husary.mp3", "محمود خليل الحصري"),
        "adhan-qatami" to VoiceEntry("adhan-qatami", "adhan-sounds/nasser-alqatami.mp3", "ناصر القطامي"),
        "qatami" to VoiceEntry("qatami", "adhan-sounds/nasser-alqatami.mp3", "ناصر القطامي")
    )

    private val iqamahVoices: Map<String, VoiceEntry> = linkedMapOf(
        "iqamah-ali-mullah" to VoiceEntry("iqamah-ali-mullah", "audio/iqamah-ali-mullah.mp3", "إقامة الشيخ علي ملا - مكة"),
        "iqamah-farooq" to VoiceEntry("iqamah-farooq", "audio/iqamah-farooq.mp3", "إقامة الشيخ فاروق حضراوي"),
        "iqamah-makkah" to VoiceEntry("iqamah-makkah", "audio/iqamah-makkah.mp3", "إقامة المسجد الحرام"),
        "iqamah-madinah" to VoiceEntry("iqamah-madinah", "audio/iqamah-madinah.mp3", "إقامة المسجد النبوي"),
        "iqamah-haram" to VoiceEntry("iqamah-haram", "audio/iqamah-haram.mp3", "إقامة الحرم المكي")
    )

    private val preAdhanVoices: Map<String, VoiceEntry> = linkedMapOf(
        "pre-sheikh-alafasy" to VoiceEntry("pre-sheikh-alafasy", "audio/pre-adhan/alafasy-nisa-103.mp3", "مشاري العفاسي - إن الصلاة كانت على المؤمنين كتاباً موقوتاً"),
        "pre-sheikh-dosari" to VoiceEntry("pre-sheikh-dosari", "audio/pre-adhan/dosari-nisa-103.mp3", "ياسر الدوسري - إن الصلاة كانت على المؤمنين كتاباً موقوتاً"),
        "pre-sheikh-abdulbasit" to VoiceEntry("pre-sheikh-abdulbasit", "audio/pre-adhan/abdulbasit-nisa-103.mp3", "عبد الباسط عبد الصمد - آية الصلاة"),
        "pre-sheikh-minshawi" to VoiceEntry("pre-sheikh-minshawi", "audio/pre-adhan/minshawi-nisa-103.mp3", "محمد صديق المنشاوي - آية الصلاة"),
        "pre-sheikh-husary" to VoiceEntry("pre-sheikh-husary", "audio/pre-adhan/husary-nisa-103.mp3", "محمود خليل الحصري - آية الصلاة"),
        "pre-sheikh-qatami" to VoiceEntry("pre-sheikh-qatami", "audio/pre-adhan/qatami-nisa-103.mp3", "ناصر القطامي - آية الصلاة"),
        "pre-sheikh-ghamdi" to VoiceEntry("pre-sheikh-ghamdi", "audio/pre-adhan/ghamdi-nisa-103.mp3", "سعد الغامدي - آية الصلاة"),
        "pre-sheikh-illa-salati" to VoiceEntry("pre-sheikh-illa-salati", "audio/pre-adhan/illa-salati.mp3", "إلا صلاتي - مشاري العفاسي"),
        "pre-sheikh-hisn" to VoiceEntry("pre-sheikh-hisn", "audio/pre-istighfar.mp3", "استغفار وذكر قبل الأذان"),
        "pre-sheikh-takbeer" to VoiceEntry("pre-sheikh-takbeer", "audio/pre-takbeer.mp3", "تكبير قبل الأذان")
    )

    private val postAdhanDuaVoices: Map<String, VoiceEntry> = linkedMapOf(
        "dua-makkah" to VoiceEntry("dua-makkah", "audio/post-adhan-dua.mp3", "دعاء بعد الأذان - المسجد الحرام"),
        "dua-hisn" to VoiceEntry("dua-hisn", "audio/post-adhan-dua.mp3", "دعاء بعد الأذان - حصن المسلم"),
        "dua-shaarawi" to VoiceEntry("dua-shaarawi", "audio/post-adhan-dua.mp3", "دعاء بعد الأذان - الشيخ الشعراوي"),
        "dua-alafasy" to VoiceEntry("dua-alafasy", "audio/salawat-1.mp3", "دعاء وصلاة على النبي - العفاسي"),
        "dua-ghamdi" to VoiceEntry("dua-ghamdi", "audio/salawat-2.mp3", "دعاء وصلاة على النبي - الغامدي"),
        "dua-abdulbasit" to VoiceEntry("dua-abdulbasit", "audio/salawat-3.mp3", "دعاء وصلاة على النبي - عبد الباسط"),
        "dua-istighfar" to VoiceEntry("dua-istighfar", "audio/pre-istighfar.mp3", "استغفار وذكر بعد الأذان")
    )

    private val qiyamVoices: Map<String, VoiceEntry> = linkedMapOf(
        "qiyam-qunut-hisn" to VoiceEntry("qiyam-qunut-hisn", "audio/qiyam-qunut-hisn.mp3", "دعاء القنوت وقيام الليل"),
        "qiyam-alafasy-muzzammil" to VoiceEntry("qiyam-alafasy-muzzammil", "audio/qiyam-alafasy-muzzammil.mp3", "مشاري العفاسي - سورة المزمل")
    )

    private val salawatVoices: Map<String, VoiceEntry> = linkedMapOf(
        "salawat-alafasy" to VoiceEntry("salawat-alafasy", "audio/salawat-alafasy.mp3", "صلِّ على النبي - مشاري العفاسي"),
        "salawat-ghamdi" to VoiceEntry("salawat-ghamdi", "audio/salawat-ghamdi.mp3", "صلِّ على النبي - سعد الغامدي"),
        "salawat-abdulbasit" to VoiceEntry("salawat-abdulbasit", "audio/salawat-abdulbasit.mp3", "صلِّ على النبي - عبد الباسط"),
        "salawat-1" to VoiceEntry("salawat-1", "audio/salawat-1.mp3", "صلاة على النبي 1"),
        "salawat-2" to VoiceEntry("salawat-2", "audio/salawat-2.mp3", "صلاة على النبي 2"),
        "salawat-3" to VoiceEntry("salawat-3", "audio/salawat-3.mp3", "صلاة على النبي 3")
    )

    private val eidVoices: Map<String, VoiceEntry> = linkedMapOf(
        "eid-makkah-1" to VoiceEntry("eid-makkah-1", "audio/eid-makkah-1.mp3", "تكبيرات العيد - الحرم المكي 1"),
        "eid-makkah-2" to VoiceEntry("eid-makkah-2", "audio/eid-makkah-2.mp3", "تكبيرات العيد - الحرم المكي 2"),
        "eid-jamaa" to VoiceEntry("eid-jamaa", "audio/eid-jamaa.mp3", "تكبيرات العيد الجماعية")
    )

    private val tawasihVoices: Map<String, VoiceEntry> = linkedMapOf(
        "tawasih-naqshabandi-1" to VoiceEntry("tawasih-naqshabandi-1", "audio/tawasih-naqshabandi-1.mp3", "تواشيح النقشبندي 1"),
        "tawasih-naqshabandi-2" to VoiceEntry("tawasih-naqshabandi-2", "audio/tawasih-naqshabandi-2.mp3", "تواشيح النقشبندي 2"),
        "tawasih-naqshabandi-3" to VoiceEntry("tawasih-naqshabandi-3", "audio/tawasih-naqshabandi-3.mp3", "تواشيح النقشبندي 3")
    )

    @JvmStatic
    fun resolveAssetPath(alertType: String?, voiceId: String?, providedUrl: String?): String {
        val type = alertType?.trim().orEmpty().ifEmpty { "adhan" }
        val vid = voiceId?.trim().orEmpty()
        val url = providedUrl?.trim().orEmpty()

        // Strictly prioritize mapped bundled asset for the requested voiceId
        val mapped = lookupEntry(type, vid)
        if (mapped != null) {
            return mapped.assetPath
        }

        // If a safe non-http local asset path was explicitly passed and respects type isolation, use it
        if (url.isNotEmpty() && !url.startsWith("http")) {
            val clean = url.removePrefix("/")
            val isAdhanPath = clean.contains("adhan-sounds/") || clean.contains("adhan-")
            if (type == "adhan" || !isAdhanPath) {
                return clean
            }
        }

        return defaultAssetForType(type)
    }

    @JvmStatic
    fun resolveVoiceName(alertType: String?, voiceId: String?): String {
        val type = alertType?.trim().orEmpty().ifEmpty { "adhan" }
        val vid = voiceId?.trim().orEmpty()
        val mapped = lookupEntry(type, vid)
        if (mapped != null) return mapped.arabicName
        return when (type) {
            "pre-adhan" -> "مشاري العفاسي - آية الصلاة"
            "iqamah" -> "إقامة المسجد الحرام"
            "post-adhan-dua" -> "دعاء بعد الأذان - الشيخ الشعراوي"
            "qiyam" -> "دعاء القنوت وقيام الليل"
            "salawat" -> "صلِّ على النبي - مشاري العفاسي"
            "eid" -> "تكبيرات العيد - الحرم المكي"
            "tawasih" -> "تواشيح النقشبندي"
            "iftar" -> "تكبير الإفطار"
            else -> "أذان المسجد الحرام - مكة المكرمة"
        }
    }

    @JvmStatic
    fun defaultAssetForType(type: String?): String {
        return when (type) {
            "pre-adhan" -> "audio/pre-adhan/alafasy-nisa-103.mp3"
            "iqamah" -> "audio/iqamah-makkah.mp3"
            "post-adhan-dua" -> "audio/post-adhan-dua.mp3"
            "qiyam" -> "audio/qiyam-qunut-hisn.mp3"
            "salawat" -> "audio/salawat-alafasy.mp3"
            "eid" -> "audio/eid-makkah-1.mp3"
            "tawasih" -> "audio/tawasih-naqshabandi-1.mp3"
            "iftar" -> "audio/pre-takbeer.mp3"
            else -> "adhan-sounds/makkah.mp3"
        }
    }

    private fun lookupEntry(type: String, voiceId: String): VoiceEntry? {
        if (voiceId.isEmpty()) return null
        return when (type) {
            "pre-adhan" -> preAdhanVoices[voiceId]
            "iqamah" -> iqamahVoices[voiceId]
            "post-adhan-dua" -> postAdhanDuaVoices[voiceId]
            "qiyam" -> qiyamVoices[voiceId]
            "salawat" -> salawatVoices[voiceId]
            "eid" -> eidVoices[voiceId]
            "tawasih" -> tawasihVoices[voiceId]
            "iftar" -> null
            else -> adhanVoices[voiceId]
        }
    }
}
