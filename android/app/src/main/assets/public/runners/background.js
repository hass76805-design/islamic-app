// Capacitor BackgroundRunner Worker — الإسلامي الذهبي
// Runs periodically on Android & iOS even when the app UI is closed

addEventListener('adhanPeriodicCheck', async (_resolve, reject, _args) => {
  try {
    const now = Date.now();
    let alertsRaw = null;

    if (typeof CapacitorKV !== 'undefined') {
      const stored = CapacitorKV.get('alzahabi_native_alerts_cache_v1');
      if (stored && stored.value) {
        alertsRaw = stored.value;
      }
    }

    if (!alertsRaw) {
      _resolve();
      return;
    }

    const alerts = JSON.parse(alertsRaw);
    if (!Array.isArray(alerts) || alerts.length === 0) {
      _resolve();
      return;
    }

    let firedRaw = '{}';
    if (typeof CapacitorKV !== 'undefined') {
      const f = CapacitorKV.get('alzahabi_bg_fired_v1');
      if (f && f.value) firedRaw = f.value;
    }
    const firedMap = JSON.parse(firedRaw || '{}');

    const dueAlerts = [];
    for (const item of alerts) {
      if (!item || typeof item.timestamp !== 'number') continue;
      const elapsed = now - item.timestamp;
      const tag = item.tag || String(item.timestamp);
      if (elapsed >= 0 && elapsed <= 20 * 60 * 1000 && !firedMap[tag]) {
        firedMap[tag] = now;
        dueAlerts.push(item);
      }
    }

    if (dueAlerts.length > 0 && typeof CapacitorNotifications !== 'undefined') {
      CapacitorNotifications.schedule(
        dueAlerts.map((item, idx) => ({
          id: Math.floor(now % 2000000000) + idx + 1,
          title: item.title || 'الإسلامي الذهبي',
          body: item.body || 'الإسلامي الذهبي — تنبيه الصلاة والذكر',
          scheduleAt: new Date(now + 400 + idx * 300),
          sound:
            item.type === 'adhan' || item.type === 'iqamah'
              ? 'adhan.mp3'
              : undefined,
        })),
      );

      if (typeof CapacitorKV !== 'undefined') {
        const cleaned = {};
        for (const [k, ts] of Object.entries(firedMap)) {
          if (typeof ts === 'number' && now - ts < 48 * 60 * 60 * 1000) {
            cleaned[k] = ts;
          }
        }
        CapacitorKV.set('alzahabi_bg_fired_v1', JSON.stringify(cleaned));
      }
    }

    _resolve();
  } catch (err) {
    if (typeof reject === 'function') {
      reject(err);
    }
  }
});
