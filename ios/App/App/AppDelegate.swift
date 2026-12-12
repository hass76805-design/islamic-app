import UIKit
import AVFoundation
import BackgroundTasks
import CoreLocation
import UserNotifications
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {

    var window: UIWindow?
    private let bgTaskIdentifier = "com.alzahabi.adhan.check"

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        configureAudioSession()
        UNUserNotificationCenter.current().delegate = self
        application.setMinimumBackgroundFetchInterval(UIApplication.backgroundFetchIntervalMinimum)
        registerBackgroundRefreshTask()
        scheduleNextBackgroundCheck()
        return true
    }

    private func configureAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [.duckOthers])
            try session.setActive(true)
        } catch {
            // Audio session fallback
        }
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        configureAudioSession()
    }

    func application(
        _ application: UIApplication,
        performFetchWithCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
    ) {
        if #available(iOS 13.0, *) {
            scheduleNextBackgroundCheck()
        }
        completionHandler(.newData)
    }

    private func registerBackgroundRefreshTask() {
        if #available(iOS 13.0, *) {
            BGTaskScheduler.shared.register(forTaskWithIdentifier: bgTaskIdentifier, using: nil) { task in
                if let refreshTask = task as? BGAppRefreshTask {
                    self.handleBackgroundRefresh(task: refreshTask)
                } else {
                    task.setTaskCompleted(success: true)
                }
            }
        }
    }

    @available(iOS 13.0, *)
    private func scheduleNextBackgroundCheck() {
        let request = BGAppRefreshTaskRequest(identifier: bgTaskIdentifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        do {
            try BGTaskScheduler.shared.submit(request)
        } catch {
            // Ignore when background refresh disabled by user
        }
    }

    @available(iOS 13.0, *)
    private func handleBackgroundRefresh(task: BGAppRefreshTask) {
        scheduleNextBackgroundCheck()
        task.expirationHandler = {
            task.setTaskCompleted(success: false)
        }
        task.setTaskCompleted(success: true)
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        if #available(iOS 13.0, *) {
            scheduleNextBackgroundCheck()
        }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        configureAudioSession()
        if #available(iOS 14.0, *) {
            completionHandler([.banner, .list, .sound, .badge])
        } else {
            completionHandler([.alert, .sound, .badge])
        }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        completionHandler()
    }

    func application(
        _ app: UIApplication,
        open url: URL,
        options: [UIApplication.OpenURLOptionsKey: Any] = [:]
    ) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(
        _ application: UIApplication,
        continue userActivity: NSUserActivity,
        restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void
    ) -> Bool {
        return ApplicationDelegateProxy.shared.application(
            application,
            continue: userActivity,
            restorationHandler: restorationHandler
        )
    }
}

class AdhanBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AdhanNativePlugin())
    }
}

@objc(AdhanNativePlugin)
public class AdhanNativePlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "AdhanNativePlugin"
    public let jsName = "AdhanNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestNotificationPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestLocationAlways", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkPermissionsStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openAppSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scheduleAdhanCalendarTriggers", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scheduleTestAdhanTimeInterval", returnType: CAPPluginReturnPromise),
    ]

    private var locationManager: CLLocationManager?
    private var pendingLocCall: CAPPluginCall?

    @objc func requestNotificationPermissions(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        let criticalOptions: UNAuthorizationOptions = [.alert, .sound, .badge, .criticalAlert]
        center.requestAuthorization(options: criticalOptions) { granted, error in
            if error != nil && !granted {
                let standardOptions: UNAuthorizationOptions = [.alert, .sound, .badge]
                center.requestAuthorization(options: standardOptions) { fallbackGranted, _ in
                    center.getNotificationSettings { settings in
                        let status = self.mapAuthStatus(settings.authorizationStatus)
                        call.resolve([
                            "granted": fallbackGranted || settings.authorizationStatus == .authorized,
                            "status": status,
                            "criticalAlert": false
                        ])
                    }
                }
                return
            }
            center.getNotificationSettings { settings in
                let status = self.mapAuthStatus(settings.authorizationStatus)
                let criticalOk = settings.criticalAlertSetting == .enabled
                call.resolve([
                    "granted": settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional,
                    "status": status,
                    "criticalAlert": criticalOk
                ])
            }
        }
    }

    @objc func requestLocationAlways(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let manager = CLLocationManager()
            self.locationManager = manager
            manager.delegate = self
            let current: CLAuthorizationStatus
            if #available(iOS 14.0, *) {
                current = manager.authorizationStatus
            } else {
                current = CLLocationManager.authorizationStatus()
            }
            var isPrecise = true
            if #available(iOS 14.0, *) {
                isPrecise = manager.accuracyAuthorization == .fullAccuracy
            }
            if current == .authorizedAlways || current == .authorizedWhenInUse {
                if current == .authorizedWhenInUse {
                    manager.requestAlwaysAuthorization()
                }
                call.resolve([
                    "granted": isPrecise,
                    "status": isPrecise ? "granted" : "prompt",
                    "always": current == .authorizedAlways,
                    "precise": isPrecise
                ])
                return
            }
            if current == .denied || current == .restricted {
                call.resolve([
                    "granted": false,
                    "status": "denied",
                    "always": false,
                    "precise": false
                ])
                return
            }
            self.pendingLocCall = call
            manager.requestWhenInUseAuthorization()
        }
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard let call = self.pendingLocCall else { return }
        let status: CLAuthorizationStatus
        if #available(iOS 14.0, *) {
            status = manager.authorizationStatus
        } else {
            status = CLLocationManager.authorizationStatus()
        }
        if status == .notDetermined { return }
        if status == .authorizedWhenInUse {
            manager.requestAlwaysAuthorization()
        }
        var isPrecise = true
        if #available(iOS 14.0, *) {
            isPrecise = manager.accuracyAuthorization == .fullAccuracy
        }
        self.pendingLocCall = nil
        let authGranted = (status == .authorizedWhenInUse || status == .authorizedAlways)
        let fullGranted = authGranted && isPrecise
        call.resolve([
            "granted": fullGranted,
            "status": fullGranted ? "granted" : (authGranted ? "prompt" : "denied"),
            "always": status == .authorizedAlways,
            "precise": isPrecise
        ])
    }

    @objc func checkPermissionsStatus(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { settings in
            let notifStatus = self.mapAuthStatus(settings.authorizationStatus)
            let criticalOk = settings.criticalAlertSetting == .enabled
            DispatchQueue.main.async {
                let manager = CLLocationManager()
                let locAuth: CLAuthorizationStatus
                if #available(iOS 14.0, *) {
                    locAuth = manager.authorizationStatus
                } else {
                    locAuth = CLLocationManager.authorizationStatus()
                }
                var locPrecise = true
                if #available(iOS 14.0, *) {
                    locPrecise = manager.accuracyAuthorization == .fullAccuracy
                }
                let locAuthGranted = (locAuth == .authorizedWhenInUse || locAuth == .authorizedAlways)
                let locGranted = locAuthGranted && locPrecise
                let locStatus = locGranted ? "granted" : ((locAuth == .denied || locAuth == .restricted) ? "denied" : "prompt")
                let bgStatus = UIApplication.shared.backgroundRefreshStatus == .available ? "granted" : "denied"
                call.resolve([
                    "notifications": notifStatus,
                    "criticalAlert": criticalOk,
                    "location": locStatus,
                    "locationPrecise": locPrecise,
                    "locationAlways": locAuth == .authorizedAlways,
                    "backgroundRefresh": bgStatus
                ])
            }
        }
    }

    @objc func openAppSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString) else {
                call.resolve(["opened": false])
                return
            }
            UIApplication.shared.open(url, options: [:]) { success in
                call.resolve(["opened": success])
            }
        }
    }

    @objc func scheduleAdhanCalendarTriggers(_ call: CAPPluginCall) {
        guard let rawJson = call.getString("alertsJson"),
              let data = rawJson.data(using: .utf8),
              let items = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            call.resolve(["scheduled": 0])
            return
        }

        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { existing in
            let idsToRemove = existing.map { $0.identifier }.filter {
                $0.hasPrefix("adhan-") || $0.hasPrefix("iqamah-") || $0.hasPrefix("qiyam-") || $0.hasPrefix("preadhan-") || $0.hasPrefix("dua-")
            }
            if !idsToRemove.isEmpty {
                center.removePendingNotificationRequests(withIdentifiers: idsToRemove)
            }
            var scheduled = 0
            for (idx, item) in items.prefix(56).enumerated() {
                guard let tsMs = item["timestamp"] as? Double else { continue }
                let targetDate = Date(timeIntervalSince1970: tsMs / 1000.0)
                if targetDate.timeIntervalSinceNow <= 2 { continue }

                let content = UNMutableNotificationContent()
                content.title = (item["title"] as? String) ?? "الإسلامي الذهبي"
                content.body = (item["body"] as? String) ?? "حان الآن وقت الصلاة"
                content.sound = UNNotificationSound(named: UNNotificationSoundName("adhan.mp3"))
                content.categoryIdentifier = "ADHAN_ALERT"
                content.userInfo = item
                if #available(iOS 15.0, *) {
                    content.interruptionLevel = .timeSensitive
                }

                let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: targetDate)
                let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
                let tag = (item["tag"] as? String) ?? "adhan-ios-\(idx)"
                let req = UNNotificationRequest(identifier: tag, content: content, trigger: trigger)
                center.add(req, withCompletionHandler: nil)
                scheduled += 1
            }
            call.resolve(["scheduled": scheduled])
        }
    }

    @objc func scheduleTestAdhanTimeInterval(_ call: CAPPluginCall) {
        let delaySeconds = max(2.0, call.getDouble("delaySeconds") ?? 30.0)
        let prayerName = call.getString("prayerName") ?? "اختبار الأذان"
        let center = UNUserNotificationCenter.current()

        let content = UNMutableNotificationContent()
        content.title = "🕌 حان الآن وقت صلاة \(prayerName)"
        content.body = "اختبار الأذان — الإسلامي الذهبي"
        content.sound = UNNotificationSound(named: UNNotificationSoundName("adhan.mp3"))
        content.categoryIdentifier = "ADHAN_ALERT"
        if #available(iOS 15.0, *) {
            content.interruptionLevel = .timeSensitive
        }

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: delaySeconds, repeats: false)
        let req = UNNotificationRequest(identifier: "test-adhan-30s", content: content, trigger: trigger)
        center.add(req) { error in
            if let error = error {
                call.reject(error.localizedDescription)
            } else {
                call.resolve(["scheduledAt": Date().timeIntervalSince1970 * 1000.0 + delaySeconds * 1000.0])
            }
        }
    }

    private func mapAuthStatus(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .authorized, .provisional, .ephemeral:
            return "granted"
        case .denied:
            return "denied"
        case .notDetermined:
            return "prompt"
        @unknown default:
            return "prompt"
        }
    }
}
