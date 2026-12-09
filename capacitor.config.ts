import type {CapacitorConfig} from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.alzahabi.adhan.app',
  appName: 'الإسلامي الذهبي',
  webDir: 'dist',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#C9A227',
      sound: 'adhan.mp3',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    BackgroundRunner: {
      label: 'com.alzahabi.adhan.background',
      src: 'runners/background.js',
      event: 'adhanPeriodicCheck',
      repeat: true,
      interval: 15,
      autoStart: true,
    },
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: true,
  },
};

export default config;
