import React, {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  clearNativeAlarmEventLog,
  detectRuntimePlatform,
  getNativeAlarmEventLog,
  getNativeOemBatteryGuide,
  getUpcomingNativeAlarms,
  NativeAlarmEventEntry,
  NativeOemBatteryGuide,
  openNativeOemBatterySettings,
  scheduleFullSequenceTestIn60s,
  UpcomingNativeAlarm,
} from '../utils/nativeBridge';

const TYPE_LABEL_AR: Record<string, string> = {
  'pre-adhan': 'تنبيه قبل الأذان',
  adhan: 'الأذان',
  'post-adhan-dua': 'دعاء بعد الأذان',
  iqamah: 'الإقامة',
  qiyam: 'قيام الليل',
  salawat: 'الصلاة على النبي ﷺ',
  'midnight-reset': 'إعادة جدولة يومية',
  'system-reschedule': 'إعادة جدولة تلقائية',
  eid: 'تكبيرات العيد',
  tawasih: 'تواشيح الفجر',
  iftar: 'مدفع الإفطار',
};

const STATUS_META: Record<string, {label: string; colorClass: string}> = {
  FIRED: {label: 'تم التشغيل', colorClass: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/50'},
  SKIPPED_CALL: {label: 'تم التخطي (مكالمة)', colorClass: 'text-amber-300 border-amber-500/40 bg-amber-950/50'},
  SKIPPED_DUPLICATE: {label: 'منع تكرار', colorClass: 'text-sky-300 border-sky-500/40 bg-sky-950/50'},
  FAILED: {label: 'فشل', colorClass: 'text-rose-300 border-rose-500/40 bg-rose-950/50'},
};

export const NativeAlarmDiagnosticsPanel: React.FC = () => {
  const isAndroid = detectRuntimePlatform() === 'capacitor-android';
  const [upcoming, setUpcoming] = useState<UpcomingNativeAlarm[]>([]);
  const [events, setEvents] = useState<NativeAlarmEventEntry[]>([]);
  const [oemGuide, setOemGuide] = useState<NativeOemBatteryGuide | null>(null);
  const [loading, setLoading] = useState(false);
  const [seqBusy, setSeqBusy] = useState(false);
  const [seqStatus, setSeqStatus] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<'upcoming' | 'log' | 'oem' | null>('upcoming');

  const refreshAll = useCallback(async () => {
    if (!isAndroid) return;
    setLoading(true);
    try {
      const [u, e, g] = await Promise.all([
        getUpcomingNativeAlarms(20),
        getNativeAlarmEventLog(),
        getNativeOemBatteryGuide(),
      ]);
      setUpcoming(u);
      setEvents(e);
      setOemGuide(g);
    } finally {
      setLoading(false);
    }
  }, [isAndroid]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleRunSequenceTest = async () => {
    setSeqBusy(true);
    setSeqStatus(null);
    try {
      const res = await scheduleFullSequenceTestIn60s();
      if (res.scheduled) {
        setSeqStatus(
          `تم حجز ${res.bookedCount}/4 منبهات حقيقية في النظام: تنبيه (+60ث) ← أذان (+85ث) ← دعاء (+125ث) ← إقامة (+150ث). أغلق التطبيق واقفل الشاشة الآن.`,
        );
      } else if (res.bookedCount > 0) {
        setSeqStatus(
          `تم حجز ${res.bookedCount}/4 منبهات فقط. تأكد من منح إذن المنبهات الدقيقة.`,
        );
      } else {
        setSeqStatus('تعذر حجز الاختبار المتسلسل — تأكد من منح إذن المنبهات الدقيقة والإشعارات.');
      }
      await refreshAll();
    } finally {
      setSeqBusy(false);
    }
  };

  const handleClearLog = async () => {
    await clearNativeAlarmEventLog();
    setEvents([]);
  };

  if (!isAndroid) {
    return null;
  }

  return (
    <section className="space-y-2.5 rounded-2xl border border-[#C9A227]/45 bg-[#102E23]/95 p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Activity className="h-4 w-4 text-[#F6D365]" />
          <h3 className="font-extrabold text-[#F6D365]">
            تشخيص منبهات النظام (أندرويد الأصلي)
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-lg border border-[#C9A227]/45 bg-[#0C241B] px-2 py-1 text-[10px] font-bold text-[#FCE38A] active:scale-95 disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {/* 1-Minute 4-Step Real Sequence Test */}
      <div className="space-y-2 rounded-xl border border-[#F6D365]/40 bg-[#0C241B] p-2.5">
        <p className="text-[11px] font-extrabold text-[#FCE38A]">
          اختبار التسلسل الكامل بعد دقيقة (والهاتف مقفول)
        </p>
        <p className="text-[10px] leading-relaxed text-[#D6CEB8]/80">
          يحجز 4 منبهات مستقلة عبر AlarmManager: تنبيه قبل الأذان ← الأذان ← دعاء بعد الأذان ← الإقامة.
        </p>
        <button
          type="button"
          disabled={seqBusy}
          onClick={() => void handleRunSequenceTest()}
          className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#F6D365]/75 bg-[#153D2E] px-3 text-[11px] font-extrabold text-[#F6D365] active:scale-95 disabled:opacity-60"
        >
          <BellRing className="h-3.5 w-3.5" />
          <span>
            {seqBusy
              ? 'جاري جدولة التسلسل الكامل...'
              : 'تشغيل اختبار التسلسل الكامل (تنبيه ← أذان ← دعاء ← إقامة)'}
          </span>
        </button>
        {seqStatus && (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-2.5 py-1.5 text-[10px] font-bold leading-relaxed text-emerald-200">
            {seqStatus}
          </p>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => setOpenSection(openSection === 'upcoming' ? null : 'upcoming')}
          className={`flex min-h-[34px] items-center justify-center gap-1 rounded-lg border px-2 text-[10px] font-extrabold ${
            openSection === 'upcoming'
              ? 'border-[#F6D365] bg-[#153D2E] text-[#F6D365]'
              : 'border-[#C9A227]/35 bg-[#0C241B] text-[#D6CEB8]'
          }`}
        >
          <Clock className="h-3 w-3" />
          <span>القادمة ({upcoming.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setOpenSection(openSection === 'log' ? null : 'log')}
          className={`flex min-h-[34px] items-center justify-center gap-1 rounded-lg border px-2 text-[10px] font-extrabold ${
            openSection === 'log'
              ? 'border-[#F6D365] bg-[#153D2E] text-[#F6D365]'
              : 'border-[#C9A227]/35 bg-[#0C241B] text-[#D6CEB8]'
          }`}
        >
          <Activity className="h-3 w-3" />
          <span>السجل ({events.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setOpenSection(openSection === 'oem' ? null : 'oem')}
          className={`flex min-h-[34px] items-center justify-center gap-1 rounded-lg border px-2 text-[10px] font-extrabold ${
            openSection === 'oem'
              ? 'border-[#F6D365] bg-[#153D2E] text-[#F6D365]'
              : 'border-[#C9A227]/35 bg-[#0C241B] text-[#D6CEB8]'
          }`}
        >
          <Smartphone className="h-3 w-3" />
          <span>إعدادات الهاتف</span>
        </button>
      </div>

      {/* Upcoming Alarms List */}
      {openSection === 'upcoming' && (
        <div className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5">
          {upcoming.length === 0 ? (
            <p className="rounded-lg border border-amber-500/30 bg-amber-950/30 p-2.5 text-center text-[10px] font-bold text-amber-200">
              لا توجد منبهات مجدولة حالياً — تأكد من حفظ الموقع وتفعيل الصلوات ومنح إذن المنبهات الدقيقة.
            </p>
          ) : (
            upcoming.map((item) => (
              <div
                key={`${item.reqCode}-${item.triggerAtMs}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#C9A227]/25 bg-[#0C241B] px-2.5 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-extrabold text-white">
                    {TYPE_LABEL_AR[item.type] || item.type} — {item.prayerName}
                  </p>
                  <p className="truncate text-[10px] text-[#D6CEB8]/80">
                    {item.timeText} • {item.voiceName}
                  </p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-extrabold ${
                    item.bookedInSystem
                      ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                      : 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                  }`}
                >
                  {item.bookedInSystem ? (
                    <>
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      <span>محجوز ✓</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-2.5 w-2.5" />
                      <span>غير محجوز</span>
                    </>
                  )}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Last 20 Events Log */}
      {openSection === 'log' && (
        <div className="space-y-1.5">
          {events.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleClearLog()}
                className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-950/30 px-2 py-0.5 text-[10px] font-bold text-rose-200"
              >
                <Trash2 className="h-3 w-3" />
                <span>مسح السجل</span>
              </button>
            </div>
          )}
          <div className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5">
            {events.length === 0 ? (
              <p className="rounded-lg border border-[#C9A227]/20 bg-[#0C241B] p-2.5 text-center text-[10px] text-[#D6CEB8]/75">
                لا توجد أحداث مسجلة بعد. سيظهر هنا كل منبه اشتغل أو تم تخطيه أو فشل مع السبب.
              </p>
            ) : (
              events.map((ev, idx) => {
                const meta = STATUS_META[ev.status] || {
                  label: ev.status,
                  colorClass: 'text-[#D6CEB8] border-[#C9A227]/30 bg-[#0C241B]',
                };
                return (
                  <div
                    key={`${ev.timestamp}-${idx}`}
                    className="space-y-1 rounded-lg border border-[#C9A227]/25 bg-[#0C241B] px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-extrabold text-white">
                        {TYPE_LABEL_AR[ev.type] || ev.type} — {ev.prayerName}
                      </span>
                      <span
                        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-extrabold ${meta.colorClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#D6CEB8]/80">
                      {ev.reason}
                    </p>
                    <p className="text-[9px] text-[#D6CEB8]/60" dir="ltr">
                      {ev.timeText} • {ev.voiceName}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* OEM Background Kill Guide */}
      {openSection === 'oem' && (
        <div className="space-y-2 rounded-xl border border-[#C9A227]/30 bg-[#0C241B] p-2.5">
          <div className="flex items-center gap-1.5 text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <p className="text-[11px] font-extrabold">
              {oemGuide?.vendorName || 'إعدادات حماية الخلفية'}
            </p>
          </div>
          {oemGuide?.summary && (
            <p className="text-[10px] leading-relaxed text-[#D6CEB8]/85">
              {oemGuide.summary}
            </p>
          )}
          <ul className="space-y-1 pr-3 text-[10px] leading-relaxed text-[#FCE38A]/90 list-disc">
            {(oemGuide?.steps || []).map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => void openNativeOemBatterySettings()}
            className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#F6D365]/65 bg-[#153D2E] px-3 text-[11px] font-extrabold text-[#F6D365] active:scale-95"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>فتح إعدادات الخلفية والبطارية لهذا الهاتف</span>
          </button>
          <p className="flex items-start gap-1 text-[9px] leading-relaxed text-amber-200/80">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            <span>لن يعمل الأذان أو الإقامة عند قفل الهاتف إذا لم تُفعّل هذه الإعدادات.</span>
          </p>
        </div>
      )}
    </section>
  );
};
