const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('desktopNative', {
  isElectron: true,
  platform: process.platform,
  scheduleAlerts: (alerts) => ipcRenderer.invoke('desktop:schedule-alerts', alerts),
  showNotification: (payload) => ipcRenderer.invoke('desktop:show-notification', payload),
  dismissPrayerReminder: (dateKey, prayerKey) =>
    ipcRenderer.invoke('desktop:dismiss-prayer-reminder', dateKey, prayerKey),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('desktop:set-auto-launch', enabled),
  onTriggerAlertAudio: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('desktop-trigger-alert-audio', listener);
    return () => ipcRenderer.removeListener('desktop-trigger-alert-audio', listener);
  },
  onStopAudio: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = () => cb();
    ipcRenderer.on('desktop-stop-audio', listener);
    return () => ipcRenderer.removeListener('desktop-stop-audio', listener);
  },
});
