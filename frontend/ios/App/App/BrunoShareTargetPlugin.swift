import Foundation
import UIKit
import Capacitor

/// Plugin local: entrega al JS (evento `shareReceived`) lo que la Share Extension dejó en el App Group.
/// Se registra desde BrunoViewController.capacitorDidLoad(). Misma forma de evento que @capgo/capacitor-share-target.
@objc(BrunoShareTargetPlugin)
public class BrunoShareTargetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BrunoShareTargetPlugin"
    public let jsName = "BrunoShareTarget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "check", returnType: CAPPluginReturnPromise)
    ]

    static let appGroupId = "group.com.brunocard.app"
    static let storageKey = "share-target-data"

    override public func load() {
        super.load()
        NotificationCenter.default.addObserver(self, selector: #selector(onOpenURL(_:)), name: .capacitorOpenURL, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(onForeground), name: UIApplication.didBecomeActiveNotification, object: nil)
        deliverPending()
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func onOpenURL(_ notification: Notification) {
        guard let object = notification.object as? [String: Any], let url = object["url"] as? URL else { return }
        if url.host == "share" { deliverPending() }
    }

    @objc private func onForeground() { deliverPending() }

    @objc func check(_ call: CAPPluginCall) {
        deliverPending()
        call.resolve()
    }

    private func deliverPending() {
        guard let defaults = UserDefaults(suiteName: Self.appGroupId),
              let data = defaults.dictionary(forKey: Self.storageKey) else { return }
        defaults.removeObject(forKey: Self.storageKey)
        defaults.synchronize()
        let event: [String: Any] = [
            "title": data["title"] as? String ?? "",
            "texts": data["texts"] as? [String] ?? [],
            "files": data["files"] as? [[String: Any]] ?? []
        ]
        notifyListeners("shareReceived", data: event, retainUntilConsumed: true)
    }
}
