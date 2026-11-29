const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  Notification,
  ipcMain,
  nativeImage,
} = require('electron');
const fs = require('fs');
const path = require('path');

const APP_NAME = 'الإسلامي الذهبي';
const APP_USER_MODEL_ID = 'الإسلامي الذهبي';

app.setName(APP_NAME);
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_USER_MODEL_ID);
}

let mainWindow = null;
let tray = null;
let isQuitting = false;
let checkTimer = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function getAssetPath(...segments) {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'dist', ...segments);
  }
  const publicPath = path.join(__dirname, '..', 'public', ...segments);
  if (fs.existsSync(publicPath)) return publicPath;
  return path.join(__dirname, '..', 'dist', ...segments);
}

function getAlertsFilePath() {
  return path.join(app.getPath('userData'), 'scheduled-alerts.json');
}

function getFiredFilePath() {
  return path.join(app.getPath('userData'), 'fired-alerts.json');
}

function getDismissedFilePath() {
  return path.join(app.getPath('userData'), 'dismissed-prayers.json');
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data), 'utf8');
  } catch {
    // ignore disk errors
  }
}

function resolveNotificationIcon() {
  const iconFile = getAssetPath('pwa-192x192.png');
  if (fs.existsSync(iconFile)) {
    return nativeImage.createFromPath(iconFile);
  }
  return undefined;
}

function showDesktopNotification({title, body, audioUrl, type, prayerName, voiceId, tag}) {
  const notifTitle = title || APP_NAME;
  const notifBody = body || `${APP_NAME} — تنبيه الصلاة والذكر`;
  const icon = resolveNotificationIcon();

  if (Notification.isSupported()) {
    const notif = new Notification({
      title: notifTitle,
      body: notifBody,
      icon,
      silent: false,
    });
    notif.on('click', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    });
    notif.show();
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop-trigger-alert-audio', {
      audioUrl: audioUrl || '',
      title: notifTitle,
      body: notifBody,
      tag: tag || '',
      type: type || 'adhan',
      prayerName: prayerName || 'الصلاة',
      voiceId: voiceId || '',
    });
  }
}

function checkDueDesktopAlerts() {
  const alerts = readJsonSafe(getAlertsFilePath(), []);
  if (!Array.isArray(alerts) || alerts.length === 0) return;

  const fired = readJsonSafe(getFiredFilePath(), {});
  const dismissed = readJsonSafe(getDismissedFilePath(), {});
  const now = Date.now();
  const remaining = [];
  let changedFired = false;

  for (const item of alerts) {
    if (!item || typeof item.timestamp !== 'number') continue;
    if (
      item.type === 'prayconfirm' &&
      item.dateKey &&
      item.prayerKey &&
      dismissed[`${item.dateKey}-${item.prayerKey}`]
    ) {
      continue;
    }

    const tag = item.tag || String(item.timestamp);
    const elapsed = now - item.timestamp;

    if (elapsed >= 0 && elapsed <= 15 * 60 * 1000 && !fired[tag]) {
      fired[tag] = now;
      changedFired = true;
      showDesktopNotification(item);
    } else if (item.timestamp > now) {
      remaining.push(item);
    }
  }

  if (changedFired) {
    const cutoff = now - 48 * 60 * 60 * 1000;
    const cleaned = {};
    for (const [k, ts] of Object.entries(fired)) {
      if (typeof ts === 'number' && ts >= cutoff) cleaned[k] = ts;
    }
    writeJsonSafe(getFiredFilePath(), cleaned);
    writeJsonSafe(getAlertsFilePath(), remaining);
  }
}

function createWindow() {
  const windowIcon = getAssetPath('pwa-512x512.png');

  mainWindow = new BrowserWindow({
    width: 440,
    height: 820,
    minWidth: 375,
    minHeight: 680,
    title: APP_NAME,
    backgroundColor: '#000000',
    icon: fs.existsSync(windowIcon) ? windowIcon : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  // Minimize to tray instead of quitting so Adhan & Salawat continue running in background
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  const iconImg = resolveNotificationIcon();
  tray = new Tray(iconImg || nativeImage.createEmpty());
  tray.setToolTip(APP_NAME);

  const buildMenu = () => {
    const autoLaunch = app.getLoginItemSettings().openAtLogin;
    return Menu.buildFromTemplate([
      {
        label: `فتح ${APP_NAME}`,
        click: () => {
          if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      {
        label: 'إيقاف الصوت الحالي',
        click: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('desktop-stop-audio');
          }
        },
      },
      {type: 'separator'},
      {
        label: 'تشغيل تلقائي مع بدء النظام',
        type: 'checkbox',
        checked: autoLaunch,
        click: (menuItem) => {
          app.setLoginItemSettings({openAtLogin: menuItem.checked});
          tray.setContextMenu(buildMenu());
        },
      },
      {type: 'separator'},
      {
        label: 'خروج نهائي',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
  };

  tray.setContextMenu(buildMenu());
  tray.on('double-click', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  ipcMain.handle('desktop:schedule-alerts', (_event, alerts) => {
    const clean = Array.isArray(alerts) ? alerts : [];
    writeJsonSafe(getAlertsFilePath(), clean);
    checkDueDesktopAlerts();
    return true;
  });

  ipcMain.handle('desktop:show-notification', (_event, payload) => {
    showDesktopNotification(payload || {});
    return true;
  });

  ipcMain.handle('desktop:dismiss-prayer-reminder', (_event, dateKey, prayerKey) => {
    if (dateKey && prayerKey) {
      const dismissed = readJsonSafe(getDismissedFilePath(), {});
      dismissed[`${dateKey}-${prayerKey}`] = Date.now();
      writeJsonSafe(getDismissedFilePath(), dismissed);
    }
    return true;
  });

  ipcMain.handle('desktop:set-auto-launch', (_event, enabled) => {
    app.setLoginItemSettings({openAtLogin: Boolean(enabled)});
    return true;
  });

  createWindow();
  createTray();

  checkDueDesktopAlerts();
  checkTimer = setInterval(checkDueDesktopAlerts, 15 * 1000);
});

app.on('before-quit', () => {
  isQuitting = true;
  if (checkTimer) {
    clearInterval(checkTimer);
    checkTimer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  } else {
    createWindow();
  }
});
