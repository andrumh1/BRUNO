import UIKit
import Capacitor

/// Controlador raíz (Main.storyboard → customClass). Registra los plugins locales de la app.
class BrunoViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(BrunoShareTargetPlugin())
    }
}
